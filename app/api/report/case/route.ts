import { withinBudget } from "@/lib/requestBudget";
import { local, rows } from "@/lib/local";
import { uuid } from "@/lib/pilot";
import { digest, fail, reply } from "@/lib/pilotServer";
import { supabaseAdmin as db } from "@/lib/supabaseAdmin";

export async function POST(req: Request) {
  if (!withinBudget(req, "report/case", 90))
    return fail("Please retry in one minute.", 429);
  const body = await req.json().catch(() => null);
  if (typeof body?.receipt !== "string" || !uuid.test(body.receipt))
    return fail("Enter your private receipt.", 400);
  if (local) {
    const [report] = await rows(
      "select r.id,r.incident_id as incident,r.area,r.category,r.created_at,coalesce(i.status,case when rejected then 'Declined' else 'Under review' end) status,i.authority from pilot_reports r left join pilot_incidents i on i.id=r.incident_id where receipt_hash=$1",
      [digest(body.receipt)],
    );
    if (!report) return fail("Receipt not found.", 404);
    const history = await rows(
      "select action,created_at from pilot_events where (report_id=$1 or incident_id=$2) and action not in ('Claim','Release','Link','Approve') order by id",
      [report.id, report.incident],
    );
    if (
      report.status === "Forwarded" &&
      Date.now() - Date.parse(String(history[0]?.created_at)) >= 7 * 86400000
    )
      report.status = "No response";
    return reply({ success: true, report: { ...report, history } });
  }
  const { data, error } = await db
    .from("pilot_reports")
    .select("id,area,category,created_at,rejected,incident_id")
    .eq("receipt_hash", digest(body.receipt))
    .maybeSingle();
  if (error) return fail();
  if (!data) return fail("Receipt not found.", 404);
  let status = data.rejected ? "Declined" : "Under review";
  let authority = null;
  let history: { action: string; created_at: string }[] = [];
  if (data.incident_id) {
    const incident = await db
      .from("pilot_incidents")
      .select("status,authority")
      .eq("id", data.incident_id)
      .single();
    if (incident.error) return fail();
    ({ status, authority } = incident.data);
    const result = await db
      .from("pilot_events")
      .select("action,created_at")
      .eq("incident_id", data.incident_id)
      .not("action", "in", "(Approve,Link,Proof rejected)")
      .order("id");
    if (result.error) return fail();
    history = result.data;
    if (
      status === "Forwarded" &&
      Date.now() - Date.parse(history[0]?.created_at) >= 7 * 86400000
    )
      status = "No response";
  }
  return reply({
    success: true,
    report: {
      id: data.id,
      created_at: data.created_at,
      incident: data.incident_id,
      category: data.category,
      area: data.area,
      status,
      authority,
      history,
    },
  });
}
