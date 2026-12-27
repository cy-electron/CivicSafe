import { local } from "@/lib/local";
import { fail, reply } from "@/lib/pilotServer";
import { withinBudget } from "@/lib/requestBudget";
import { supabaseAdmin as db } from "@/lib/supabaseAdmin";
import { caseWard, type PublicCase } from "@/lib/community";
import { GET as register } from "../report/stats/route";

async function grant(token: string) {
  if (local)
    return token === process.env.CIVIC_OFFICER_KEY &&
      token !== process.env.CIVIC_KEY
      ? process.env.CIVIC_TEST_WARDS || "*"
      : null;
  const {
    data: { user },
    error,
  } = await db.auth.getUser(token);
  if (error || !user?.email_confirmed_at) return null;
  const assignments: Record<string, unknown> = JSON.parse(
    process.env.CIVIC_OFFICERS || "{}",
  );
  const assigned = assignments?.[user.id];
  if (typeof assigned !== "string" || !assigned.trim()) return null;
  const staff = await db
    .from("pilot_staff")
    .select("id")
    .eq("id", user.id)
    .maybeSingle();
  return staff.error || staff.data ? null : assigned;
}
export async function GET(req: Request) {
  if (!withinBudget(req, "municipal", 90))
    return fail("Retry in a minute.", 429);
  const token = req.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1];
  if (!token) return fail("Officer access required.", 403);
  try {
    const scope = await grant(token);
    if (!scope) return fail("Officer access required.", 403);
    const response = await register();
    if (!response.ok) return fail();
    const { incidents }: { incidents: PublicCase[] } = await response.json();
    const wards = scope.split(",").map((w) => w.trim().toUpperCase());
    if (!wards.every((w) => /^[A-Z](\/[A-Z])?$/.test(w)) && scope !== "*")
      return fail("Invalid ward assignment.", 403);
    return reply({
      scope:
        scope === "*"
          ? "Greater Mumbai"
          : wards.map((w) => "Ward " + w).join(", "),
      incidents: incidents.filter(
        (c) => scope === "*" || wards.some((w) => caseWard(c) === "Ward " + w),
      ),
    });
  } catch {
    return fail();
  }
}
