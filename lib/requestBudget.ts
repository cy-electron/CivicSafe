// Per-instance burst protection. Enforce upstream quotas at the hosting edge too.
const windows = new Map<string, { end: number; count: number }>();
export function withinBudget(req: Request, kind: string, limit: number) {
  const now = Date.now();
  const address =
    process.env.RENDER === "true"
      ? req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim()
      : undefined;
  const key = kind + ":" + (address || "shared");
  if (windows.size >= 4096) {
    for (const [k, v] of windows) if (v.end <= now) windows.delete(k);
    if (windows.size >= 4096 && !windows.has(key)) return false;
  }
  let slot = windows.get(key);
  if (!slot || slot.end <= now) {
    slot = { end: now + 60000, count: 0 };
    windows.set(key, slot);
  }
  return ++slot.count <= limit;
}
