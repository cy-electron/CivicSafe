import { local, rows } from "@/lib/local";
import { supabaseAdmin as db } from "@/lib/supabaseAdmin";
import { reply, fail } from "@/lib/pilotServer";
import { weekOf } from "@/lib/pilot";
export async function GET() {
  const { data, error, count } = local
    ? {
        data: await rows<{
          id: string;
          created_at: string;
          updated_at: string;
          status: string;
          proof_id: string | null;
        }>(
          "select id,area,category,status,authority,latitude,longitude,radius_m,sample,proof_id,created_at::text,updated_at::text from pilot_incidents order by created_at desc",
        ),
        error: null,
        count: null,
      }
    : await db
        .from("pilot_incidents")
        .select(
          "id,area,category,status,authority,latitude,longitude,radius_m,sample,proof_id,created_at,updated_at",
          {
            count: "exact",
          },
        )
        .eq("sample", false)
        .order("created_at", { ascending: false })
        .limit(1000);
  if (error || !data || (!local && count !== data.length)) return fail();
  type Event = { incident_id: string; action: string; created_at: string };
  const actions = [
    "Forwarded",
    "Acknowledged",
    "In progress",
    "Authority reports resolved",
    "Confirmed resolved",
    "Disputed",
  ];
  const events = local
    ? await rows<Event>(
        "select incident_id,action,created_at from pilot_events where action=any($1::text[]) order by id",
        [actions],
      )
    : (
        await db
          .from("pilot_events")
          .select("incident_id,action,created_at")
          .in("action", actions)
          .order("id")
      ).data;
  if (!events) return fail();
  const byIncident = new Map<string, Event[]>();
  for (const event of events) {
    if (!byIncident.has(event.incident_id))
      byIncident.set(event.incident_id, []);
    byIncident.get(event.incident_id)!.push(event);
  }
  const published = new Set(
    (local
      ? await rows<{ id: string }>("select id from pilot_proofs where publish")
      : ((await db.from("pilot_proofs").select("id").eq("publish", true))
          .data ?? [])
    ).map((p) => p.id),
  );
  const hours: number[] = [];
  const incidents = data.map((row) => {
    const history = byIncident.get(row.id) ?? [];
    const sent = history.find((e) => e.action === "Forwarded"),
      response = history.find((e) =>
        ["Acknowledged", "In progress", "Authority reports resolved"].includes(
          e.action,
        ),
      );
    if (sent && response)
      hours.push(
        (Date.parse(response.created_at) - Date.parse(sent.created_at)) /
          3600000,
      );
    const overdue =
      sent &&
      !response &&
      Date.now() - Date.parse(sent.created_at) >= 7 * 86400000;
    const { proof_id, ...safe } = row;
    return {
      ...safe,
      photo: Boolean(proof_id && published.has(proof_id)),
      history,
      status:
        overdue && row.status === "Forwarded" ? "No response" : row.status,
    };
  });
  hours.sort((a, b) => a - b);
  const mid = Math.floor(hours.length / 2);
  const median = hours.length
    ? (hours[mid] + hours[Math.floor((hours.length - 1) / 2)]) / 2
    : null;
  const weeks = new Map<
    string,
    { week: string; total: number; resolved: number }
  >();
  function bucket(date: string) {
    const week = weekOf(date);
    if (!weeks.has(week)) weeks.set(week, { week, total: 0, resolved: 0 });
    return weeks.get(week)!;
  }
  for (const row of data) {
    bucket(row.created_at).total++;
    if (row.status === "Confirmed resolved") bucket(row.updated_at).resolved++;
  }
  return reply({
    incidents,
    median,
    sample: hours.length,
    trends: [...weeks.values()].sort((a, b) => a.week.localeCompare(b.week)),
  });
}
