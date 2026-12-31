"use client";
import { useEffect, useState, type ReactNode } from "react";
import {
  LayoutDashboard,
  UsersRound,
  Building2,
  BellRing,
  Inbox,
  Layers,
  Images,
  Mail,
  ChartColumn,
  ShieldCheck,
  ArrowUpRight,
  MapPin,
  Clock3,
  CheckCircle2,
  ChevronRight,
  Search,
  ArrowRight,
  History,
  SlidersHorizontal,
} from "lucide-react";
import type { Queue } from "./ReviewDesk";
import Forwarding, { RouteList } from "./Forwarding";
import AuthorityDesk from "./AuthorityDesk";
import ReviewerInsights from "./ReviewerInsights";
import "./operations.css";
import {
  Directory,
  Followups,
  Investigation,
  candidates,
  type Save,
} from "./Investigation";

type Case = Queue["incidents"][number];
type Report = Queue["reports"][number];
const closed = "Confirmed resolved";
const sections = [
  ["overview", "Overview", LayoutDashboard],
  ["inbox", "Report inbox", Inbox],
  ["cases", "Cases", Layers],
  ["proofs", "Verification", Images],
  ["messages", "Messages", Mail],
  ["analytics", "Analytics", ChartColumn],
  ["authorities", "Authorities", Building2],
  ["escalations", "Escalations", BellRing],
  ["volunteers", "Volunteers", UsersRound],
  ["activity", "Activity", History],
] as const;
const levels = ["Urgent", "High", "Normal"];
const day = 86400000;
const date = (v: string) =>
  new Date(v).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Kolkata",
  });
function ref(id: string) {
  return "CS-" + id.slice(0, 8).toUpperCase();
}
function band(v: string) {
  return v === closed
    ? "green"
    : v === "Urgent" || v === "Disputed"
      ? "red"
      : v === "High" || v === "Forwarded"
        ? "amber"
        : "blue";
}
const titleOf = (key: string) =>
  sections.find(([k]) => k === key)?.[1] || "Overview";
