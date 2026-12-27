"use client";
import SpamTrap from "@/app/components/SpamTrap";
import { T, useLanguage } from "@/app/components/Language";
import { channels, categories } from "@/lib/community";
import ImageUploader from "../components/ImageUploader";
import { useState, useRef } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import Tracker from "../components/Tracker";
import Navbar from "../components/Navbar";
import { wardAt } from "@/lib/wardLookup";
import { area, inArea, maxBytes } from "@/lib/pilot";
const Pin = dynamic(() => import("../components/IncidentPin"), { ssr: false });
export default function Report({
  enabled,
  staffToken,
}: {
  enabled: boolean;
  staffToken?: string;
}) {
  const t = useLanguage();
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
      else {
        setDone(token.current);
        requestAnimationFrame(() =>
          document.getElementById("receiptTitle")?.focus(),
        );
      }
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
      <section className="pilot max-w-3xl reportFlow">
        <p className="eyebrow">
          <T text={area} /> <T text={"· Waste reporting"} />
        </p>
        <h1>
          <T
            text={staffToken ? "Import a tagged post" : "Report a waste issue"}
          />
        </h1>
        {done ? (
          <article>
            <h2 tabIndex={-1} id="receiptTitle">
              <T text={"Received for review"} />
            </h2>
            <p>
              <T
                text={
                  "Save your private receipt. Without an account we cannot recover it."
                }
              />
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
              <T text={copied ? "Copied" : "Copy receipt"} />
            </button>
            {!staffToken && <Tracker receiptCode={done} />}
          </article>
        ) : !enabled ? (
          <article>
            <h2>
              <T text={"New reports are paused"} />
            </h2>
            <p>
              <T
                text={
                  "The team is not accepting new submissions right now. Existing reports are still available."
                }
              />
            </p>
            <div className="actions">
              <Link href="/dashboard">
                <T text={"Track a report →"} />
              </Link>
              <Link href="/transparency">
                <T text={"Explore cases →"} />
              </Link>
            </div>
          </article>
        ) : (
          <form onSubmit={submit}>
            <SpamTrap />
            <p>
              <T
                text={
                  "Two steps · Add evidence and mark the exact spot. No account required."
                }
              />
            </p>
            <fieldset disabled={busy || !enabled}>
              <article>
                <h2>
                  <T text={"1. Document the issue"} />
                </h2>{" "}
                {staffToken && (
                  <>
                    <label>
                      <T text={"Source network"} />
                      <select name="source">
                        {channels.map((c) => (
                          <option key={c} value={c}>
                            <T text={c} />
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      <T text={"Post ID (used only to prevent repeats)"} />
                      <input name="postId" maxLength={256} required />
                    </label>
                    <p>
                      <T
                        text={
                          "Do not copy names, handles or contact information. Confirm the incident pin before importing."
                        }
                      />
                    </p>
                  </>
                )}
                <label>
                  <T text={"Issue category"} />
                  <select name="category">
                    {categories.map((c) => (
                      <option key={c} value={c}>
                        <T text={c} />
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <T text={"Description"} />
                  <textarea
                    required
                    name="description"
                    minLength={8}
                    maxLength={1000}
                    placeholder={t(
                      "Describe the waste and a nearby landmark. Avoid personal details.",
                    )}
                  />
                </label>
                <ImageUploader />
              </article>
              <article>
                <h2>
                  <T text={"2. Confirm the incident location"} />
                </h2>
                <p>
                  <T
                    text={
                      "Tap inside the blue boundary or use GPS, then check the pin."
                    }
                  />
                </p>
                <button type="button" onClick={gps}>
                  <T text={"Use my location"} />
                </button>
                {message && (
                  <p role="status">
                    <T text={message} />
                  </p>
                )}
                <Pin
                  point={point}
                  pick={(p) => {
                    pick(p);
                    setMessage("");
                  }}
                />
                <p>
                  <T
                    text={
                      point
                        ? point.map((x) => x.toFixed(5)).join(", ")
                        : "Select a point on the map to enable submission"
                    }
                  />
                </p>
              </article>
              <p className="support">
                <T
                  text={
                    "Your exact incident pin will appear publicly after review. Do not mark your home or include personal information. Original evidence stays with reviewers. Public tracking shows the area and incident status. Map tiles are provided by OpenStreetMap."
                  }
                />
              </p>
              {point && !inArea(...point) && (
                <p role="alert">
                  <T
                    text={
                      "Outside Greater Mumbai. Choose a pin in Mumbai City or Mumbai Suburban."
                    }
                  />
                </p>
              )}
              {point && inArea(...point) && (
                <p>
                  <T text={"Suggested ward ·"} />{" "}
                  {wardAt(...point) ?? "Review required"}
                </p>
              )}
              <button disabled={!point || !inArea(...point)}>
                <T text={busy ? "Submitting…" : "Submit for review"} />
              </button>
            </fieldset>
          </form>
        )}
      </section>
    </main>
  );
}
