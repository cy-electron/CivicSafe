"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { Download, Repeat2 } from "lucide-react";
import {
  caseWard,
  monthlyReport,
  mumbaiMonth,
  previousMonth,
  shortId,
  type PublicCase,
} from "@/lib/community";
const pretty = (m: string) =>
  new Date(m + "-01T12:00:00Z").toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
export default function Monthly({ rows }: { rows: PublicCase[] }) {
  const [today] = useState(() => mumbaiMonth(new Date().toISOString()));
  const [month, choose] = useState(today),
    [area, pick] = useState(""),
    [busy, setBusy] = useState(""),
    [error, setError] = useState("");
  const areas = [...new Set(rows.map(caseWard))].sort();
  const ward = areas.includes(area) ? area : "";
  const report = useMemo(
    () => monthlyReport(rows, month, ward),
    [rows, month, ward],
  );
  const { totals, wards, cases } = report;
  const flagged = cases.filter((c) => c.repeat);
  const first = rows.reduce(
    (v, c) => (mumbaiMonth(c.created_at) < v ? mumbaiMonth(c.created_at) : v),
    today,
  );
  const months = [today];
  while (months.length < 12 || months.at(-1)! > first)
    months.push(previousMonth(months.at(-1)!));
  async function download(kind: "PDF" | "Excel") {
    setBusy(kind);
    setError("");
    try {
      const { exportReport } = await import("@/lib/exportReport");
      const blob = await exportReport(report, kind);
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download =
        "CivicSafe-" +
        month +
        "-" +
        (ward || "all-wards").replace(/[^A-Za-z0-9-]/g, "-") +
        (report.sample ? "-demo" : "") +
        (kind === "PDF" ? ".pdf" : ".xlsx");
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch {
      setError("Could not create the file. Please retry.");
    } finally {
      setBusy("");
    }
  }
  return (
    <article id="monthly" className="monthPanel">
      <p className="eyebrow">
        Municipal reports{report.sample ? " · Includes fictional cases" : ""}
      </p>
      <h2>Monthly ward scorecards</h2>
      <p>
        Cases verified in the selected month, with their current status. Months
        follow Mumbai time. This panel uses its own filters.
      </p>
      <div className="reportTools">
        <label>
          Verification month
          <select value={month} onChange={(e) => choose(e.target.value)}>
            {months.map((m) => (
              <option key={m} value={m}>
                {pretty(m)}
                {m === today ? " · So far" : ""}
              </option>
            ))}
          </select>
        </label>
        <label>
          Report ward
          <select value={ward} onChange={(e) => pick(e.target.value)}>
            <option value="">All available wards</option>
            {areas.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        </label>
        <div>
          {(["PDF", "Excel"] as const).map((kind) => (
            <button
              key={kind}
              disabled={!!busy || !totals.total}
              onClick={() => download(kind)}
            >
              <Download size={16} />
              {busy === kind ? "Preparing…" : kind}
            </button>
          ))}
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="reportTotals" aria-live="polite">
        {[
          ["Verified", totals.total],
          ["Solved", totals.solved],
          ["Still open", totals.open],
          ["Possible repeats", totals.repeat],
        ].map(([key, n]) => (
          <div key={key}>
            <b>{n}</b>
            {key}
          </div>
        ))}
      </div>
      {!totals.total && (
        <p>No verified cases for this selection. Try another month or ward.</p>
      )}
      {wards.length > 0 && (
        <>
          <p>
            Sorted by open cases. Previous totals are for{" "}
            {pretty(previousMonth(month))}. Compare small samples with care.
          </p>
          <div className="scoreScroll">
            <table>
              <thead>
                <tr>
                  {[
                    "Ward",
                    "Previous",
                    "Verified",
                    "Solved",
                    "Open",
                    "Repeats",
                    "Solved share",
                  ].map((t) => (
                    <th key={t}>{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {wards.map((w) => (
                  <tr key={w.name}>
                    <th scope="row">{w.name}</th>
                    <td>{w.prior}</td>
                    <td>{w.total}</td>
                    <td>{w.solved}</td>
                    <td>{w.open}</td>
                    <td>{w.repeat}</td>
                    <td>
                      {w.rate === null ? "—" : w.rate + "%"}
                      <span className="track">
                        <i style={{ width: (w.rate ?? 0) + "%" }} />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <h3 className="repeatHead">
        <Repeat2 size={20} />
        Possible recurring hotspots
      </h3>
      <p>
        A separate case in the same category was verified within 30 metres and
        90 days after a confirmed cleanup. Review the linked cases before taking
        action.
      </p>
      {!flagged.length && <small>No repeat cases in this selection.</small>}
      <div className="repeatList">
        {flagged.map((c) => (
          <div key={c.id}>
            <strong>
              {c.area} · {c.category}
            </strong>
            <p>
              {c.repeat!.distance} m apart · {c.repeat!.days || "<1"} days after
              cleanup · {c.status}
            </p>
            <Link href={"/cases/" + c.repeat!.previous.id}>
              Previous {shortId(c.repeat!.previous.id)}
            </Link>{" "}
            → <Link href={"/cases/" + c.id}>New {shortId(c.id)}</Link>
          </div>
        ))}
      </div>
    </article>
  );
}
