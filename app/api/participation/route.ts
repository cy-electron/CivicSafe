import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { local, rows } from "@/lib/local";
import { digest, reply, fail } from "@/lib/pilotServer";
import { guard, withinBudget, spam } from "@/lib/requestBudget";
import { supabaseAdmin as db } from "@/lib/supabaseAdmin";
import { uuid } from "@/lib/pilot";

const cookie = "cs_participant";
async function respond(
  req: NextRequest,
  command: string,
  target: string | null,
  details: Record<string, string>,
) {
  const existing = req.cookies.get(cookie)?.value;
  const token = existing && /^[a-f0-9]{64}$/.test(existing) ? existing : null;
  if (!token && command !== "Read")
    return fail("Allow first-party cookies and refresh to participate.", 409);
  const key = token ?? randomBytes(32).toString("hex");
  const person = digest("community:" + key);
  try {
    let result;
    if (local)
      result = (
        await rows("select pilot_participate($1,$2,$3,$4::jsonb) as data", [
          person,
          command,
          target,
          JSON.stringify(details),
        ])
      )[0].data;
    else {
      const { data, error } = await db.rpc("pilot_participate", {
        person,
        command,
        target,
        details,
      });
      if (error) throw error;
      result = data;
    }
    const response = reply({
      ...result,
      open: process.env.PILOT_INTAKE === "open",
    });
    if (!token || command !== "Read")
      response.headers.append(
        "Set-Cookie",
        cookie +
          "=" +
          (command === "Forget" ? "" : key) +
          "; Path=/api/participation; HttpOnly; SameSite=Strict; Max-Age=" +
          (command === "Forget" ? 0 : 7776000) +
          (local || process.env.NODE_ENV === "development" ? "" : "; Secure"),
      );
    return response;
  } catch {
    return command === "Read"
      ? fail()
      : fail(
          "That change could not be saved. Refresh to check the latest plans and case status.",
          409,
        );
  }
}
export async function GET(req: NextRequest) {
  if (!withinBudget(req, "participationRead", 90))
    return fail("Try again shortly.", 429);
  return respond(req, "Read", null, {});
}
export async function POST(req: NextRequest) {
  const denied = guard(req, "participation", 2048, 20);
  if (denied) return denied;
  const f = await req.json().catch(() => null);
  if (
    !f ||
    f.website ||
    !["Support", "Withdraw", "Register", "Plan", "Cancel", "Forget"].includes(
      f.command,
    )
  )
    return fail("Invalid action.", 400);
  if (
    process.env.PILOT_INTAKE !== "open" &&
    ["Support", "Plan", "Register"].includes(f.command)
  )
    return fail("Community submissions are paused.", 403);
  const profile = ["Register", "Forget"].includes(f.command);
  if (!profile && (typeof f.target !== "string" || !uuid.test(f.target)))
    return fail("Invalid case.", 400);
  const details: Record<string, string> = {};
  if (f.command === "Register") {
    if (
      typeof f.alias !== "string" ||
      f.alias.trim().length < 2 ||
      f.alias.length > 50 ||
      spam(f.alias) ||
      !/^["’'\p{L}\p{M}\p{N} .-]+$/u.test(f.alias) ||
      !["Group", "Individual"].includes(f.kind) ||
      f.agree !== true
    )
      return fail(
        "Use a short group name or alias and confirm the privacy notice.",
        400,
      );
    details.alias = f.alias.trim();
    details.kind = f.kind;
  }
  if (f.command === "Plan") {
    if (
      f.agree !== true ||
      typeof f.day !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(f.day)
    )
      return fail("Select a day and confirm the cleanup guidelines.", 400);
    details.day = f.day;
  }
  if (f.command === "Cancel") {
    if (typeof f.plan !== "string" || !uuid.test(f.plan))
      return fail("Choose your active plan.", 400);
    details.plan = f.plan;
  }
  return respond(req, f.command, profile ? null : f.target, details);
}
