import { withinBudget } from "@/lib/requestBudget";
import { local, rows } from "@/lib/local";
import { supabaseAdmin as db } from "@/lib/supabaseAdmin";
import { fail, reply } from "@/lib/pilotServer";
export async function POST(request: Request) {
  if (!withinBudget(request, "contact", 12))
    return fail("Please retry in one minute.", 429);
  if (process.env.PILOT_INTAKE !== "open") return fail("Messages are paused.");
  if (
    !Number(request.headers.get("content-length")) ||
    Number(request.headers.get("content-length")) > 10000
  )
    return fail("Message too long.", 413);
  const data = await request.json().catch(() => null);
  const body = String(data?.body ?? "").trim(),
    topic = String(data?.topic ?? "");
  if (
    !["Correction", "Feedback", "Privacy"].includes(topic) ||
    body.length < 10 ||
    body.length > 1500
  )
    return fail("Write 10–1500 characters.", 400);
  if (local)
    await rows("insert into pilot_messages(topic,body) values ($1,$2)", [
      topic,
      body,
    ]);
  else if ((await db.from("pilot_messages").insert({ body, topic })).error)
    return fail();
  return reply({ success: true }, 201);
}
