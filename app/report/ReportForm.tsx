"use client";
import SpamTrap from "@/app/components/SpamTrap";
import { T, useLanguage } from "@/app/components/Language";
import { channels, categories } from "@/lib/community";
import ImageUploader from "../components/ImageUploader";
import { useState, useRef } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Nearby } from "../components/CitizenTools";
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
  const [category, select] = useState(categories[0]),
    [description, describe] = useState(""),
    [media, ready] = useState(false);
  const token = useRef("");
  const gpsRequest = useRef(0);
  const [feedback, respond] = useState("");
  const locating = message === "Finding your location…";
  function gps() {
    if (!navigator.geolocation) {
      setMessage("Tap the map to mark the incident.");
      return;
    }
    const request = ++gpsRequest.current;
    respond("");
    setMessage("Finding your location…");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (request !== gpsRequest.current) return;
        pick([coords.latitude, coords.longitude]);
        setMessage(
          "Device accuracy ±" +
            Math.ceil(coords.accuracy) +
            " m. Check the pin and tap the map to adjust it.",
        );
      },
      () => {
        if (request === gpsRequest.current)
          setMessage(
            "GPS unavailable. Zoom in and tap the map to place the pin.",
          );
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (locating) return;
    if (!point || !inArea(...point))
      return setMessage("Mark the incident on the map.");
    const form = new FormData(e.currentTarget);
    if (description.trim().length < 8) {
      respond("Add at least eight characters describing the issue.");
      e.currentTarget.querySelector("textarea")?.focus();
      return;
    }
    if ((form.get("media") as File).size > maxBytes)
      return setMessage("Choose a file under 20 MB.");
    token.current ||= crypto.randomUUID();
    form.set("receipt", token.current);
    form.set("latitude", String(point[0]));
    form.set("longitude", String(point[1]));
    respond("");
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch("/api/report", {
        method: "POST",
        headers: staffToken ? { Authorization: "Bearer " + staffToken } : {},
        body: form,
      });
      const data = await res.json();
      if (!res.ok)
        respond(data.message || "Could not send the report. Please retry.");
      else {
        setDone(token.current);
        requestAnimationFrame(() =>
          document.getElementById("receiptTitle")?.focus(),
        );
      }
    } catch {
      respond(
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
            {!staffToken && (
              <a
                className="saveReceipt"
                href={
                  "data:text/plain;charset=utf-8," +
                  encodeURIComponent(
                    "CivicSafe private receipt\n" +
                      done +
                      "\nKeep this code private. Enter it at " +
                      location.origin +
                      "/dashboard",
                  )
                }
                download="CivicSafe-private-receipt.txt"
              >
                Download private receipt
              </a>
            )}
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
          <form
            onSubmit={submit}
            onChange={(e) => {
              const input = e.target;
              if (input instanceof HTMLInputElement && input.name === "media")
                ready(!!input.files?.length && input.validity.valid);
            }}
          >
            <SpamTrap />
            <p>
              <T
                text={
                  "No account needed. Add a short description, one photo or video and the exact location."
                }
              />
            </p>
            {!staffToken && (
              <div className="reportSteps" aria-live="polite">
                {[
                  ["Details", description.trim().length >= 8],
                  ["Photo or video", media],
                  ["Map pin", point && inArea(...point)],
                ].map(([label, ok], index) => (
                  <span key={String(label)} data-ok={!!ok}>
                    {ok ? "✓" : index + 1} {label}
                  </span>
                ))}
              </div>
            )}
            <fieldset disabled={busy || !enabled}>
              <article>
                <h2>
                  <T text={"1. What did you see?"} />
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
                  <select
                    name="category"
                    value={category}
                    onChange={(e) => select(e.target.value)}
                  >
                    {categories.map((c) => (
                      <option key={c} value={c}>
                        <T text={c} />
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <T text={"Description · at least 8 characters"} />
                  <textarea
                    required
                    name="description"
                    onChange={(e) => describe(e.target.value)}
                    minLength={8}
                    maxLength={1000}
                    placeholder={t(
                      "Describe the waste and a nearby landmark. Avoid personal details.",
                    )}
                  />
                </label>
              </article>
              <article>
                <h2>2. Add a photo or video</h2>
                <ImageUploader />
              </article>
              <article>
                <h2>
                  <T text={"3. Where is the waste?"} />
                </h2>
                <p>
                  <T
                    text={
                      "At the site? Use your location. Otherwise, tap the map to place or adjust the pin."
                    }
                  />
                </p>
                <button type="button" disabled={locating} onClick={gps}>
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
                    if (busy) return;
                    gpsRequest.current++;
                    respond("");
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
                    "The exact pin becomes public after approval. Mark the waste site, not your home. Only reviewers see your description and original file."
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
              {point && inArea(...point) && !staffToken && (
                <Nearby point={point} category={category} />
              )}
              {!point && <p>Place a pin above to enable submission.</p>}
              {feedback && <p role="alert">{feedback}</p>}
              <button
                className="sendReport"
                disabled={locating || !point || !inArea(...point)}
              >
                <T text={busy ? "Submitting…" : "Submit for review"} />
              </button>
            </fieldset>
          </form>
        )}
      </section>
    </main>
  );
}
