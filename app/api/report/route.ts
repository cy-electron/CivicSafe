import { intake } from "@/lib/intake";
import { fail } from "@/lib/pilotServer";
import { maxBytes } from "@/lib/pilot";
import { withinBudget } from "@/lib/requestBudget";
export async function POST(req: Request) {
  if (process.env.PILOT_INTAKE !== "open")
    return fail("Pilot intake is not configured.");
  if (!withinBudget(req, "report", 15))
    return fail("Please retry in one minute.", 429);
  const length = Number(req.headers.get("content-length"));
  if (!length || length > maxBytes + 16384)
    return fail("Use a file up to 20 MB.", 413);
  return intake(req, await req.formData().catch(() => null));
}
