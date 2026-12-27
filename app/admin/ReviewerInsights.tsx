"use client";
import { useState } from "react";
import Monthly from "../components/Monthly";
import { useRegister } from "../components/Register";
import { Insights, Outcomes } from "../components/Outcomes";

export default function ReviewerInsights({
  reports,
  proofs,
}: {
  reports: { created_at: string; owner_id: string | null }[];
  proofs: number;
}) {
  const { data, failed } = useRegister();
  const [now] = useState(() => Date.now());
  const unclaimed = reports.filter((r) => !r.owner_id).length;
  const old = reports.filter(
    (r) => now - Date.parse(r.created_at) >= 86400000,
  ).length;
  return (
    <>
      <article>
        <h2>Review workload</h2>
        <p>
          Current queue only · Up to 100 pending reports. Age starts at
          submission.
        </p>
        <div className="signal">
          <a href="#reports">
            <b>{unclaimed}</b>Unclaimed
          </a>
          <a href="#reports">
            <b>{old}</b>Waiting 24+ hours
          </a>
          <a href="#cleanup">
            <b>{proofs}</b>Cleanup photos
          </a>
        </div>
        {reports.length > 0 && (
          <>
            <div className="track">
              <i
                style={{
                  width:
                    (100 * (reports.length - unclaimed)) / reports.length + "%",
                }}
              />
            </div>
            <small>
              {reports.length - unclaimed} assigned out of {reports.length}{" "}
              pending reports
            </small>
          </>
        )}
      </article>
      <details className="operations">
        <summary>Municipal overview · Backlog, outcomes and trends</summary>
        {failed ? (
          <p role="alert">Could not load city data.</p>
        ) : data ? (
          <>
            <p>
              All published cases across Mumbai. Unreviewed reports are
              excluded.
            </p>
            <Outcomes rows={data.incidents} />
            <Monthly rows={data.incidents} />
            <Insights rows={data.incidents} />
          </>
        ) : (
          <p>Loading city data…</p>
        )}
      </details>
    </>
  );
}
