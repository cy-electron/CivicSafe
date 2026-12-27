export const categories = [
  "Garbage dumping",
  "Overflowing bin",
  "Construction debris",
  "Plastic waste",
];
export function metres(lat: number, lng: number, y: number, x: number) {
  const rad = Math.PI / 180;
  return (
    12742000 *
    Math.asin(
      Math.sqrt(
        Math.min(
          1,
          Math.sin(((lat - y) * rad) / 2) ** 2 +
            Math.cos(lat * rad) *
              Math.cos(y * rad) *
              Math.sin(((lng - x) * rad) / 2) ** 2,
        ),
      ),
    )
  );
}
export type CasePin = {
  id: string;
  area: string;
  category: string;
  latitude: number | null;
  longitude: number | null;
  sample: boolean;
  radius_m: number;
  status: string;
  photo: boolean;
};
export const shortId = (id: string) => "CS-" + id.slice(0, 8).toUpperCase();
export const mumbaiSamples: [string, number, number, number][] = [
  ["Fort", 18.934, 72.835, 0],
  ["Colaba", 18.915, 72.825, 1],
  ["Bandra", 19.06, 72.836, 3],
  ["Bandra", 19.064, 72.832, 1],
  ["Andheri", 19.1197, 72.8464, 2],
  ["Andheri", 19.113, 72.842, 0],
  ["Andheri", 19.125, 72.85, 0],
  ["Chembur", 19.06, 72.9, 3],
  ["Mulund", 19.172, 72.956, 2],
  ["Borivali", 19.23, 72.856, 0],
  ["Dahisar", 19.25, 72.86, 1],
  ["Dadar", 19.0178, 72.8478, 0],
  ["Fort", 18.93412, 72.83508, 0],
  ["Andheri", 19.11978, 72.84642, 2],
];
export const channels = [
  "Instagram",
  "Facebook",
  "X",
  "Threads",
  "WhatsApp",
  "Telegram",
  "YouTube",
  "LinkedIn",
  "Bluesky",
  "Mastodon",
  "Reddit",
  "Other",
];

export type PublicCase = CasePin & {
  created_at: string;
  updated_at: string;
  history: { action: string; created_at: string }[];
};
export function mumbaiMonth(stamp: string) {
  return new Date(Date.parse(stamp) + 330 * 60000).toISOString().slice(0, 7);
}
export function caseWard(item: PublicCase) {
  return item.area.match(/Ward [A-Z](?:\/[A-Z])?$/)?.[0] || "Unassigned";
}
export function previousMonth(month: string) {
  const d = new Date(month + "-01T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth() - 1);
  return d.toISOString().slice(0, 7);
}
export function repeats(rows: PublicCase[]) {
  // At Mumbai's latitude a 0.001 degree cell is over 100 m wide.
  const cells = new Map<string, { item: PublicCase; closed: number }[]>();
  const results = new Map<
    string,
    { previous: PublicCase; distance: number; days: number }
  >();
  const cell = (c: PublicCase, x: number, y: number) =>
    [c.sample, c.category, x, y].join("|");
  for (const item of rows) {
    if (
      item.latitude == null ||
      item.longitude == null ||
      item.status !== "Confirmed resolved"
    )
      continue;
    const closed = Math.max(
      ...item.history
        .filter((e) => e.action === "Confirmed resolved")
        .map((e) => Date.parse(e.created_at)),
    );
    if (!Number.isFinite(closed)) continue;
    const key = cell(
      item,
      Math.floor(item.latitude * 1000),
      Math.floor(item.longitude * 1000),
    );
    const list = cells.get(key) ?? [];
    list.push({ item, closed });
    cells.set(key, list);
  }
  for (const c of rows) {
    if (c.latitude == null || c.longitude == null) continue;
    const start = Date.parse(c.created_at);
    let latest = -Infinity;
    for (let x = -1; x <= 1; x++)
      for (let y = -1; y <= 1; y++) {
        const key = cell(
          c,
          Math.floor(c.latitude * 1000) + x,
          Math.floor(c.longitude * 1000) + y,
        );
        for (const { item, closed } of cells.get(key) ?? []) {
          if (
            item.id === c.id ||
            closed >= start ||
            closed <= latest ||
            start - closed > 90 * 86400000
          )
            continue;
          const distance = metres(
            c.latitude,
            c.longitude,
            item.latitude!,
            item.longitude!,
          );
          if (distance > 30) continue;
          latest = closed;
          results.set(c.id, {
            previous: item,
            distance: Math.round(distance),
            days: Math.floor((start - closed) / 86400000),
          });
        }
      }
  }
  return results;
}
export function monthlyReport(rows: PublicCase[], month: string, ward: string) {
  const repeat = repeats(rows);
  const scoped = rows.filter((c) => !ward || caseWard(c) === ward);
  const current = scoped.filter((c) => mumbaiMonth(c.created_at) === month);
  const prior = scoped.filter(
    (c) => mumbaiMonth(c.created_at) === previousMonth(month),
  );
  const names = [...new Set([...current, ...prior].map(caseWard))].sort();
  const metrics = (items: PublicCase[]) => {
    const solved = items.filter(
      (c) => c.status === "Confirmed resolved",
    ).length;
    return {
      total: items.length,
      solved,
      open: items.length - solved,
      late: items.filter((c) => c.status === "No response").length,
      repeat: items.filter((c) => repeat.has(c.id)).length,
      rate: items.length ? Math.round((100 * solved) / items.length) : null,
    };
  };
  const wards = names
    .map((name) => ({
      name,
      ...metrics(current.filter((c) => caseWard(c) === name)),
      prior: prior.filter((c) => caseWard(c) === name).length,
    }))
    .sort((a, b) => b.open - a.open || b.total - a.total);
  const cases = current
    .map((c) => ({ ...c, repeat: repeat.get(c.id) }))
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  return {
    month,
    ward,
    wards,
    cases,
    totals: metrics(current),
    sample: scoped.some((c) => c.sample),
    prior: prior.length,
  };
}
export type MonthlyReport = ReturnType<typeof monthlyReport>;
