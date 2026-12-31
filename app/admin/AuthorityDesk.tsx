import { useMemo } from "react";
import type { Queue } from "./ReviewDesk";
import AuthorityPerformance from "../components/AuthorityPerformance";

export default function AuthorityDesk({ q, now }: { q: Queue; now: number }) {
  const rows = useMemo(() => {
    const history = new Map<string, { action: string; created_at: string }[]>();
    const departments = new Map(q.offices.map((o) => [o.id, o.department]));
    const first = new Map<string, Queue["journal"][number]>();
    const due = new Map(
      q.schedule
        .filter((t) => Date.parse(t.due_at) <= now)
        .map((t) => [t.incident_id, t.next_step]),
    );
    for (const e of [...q.events, ...q.journal]) {
      if (!e.incident_id) continue;
      if (e.action === "Handoff" && "office_id" in e)
        first.set(e.incident_id, e);
      const list = history.get(e.incident_id) ?? [];
      list.push({
        action: e.action === "Handoff" ? "Forwarded" : e.action,
        created_at: e.created_at,
      });
      history.set(e.incident_id, list);
    }
    return q.incidents.map((i) => {
      const recorded = first.get(i.id);
      return {
        ...i,
        photo: false,
        history: history.get(i.id) ?? [],
        authority: recorded?.office || i.authority,
        department: departments.get(recorded?.office_id ?? ""),
        overdueTask: due.get(i.id),
      };
    });
  }, [q, now]);
  return <AuthorityPerformance rows={rows} clock={now} staff />;
}
