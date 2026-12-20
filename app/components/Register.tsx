"use client";
import WardMap from "./WardMap";
import { useEffect, useState } from "react";
import Link from "next/link";
import TrendChart from "./TrendChart";
import dynamic from "next/dynamic";
import { CasePin, shortId } from "@/lib/community";
const CaseMap = dynamic(() => import("./CaseMap"), { ssr: false });
type Incident = CasePin & {
  id: string;
  category: string;
  area: string;
  created_at: string;
  updated_at: string;
  authority: string | null;
  status: string;
  history: { action: string; created_at: string }[];
};
type Data = {
  median: number | null;
  sample: number;
  incidents: Incident[];
  trends: React.ComponentProps<typeof TrendChart>["data"];
};
export function useRegister() {
  const [data, setData] = useState<Data | null>(null),
    [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const r = await fetch("/api/report/stats", { cache: "no-store" });
        if (!r.ok) throw Error();
        const json = await r.json();
        if (active) {
          setData(json);
          setFailed(false);
        }
      } catch {
        if (active) setFailed(true);
      }
    }
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.removeEventListener("focus", refresh);
    };
  }, []);
  return { data, failed };
}
export function date(value: string) {
  return new Date(value).toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
export default function Register() {
  const { data, failed } = useRegister();
  const [search, setSearch] = useState(""),
    [status, setStatus] = useState(""),
    [limit, setLimit] = useState(15);
  const [group, choose] = useState(""),
    [scope, view] = useState("All");
  if (!data)
    return (
      <article role="status">
        {failed
          ? "Unable to load incidents. Refresh to retry."
          : "Loading incidents…"}
      </article>
    );
  const all = data.incidents.filter(
    (i) => scope === "All" || (scope === "Demo") === i.sample,
  );
  const filtered = all.filter(
    (i) =>
      (!status || i.status === status) &&
      (!group || i.category === group) &&
      (!/^Ward [A-Z](\/[A-Z])?$/.test(search) || i.area.endsWith(search)) &&
      [i.id, shortId(i.id), i.area, i.category, i.authority]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  const breakdown = Array.from(new Set(filtered.map((i) => i.area)))
    .map((area) => {
      const list = filtered.filter((i) => i.area === area);
      const closed = list.filter(
        (i) => i.status === "Confirmed resolved",
      ).length;
      return { area, total: list.length, closed };
    })
    .sort((a, b) => b.total - a.total);
  const closed = all.filter((i) => i.status === "Confirmed resolved").length;
  return (
    <>
      {failed && (
        <p role="alert">Refresh failed. Showing the last loaded results.</p>
      )}
      <div className="metrics">
        {[
          ["Verified incidents", all.length],
          ["Awaiting handoff", all.filter((i) => !i.authority).length],
          ["Confirmed resolved", closed],
          [
            "Resolution rate",
            all.length ? Math.round((100 * closed) / all.length) + "%" : "—",
          ],
        ].map(([name, count]) => (
          <article key={name}>
            <p>{name}</p>
            <h2>{count}</h2>
          </article>
        ))}
      </div>
      <article>
        <h2>Find a case</h2>
        {data.incidents.some((i) => i.sample) && (
          <p className="sampleNote">
            Local examples are labelled Demo. Their pins are fictional. Choose
            “Submitted only” to exclude them.
          </p>
        )}
        <div className="filters">
          <label>
            Area or case
            <input
              type="search"
              placeholder="Search by ward or ID"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <label>
            Category
            <select value={group} onChange={(e) => choose(e.target.value)}>
              <option value="">All categories</option>
              {Array.from(new Set(data.incidents.map((i) => i.category))).map(
                (s) => (
                  <option key={s}>{s}</option>
                ),
              )}
            </select>
          </label>
          <label>
            Status
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">All statuses</option>
              {Array.from(new Set(data.incidents.map((i) => i.status))).map(
                (s) => (
                  <option key={s}>{s}</option>
                ),
              )}
            </select>
          </label>
          <label>
            Source
            <select value={scope} onChange={(e) => view(e.target.value)}>
              <option>All</option>
              <option>Submitted only</option>
              <option>Demo</option>
            </select>
          </label>
        </div>
        <p>
          {filtered.length} matching cases · Select a pin for details and
          cleanup options.
        </p>
        <CaseMap cases={filtered} />
        <div className="legend">
          <span>● Open</span>
          <span>● In progress</span>
          <span>● Confirmed resolved</span>
        </div>
        <h3>Cases by area</h3>
        <div className="areaRows">
          {breakdown.map((b) => (
            <div key={b.area}>
              <a href="#results" onClick={() => setSearch(b.area)}>
                {b.area}
              </a>
              <progress value={b.total} max={breakdown[0].total} />
              <strong>
                {b.total} total · {b.total - b.closed} open
              </strong>
            </div>
          ))}
        </div>
        <p>
          {Array.from(new Set(filtered.map((i) => i.category)))
            .map(
              (cat) =>
                cat + " · " + filtered.filter((i) => i.category === cat).length,
            )
            .join("   /   ")}
        </p>
        <button
          onClick={() => {
            setSearch("");
            choose("");
            setStatus("");
            view("All");
          }}
        >
          Reset filters
        </button>
        <h2 id="results">Matching cases</h2>{" "}
        {!filtered.length && (
          <div className="empty">
            <h3>
              {all.length
                ? "No matching incidents"
                : "No verified incidents yet"}
            </h3>
            <p>
              {all.length
                ? "Try another ward or status."
                : "New reports appear here after a reviewer approves them."}
            </p>
            <Link href="/report">Report an issue →</Link>
          </div>
        )}
        {filtered.slice(0, limit).map((i) => (
          <div className="caseRow" key={i.id}>
            <Link href={"/cases/" + i.id}>
              {i.sample ? "Demo · " : ""}
              {shortId(i.id)} · Open case →
            </Link>
            <details>
              <summary>
                {i.area} · {i.category} <strong>{i.status}</strong>
              </summary>
              <p>Incident ID · {i.id}</p>
              <p>
                Verified {date(i.created_at)} · Updated {date(i.updated_at)}
              </p>
              <p>Authority · {i.authority || "Awaiting handoff"}</p>
              {i.history.map((event, index) => (
                <p key={index}>
                  {date(event.created_at)} · {event.action}
                </p>
              ))}
            </details>
          </div>
        ))}
        {filtered.length > limit && (
          <button onClick={() => setLimit(limit + 15)}>Show more</button>
        )}
      </article>
      <article>
        <h2>Response times</h2>
        <p>
          {data.median === null
            ? "No recorded responses yet."
            : data.median.toFixed(1) +
              " hours to first response (median, " +
              data.sample +
              " incidents)."}
        </p>
        <p>
          Measured between logged handoff and first reply. “No response” means
          seven days have passed without a recorded reply.
        </p>
      </article>
      <WardMap
        areas={filtered.map((i) => i.area)}
        select={(v) => {
          setSearch(v);
          setStatus("");
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
      />
      {data.trends.length > 0 && <TrendChart data={data.trends} />}
      <p>
        Top totals use the chosen source. Trends and response times include all
        sources. Multiple reports of the same issue count once. Resolution rate
        is the share currently confirmed resolved.
      </p>
    </>
  );
}
