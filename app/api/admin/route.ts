import { guard, withinBudget } from "@/lib/requestBudget";
import { local, rows } from "@/lib/local";
import { supabaseAdmin as db } from "@/lib/supabaseAdmin";
import { reviewer, reply, fail, evidence } from "@/lib/pilotServer";
import { uuid } from "@/lib/pilot";

export async function GET(req: Request) {
  if (!withinBudget(req, "staffRead", 150)) return fail("Retry later.", 429);
  const staff = await reviewer(req);
  if (!staff) return fail("Staff access required.", 403);
  const id = new URL(req.url).searchParams.get("evidence");
  if (local) {
    if (id) {
      if (!uuid.test(id)) return fail("Invalid report.", 400);
      const [media] = await rows<{ mime: string; contents: Uint8Array }>(
        "select mime,contents from local_evidence join pilot_reports on media=path where id=$1",
        [id],
      );
      return media
        ? new Response(new Uint8Array(media.contents), {
            headers: {
              "Content-Type": media.mime,
              "Cache-Control": "private,no-store",
              "X-Content-Type-Options": "nosniff",
            },
          })
        : fail("Missing evidence.", 404);
    }
    const reports = await rows(
      "select id,area,category,latitude,longitude,description,created_at,owner_id,source from pilot_reports where not rejected and incident_id is null order by created_at",
    );
    const incidents = await rows(
      "select i.*, (select json_agg(json_build_object('id',r.id,'latitude',latitude,'longitude',longitude,'description',description)) from pilot_reports r where r.incident_id=i.id) as pilot_reports from pilot_incidents i order by updated_at desc",
    );
    const messages = await rows(
      "select * from pilot_messages where handled_at is null order by created_at",
    );
    const events = await rows(
      "select action,note,created_at,incident_id from pilot_events order by id desc limit 100",
    );
    const proofs = await rows(
      "select id,incident_id,distance_m,consent from pilot_proofs where decision='pending'",
    );
    return reply({ staff, reports, incidents, messages, events, proofs });
  }
  if (id) {
    if (!uuid.test(id)) return fail("Invalid report.", 400);
    const { data } = await db
      .from("pilot_reports")
      .select("media")
      .eq("id", id)
      .single();
    if (!data) return fail("Evidence unavailable.", 404);
    const signed = await evidence.createSignedUrl(data.media, 90);
    return signed.data ? reply({ url: signed.data.signedUrl }) : fail();
  }
  const [reports, incidents] = await Promise.all([
    db
      .from("pilot_reports")
      .select(
        "id,area,category,latitude,longitude,description,created_at,owner_id,source",
      )
      .eq("rejected", false)
      .is("incident_id", null)
      .order("created_at")
      .limit(100),
    db
      .from("pilot_incidents")
      .select(
        "id,area,category,status,authority,updated_at,latitude,longitude,radius_m,sample,pilot_reports(id,latitude,longitude,description)",
      )
      .order("updated_at", { ascending: false })
      .limit(100),
  ]);
  if (reports.error || incidents.error) return fail();
  const [messages, events] = await Promise.all([
    db.from("pilot_messages").select("*").is("handled_at", null),
    db
      .from("pilot_events")
      .select("action,note,created_at,incident_id")
      .order("id", { ascending: false })
      .limit(100),
  ]);
  return reply({
    staff,
    proofs:
      (
        await db
          .from("pilot_proofs")
          .select("id,incident_id,distance_m,consent")
          .eq("decision", "pending")
      ).data ?? [],
    reports: reports.data,
    incidents: incidents.data,
    messages: messages.data ?? [],
    events: events.data ?? [],
  });
}
export async function POST(req: Request) {
  const staff = await reviewer(req);
  if (!staff) return fail("Staff access required.", 403);
  const denied = guard(req, "staffWrite", 16384, 90);
  if (denied) return denied;
  const form = await req.json().catch(() => null);
  if (!form || !uuid.test(form.target) || typeof form.operation !== "string")
    return fail("Invalid decision.", 400);
  if (form.operation === "Confirmed resolved")
    return fail("A reviewed, location-matched photo is required.", 409);
  if (form.operation === "Review proof") {
    const args = {
      staff,
      proof: form.target,
      accepted: form.accepted === true,
      share: form.share === true,
    };
    try {
      if (local)
        await rows(
          "select pilot_decide_proof($1,$2,$3,$4)",
          Object.values(args),
        );
      else if ((await db.rpc("pilot_decide_proof", args)).error)
        return fail("Refresh the review queue.", 409);
      return reply({ success: true });
    } catch {
      return fail("This proof is no longer pending.", 409);
    }
  }
  if (form.operation === "Handle") {
    if (local)
      await rows("update pilot_messages set handled_at=now() where id=$1", [
        form.target,
      ]);
    else if (
      (
        await db
          .from("pilot_messages")
          .update({ handled_at: new Date().toISOString() })
          .eq("id", form.target)
      ).error
    )
      return fail();
    return reply({ success: true });
  }
  if (local) {
    try {
      await rows("select pilot_review($1,$2,$3,$4,$5,$6)", [
        staff,
        form.target,
        form.operation,
        form.related || null,
        String(form.detail ?? "")
          .trim()
          .slice(0, 1000),
        String(form.office ?? "")
          .trim()
          .slice(0, 100),
      ]);
      return reply({ success: true });
    } catch {
      return fail("Decision unavailable. Refresh and check the case.", 409);
    }
  }
  const { error } = await db.rpc("pilot_review", {
    staff,
    target: form.target,
    operation: form.operation,
    related: form.related || null,
    detail: String(form.detail ?? "")
      .trim()
      .slice(0, 1000),
    office: String(form.office ?? "")
      .trim()
      .slice(0, 100),
  });
  return error
    ? fail(
        "Decision unavailable. Refresh and check ownership, status and notes.",
        409,
      )
    : reply({ success: true });
}
