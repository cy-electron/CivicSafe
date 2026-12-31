import { receiptOK } from "@/lib/portals";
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
  const instagram = {
    webhook: !!(process.env.META_VERIFY_TOKEN && process.env.META_APP_SECRET),
    account: !!process.env.IG_ACCOUNT_ID,
    media: !!(
      process.env.IG_ACCESS_TOKEN &&
      /^v\d+\.\d+$/.test(process.env.META_GRAPH_VERSION || "")
    ),
  };
  if (local) {
    const [result] = await rows("select pilot_forwarding_desk($1) as desk", [
      staff,
    ]);
    return reply({ ...(result.desk as object), instagram });
  }
  const { data, error } = await db.rpc("pilot_forwarding_desk", {
    reviewer_id: staff,
  });
  return error || !data
    ? fail("Review desk unavailable. Check the participation migration.")
    : reply({ ...data, instagram });
}
export async function POST(req: Request) {
  const staff = await reviewer(req);
  if (!staff) return fail("Staff access required.", 403);
  const denied = guard(req, "staffWrite", 16384, 90);
  if (denied) return denied;
  const form = await req.json().catch(() => null);
  if (!form || !uuid.test(form.target) || typeof form.operation !== "string")
    return fail("Invalid decision.", 400);
  if (form.operation === "Release plan") {
    const args = {
      reviewer_id: staff,
      plan_id: form.target,
      reason: String(form.reason ?? "").trim(),
    };
    try {
      if (local)
        await rows("select pilot_release_plan($1,$2,$3)", Object.values(args));
      else if ((await db.rpc("pilot_release_plan", args)).error) throw Error();
      return reply({ success: true });
    } catch {
      return fail("Check your reason and refresh the plan list.", 409);
    }
  }
  if (
    [
      "Reserve",
      "Failed",
      "Uncertain",
      "File",
      "Reconcile",
      "Take over",
      "Handoff",
    ].includes(form.operation)
  ) {
    const { operation, target, ...payload } = form;
    if (
      Object.values(payload).some(
        (v) => !["string", "number", "boolean"].includes(typeof v),
      )
    )
      return fail("Invalid field.", 400);
    if (
      operation === "Handoff"
        ? payload.completed !== true || payload.channel === "Municipal portal"
        : payload.confirmed !== true
    )
      return fail("Use the forwarding queue and confirm the action.", 400);
    if (
      operation === "File" &&
      (typeof payload.reference !== "string" || !receiptOK(payload.reference))
    )
      return fail("Check the portal receipt format.", 400);
    const args = {
      reviewer_id: staff,
      target_id: target,
      command: operation,
      payload,
    };
    try {
      if (local)
        await rows("select pilot_dispatch($1,$2,$3,$4::jsonb)", [
          staff,
          target,
          operation,
          JSON.stringify(payload),
        ]);
      else if ((await db.rpc("pilot_dispatch", args)).error) throw Error();
      return reply({ success: true });
    } catch {
      return fail(
        "Not saved. Refresh and check the reservation, status and receipt for duplicates. Do not file again.",
        409,
      );
    }
  }
  if (form.operation === "Forwarded")
    return fail("Choose a directory office to record the handoff.", 400);
  if (
    [
      "Office added",
      "Office updated",
      "Office archived",
      "Office restored",
      "Reminder",
      "Escalation",
      "Private note",
    ].includes(form.operation)
  ) {
    const { operation, target, ...payload } = form;
    if (
      ["Reminder", "Escalation"].includes(operation) &&
      payload.channel === "Municipal portal" &&
      (typeof payload.reference !== "string" ||
        !payload.reference.trim() ||
        payload.reference.length > 120)
    )
      return fail("Enter the official portal complaint ID.", 400);
    const args = {
      reviewer_id: staff,
      target_id: target,
      command: operation,
      payload,
    };
    if (
      ["Reminder", "Escalation"].includes(operation) &&
      payload.completed !== true
    )
      return fail("Confirm the completed contact.", 400);
    if (
      Object.values(payload).some(
        (v) => !["string", "boolean", "number"].includes(typeof v),
      )
    )
      return fail("Invalid field.", 400);
    try {
      if (local)
        await rows("select pilot_investigate($1,$2,$3,$4::jsonb)", [
          staff,
          target,
          operation,
          JSON.stringify(payload),
        ]);
      else if ((await db.rpc("pilot_investigate", args)).error) throw Error();
      return reply({ success: true });
    } catch {
      return fail(
        "Change not saved. Check the office, deadline and latest case status, then refresh.",
        409,
      );
    }
  }
  if (form.operation === "Assign") {
    if (
      !["Urgent", "High", "Normal"].includes(form.priority) ||
      !Number.isSafeInteger(form.revision) ||
      form.revision < 0 ||
      (form.owner !== null &&
        (typeof form.owner !== "string" || !uuid.test(form.owner)))
    )
      return fail("Invalid assignment.", 400);
    const args = {
      reviewer_id: staff,
      case_id: form.target,
      assignee: form.owner,
      level_name: form.priority,
      revision: form.revision,
    };
    try {
      if (local)
        await rows("select pilot_assign($1,$2,$3,$4,$5)", Object.values(args));
      else if ((await db.rpc("pilot_assign", args)).error) throw Error();
      return reply({ success: true });
    } catch {
      return fail(
        "Assignment unavailable. Refresh and check the current owner.",
        409,
      );
    }
  }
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
