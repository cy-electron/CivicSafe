"use client";
import { useMemo, useState } from "react";
import { repeats, shortId, type PublicCase } from "@/lib/community";
import {
  measure,
  groupBy,
  totals,
  summaryCsv,
  dayMs,
  type Entry,
} from "@/lib/performance";
import "./performance.css";

type Row = PublicCase & {
  authority?: string | null;
  department?: string;
  overdueTask?: string;
};
const hours = (n: number | null) =>
  n === null ? "—" : n < 0.1 && n > 0 ? "<0.1 h" : n.toFixed(1) + " h";
const groups = {
  office: "Office",
  ward: "Ward",
  month: "Month",
  department: "Department",
};
const metrics = [
  ["Handed off", () => true],
  ["Verified cleanups", (r: Entry) => r.verified],
  ["Open cases", (r: Entry) => !r.verified],
  ["No reply · 7d+", (r: Entry) => r.waiting],
  ["Acknowledged", (r: Entry) => r.ack],
  ["First response", (r: Entry) => r.response !== null],
  ["Awaiting proof", (r: Entry) => r.claimed],
  ["Ever disputed", (r: Entry) => r.disputed],
  ["Repeat cases", (r: Entry) => r.repeat],
  ["Escalations", (r: Entry) => r.escalations > 0],
  ["Follow-ups due", (r: Entry) => !!r.due],
] as const;
function download(content: string, key: string) {
  const url = URL.createObjectURL(
    new Blob(["\ufeff", content], { type: "text/csv;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "civicsafe-" + key + "-summary.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export function AuthoritySummary({
  rows,
  officer,
}: {
  rows: Row[];
  officer?: boolean;
}) {
  const [open, toggle] = useState(false);
  return (
    <details
      className="apSummary"
      onToggle={(e) => toggle(e.currentTarget.open)}
    >
      <summary>Authority performance · response and cleanup rates</summary>
      {open && <AuthorityPerformance rows={rows} officer={officer} />}
    </details>
  );
}
export default function AuthorityPerformance({
  rows,
  staff = false,
  officer = false,
  clock,
}: {
  rows: Row[];
  staff?: boolean;
  officer?: boolean;
  clock?: number;
}) {
  const [expanded, expand] = useState(false);
  const [mounted] = useState(Date.now),
    now = clock ?? mounted;
  const [filters, set] = useState<Record<string, string>>({}),
    [group, change] = useState<keyof typeof groups>("office"),
    [metric, pick] = useState(0),
    [limit, more] = useState(8);
  const all = useMemo(
    () => measure(rows, now, new Set(repeats(rows).keys())),
    [rows, now],
  );
  const selected = all.filter(
    (r) =>
      (!filters.days || now - r.sent <= Number(filters.days) * dayMs) &&
      (["office", "ward", "category", "month", "department"] as const).every(
        (k) => !filters[k] || r[k] === filters[k],
      ),
  );
  const stats = totals(selected),
    bars = groupBy(selected, group);
  const values = [
    stats.sent,
    stats.verified,
    stats.pending,
    stats.waiting,
    stats.ack,
    hours(stats.average),
    stats.claimed,
    stats.disputed,
    stats.repeat,
    stats.escalations,
    stats.due,
  ];
  const cases = selected
    .filter(metrics[metric][1])
    .sort((a, b) => a.sent - b.sent);
  function update(next: Record<string, string>) {
    set(next);
    pick(0);
    more(8);
  }
  function dropdown(
    key: "office" | "category" | "ward" | "month" | "department",
    title: string,
  ) {
    const options = Array.from(new Set(all.map((r) => r[key]))).sort();
    if (key === "month") options.reverse();
    return (
      <label>
        {title}
        <select
          value={filters[key] || ""}
          onChange={(e) =>
            update({
              ...filters,
              [key]: e.target.value,
              ...(key === "month" ? { days: "" } : {}),
            })
          }
        >
          <option value="">All</option>
          {options.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
    );
  }
  return (
    <section className="apBoard" aria-label="Authority performance">
      <div className="apHeader">
        <div>
          <small>CIVICSAFE · INDEPENDENT TRACKING</small>
          <h2>Authority performance</h2>
        </div>
        {!!selected.length && (
          <button
            type="button"
            onClick={() => download(summaryCsv(selected, group, staff), group)}
          >
            Export summary CSV
          </button>
        )}
      </div>
      <p>
        Outcomes after a recorded handoff. A verified cleanup can come from
        residents, volunteers or an authority.
      </p>
      {rows.some((r) => r.sample) && (
        <p className="apNote">Includes fictional practice data.</p>
      )}
      {!all.length ? (
        <p className="apNote">
          No recorded handoffs in this selection.{" "}
          {staff
            ? "Verify the incident and record contact with an office to begin."
            : "Cases appear here once a reviewer records contact."}
        </p>
      ) : (
        <>
          <button
            className="apToggle"
            type="button"
            aria-expanded={expanded}
            onClick={() => expand(!expanded)}
          >
            {expanded ? "Hide filters" : "Filters"} (
            {Object.values(filters).filter(Boolean).length})
          </button>
          <div className={"apFilters" + (expanded ? " expanded" : "")}>
            <label>
              Handoff period
              <select
                value={filters.days || ""}
                onChange={(e) =>
                  update({ ...filters, days: e.target.value, month: "" })
                }
              >
                <option value="">All time</option>
                {[7, 30, 90, 365].map((d) => (
                  <option key={d} value={d}>
                    Last {d} days
                  </option>
                ))}
              </select>
            </label>
            {dropdown("month", "Month (IST)")}
            {dropdown("office", "Authority")}
            {dropdown("ward", "Incident ward")}
            {dropdown("category", "Waste category")}
            {staff && dropdown("department", "Department")}
            <button type="button" onClick={() => update({})}>
              Clear selection
            </button>
          </div>
          {!selected.length ? (
            <p role="status">
              No handoffs match these filters. Clear the selection to see all
              offices.
            </p>
          ) : (
            <>
              <div className="apStrip">
                <strong>{stats.rate}% verified</strong>
                <span>
                  {stats.verified} of {stats.sent} handed-off cases
                </span>
              </div>
              <div className="apTrack">
                <i style={{ width: stats.rate + "%" }} />
              </div>
              <p>Choose a measure to see the cases below.</p>
              <div className="apNumbers">
                {metrics.slice(0, staff ? 11 : 9).map(([label], i) => (
                  <button
                    type="button"
                    key={label}
                    aria-pressed={metric === i}
                    onClick={() => {
                      pick(i);
                      more(8);
                      requestAnimationFrame(() =>
                        document
                          .querySelector(".apBoard .apCases")
                          ?.scrollIntoView({ block: "start" }),
                      );
                    }}
                  >
                    <span>{label}</span>
                    <b>{values[i]}</b>
                    {i === 5 && <small>Mean · {stats.responded} replies</small>}
                    {i === 9 && <small>Contact events</small>}
                  </button>
                ))}
              </div>
              <details>
                <summary>How these figures are counted</summary>
                <p>
                  One case per first recorded handoff. The date filters apply to
                  handoffs. Outcomes reflect the latest recorded status. Offices
                  are grouped by recorded name.
                  {staff ? " Departments use today’s directory." : ""} Small
                  samples can give misleading percentages.
                </p>
                <p>
                  First response measures time to the first recorded
                  acknowledgement, work in progress or authority resolution
                  claim. Only explicit acknowledgements count under
                  Acknowledged. Open cases with no reply after seven days are
                  flagged. This is a CivicSafe follow-up threshold.
                </p>
                <p>
                  Awaiting proof means an office has claimed completion.
                  Verified requires confirmed closure. Ever disputed includes
                  later resolutions. A repeat is the same category within 30
                  metres and 90 days of an earlier verified cleanup in the
                  available data. Measures can overlap.
                </p>
              </details>
              <div className="apHeader">
                <h3>Compare outcomes</h3>
                <label>
                  Group by
                  <select
                    value={group}
                    onChange={(e) =>
                      change(e.target.value as keyof typeof groups)
                    }
                  >
                    {Object.entries(groups)
                      .filter(([k]) => staff || k !== "department")
                      .map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                  </select>
                </label>
              </div>
              <p>
                Green shows verified cleanups. Blue shows open cases. Select a
                row to filter.
              </p>
              <div className="apBars">
                {bars.map((g) => (
                  <button
                    type="button"
                    key={g.label}
                    onClick={() => update({ ...filters, [group]: g.label })}
                  >
                    <span className="apStrip">
                      <b>{g.label}</b>
                      <strong>
                        {g.verified}/{g.sent} · {g.rate}%
                      </strong>
                    </span>
                    <span className="apTrack">
                      <i style={{ width: g.rate + "%" }} />
                    </span>
                    <span>
                      {g.pending} open · {g.waiting} without reply for 7d+ ·{" "}
                      {hours(g.average)} mean reply ({g.responded})
                    </span>
                  </button>
                ))}
              </div>
              <div className="apCases" aria-live="polite">
                <h3>
                  {metrics[metric][0]} · {cases.length} cases
                </h3>
                {cases.slice(0, limit).map((r) => (
                  <a
                    key={r.id}
                    href={staff ? "#cases/" + r.id : "/cases/" + r.id}
                    target={officer ? "_blank" : undefined}
                    rel="noreferrer"
                  >
                    <b>
                      {shortId(r.id)} · {r.area} ↗
                    </b>
                    <span>
                      {r.office} · {r.category} · {r.status}
                    </span>
                    <span>
                      Sent{" "}
                      {new Date(r.sent).toLocaleDateString("en-IN", {
                        timeZone: "Asia/Kolkata",
                      })}{" "}
                      · First reply {hours(r.response)}
                      {r.due ? " · " + r.due + " due" : ""}
                      {r.escalations ? " · Escalations " + r.escalations : ""}
                    </span>
                  </a>
                ))}
                {cases.length === 0 && <p>No cases for this measure.</p>}
                {cases.length > limit && (
                  <button type="button" onClick={() => more(limit + 12)}>
                    Show more cases
                  </button>
                )}
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
