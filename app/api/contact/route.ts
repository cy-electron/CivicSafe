import { guard, once, spam } from "@/lib/requestBudget";
import { local, rows } from "@/lib/local";
import { supabaseAdmin as db } from "@/lib/supabaseAdmin";
import { fail, reply } from "@/lib/pilotServer";
export async function POST(request: Request) {
  const denied = guard(request, "contact", 10000, 5);
  if (denied) return denied;
  if (process.env.PILOT_INTAKE !== "open") return fail("Messages are paused.");
  const data = await request.json().catch(() => null);
  if (data?.website || typeof data?.body !== "string" || spam(data.body))
    return fail("Please provide a valid message.", 400);
  const body = String(data?.body ?? "").trim(),
    topic = String(data?.topic ?? "");
  if (
    !["Correction", "Feedback", "Privacy"].includes(topic) ||
    body.length < 10 ||
    body.length > 1500
  )
    return fail("Write 10–1500 characters.", 400);
  if (/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}/i.test(body))
    return fail(
      "Remove the private code and use the public CS- case ID instead.",
      400,
    );
  return once(
    "message|" + topic + "|" + body.toLowerCase().replace(/\s+/g, " "),
    async () => {
      if (local)
        await rows("insert into pilot_messages(topic,body) values ($1,$2)", [
          topic,
          body,
        ]);
      else if ((await db.from("pilot_messages").insert({ body, topic })).error)
        return fail();
      return reply({ success: true }, 201);
    },
  );
}
