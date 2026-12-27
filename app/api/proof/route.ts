import { guard, once, uploadSlot, withinBudget } from "@/lib/requestBudget";
import { randomUUID, createHash } from "node:crypto";
import { local, rows, savePhoto } from "@/lib/local";
import { reviewer, reply, fail, evidence } from "@/lib/pilotServer";
import { supabaseAdmin as db } from "@/lib/supabaseAdmin";
import { maxBytes, uuid } from "@/lib/pilot";
import { metres } from "@/lib/community";
import { prepare } from "@/lib/UploadImages";
export async function POST(req: Request) {
  if (process.env.PILOT_INTAKE !== "open") return fail("Submissions paused.");
  const denied = guard(req, "proof", maxBytes + 16384, 8, true);
  if (denied) return denied;
  return uploadSlot(() => submit(req));
}
async function submit(req: Request) {
  const form = await req.formData().catch(() => null);
  if (
    !form ||
    form.get("website") ||
    form.getAll("before").length > 1 ||
    form.getAll("photo").length !== 1
  )
    return fail("Invalid submission.", 400);
  const id = String(form?.get("incident") ?? ""),
    lat = Number(form?.get("latitude")),
    lng = Number(form?.get("longitude"));
  const file = form?.get("photo");
  if (
    !uuid.test(id) ||
    !form?.get("latitude") ||
    !form?.get("longitude") ||
    !Number.isFinite(lat + lng) ||
    Math.abs(lat) > 90 ||
    Math.abs(lng) > 180 ||
    !(file instanceof File) ||
    !file.size ||
    file.size > maxBytes ||
    !file.type.startsWith("image/")
  )
    return fail("Provide the case, a photo and the cleanup location.", 400);
  const item = local
    ? (
        await rows(
          "select latitude,longitude,radius_m,status from pilot_incidents where id=$1",
          [id],
        )
      )[0]
    : (
        await db
          .from("pilot_incidents")
          .select("latitude,longitude,radius_m,status")
          .eq("id", id)
          .single()
      ).data;
  if (!item || item.latitude == null || item.status === "Confirmed resolved")
    return fail("This case is unavailable.", 409);
  const distance = metres(
    lat,
    lng,
    Number(item.latitude),
    Number(item.longitude),
  );
  if (distance > Number(item.radius_m))
    return fail(
      "Location is " +
        Math.ceil(distance) +
        " m away. This case allows " +
        item.radius_m +
        " m.",
      422,
    );
  const media = await prepare(file).catch(() => null);
  if (!media || media.ext !== "jpg")
    return fail("Use a valid JPEG, PNG or WebP photo.", 422);
  const prior = form.get("before");
  const hasBefore = prior instanceof File && prior.size > 0;
  if (
    hasBefore &&
    (file.size + prior.size > maxBytes || !prior.type.startsWith("image/"))
  )
    return fail("Choose photos up to 20 MB combined.", 422);
  const before = hasBefore ? await prepare(prior).catch(() => null) : null;
  if (
    hasBefore &&
    (!before || before.ext !== "jpg" || before.bytes.equals(media.bytes))
  )
    return fail("Choose a different, valid before photo.", 422);
  return once(
    "proof|" +
      id +
      "|" +
      createHash("sha256").update(media.bytes).digest("hex"),
    async () => {
      const path = randomUUID() + (before ? ".pair.jpg" : ".jpg"),
        consent = form.get("publish") === "yes";
      if (local)
        await savePhoto(
          path,
          media.bytes,
          id,
          lat,
          lng,
          consent,
          before?.bytes,
        );
      else {
        const upload = await evidence.upload(path, media.bytes, {
          contentType: "image/jpeg",
          upsert: false,
        });
        if (upload.error) return fail();
        if (before) {
          const earlier = await evidence.upload(
            "before-" + path,
            before.bytes,
            {
              contentType: "image/jpeg",
              upsert: false,
            },
          );
          if (earlier.error) {
            await evidence.remove([path]);
            return fail();
          }
        }
        const r = await db.from("pilot_proofs").insert({
          incident_id: id,
          latitude: lat,
          longitude: lng,
          media: path,
          consent,
        });
        if (r.error) {
          if (r.error.code)
            await evidence.remove(before ? [path, "before-" + path] : [path]);
          return fail("Could not submit proof. Check the case status.", 409);
        }
      }
      return reply({ success: true, distance: Math.round(distance) }, 201);
    },
  );
}
export async function GET(req: Request) {
  if (!withinBudget(req, "photoRead", 120)) return fail("Retry later.", 429);
  const params = new URL(req.url).searchParams;
  const pending = params.get("review"),
    id = pending || params.get("case");
  if (!id || !uuid.test(id)) return fail("Unknown photo.", 404);
  if (pending && !(await reviewer(req)))
    return fail("Staff access required.", 403);
  const earlier = params.get("side") === "before";
  let paired = false;
  let bytes: Uint8Array;
  if (local) {
    const [r] = await rows<{ contents: Uint8Array; media: string }>(
      pending
        ? "select contents,p.media from pilot_proofs p join local_evidence e on e.path=$2||p.media where p.id=$1 and decision='pending'"
        : "select contents,p.media from pilot_incidents i join pilot_proofs p on p.id=i.proof_id join local_evidence e on e.path=$2||p.media where i.id=$1 and p.publish and p.decision='approved' and i.status='Confirmed resolved'",
      [id, earlier ? "before-" : ""],
    );
    if (!r) return fail("No public photo.", 404);
    paired = r.media.endsWith(".pair.jpg");
    bytes = r.contents;
  } else {
    const proof =
      pending ||
      (
        await db
          .from("pilot_incidents")
          .select("proof_id")
          .eq("id", id)
          .eq("status", "Confirmed resolved")
          .single()
      ).data?.proof_id;
    if (!proof) return fail("No public photo.", 404);
    let lookup = db
      .from("pilot_proofs")
      .select("media")
      .eq("id", proof)
      .eq("decision", pending ? "pending" : "approved");
    if (!pending) lookup = lookup.eq("publish", true);
    const p = await lookup.single();
    if (!p.data) return fail("Photo unavailable.", 404);
    paired = p.data.media.endsWith(".pair.jpg");
    if (earlier && !paired) return fail("No before photo.", 404);
    const blob = await evidence.download(
      (earlier ? "before-" : "") + p.data.media,
    );
    if (!blob.data) return fail();
    bytes = new Uint8Array(await blob.data.arrayBuffer());
  }
  return new Response(new Uint8Array(bytes), {
    headers: {
      "X-Photo-Pair": paired ? "yes" : "no",
      "Content-Type": "image/jpeg",
      "Cache-Control": "private,no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
