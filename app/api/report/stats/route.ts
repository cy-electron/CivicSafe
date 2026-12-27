import { readPages, handoff } from "@/lib/registerData";
import { local, rows } from "@/lib/local";
import { supabaseAdmin as db } from "@/lib/supabaseAdmin";
import { reply, fail } from "@/lib/pilotServer";
import { weekOf } from "@/lib/calendar";
let snapshot: { expires: number; body: Promise<Response> } | undefined;
export async function GET() {
  if (local) return load();
  if (!snapshot || snapshot.expires <= Date.now()) {
    const entry = { expires: Date.now() + 5000, body: load() };
    snapshot = entry;
    entry.body.then(
      (response) => {
        if (!response.ok && snapshot === entry) snapshot = undefined;
      },
      () => {
        if (snapshot === entry) snapshot = undefined;
      },
    );
  }
  return (await snapshot.body).clone();
}
async function load() {
  const data = local
    ? await rows<{
        id: string;
        created_at: string;
        updated_at: string;
        status: string;
        proof_id: string | null;
      }>(
        "select id,area,category,status,authority,latitude,longitude,radius_m,sample,proof_id,created_at::text,updated_at::text from pilot_incidents order by created_at desc",
      )
    : await readPages((from, to) =>
        db
          .from("pilot_incidents")
          .select(
            "id,area,category,status,authority,latitude,longitude,radius_m,sample,proof_id,created_at,updated_at",
            {
              count: "exact",
            },
          )
          .eq("sample", false)
          .order("created_at", { ascending: false })
          .order("id")
          .range(from, to),
      );
  if (!data) return fail();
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
    : await readPages<Event>((from, to) =>
        db
          .from("pilot_events")
          .select("incident_id,action,created_at", { count: "exact" })
          .in("action", actions)
          .order("id")
          .range(from, to),
      );
  if (!events) return fail();
  const byIncident = new Map<string, Event[]>();
  for (const event of events) {
    if (!byIncident.has(event.incident_id))
      byIncident.set(event.incident_id, []);
    byIncident.get(event.incident_id)!.push(event);
  }
  const proofRows = local
    ? await rows<{ id: string }>("select id from pilot_proofs where publish")
    : await readPages<{ id: string }>((from, to) =>
        db
          .from("pilot_proofs")
          .select("id", { count: "exact" })
          .eq("publish", true)
          .order("id")
          .range(from, to),
      );
  if (!proofRows) return fail();
  const published = new Set(proofRows.map((p) => p.id));
  const hours: number[] = [];
  const incidents = data.map((row) => {
    const history = byIncident.get(row.id) ?? [];
    const { sent, response, overdue } = handoff(history);
    if (sent && response)
      hours.push(
        (Date.parse(response.created_at) - Date.parse(sent.created_at)) /
          3600000,
      );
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
