"use client";
import { useState } from "react";
import Navbar from "../components/Navbar";
import Link from "next/link";
import { date } from "../components/Register";
type Report = {
  status: string;
  area: string;
  category: string;
  incident: string;
  authority: string;
  created_at: string;
  history?: { action: string; created_at: string }[];
};
export default function Dashboard() {
  const [result, set] = useState<Report | null>(null),
    [error, notice] = useState(""),
    [busy, wait] = useState(false);
  async function lookup(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    set(null);
    notice("");
    wait(true);
    const receipt = String(new FormData(e.currentTarget).get("receipt")).trim();
    try {
      const r = await fetch("/api/report/case", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ receipt }),
      });
      const data = await r.json();
      if (!r.ok) notice(data.message);
      else set(data.report);
    } catch {
      notice("Could not check this receipt. Try again.");
    } finally {
      wait(false);
    }
  }
  return (
    <main>
      <Navbar />
      <section className="pilot max-w-2xl">
        <p className="eyebrow">Private tracking</p>
        <h1>Track a report</h1>
        <p>Enter the receipt you saved when submitting. No sign-in required.</p>
        <article>
          <form onSubmit={lookup}>
            <label>
              Private receipt
              <input
                required
                autoComplete="off"
                placeholder="Paste your receipt here"
                name="receipt"
                onChange={() => set(null)}
              />
            </label>
            <button disabled={busy}>
              {busy ? "Checking…" : "Check status"}
            </button>
            <p role="status">{error}</p>
          </form>
        </article>
        {result && (
          <article>
            <p className="eyebrow">{result.area}</p>
            <h2>{result.status}</h2>
            <p>
              {result.category} · Received {date(result.created_at)}
            </p>
            {result.authority && <p>Forwarded to {result.authority}</p>}
            {result.incident && <p>Public incident ID · {result.incident}</p>}
            {result.history?.map((h, i) => (
              <p key={i}>
                {date(h.created_at)} · {h.action}
              </p>
            ))}
            {result.status === "Under review" && (
              <p>
                A reviewer will check the evidence and location before
                publication.
              </p>
            )}
            <Link href="/contact">Request a correction →</Link>
          </article>
        )}
        <p>
          Lost your receipt? We can’t recover private codes. You can still
          search the <Link href="/transparency">public register</Link> by ward.
        </p>
      </section>
    </main>
  );
}
