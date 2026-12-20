import { createHmac, timingSafeEqual } from "node:crypto";
import { local, rows } from "@/lib/local";
import { digest, fail, reply, reviewer } from "@/lib/pilotServer";
import { supabaseAdmin as db } from "@/lib/supabaseAdmin";

// Only the provider and object reference enter the private inbox. Do not store actors or captions.
async function enqueue(network: string, id: unknown) {
  if (typeof id !== "string" || !/^[a-zA-Z0-9_.:-]{1,180}$/.test(id)) return;
  const topic = "Tagged post · " + network,
    body =
      "Post reference " +
      id +
      ". Confirm media and location in the source account before importing.";
  const event_key = digest(network + "|" + id);
  if (local)
    await rows(
      "insert into pilot_messages(topic,body,event_key) values ($1,$2,$3) on conflict(event_key) do nothing",
      [topic, body, event_key],
    );
  else {
    const result = await db
      .from("pilot_messages")
      .insert({ topic, body, event_key });
    if (result.error && result.error.code !== "23505")
      throw Error("Social inbox unavailable");
  }
}
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  if (
    !process.env.META_VERIFY_TOKEN ||
    q.get("hub.mode") !== "subscribe" ||
    q.get("hub.verify_token") !== process.env.META_VERIFY_TOKEN
  )
    return fail("Verification denied.", 403);
  return new Response(q.get("hub.challenge"), {
    headers: { "Content-Type": "text/plain" },
  });
}
export async function POST(req: Request) {
  const network = new URL(req.url).searchParams.get("network");
  if (network === "x") {
    if (!(await reviewer(req))) return fail("Staff required.", 403);
    const id = process.env.X_ACCOUNT_ID,
      token = process.env.X_BEARER_TOKEN;
    if (!token || !id || !/^\d+$/.test(id))
      return fail("X account not configured.");
    const result = await fetch(
      "https://api.x.com/2/users/" + id + "/mentions?max_results=100",
      {
        headers: { Authorization: "Bearer " + token },
        cache: "no-store",
        signal: AbortSignal.timeout(12000),
      },
    );
    if (!result.ok) return fail("Could not retrieve mentions.");
    const records = await result.json();
    for (const post of records.data ?? []) await enqueue("X", post.id);
    return reply({ success: true });
  }
  if (Number(req.headers.get("content-length")) > 512000)
    return fail("Too large.", 413);
  const raw = await req.text();
  if (raw.length > 512000) return fail("Too large.", 413);
  if (network === "telegram") {
    const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
    if (
      !secret ||
      req.headers.get("x-telegram-bot-api-secret-token") !== secret
    )
      return fail("Invalid notification.", 403);
    const obj = JSON.parse(raw),
      message = obj.message ?? obj.channel_post;
    if (message && (message.photo || message.video || message.location))
      await enqueue("Telegram", String(obj.update_id));
  } else {
    const key = process.env.META_APP_SECRET;
    if (!key) return fail("Not connected.", 403);
    const sig = Buffer.from(req.headers.get("x-hub-signature-256") ?? "");
    const expected = Buffer.from(
      "sha256=" + createHmac("sha256", key).update(raw).digest("hex"),
    );
    if (sig.length !== expected.length || !timingSafeEqual(sig, expected))
      return fail("Invalid notification.", 403);
    const obj = JSON.parse(raw);
    for (const entry of obj.entry ?? [])
      for (const change of entry.changes ?? []) {
        if (!["mentions", "mention"].includes(change.field)) continue;
        const v = change.value;
        await enqueue(
          obj.object === "instagram" ? "Instagram" : "Facebook",
          v?.media_id ?? v?.post_id ?? v?.comment_id,
        );
      }
  }
  return reply({ success: true });
}
