"use client";
import { T } from "@/app/components/Language";
import { useState } from "react";
import {
  groups,
  solved,
  wardName,
  workload,
  type Outcome,
} from "@/lib/outcomes";
import { weekOf } from "@/lib/calendar";
import dynamic from "next/dynamic";
const TrendChart = dynamic(() => import("./TrendChart"), {
  ssr: false,
  loading: () => <div className="weekly">Loading chart…</div>,
});
import Link from "next/link";

export function Outcomes({
  rows,
  select,
  compact = false,
}: {
  rows: Outcome[];
  select?: (ward: string) => void;
  compact?: boolean;
}) {
  const [order, sort] = useState("rate");
  const done = rows.filter(solved).length;
  const rate = rows.length ? Math.round((done * 100) / rows.length) : 0;
  const wards = groups(rows, wardName).sort((a, b) =>
    order === "open"
      ? b.open - a.open
      : Number(b.total >= 5) - Number(a.total >= 5) ||
        b.rate - a.rate ||
        b.total - a.total,
  );
  const bars = compact ? wards.slice(0, 3) : wards;
  return (
    <section className="outcomes" aria-label="Cleanup outcomes">
      <div className="score">
        <span className="kicker">
          <T
            text={
              rows.some((i) => i.sample)
                ? "Includes demo cases"
                : "Verified cases"
            }
          />
        </span>
        <h2>
          <T text={"Cleanup progress"} />
        </h2>
        <div className="scoreBody">
          <div
            className="ring"
            style={{
              background: rows.length
                ? "conic-gradient(#008367 " +
                  (done / rows.length) * 100 +
                  "%, #d2e2ff 0)"
                : "#e5ebf3",
            }}
          >
            <div>
              <strong>
                <T text={rows.length ? rate + "%" : "—"} />
              </strong>
              <T text={"solved"} />
            </div>
          </div>
          <div className="legendCount">
            <b>{done}</b>
            <T text={"Confirmed solved"} />
            <b>{rows.length - done}</b>
            <T text={"Still open"} />
          </div>
        </div>
        <small>
          <T text={"Only a reviewer-confirmed cleanup counts as solved."} />{" "}
          {rows.length} <T text={"cases in this view."} />
        </small>
      </div>
      <div className="comparisons">
        <div className="rowTitle">
          <h2>
            <T text={"Ward comparison"} />
          </h2>
          {!compact && (
            <select
              aria-label="Compare wards by"
              value={order}
              onChange={(e) => sort(e.target.value)}
            >
              <option value="rate">
                <T text={"Highest solved share"} />
              </option>
              <option value="open">
                <T text={"Most still open"} />
              </option>
            </select>
          )}
        </div>
        {!wards.length ? (
          <p>
            <T text={"No cases to compare yet."} />
          </p>
        ) : (
          <>
            <small>
              <T
                text={
                  order === "rate"
                    ? "Wards with 5+ cases are shown first. "
                    : ""
                }
              />
              <T
                text={
                  "Small samples can be misleading. These figures describe reported cases only."
                }
              />
            </small>
            <div className="wardBars">
              {bars.map((w) => {
                const line = (
                  <>
                    <span>
                      {w.label}{" "}
                      {w.total < 5 && (
                        <small>
                          <T text={"· Small sample"} />
                        </small>
                      )}
                    </span>
                    <strong>
                      {w.done}/{w.total} <T text={"solved ·"} />{" "}
                      {Math.round(100 * w.rate)}%
                    </strong>
                    <span className="track">
                      <i style={{ width: w.rate * 100 + "%" }} />
                    </span>
                    <small>
                      {w.open} <T text={"open"} />
                    </small>
                  </>
                );
                return select ? (
                  <button
                    type="button"
                    key={w.label}
                    onClick={() => select(w.label)}
                  >
                    {line}
                  </button>
                ) : (
                  <div key={w.label}>{line}</div>
                );
              })}
            </div>
          </>
        )}
        {compact && (
          <Link href="/transparency#analysis">
            <T text={"Compare all wards →"} />
          </Link>
        )}
      </div>
    </section>
  );
}

export function Insights({ rows }: { rows: Outcome[] }) {
  const [now] = useState(() => Date.now());
  const { open, late, aging, handoff } = workload(rows, now);
  const weeks = Array.from({ length: 8 }, (_, index) => ({
    week: weekOf(new Date(now - (7 - index) * 604800000).toISOString()),
    total: 0,
    resolved: 0,
  }));
  for (const row of rows) {
    const start = weeks.find((w) => w.week === weekOf(row.created_at));
    if (start) start.total++;
    if (solved(row)) {
      const end = weeks.find((w) => w.week === weekOf(row.updated_at));
      if (end) end.resolved++;
    }
  }
  const priorities = groups(open, wardName);
  return (
    <div className="insights">
      <article>
        <h2>
          <T text={"Where work is pending"} />
        </h2>
        <p>
          <T
            text={
              "Open cases by ward. Age starts at verification. Counts can overlap."
            }
          />
        </p>
        <div className="signal">
          <div>
            <b>{handoff.length}</b>
            <T text={"Awaiting handoff"} />
          </div>
          <div>
            <b>{late.length}</b>
            <T text={"No response after 7 days"} />
          </div>
          <div>
            <b>{aging.length}</b>
            <T text={"Open for 7+ days"} />
          </div>
        </div>
        {priorities.length ? (
          <div className="wardBars">
            {priorities.map((w) => (
              <div key={w.label}>
                <span>{w.label}</span>
                <strong>
                  {w.open} <T text={"open"} />
                </strong>
                <span className="track">
                  <i
                    style={{
                      width: (w.open * 100) / priorities[0].open + "%",
                      background: "#2758cf",
                    }}
                  />
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p>
            <T text={"No open cases in this view."} />
          </p>
        )}
      </article>
      <article>
        <h2>
          <T text={"Waste by category"} />
        </h2>
        <p>
          <T text={"Green shows the solved share of each category."} />
        </p>
        {groups(rows, (i) => i.category).map((g) => (
          <div key={g.label} className="catRow">
            <strong>
              <T text={g.label} />
            </strong>
            <span>
              {g.done} <T text={"solved ·"} /> {g.open} <T text={"open"} />
            </span>
            <span className="track">
              <i style={{ width: g.rate * 100 + "%" }} />
            </span>
          </div>
        ))}
      </article>
      <TrendChart data={weeks} />
    </div>
  );
}
