import { createHash } from "node:crypto";
import { isIP } from "node:net";

// Process-local limits. Avoid retaining raw IPs, receipts or message bodies.
const windows = new Map<string, { end: number; count: number }>();
function hash(s: string) {
  return createHash("sha256").update(s).digest("hex");
}
function address(req: Request) {
  const value =
    process.env.RENDER === "true"
      ? req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim()
      : null;
  return value && isIP(value) ? hash(value) : "shared";
}
function take(key: string, limit: number, period: number) {
  const now = Date.now();
  let slot = windows.get(key);
  if (!slot || slot.end <= now) {
    if (windows.size >= 8192) {
      for (const [k, v] of windows) if (v.end <= now) windows.delete(k);
      if (!slot && windows.size >= 8192) return false;
    }
    slot = { count: 0, end: now + period };
    windows.set(key, slot);
  }
  if (slot.count >= limit) return false;
  slot.count++;
  return true;
}
export function withinBudget(req: Request, kind: string, limit: number) {
  return take(kind + ":" + address(req), limit, 60000);
}
function reject(message: string, status: number) {
  return Response.json(
    { success: false, message },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
        ...(status === 429 ? { "Retry-After": "60" } : {}),
      },
    },
  );
}
export function guard(
  req: Request,
  kind: string,
  max: number,
  limit: number,
  form = false,
) {
  const origin = req.headers.get("origin");
  if (req.headers.get("sec-fetch-site") === "cross-site")
    return reject("Use CivicSafe directly.", 403);
  if (origin) {
    try {
      const allowed = process.env.SITE_URL || process.env.RENDER_EXTERNAL_URL;
      const expected =
        allowed && process.env.CIVIC_LOCAL !== "yes"
          ? new URL(allowed).origin
          : new URL(req.url).origin;
      const parsed = new URL(origin);
      if (
        parsed.origin !== expected &&
        !(
          process.env.RENDER !== "true" &&
          parsed.host === req.headers.get("host") &&
          parsed.protocol === new URL(req.url).protocol
        )
      )
        return reject("Use CivicSafe directly.", 403);
    } catch {
      return reject("Invalid request origin.", 403);
    }
  }
  if (!withinBudget(req, kind, limit))
    return reject("Too many requests. Retry in one minute.", 429);
  const length = Number(req.headers.get("content-length"));
  if (
    !Number.isSafeInteger(length) ||
    length <= 0 ||
    length > max ||
    req.headers.has("content-encoding")
  )
    return reject("Invalid or oversized request.", 413);
  const type = req.headers
    .get("content-type")
    ?.split(";")[0]
    .trim()
    .toLowerCase();
  if (type !== (form ? "multipart/form-data" : "application/json"))
    return reject("Unsupported request format.", 415);
  return null;
}
export function spam(text: string) {
  return (
    /(.)\1{19,}/u.test(text) ||
    (text.match(/https?:\/\//gi)?.length ?? 0) > 3 ||
    !/[\p{L}\p{N}]/u.test(text)
  );
}

const recent = new Map<
  string,
  { end: number; owner: string; saved: boolean }
>();
export async function once(
  fingerprint: string,
  work: () => Promise<Response>,
  receipt = "",
) {
  const key = hash(fingerprint),
    now = Date.now();
  for (const [k, v] of recent) if (v.end <= now) recent.delete(k);
  const match = recent.get(key);
  if (receipt && match?.saved && match.owner === hash(receipt)) return work();
  if (match)
    return reject(
      "Already submitted recently. Check the existing submission.",
      409,
    );
  if (recent.size >= 4096) return reject("Please try again shortly.", 429);
  const record = { end: now + 600000, owner: hash(receipt), saved: false };
  recent.set(key, record);
  let saved = false;
  try {
    const response = await work();
    saved = response.ok;
    record.saved = saved;
    return response;
  } finally {
    if (!saved) recent.delete(key);
  }
}
let uploads = 0;
export async function uploadSlot(work: () => Promise<Response>) {
  if (uploads >= 2)
    return reject("Uploads are busy. Please retry shortly.", 429);
  uploads++;
  try {
    return await work();
  } finally {
    uploads--;
  }
}
