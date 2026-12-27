import { createHash } from "node:crypto";
import { intake } from "@/lib/intake";
import { fail } from "@/lib/pilotServer";
import { maxBytes } from "@/lib/pilot";
import { guard, uploadSlot, once } from "@/lib/requestBudget";
export async function POST(req: Request) {
  if (process.env.PILOT_INTAKE !== "open")
    return fail("Pilot intake is not configured.");
  const denied = guard(req, "report", maxBytes + 16384, 8, true);
  if (denied) return denied;
  return uploadSlot(async () => {
    const form = await req.formData().catch(() => null);
    if (
      !form ||
      form.get("website") ||
      (form.getAll("media").length !== 1 && form.has("media"))
    )
      return fail("Invalid submission.", 400);
    const file = form.get("media");
    if (
      file instanceof File &&
      (!form.get("source") || form.get("source") === "Web")
    ) {
      const fingerprint = createHash("sha256")
        .update(new Uint8Array(await file.arrayBuffer()))
        .digest("hex");
      return once(
        [
          "report",
          fingerprint,
          Number(form.get("latitude")).toFixed(4),
          Number(form.get("longitude")).toFixed(4),
        ].join("|"),
        () => intake(req, form),
        String(form.get("receipt") ?? ""),
      );
    }
    return intake(req, form);
  });
}
