"use client";
import { useState } from "react";
import { CasePin, metres, shortId } from "@/lib/community";
import { maxBytes } from "@/lib/pilot";
import Image from "next/image";
export default function Cleanup({ item }: { item: CasePin }) {
  const [point, pick] = useState<[number, number] | null>(null),
    [msg, set] = useState(""),
    [sent, finish] = useState(false),
    [busy, wait] = useState(false),
    [copied, copy] = useState(false);
  const distance = point
    ? metres(...point, item.latitude!, item.longitude!)
    : Infinity;
  function gps() {
    if (!navigator.geolocation)
      return set("Location is unavailable in this browser.");
    pick(null);
    set("Finding your position…");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        pick([p.coords.latitude, p.coords.longitude]);
        set("Device accuracy ±" + Math.ceil(p.coords.accuracy) + " m.");
      },
      () => set("Allow location access at the cleanup site to continue."),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  }
  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!point || distance > item.radius_m) return;
    const body = new FormData(e.currentTarget);
    if ((body.get("photo") as File).size > maxBytes)
      return set("Choose a photo under 20 MB.");
    body.set("incident", item.id);
    body.set("latitude", String(point[0]));
    body.set("longitude", String(point[1]));
    wait(true);
    try {
      const res = await fetch("/api/proof", { method: "POST", body });
      const data = await res.json();
      if (!res.ok) set(data.message);
      else finish(true);
    } catch {
      set("Could not upload. Please retry.");
    } finally {
      wait(false);
    }
  }
  async function share() {
    const url = location.href;
    const text = [
      item.sample ? "DEMO · Fictional case" : "CivicSafe",
      shortId(item.id),
      item.category,
      item.area,
      item.status,
    ].join(" · ");
    try {
      if (navigator.share) {
        let files: File[] = [];
        if (item.photo) {
          const res = await fetch("/api/proof?case=" + item.id);
          if (res.ok) {
            const file = new File(
              [await res.blob()],
              shortId(item.id) + ".jpg",
              { type: "image/jpeg" },
            );
            if (navigator.canShare?.({ files: [file] })) files = [file];
          }
        }
        await navigator.share({
          text,
          url,
          ...(files.length ? { files } : {}),
        });
      } else {
        await navigator.clipboard.writeText(text + " " + url);
        copy(true);
      }
    } catch {
      window.prompt("Copy case link", url);
    }
  }
  return (
    <article>
      <h2>
        {item.status === "Confirmed resolved"
          ? "Cleanup confirmed"
          : "Community action"}
      </h2>
      <p>
        {item.sample
          ? "Fictional example. Do not visit or take action at this pin."
          : "Share the case with a local group or contact the responsible authority. Only assist where you have permission and can do so safely."}
      </p>
      <button onClick={share}>{copied ? "Copied" : "Share case"}</button>
      {!item.sample && (
        <a
          className="ml-2"
          href={
            "https://www.google.com/maps/search/?api=1&query=" +
            item.latitude +
            "," +
            item.longitude
          }
          target="_blank"
          rel="noreferrer"
        >
          Open location ↗
        </a>
      )}
      {item.photo && (
        <>
          <p>Reviewed cleanup photo · shared with permission</p>
          <Image
            src={"/api/proof?case=" + item.id}
            alt="Reviewed cleanup at this location"
            unoptimized
            width={720}
            height={480}
            className="max-h-96 object-contain"
          />
          <a
            href={"/api/proof?case=" + item.id}
            download={shortId(item.id) + ".jpg"}
          >
            Download approved photo
          </a>
        </>
      )}
      {item.status !== "Confirmed resolved" &&
        (sent ? (
          <p role="status">
            Photo received. The case stays open until a reviewer verifies the
            cleanup.
          </p>
        ) : (
          <form onSubmit={send}>
            <h3 className="mt-5">Submit a cleanup photo</h3>
            <p>
              Take a new photo from the original spot. Avoid faces, plates and
              names. Your location must be within {item.radius_m} metres of the
              pin.
            </p>
            <label>
              After photo
              <input
                type="file"
                name="photo"
                required
                accept="image/jpeg,image/png,image/webp"
              />
            </label>
            <button type="button" onClick={gps}>
              Check my location
            </button>
            {point && (
              <p>
                {Math.ceil(distance)} m from the pin ·{" "}
                {distance <= item.radius_m
                  ? "Within range"
                  : "Outside the allowed radius"}
              </p>
            )}
            <p role="status">{msg}</p>
            <label className="check">
              <input name="publish" type="checkbox" value="yes" />I allow
              CivicSafe to share this photo on the portal and social media after
              review (optional).
            </label>
            <button disabled={busy || distance > item.radius_m}>
              {busy ? "Uploading…" : "Send proof for review"}
            </button>
          </form>
        ))}
    </article>
  );
}
