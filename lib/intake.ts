import { spam } from "./requestBudget";
import { channels, categories } from "@/lib/community";
import { reviewer } from "@/lib/pilotServer";
import { local, rows, saveLocal } from "@/lib/local";
import { prepare } from "@/lib/UploadImages";
import { randomUUID } from "node:crypto";
import { wardAt } from "@/lib/wardLookup";
import { area, maxBytes, serviceRegion, uuid } from "@/lib/pilot";
import { digest, evidence, fail, reply } from "@/lib/pilotServer";
import { supabaseAdmin as db } from "@/lib/supabaseAdmin";

export async function intake(
  req: Request,
  form: FormData | null,
  verifiedInstagram = false,
) {
  if (process.env.PILOT_INTAKE !== "open")
    return fail("Pilot intake is not configured.");
  const source = String(form?.get("source") || "Web");
  const category = String(form?.get("category") || categories[0]);
  if (!categories.includes(category))
    return fail("Select a waste category.", 400);
  let source_key: string | null = null;
  if (source !== "Web") {
    const secret = process.env.SOCIAL_INGEST_TOKEN;
    const connector =
      secret &&
      secret.length >= 32 &&
      req.headers.get("authorization") === "Bearer " + secret;
    if (
      !channels.includes(source) ||
      (!verifiedInstagram && !connector && !(await reviewer(req)))
    )
      return fail("Staff or connector access required.", 403);
    const ref = String(form?.get("postId") ?? "").trim();
    if (!ref || ref.length > 256) return fail("Include a stable post ID.", 400);
    source_key = digest(source + "|" + ref);
    const found = local
      ? (
          await rows("select id from pilot_reports where source_key=$1", [
            source_key,
          ])
        )[0]
      : (
          await db
            .from("pilot_reports")
            .select("id")
            .eq("source_key", source_key)
            .maybeSingle()
        ).data;
    if (found) return fail("This tagged post is already in the queue.", 409);
  }
  const description = String(form?.get("description") ?? "").trim();
  const receipt = String(form?.get("receipt") ?? "");
  const lat = String(form?.get("latitude") ?? "").trim(),
    lng = String(form?.get("longitude") ?? "").trim();
  const latitude = Number(lat),
    longitude = Number(lng);
  if (
    !uuid.test(receipt) ||
    (source === "Web" && spam(description)) ||
    description.length < 8 ||
    description.length > 1000
  )
    return fail("Check description and receipt.", 400);
  const region = serviceRegion(latitude, longitude);
  if (!lat || !lng || !region)
    return fail("Choose a location inside " + area + ".", 400);
  const file = form?.get("media");
  if (!(file instanceof File) || !file.size || file.size > maxBytes)
    return fail("Add a photo or video up to 20 MB.", 400);
  const ward = wardAt(latitude, longitude);
  const reportArea = ward ? region.label + " · Ward " + ward : region.label;
  const receipt_hash = digest(receipt);
  if (local) {
    const media = await prepare(file).catch(() => null);
    if (!media) return fail("Choose a readable JPEG, PNG, WebP or MP4.", 422);
    const id = await saveLocal(
      {
        hash: receipt_hash,
        source,
        source_key,
        area: reportArea,
        category,
        description,
        latitude,
        longitude,
      },
      media,
    );
    return reply({ success: true, id }, 201);
  }
  const lookup = () =>
    db
      .from("pilot_reports")
      .select("id")
      .eq("receipt_hash", receipt_hash)
      .maybeSingle();
  const existing = await lookup();
  if (existing.error) return fail();
  if (existing.data) return reply({ success: true, id: existing.data.id });
  const media = await prepare(file).catch(() => null);
  if (!media) return fail("Choose a readable JPEG, PNG, WebP or MP4.", 422);
  const path = randomUUID() + "." + media.ext;
  const upload = await evidence.upload(path, media.bytes, {
    contentType: media.type,
    upsert: false,
  });
  if (upload.error) return fail("Upload failed. Retry with the same file.");
  const result = await db
    .from("pilot_reports")
    .insert({
      receipt_hash,
      source,
      source_key,
      area: reportArea,
      category,
      latitude,
      longitude,
      description,
      media: path,
    })
    .select("id")
    .single();
  if (!result.error) return reply({ success: true, id: result.data.id }, 201);
  // A transport failure may have occurred after commit. Never remove a referenced object.
  const check = await db
    .from("pilot_reports")
    .select("id,media")
    .eq("receipt_hash", receipt_hash)
    .maybeSingle();
  if (!check.error && check.data?.media !== path && result.error.code)
    await evidence.remove([path]);
  return check.data ? reply({ success: true, id: check.data.id }) : fail();
}
