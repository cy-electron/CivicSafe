import type { PublicCase } from "./community";
type Row = PublicCase & {
  authority?: string | null;
  department?: string;
  overdueTask?: string;
};
export const dayMs = 86400000;
const reply = new Set([
  "Acknowledged",
  "In progress",
  "Authority reports resolved",
]);
export function measure(
  rows: Row[],
  now: number,
  repeats: ReadonlySet<string>,
) {
  return rows
    .flatMap((row) => {
      const history = row.history
        .map((e) => ({ action: e.action, time: Date.parse(e.created_at) }))
        .filter((e) => Number.isFinite(e.time) && e.time <= now)
        .sort((a, b) => a.time - b.time);
      const sent = history.find((e) => e.action === "Forwarded")?.time;
      if (sent === undefined) return [];
      const after = history.filter((e) => e.time >= sent);
      const first = after.find((e) => reply.has(e.action));
      const verified = row.status === "Confirmed resolved";
      const actions = after.map((e) => e.action);
      return [
        {
          id: row.id,
          office: row.authority?.trim() || "Office not recorded",
          department: row.department || "Unknown department",
          ward: row.area.match(/Ward [A-Z](?:\/[A-Z])?$/)?.[0] || "Unassigned",
          area: row.area,
          category: row.category,
          status: row.status,
          sent,
          month: new Date(sent + 19800000).toISOString().slice(0, 7),
          response: first ? (first.time - sent) / 3600000 : null,
          ack: actions.includes("Acknowledged"),
          verified,
          waiting:
            ["Forwarded", "No response"].includes(row.status) &&
            !first &&
            now - sent >= 7 * dayMs,
          claimed: row.status === "Authority reports resolved",
          disputed: actions.includes("Disputed") || row.status === "Disputed",
          escalations: actions.filter((a) => a === "Escalation").length,
          repeat: repeats.has(row.id),
          due: verified ? undefined : row.overdueTask,
        },
      ];
    })
    .sort((a, b) => b.sent - a.sent);
}
export type Entry = ReturnType<typeof measure>[number];
export function totals(rows: Entry[]) {
  const count = (f: (r: Entry) => boolean) => rows.filter(f).length;
  const hours = rows.flatMap((r) => (r.response === null ? [] : [r.response]));
  const verified = count((r) => r.verified);
  return {
    sent: rows.length,
    responded: hours.length,
    ack: count((r) => r.ack),
    pending: rows.length - verified,
    verified,
    rate: rows.length ? Math.round((100 * verified) / rows.length) : null,
    average: hours.length
      ? hours.reduce((a, b) => a + b, 0) / hours.length
      : null,
    waiting: count((r) => r.waiting),
    claimed: count((r) => r.claimed),
    disputed: count((r) => r.disputed),
    repeat: count((r) => r.repeat),
    escalations: rows.reduce((n, r) => n + r.escalations, 0),
    due: count((r) => !!r.due),
  };
}
export function groupBy(
  rows: Entry[],
  key: "office" | "ward" | "department" | "month",
) {
  const groups = new Map<string, Entry[]>();
  for (const item of rows) {
    const list = groups.get(item[key]) || [];
    list.push(item);
    groups.set(item[key], list);
  }
  return Array.from(groups, ([label, items]) => ({
    label,
    ...totals(items),
  })).sort((a, b) =>
    key === "month"
      ? b.label.localeCompare(a.label)
      : b.sent - a.sent || a.label.localeCompare(b.label),
  );
}
export function summaryCsv(
  rows: Entry[],
  key: Parameters<typeof groupBy>[1],
  staff: boolean,
) {
  const cells = (values: (string | number)[]) =>
    values
      .map((v) => {
        const clean = String(v).replace(/[\r\n\t]/g, " ");
        return (
          '"' +
          (/^\s*[=+@-]/.test(clean) ? "'" : "") +
          clean.replaceAll('"', '""') +
          '"'
        );
      })
      .join(",");
  return [
    cells([
      key,
      "Handed off",
      "Acknowledged",
      "Responses",
      "Mean hours to first response",
      "Open",
      "No response 7d+",
      "Awaiting proof",
      "Verified",
      "Verified %",
      "Ever disputed",
      "Repeat cases",
      ...(staff ? ["Escalations", "Follow-ups due"] : []),
    ]),
    ...groupBy(rows, key).map((g) =>
      cells([
        g.label,
        g.sent,
        g.ack,
        g.responded,
        g.average?.toFixed(2) ?? "",
        g.pending,
        g.waiting,
        g.claimed,
        g.verified,
        g.rate ?? "",
        g.disputed,
        g.repeat,
        ...(staff ? [g.escalations, g.due] : []),
      ]),
    ),
  ].join("\r\n");
}
