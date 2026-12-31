"use client";
import { T, useLanguage } from "@/app/components/Language";
import { Outcomes, Insights } from "./Outcomes";
import { AuthoritySummary } from "../components/AuthorityPerformance";
import Monthly from "./Monthly";

import { useEffect, useState } from "react";
import Link from "next/link";
import type TrendChart from "./TrendChart";
import dynamic from "next/dynamic";
import { CasePin, shortId, metres, repeats } from "@/lib/community";
const WardMap = dynamic(() => import("./WardMap"), { ssr: false });
const CaseMap = dynamic(() => import("./CaseMap"), { ssr: false });
export type Incident = CasePin & {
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
  const t = useLanguage();
  const { data, failed } = useRegister();
  const [search, setSearch] = useState(""),
    [status, setStatus] = useState(""),
    [limit, setLimit] = useState(15);
  const [group, choose] = useState(""),
    [scope, view] = useState("All");
  const [repeatOnly, flag] = useState(false);
  const [heat, toggleHeat] = useState(false);
  const [mode, show] = useState("List");
  useEffect(() => {
    const jump = () => {
      if (location.hash === "#analysis" || location.hash === "#monthly")
        show("Analysis");
    };
    jump();
    window.addEventListener("hashchange", jump);
    return () => window.removeEventListener("hashchange", jump);
  }, []);
  useEffect(() => {
    if (mode === "Analysis" && data) {
      const id = location.hash.slice(1);
      if (id === "analysis" || id === "monthly")
        document.getElementById(id)?.scrollIntoView();
    }
  }, [mode, data]);
  const [near, locate] = useState<[number, number] | null>(null);
  const [gps, gpsMessage] = useState("");
  const locating = gps === "Finding location…";
  function nearby() {
    if (near) {
      locate(null);
      return;
    }
    if (!navigator.geolocation) {
      gpsMessage("Location unavailable. Search by ward instead.");
      return;
    }
    gpsMessage("Finding location…");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        locate([coords.latitude, coords.longitude]);
        gpsMessage("");
        setLimit(15);
      },
      () => gpsMessage("Location unavailable. Search by ward instead."),
      { timeout: 10000 },
    );
  }
  function distance(i: Incident) {
    return near && i.latitude != null && i.longitude != null
      ? metres(...near, i.latitude, i.longitude)
      : Infinity;
  }
  if (!data)
    return (
      <article role="status">
        <T
          text={
            failed
              ? "Unable to load incidents. Refresh to retry."
              : "Loading incidents…"
          }
        />
      </article>
    );
  const all = data.incidents.filter(
    (i) => scope === "All" || (scope === "Demo") === i.sample,
  );
  const repeatIds = repeatOnly ? repeats(all) : null;
  const term = search.trim().replace(/^cs[ -]?(?=[a-f0-9]{8}$)/i, "CS-");
  const filtered = all.filter(
    (i) =>
      (!near || distance(i) <= 2000) &&
      (!status || i.status === status) &&
      (!group || i.category === group) &&
      (!/^Ward [A-Z](\/[A-Z])?$/i.test(term) ||
        i.area.toLowerCase().endsWith(term.toLowerCase())) &&
      term
        .toLowerCase()
        .split(/\s+/)
        .every((word) =>
          [i.id, shortId(i.id), i.area, i.category, i.status, i.authority]
            .join(" ")
            .toLowerCase()
            .includes(word),
        ),
  );
  filtered.sort((a, b) =>
    near
      ? distance(a) - distance(b)
      : Date.parse(b.updated_at) - Date.parse(a.updated_at),
  );
  return (
    <>
      {failed && (
        <p role="alert">
          <T text={"Refresh failed. Showing the last loaded results."} />
        </p>
      )}
      <article className="explorer">
        <div className="filters">
          <label>
            <T text={"Area or case"} />
            <input
              type="search"
              placeholder={t("Area, ward, category or CS- ID")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
        </div>
        <details className="advanced">
          <summary>
            Filters
            {status || group || scope !== "All"
              ? " · " +
                [status, group, scope === "All" ? "" : scope]
                  .filter(Boolean)
                  .join(" · ")
              : ""}
          </summary>
          <div className="filters">
            <label>
              <T text={"Category"} />
              <select value={group} onChange={(e) => choose(e.target.value)}>
                <option value="">
                  <T text={"All categories"} />
                </option>
                {Array.from(new Set(data.incidents.map((i) => i.category))).map(
                  (s) => (
                    <option key={s} value={s}>
                      <T text={s} />
                    </option>
                  ),
                )}
              </select>
            </label>
            <label>
              <T text={"Status"} />
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="">
                  <T text={"All statuses"} />
                </option>
                {Array.from(new Set(data.incidents.map((i) => i.status))).map(
                  (s) => (
                    <option key={s} value={s}>
                      <T text={s} />
                    </option>
                  ),
                )}
              </select>
            </label>
            {data.incidents.some((i) => i.sample) && (
              <label>
                <T text={"Source"} />
                <select value={scope} onChange={(e) => view(e.target.value)}>
                  <option value="All">
                    <T text={"All"} />
                  </option>
                  <option value="Submitted only">
                    <T text={"Submitted only"} />
                  </option>
                  <option value="Demo">
                    <T text={"Demo"} />
                  </option>
                </select>
              </label>
            )}
          </div>
        </details>
        <div className="tools">
          <button
            type="button"
            disabled={locating}
            aria-pressed={!!near}
            onClick={nearby}
          >
            <T text={near ? "Within 2 km ×" : "Near me"} />
          </button>
          <button
            disabled={locating}
            onClick={() => {
              setSearch("");
              choose("");
              setStatus("");
              view("All");
              flag(false);
              toggleHeat(false);
              locate(null);
              gpsMessage("");
              setLimit(15);
            }}
          >
            <T text={"Reset filters"} />
          </button>
          <small>
            <T text={"Distance is calculated on this device."} />
          </small>
        </div>
        {gps && (
          <p role="status">
            <T text={gps} />
          </p>
        )}
        {data.incidents.some((i) => i.sample) && (
          <small>
            Demo pins are fictional. Select Submitted only in Filters to hide
            them.
          </small>
        )}
        <div className="rowTitle" id="results">
          <p aria-live="polite">
            {mode === "Map" && repeatIds
              ? filtered.filter((c) => repeatIds.has(c.id)).length
              : mode === "Map" && heat
                ? filtered.filter((c) => c.status !== "Confirmed resolved")
                    .length
                : filtered.length}{" "}
            <T text={mode === "Map" ? "cases on map ·" : "matching cases ·"} />{" "}
            <T text={near ? "Nearest first" : "Recently updated"} />
          </p>
          <div className="modes">
            {["List", "Map", "Analysis"].map((v) => (
              <button key={v} aria-pressed={mode === v} onClick={() => show(v)}>
                <T text={v} />
              </button>
            ))}
          </div>
        </div>
        {mode === "Analysis" && (
          <div id="analysis">
            <a href="#monthly">Monthly ward scorecards & downloads ↓</a>{" "}
            <AuthoritySummary rows={filtered} />
            <Outcomes
              rows={filtered}
              select={(v) => {
                setSearch(v);
                show("List");
                document.getElementById("results")?.scrollIntoView();
              }}
            />
          </div>
        )}
        {mode === "Map" && (
          <>
            {" "}
            <div className="modes">
              <button
                aria-pressed={!heat && !repeatOnly}
                onClick={() => {
                  flag(false);
                  toggleHeat(false);
                }}
              >
                <T text={"Case pins"} />
              </button>
              <button
                aria-pressed={heat}
                onClick={() => {
                  flag(false);
                  toggleHeat(true);
                }}
              >
                <T text={"Hotspots"} />
              </button>
              <button
                aria-pressed={repeatOnly}
                onClick={() => {
                  flag(true);
                  toggleHeat(false);
                }}
              >
                Repeat sites
              </button>
            </div>
            {repeatOnly && (
              <p>
                New cases within 30 m and 90 days of a confirmed cleanup in the
                same category ·{" "}
                {filtered.filter((c) => repeatIds?.has(c.id)).length} possible
                repeats
              </p>
            )}
            {heat && (
              <p className="heatKey">
                <T
                  text={
                    "Open cases only · Yellow to red shows increasing concentration at this zoom. Select a pin for details."
                  }
                />
              </p>
            )}
            <CaseMap
              cases={
                repeatIds
                  ? filtered.filter((c) => repeatIds.has(c.id))
                  : filtered
              }
              heat={heat}
            />
            <div className="legend">
              <span>
                <T text={"● Open"} />
              </span>
              <span>
                <T text={"● In progress"} />
              </span>
              {!heat && (
                <span>
                  <T text={"● Confirmed resolved"} />
                </span>
              )}
            </div>
          </>
        )}{" "}
        {!filtered.length && (
          <div className="empty">
            <h3>
              <T
                text={
                  all.length
                    ? "No matching incidents"
                    : "No verified incidents yet"
                }
              />
            </h3>
            <p>
              <T
                text={
                  all.length
                    ? "Try another ward or status."
                    : "New reports appear here after a reviewer approves them."
                }
              />
            </p>
            <Link href="/report">
              <T text={"Report an issue →"} />
            </Link>
          </div>
        )}
        {mode === "List" && (
          <>
            {" "}
            {filtered.slice(0, limit).map((i) => (
              <div className="caseRow" key={i.id}>
                <div className="rowTitle">
                  <strong>
                    <T text={i.category} />
                  </strong>
                  <span
                    className="state"
                    data-closed={i.status === "Confirmed resolved"}
                  >
                    <T text={i.status} />
                  </span>
                </div>
                <p>
                  {i.area} {near && " · " + Math.round(distance(i)) + " m away"}{" "}
                  <T text={"· Updated"} /> {date(i.updated_at)}
                </p>
                <Link className="openRegisterCase" href={"/cases/" + i.id}>
                  <T text={i.sample ? "Demo · " : ""} />
                  {shortId(i.id)} <T text={"· Open case →"} />
                </Link>
                <details>
                  <summary>
                    <T text={"History & handoff"} />
                  </summary>
                  <p>
                    <T text={"Public case ID ·"} /> {shortId(i.id)}
                  </p>
                  <p>
                    <T text={"Verified"} /> {date(i.created_at)}{" "}
                    <T text={"· Updated"} /> {date(i.updated_at)}
                  </p>
                  <p>
                    <T text={"Authority ·"} />{" "}
                    {i.authority || "Awaiting handoff"}
                  </p>
                  {i.history.map((event, index) => (
                    <p key={index}>
                      {date(event.created_at)} · <T text={event.action} />
                    </p>
                  ))}
                </details>
              </div>
            ))}
            {filtered.length > limit && (
              <button onClick={() => setLimit(limit + 15)}>
                <T text={"Show more"} />
              </button>
            )}
          </>
        )}
      </article>
      {mode === "Analysis" && (
        <>
          <Monthly rows={all} />
          <Insights rows={filtered} />
          <article>
            <h2>
              <T text={"Response times · All areas and sources"} />
            </h2>
            <p>
              {data.median === null
                ? t("No recorded responses yet.")
                : data.median.toFixed(1) +
                  " " +
                  t("hours to first response (median)") +
                  " · n = " +
                  data.sample}
            </p>
            <p>
              <T
                text={
                  "Measured between logged handoff and first reply. “No response” means seven days have passed without a recorded reply."
                }
              />
            </p>
          </article>
          <WardMap
            areas={filtered.map((i) => i.area)}
            select={(v) => {
              setSearch(v);
              setStatus("");
              show("List");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />

          <p>
            <T
              text={
                "Cleanup totals follow your filters. Monthly reports use separate month and ward filters. Response times include all sources. Multiple reports of the same issue count once. Resolution rate is the share currently confirmed resolved."
              }
            />
          </p>
        </>
      )}
    </>
  );
}