function readRoute() {
  return window.location.hash.slice(1).split("/");
}
export default function Workspace({
  queue: q,
  token,
  local,
  intake,
  actions,
  account,
  children,
  inbox,
  report,
  incident,
  messages,
  assign,
  save,
  act,
  busy,
  message,
}: {
  queue: Queue;
  token: string;
  local: boolean;
  intake: boolean;
  actions: ReactNode;
  account: ReactNode;
  children: ReactNode;
  inbox: ReactNode;
  report: (r: Report) => ReactNode;
  incident: (i: Case) => ReactNode;
  messages: ReactNode;
  save: Save;
  act: (id: string, command: string) => void;
  assign: (i: Case, owner: string | null, priority: string) => void;
  busy: boolean;
  message: string;
}) {
  const [[route, focus], setRoute] = useState(readRoute);
  const page = sections.some(([key]) => key === route) ? route : "overview";
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [expanded, expand] = useState(false);
  const [limit, more] = useState(12);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const change = () => {
      setRoute(readRoute());
      expand(false);
      setFilters({});
      more(12);
      window.scrollTo(0, 0);
    };
    const timer = window.setInterval(() => setNow(Date.now()), 60000);
    window.addEventListener("hashchange", change);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("hashchange", change);
    };
  }, []);
  const { incidents: cases, reports, proofs, staff, team } = q;
  const events = [
    ...q.events,
    ...q.journal.map((j) => ({
      ...j,
      note: [j.office, j.channel, j.reference, j.note]
        .filter(Boolean)
        .join(" · "),
    })),
  ].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  const overdue = new Set(
    q.schedule
      .filter((t) => Date.parse(t.due_at) <= now)
      .map((t) => t.incident_id),
  );
  const who = (id: string | null) =>
    id === staff
      ? "You"
      : !id
        ? "Unassigned"
        : team.find((t) => t.id === id)?.name || "Former reviewer";
  const active = cases.filter((i) => i.status !== closed);
  const resolved = cases.length - active.length;
  const urgent = active
    .filter(
      (i) =>
        i.priority === "Urgent" || overdue.has(i.id) || i.status === "Disputed",
    )
    .sort(
      (a, b) =>
        levels.indexOf(a.priority) - levels.indexOf(b.priority) ||
        a.updated_at.localeCompare(b.updated_at),
    );
  const pending = new Set(proofs.map((p) => p.incident_id));
  const counts: Record<string, number> = {
    inbox: reports.length,
    escalations: overdue.size,
    volunteers: q.plans.length,
    proofs: proofs.length,
    messages: q.messages.length,
  };
  const metrics = [
    [
      "Pending reports",
      reports.length,
      reports.filter((r) => now - Date.parse(r.created_at) >= day).length +
        " waiting 24h+",
      Inbox,
      "inbox",
      "blue",
    ],
    [
      "Open cases",
      active.length,
      urgent.length + " need attention",
      Layers,
      "cases/open",
      "amber",
    ],
    [
      "Cleanup proofs",
      proofs.length,
      pending.size + " cases to check",
      Images,
      "proofs",
      "purple",
    ],
    [
      "Confirmed resolved",
      resolved,
      cases.length
        ? Math.round((resolved / cases.length) * 100) + "% of all cases"
        : "No cases yet",
      CheckCircle2,
      "cases/closed",
      "green",
    ],
  ] as const;
  const today = Math.floor((now + 19800000) / day);
  const weeks = Array.from({ length: 6 }, (_, n) => {
    const start = (today - 41 + n * 7) * day - 19800000;
    const within = (v: string) =>
      Date.parse(v) >= start && Date.parse(v) < start + 7 * day;
    return {
      label: date(new Date(start).toISOString()),
      created: cases.filter((i) => within(i.created_at)).length,
      solved: events.filter((e) => e.action === closed && within(e.created_at))
        .length,
    };
  });
  const max = Math.max(1, ...weeks.flatMap((w) => [w.created, w.solved]));
  const set = (key: string, value: string) => {
    setFilters({ ...filters, [key]: value });
    more(12);
  };
  function select(label: string, choices: string[]) {
    return (
      <select
        aria-label={label}
        value={filters[label] || ""}
        onChange={(e) => set(label, e.target.value)}
      >
        <option value="">{label}</option>
        {[...new Set(choices)].map((c) => (
          <option key={c}>{c}</option>
        ))}
      </select>
    );
  }
  const reviewing = page === "inbox";
  const list = reviewing ? reports : cases;
  const matches = (v: Report | Case) => {
    const search = (filters.query || "")
      .toLowerCase()
      .trim()
      .replace(/^cs[ -]?(?=[0-9a-f]{8}$)/, "cs-");
    const text = [
      v.id,
      ref(v.id),
      v.area,
      v.category,
      who(v.owner_id),
      ...("status" in v
        ? [
            v.authority,
            ...q.journal
              .filter((j) => j.incident_id === v.id)
              .flatMap((j) => [j.reference, j.office, j.note]),
            v.status,
            v.priority,
            ...v.pilot_reports.map((r) => r.description),
          ]
        : [v.source, v.description]),
    ]
      .join(" ")
      .toLowerCase();
    return (
      search.split(/\s+/).every((word) => text.includes(word)) &&
      (!filters.Area || v.area === filters.Area) &&
      (!filters.Category || v.category === filters.Category) &&
      (!filters.Owner || who(v.owner_id) === filters.Owner) &&
      (!filters.Age ||
        now - Date.parse(v.created_at) >=
          (filters.Age === "24 hours+" ? 1 : 7) * day)
    );
  };
  const visibleReports = reports.filter(
    (r) =>
      matches(r) &&
      (!filters.Duplicates || candidates(q, r, local).length > 0) &&
      (!filters.Source || r.source === filters.Source),
  );
  const visibleCases = cases
    .filter(
      (i) =>
        matches(i) &&
        (!filters.Status || i.status === filters.Status) &&
        (!filters.Priority || i.priority === filters.Priority) &&
        (page === "proofs"
          ? pending.has(i.id)
          : focus === "open"
            ? i.status !== closed
            : focus === "closed"
              ? i.status === closed
              : focus === "attention"
                ? urgent.includes(i)
                : !focus || i.id === focus),
    )
    .sort((a, b) =>
      filters.Sort === "Oldest first"
        ? a.created_at.localeCompare(b.created_at)
        : filters.Sort === "Priority first"
          ? levels.indexOf(a.priority) - levels.indexOf(b.priority)
          : 0,
    );
  const size = reviewing ? visibleReports.length : visibleCases.length;
  const reset = () => {
    setFilters({});
    more(12);
    window.location.hash = page;
  };
  const load = (n: number) =>
    n > limit ? (
      <button onClick={() => more(limit + 12)}>Show more ({n - limit})</button>
    ) : null;
  return (
    <div className="ops">
      <aside>
        <a className="opsLogo" href="#overview">
          <ShieldCheck size={29} />
          CivicSafe
        </a>
        <small>OPERATIONS</small>
        <nav aria-label="Reviewer queues">
          {sections.map(([key, label, Icon]) => (
            <a
              key={key}
              aria-current={key === page ? "page" : undefined}
              href={"#" + key}
            >
              <Icon size={18} />
              {label}
              {!!counts[key] && <b>{counts[key]}</b>}
            </a>
          ))}
        </nav>
        <a className="publicLink" href="/" target="_blank" rel="noreferrer">
          Public website <ArrowUpRight size={16} />
        </a>
      </aside>
      <div className="opsBody">
        <div className="opsHead">
          <span>
            <MapPin size={16} /> Mumbai <em> / </em> Review desk
          </span>
          <div>{actions}</div>
        </div>
        <div className="opsContent">
          <div className="opsTitle">
            <h1>{titleOf(page)}</h1>
            <span
              className={
                "tag " + (local ? "purple" : intake ? "green" : "amber")
              }
            >
              {local
                ? "Local development"
                : intake
                  ? "Intake open"
                  : "Intake paused"}
            </span>
          </div>
          {!intake && (
            <p className="support">
              Public reporting is paused. Set PILOT_INTAKE to open on the server
              and redeploy to accept reports.
            </p>
          )}
          {busy && <progress aria-label="Updating desk" />}
          <p role="status">{message}</p>
          {account}
          {children}
          {page === "overview" && (
            <>
              <div className="metrics">
                {metrics.map(([label, n, hint, Icon, to, color]) => (
                  <a key={label} href={"#" + to}>
                    <i className={color}>
                      <Icon size={19} />
                    </i>
                    <span>{label}</span>
                    <strong>{n}</strong>
                    <small>{hint}</small>
                  </a>
                ))}
              </div>
              <div className="opsGrid">
                <section>
                  <h2>Case activity</h2>
                  <p>Six weeks through today · Mumbai time</p>
                  <div className="legend">
                    <span>Created</span>
                    <span>Confirmed cleanups</span>
                  </div>
                  <div className="weekBars">
                    {weeks.map((w) => (
                      <div
                        key={w.label}
                        aria-label={
                          w.label +
                          " week, " +
                          w.created +
                          " created, " +
                          w.solved +
                          " confirmed cleanups"
                        }
                      >
                        <div>
                          {[w.created, w.solved].map((n, k) => (
                            <i
                              key={k}
                              style={{ height: (100 * n) / max + "%" }}
                            >
                              <b>{n}</b>
                            </i>
                          ))}
                        </div>
                        <small>{w.label}</small>
                      </div>
                    ))}
                  </div>
                </section>
                <section>
                  <h2>Resolution rate</h2>
                  <p>All published cases</p>
                  <div
                    className="opsRing"
                    style={{
                      background:
                        "conic-gradient(#0c977d " +
                        (cases.length ? (100 * resolved) / cases.length : 0) +
                        "%, #e4ecfa 0)",
                    }}
                  >
                    <b>
                      {cases.length
                        ? Math.round((100 * resolved) / cases.length) + "%"
                        : "—"}
                    </b>
                  </div>
                  <div className="ringLabel">
                    {resolved} resolved · {active.length} open
                  </div>
                </section>
                <section>
                  <h2>
                    Needs attention{" "}
                    <a href="#cases/attention">
                      View all <ArrowRight size={14} />
                    </a>
                  </h2>
                  <p>Urgent, disputed or due for follow-up</p>
                  {urgent.slice(0, 4).map((i) => (
                    <a className="opsRow" key={i.id} href={"#cases/" + i.id}>
                      <span>
                        <strong>{i.area}</strong>
                        <small>
                          {i.category} · {who(i.owner_id)}
                        </small>
                      </span>
                      <span className={"tag " + band(i.priority)}>
                        {overdue.has(i.id)
                          ? "Follow up"
                          : i.status === "Disputed"
                            ? "Disputed"
                            : i.priority}
                      </span>
                      <ChevronRight size={15} />
                    </a>
                  ))}
                  {!urgent.length && <p>No cases need attention.</p>}
                </section>
                <section>
                  <h2>
                    Recent activity <a href="#activity">All activity</a>
                  </h2>
                  {events.slice(0, 4).map((e, n) => (
                    <div className="opsRow" key={n}>
                      <Clock3 size={16} />
                      <span>
                        <strong>
                          {e.action}{" "}
                          {e.incident_id && (
                            <a href={"#cases/" + e.incident_id}>
                              {ref(e.incident_id)}
                            </a>
                          )}
                        </strong>
                        <small>
                          {who(e.actor)} · {date(e.created_at)}
                        </small>
                      </span>
                    </div>
                  ))}
                  {!events.length && <p>No decisions yet.</p>}
                </section>
              </div>
            </>
          )}
          {page === "volunteers" && (
            <section>
              <h2>Upcoming cleanups</h2>
              <p>
                Volunteer aliases are private and self-registered. A plan does
                not verify a cleanup or give permission to enter a site.
              </p>
              {!q.plans.length && <p>No upcoming plans.</p>}
              {q.plans.map((plan) => {
                const i = cases.find((c) => c.id === plan.incident_id);
                return i ? (
                  <div className="opsRow" key={plan.id}>
                    <span>
                      <strong>
                        {plan.day} · {plan.alias} ({plan.kind})
                      </strong>
                      <small>
                        {i.area} · {i.category} · Support {q.support[i.id] || 0}
                      </small>
                      <a href={"#cases/" + i.id}>{ref(i.id)}</a>
                    </span>
                    <button
                      onClick={() => {
                        const reason = prompt(
                          "Why should this plan be released? Enter 3 to 500 characters.",
                        );
                        if (reason)
                          save({
                            operation: "Release plan",
                            target: plan.id,
                            reason,
                          });
                      }}
                    >
                      Release plan
                    </button>
                  </div>
                ) : null;
              })}
            </section>
          )}
          {page === "authorities" && (
            <>
              <a className="apLaunch" href="#analytics/performance">
                View authority performance →
              </a>
              <nav className="apTabs" aria-label="Authority tools">
                <a
                  href="#authorities"
                  aria-current={!focus ? "page" : undefined}
                >
                  Directory
                </a>
                <a
                  href="#authorities/queue"
                  aria-current={focus ? "page" : undefined}
                >
                  Forwarding queue
                </a>
              </nav>
              {focus ? (
                <Forwarding
                  key={focus}
                  q={q}
                  focus={focus}
                  save={save}
                  local={local}
                  act={act}
                  token={token}
                  now={now}
                />
              ) : (
                <>
                  <RouteList q={q} save={save} />
                  <Directory q={q} save={save} />
                </>
              )}
            </>
          )}
          {page === "escalations" && <Followups q={q} now={now} />}
          {page === "messages" &&
            (q.messages.length ? (
              messages
            ) : (
              <section>No messages waiting.</section>
            ))}
          {page === "analytics" && (
            <>
              <nav className="apTabs" aria-label="Analytics views">
                <a
                  href="#analytics"
                  aria-current={focus !== "performance" ? "page" : undefined}
                >
                  Workload & city
                </a>
                <a
                  href="#analytics/performance"
                  aria-current={focus === "performance" ? "page" : undefined}
                >
                  Authority performance
                </a>
              </nav>
              {focus === "performance" ? (
                <AuthorityDesk q={q} now={now} />
              ) : (
                <ReviewerInsights reports={reports} proofs={proofs.length} />
              )}
            </>
          )}
          {page === "activity" && (
            <section>
              <h2>Reviewer history</h2>
              {events.slice(0, limit).map((e, n) => (
                <div className="opsRow" key={n}>
                  <span>
                    <strong>
                      {e.action} · {who(e.actor)}
                    </strong>
                    <small>
                      {new Date(e.created_at).toLocaleString("en-IN", {
                        timeZone: "Asia/Kolkata",
                      })}{" "}
                      IST · {e.note}
                    </small>
                  </span>
                  {e.incident_id && (
                    <a href={"#cases/" + e.incident_id}>{ref(e.incident_id)}</a>
                  )}
                </div>
              ))}
              {!events.length && "No actions recorded."}
              {load(events.length)}
            </section>
          )}
          {(reviewing || page === "cases" || page === "proofs") && (
            <>
              {reviewing && inbox}
              {page === "proofs" && (
                <p>
                  {proofs.length} cleanup submissions waiting. Verify the same
                  location and check for identifying details before publication.
                </p>
              )}
              {page === "cases" && (
                <p>
                  Record completed actions only. These updates do not contact
                  authorities.
                </p>
              )}
              {page === "cases" && focus && focus.length > 10 ? (
                <a href="#cases">← All cases</a>
              ) : (
                <>
                  <section className="filters">
                    <div>
                      <Search size={17} />
                      <input
                        aria-label="Search work"
                        type="search"
                        placeholder="Search case, complaint ID, area or reviewer"
                        value={filters.query || ""}
                        onChange={(e) => set("query", e.target.value)}
                      />
                    </div>
                    <button
                      className="filterToggle"
                      type="button"
                      aria-controls="staffFilters"
                      aria-expanded={expanded}
                      onClick={() => expand(!expanded)}
                    >
                      {expanded ? "Hide" : "Show"} filters (
                      {
                        Object.entries(filters).filter(
                          ([key, v]) => key !== "query" && v,
                        ).length
                      }
                      )
                    </button>
                    <div id="staffFilters" data-expanded={expanded}>
                      {select("Area", list.map((i) => i.area).sort())}
                      {select(
                        "Category",
                        list.map((i) => i.category),
                      )}
                      {select("Owner", [
                        "Unassigned",
                        ...team.map((t) => who(t.id)),
                      ])}
                      {reviewing &&
                        select("Duplicates", ["Possible case matches"])}
                      {reviewing ? (
                        select(
                          "Source",
                          reports.map((i) => i.source),
                        )
                      ) : (
                        <>
                          {select(
                            "Status",
                            cases.map((i) => i.status),
                          )}
                          {select("Priority", levels)}
                          {select("Sort", ["Priority first", "Oldest first"])}
                        </>
                      )}
                      {select("Age", ["24 hours+", "7 days+"])}
                      <button onClick={reset}>
                        <SlidersHorizontal size={15} />
                        Reset
                      </button>
                    </div>
                  </section>
                  <p>
                    {size} {reviewing ? "report" : "case"}
                    {size === 1 ? "" : "s"}
                    {focus && page === "cases"
                      ? " · " + (focus.length > 10 ? ref(focus) : focus)
                      : ""}
                  </p>
                </>
              )}
              {!size && (
                <section>
                  No matching {reviewing ? "reports" : "cases"}.{" "}
                  <button onClick={reset}>Clear filters</button>
                </section>
              )}
              {reviewing
                ? visibleReports.slice(0, limit).map(report)
                : visibleCases.slice(0, limit).map((i) => (
                    <details
                      className="caseItem"
                      key={page + i.id}
                      open={
                        page === "proofs" ||
                        (!!focus && focus === i.id) ||
                        size === 1
                      }
                    >
                      <summary>
                        <span>
                          <strong>{i.area}</strong>
                          <small>
                            {ref(i.id)} · {i.category}
                          </small>
                        </span>
                        <span className={"tag " + band(i.status)}>
                          {i.status}
                        </span>
                        <span className={"tag " + band(i.priority)}>
                          {i.priority}
                        </span>
                        <span>
                          {who(i.owner_id)}
                          <small>
                            {overdue.has(i.id)
                              ? "Follow up now"
                              : date(i.updated_at)}
                          </small>
                        </span>
                        <ChevronRight size={18} />
                      </summary>
                      <div className="caseInside">
                        {i.status !== closed && (
                          <form
                            key={i.revision}
                            className="assign"
                            onSubmit={(e) => {
                              e.preventDefault();
                              const f = new FormData(e.currentTarget);
                              assign(
                                i,
                                String(f.get("owner")) || null,
                                String(f.get("priority")),
                              );
                            }}
                          >
                            <label>
                              Assigned reviewer
                              <select
                                defaultValue={i.owner_id || ""}
                                name="owner"
                              >
                                <option value="">Unassigned</option>
                                {team.map((t) => (
                                  <option key={t.id} value={t.id}>
                                    {who(t.id)}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <label>
                              Case priority
                              <select name="priority" defaultValue={i.priority}>
                                {levels.map((l) => (
                                  <option key={l}>{l}</option>
                                ))}
                              </select>
                            </label>
                            <button>Save assignment</button>
                          </form>
                        )}
                        {page === "cases" && (
                          <Investigation
                            local={local}
                            q={q}
                            i={i}
                            now={now}
                            act={act}
                            save={save}
                          />
                        )}
                        {incident(i)}
                      </div>
                    </details>
                  ))}
              {load(size)}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
