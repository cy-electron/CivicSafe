"use client";
import { channels, categories } from "@/lib/community";
import ImageUploader from "../components/ImageUploader";
import { useState, useRef } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import Navbar from "../components/Navbar";
import { area, inArea, wardAt, maxBytes } from "@/lib/pilot";
const Pin = dynamic(() => import("../components/IncidentPin"), { ssr: false });
export default function Report({
  enabled,
  staffToken,
}: {
  enabled: boolean;
  staffToken?: string;
}) {
  const [point, pick] = useState<[number, number] | null>(null);
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [done, setDone] = useState("");
  const [copied, copy] = useState(false);
  const token = useRef("");
  function gps() {
    if (!navigator.geolocation) {
      setMessage("Tap the map to mark the incident.");
      return;
    }
    setMessage("Finding your location…");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        pick([coords.latitude, coords.longitude]);
        setMessage("");
      },
      () => setMessage("GPS unavailable. Tap the map to mark the incident."),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!point || !inArea(...point))
      return setMessage("Mark the incident on the map.");
    const form = new FormData(e.currentTarget);
    if ((form.get("media") as File).size > maxBytes)
      return setMessage("Choose a file under 20 MB.");
    token.current ||= crypto.randomUUID();
    form.set("receipt", token.current);
    form.set("latitude", String(point[0]));
    form.set("longitude", String(point[1]));
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch("/api/report", {
        method: "POST",
        headers: staffToken ? { Authorization: "Bearer " + staffToken } : {},
        body: form,
      });
      const data = await res.json();
      if (!res.ok) setMessage(data.message);
      else setDone(token.current);
    } catch {
      setMessage(
        "Submission not confirmed. Retry on this page with the same details.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main>
      {!staffToken && <Navbar />}
      <section className="pilot max-w-2xl">
        <p className="eyebrow">{area} · Waste reporting</p>
        <h1>{staffToken ? "Import a tagged post" : "Report a waste issue"}</h1>
        {done ? (
          <article>
            <h2>Received for review</h2>
            <p>
              Save your private receipt. Without an account we cannot recover
              it.
            </p>
            <code className="block break-all my-5">{done}</code>
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(done);
                  copy(true);
                } catch {
                  window.prompt("Save this receipt", done);
                }
              }}
            >
              {copied ? "Copied" : "Copy receipt"}
            </button>
            <Link className="text-blue-700 underline" href="/dashboard">
              Track your report
            </Link>
          </article>
        ) : (
          <form onSubmit={submit}>
            <fieldset disabled={busy || !enabled}>
              {!enabled && (
                <p role="status">
                  Intake is paused. Explore the Mumbai service area on the
                  homepage.
                </p>
              )}
              <article>
                <h2>1. Document the issue</h2>{" "}
                {staffToken && (
                  <>
                    <label>
                      Source network
                      <select name="source">
                        {channels.map((c) => (
                          <option key={c}>{c}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Post ID (used only to prevent repeats)
                      <input name="postId" maxLength={256} required />
                    </label>
                    <p>
                      Do not copy names, handles or contact information. Confirm
                      the incident pin before importing.
                    </p>
                  </>
                )}
                <label>
                  Issue category
                  <select name="category">
                    {categories.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Description
                  <textarea
                    required
                    name="description"
                    minLength={8}
                    maxLength={1000}
                    placeholder="Describe the waste and a nearby landmark. Avoid personal details."
                  />
                </label>
                <ImageUploader />
              </article>
              <article>
                <h2>2. Confirm the incident location</h2>
                <p>
                  Tap inside the blue boundary or use GPS, then check the pin.
                </p>
                <button type="button" onClick={gps}>
                  Use my location
                </button>
                <Pin
                  point={point}
                  pick={(p) => {
                    pick(p);
                    setMessage("");
                  }}
                />
                <p>
                  {point
                    ? point.map((x) => x.toFixed(5)).join(", ")
                    : "No location selected"}
                </p>
              </article>
              <p>
                Your exact incident pin will appear publicly after review. Do
                not mark your home or include personal information. Original
                evidence stays with reviewers. Public tracking shows the area
                and incident status. Map tiles are provided by OpenStreetMap.
              </p>
              {point && !inArea(...point) && (
                <p role="alert">
                  Outside Greater Mumbai. Choose a pin in Mumbai City or Mumbai
                  Suburban.
                </p>
              )}
              {point && inArea(...point) && (
                <p>Suggested ward · {wardAt(...point) ?? "Review required"}</p>
              )}
              <button disabled={!point || !inArea(...point)}>
                {busy ? "Submitting…" : "Submit for review"}
              </button>
            </fieldset>
            <p role="status">{message}</p>
          </form>
        )}
      </section>
    </main>
  );
}
