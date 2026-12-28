"use client";
import Link from "next/link";
import { useState } from "react";
import { MapPin, Download } from "lucide-react";
import { metres, shortId, caseWard } from "@/lib/community";
import { date, useRegister, type Incident } from "./Register";
export function FindCase({
  items,
  enabled,
}: {
  items: Incident[];
  enabled: boolean;
}) {
  const [query, search] = useState("");
  const words = query
    .replace(/^cs[ -]?(?=[a-f0-9]{8}$)/i, "cs-")
    .toLowerCase()
    .trim()
    .split(/\s+/);
  const results = items
    .filter((i) =>
      words.every((w) =>
        [i.area, i.category, shortId(i.id)].join(" ").toLowerCase().includes(w),
      ),
    )
    .slice(0, 5);
  return (
    <section className="wrap citizenStart">
      <div className="citizenSearch">
        <div>
          <h2>What’s happening near you?</h2>
          <p>Find a case before filing another report.</p>
        </div>
        <label>
          <MapPin size={20} />
          <input
            type="search"
            aria-label="Search local cases"
            value={query}
            onChange={(e) => search(e.target.value)}
            placeholder="Area, ward or CS- case ID"
          />
        </label>
      </div>
      {query.trim() && (
        <div className="quickResults">
          {results.length ? (
            results.map((i) => (
              <Link className="peopleRow" key={i.id} href={"/cases/" + i.id}>
                <span>
                  <b>
                    {i.sample ? "Demo · " : ""}
                    {i.area}
                  </b>
                  <small>
                    {shortId(i.id)} · {i.category}
                  </small>
                </span>
                <strong>{i.status} →</strong>
              </Link>
            ))
          ) : (
            <p>
              No match in the loaded cases.{" "}
              <Link href={enabled ? "/report" : "/transparency"}>
                {enabled ? "Report a new issue" : "View all cases"} →
              </Link>
            </p>
          )}
        </div>
      )}
    </section>
  );
}
export function Nearby({
  point,
  category,
}: {
  point: [number, number];
  category: string;
}) {
  const { data, failed } = useRegister();
  const matches = data?.incidents
    .flatMap((i) => {
      if (
        i.latitude == null ||
        i.longitude == null ||
        i.category !== category ||
        i.status === "Confirmed resolved"
      )
        return [];
      const distance = metres(...point, i.latitude, i.longitude);
      return distance <= 20 ? [{ i, distance }] : [];
    })
    .sort((a, b) => a.distance - b.distance);
  if (failed)
    return <p>Nearby cases couldn’t load. You can still send your report.</p>;
  if (!matches?.length) return null;
  return (
    <div className="nearby">
      <strong>Is this the same issue?</strong>
      <p>
        Open a case in another tab to support it. If you have new evidence, you
        can still submit it here.
      </p>
      {matches.slice(0, 3).map(({ i, distance }) => (
        <Link
          key={i.id}
          target="_blank"
          rel="noopener noreferrer"
          className="peopleRow"
          href={"/cases/" + i.id}
        >
          <span>
            {i.sample ? "Demo · " : ""}
            {i.area} · {Math.round(distance)} m away
          </span>
          <b>{shortId(i.id)} ↗</b>
        </Link>
      ))}
    </div>
  );
}
export function Rankings({ items }: { items: Incident[] }) {
  const [all, toggle] = useState(false);
  const totals = new Map<string, { total: number; done: number }>();
  for (const i of items) {
    const name = caseWard(i);
    if (name === "Unassigned") continue;
    const row = totals.get(name) ?? { total: 0, done: 0 };
    row.total++;
    if (i.status === "Confirmed resolved") row.done++;
    totals.set(name, row);
  }
  const sorted = [...totals]
    .map(([name, r]) => ({ name, ...r, rate: r.done / r.total }))
    .sort(
      (a, b) =>
        b.rate - a.rate || b.total - a.total || a.name.localeCompare(b.name),
    );
  return (
    <article className="league">
      <h2>Cleanup rates by ward</h2>
      <p>
        Confirmed cleanups divided by published cases, all time. Small totals
        can change quickly. This reflects reports on CivicSafe only.
        {items.some((i) => i.sample) ? " Includes demo cases." : ""}
      </p>
      {!sorted.length && <p>No ward results yet.</p>}
      {sorted.slice(0, all ? undefined : 5).map((r, n) => (
        <div className="wardRate" key={r.name}>
          <b>
            {n + 1}. {r.name}
          </b>
          <div>
            <span style={{ width: r.rate * 100 + "%" }} />
          </div>
          <strong>{Math.round(r.rate * 100)}%</strong>
          <small>
            {r.done} of {r.total} solved · {r.total - r.done} open
          </small>
        </div>
      ))}
      {sorted.length > 5 && (
        <button onClick={() => toggle(!all)}>
          {all ? "Show top five" : "Show all wards"}
        </button>
      )}
    </article>
  );
}
export function ShareCard({ item }: { item: Incident }) {
  const [error, set] = useState("");
  async function download() {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 1080;
      canvas.height = 1080;
      const c = canvas.getContext("2d");
      if (!c) throw Error();
      c.fillStyle = "#0b284a";
      c.fillRect(0, 0, 1080, 1080);
      c.fillStyle = "#66e5c2";
      c.fillRect(70, 172, 112, 12);
      function line(text: string, y: number, size: number, color = "white") {
        c!.fillStyle = color;
        c!.font = "bold " + size + "px Arial";
        c!.fillText(text, 70, y, 930);
      }
      line("CivicSafe   /   Mumbai", 110, 42, "#74e9cb");
      line(
        item.sample ? "DEMO ONLY · FICTIONAL CASE" : "COMMUNITY CASE",
        273,
        34,
        "#ffdb8b",
      );
      line(item.category, 414, 86);
      line(item.area, 497, 50, "#b6d4fa");
      line(item.status, 666, 58, "#74e9cb");
      line(shortId(item.id) + "   ·   " + date(item.updated_at), 754, 34);
      line("Track this case at", 906, 32, "#b6d4fa");
      line(location.host + "/dashboard", 968, 40);
      const a = document.createElement("a");
      a.href = canvas.toDataURL("image/png");
      a.download =
        (item.sample ? "demo-" : "") + shortId(item.id) + "-case.png";
      a.click();
    } catch {
      set("Could not generate the card. Use Share case instead.");
    }
  }
  return (
    <>
      <button type="button" onClick={download}>
        <Download size={18} />
        Download case card
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
