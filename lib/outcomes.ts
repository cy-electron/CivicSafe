export type Outcome = {
  area: string;
  category: string;
  status: string;
  created_at: string;
  updated_at: string;
  sample: boolean;
};
export const solved = (i: Outcome) => i.status === "Confirmed resolved";
export const wardName = (i: Outcome) =>
  i.area.match(/Ward [A-Z](?:\/[A-Z])?$/)?.[0] || i.area;
export function groups(rows: Outcome[], key: (i: Outcome) => string) {
  const map = new Map<
    string,
    { label: string; total: number; done: number; open: number }
  >();
  for (const i of rows) {
    const label = key(i),
      row = map.get(label) ?? { label, total: 0, done: 0, open: 0 };
    row.total++;
    if (solved(i)) row.done++;
    else row.open++;
    map.set(label, row);
  }
  return [...map.values()]
    .map((r) => ({ ...r, rate: r.done / r.total }))
    .sort((a, b) => b.total - a.total || a.label.localeCompare(b.label));
}
export function workload(rows: Outcome[], now: number) {
  const open = rows.filter((i) => !solved(i));
  return {
    open,
    late: open.filter((i) => i.status === "No response"),
    aging: open.filter((i) => now - Date.parse(i.created_at) >= 7 * 86400000),
    handoff: open.filter((i) => i.status === "Verified"),
  };
}
