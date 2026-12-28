"use client";
import SpamTrap from "@/app/components/SpamTrap";
import { T } from "@/app/components/Language";
import { useState } from "react";
import { CasePin, metres, shortId } from "@/lib/community";
import { maxBytes } from "@/lib/pilot";
import Comparison from "./Comparison";
export default function Cleanup({
  item,
  enabled,
}: {
  item: CasePin;
  enabled: boolean;
}) {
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
    if (
      (body.get("photo") as File).size +
        ((body.get("before") as File)?.size || 0) >
      maxBytes
    )
      return set("Choose photos up to 20 MB combined.");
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
    const url = location.origin + "/cases/" + item.id;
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
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      window.prompt("Copy case link", url);
    }
  }
  return (
    <article id="proof">
      <h2>
        <T
          text={
            item.status === "Confirmed resolved"
              ? "Cleanup confirmed"
              : "Community action"
          }
        />
      </h2>
      <p>
        <T
          text={
            item.sample
              ? "Fictional example. Do not visit or take action at this pin."
              : "Share the case with a local group or contact the responsible authority. Only assist where you have permission and can do so safely."
          }
        />
      </p>
      <button onClick={share}>
        <T text={copied ? "Copied" : "Share case"} />
      </button>
      {item.sample && !item.photo && item.status === "Confirmed resolved" && (
        <Comparison category={item.category} id={item.id} demo />
      )}
      {item.photo && (
        <>
          <p>
            <T text={"Reviewed cleanup photo · shared with permission"} />
          </p>
          <Comparison id={item.id} />
          <a
            href={"/api/proof?case=" + item.id}
            download={shortId(item.id) + ".jpg"}
          >
            <T text={"Download approved photo"} />
          </a>
        </>
      )}
      {!enabled && item.status !== "Confirmed resolved" && (
        <p className="support">
          Cleanup submissions are paused. Check back later.
        </p>
      )}
      {enabled &&
        item.status !== "Confirmed resolved" &&
        (sent ? (
          <p role="status">
            <T
              text={
                "Photo received. The case stays open until a reviewer verifies the cleanup."
              }
            />
          </p>
        ) : (
          <form onSubmit={send}>
            <SpamTrap />
            <h3 className="mt-5">
              <T text={"Submit a cleanup photo"} />
            </h3>
            <p>
              <T
                text={
                  "Take a new photo from the original spot. Avoid faces, plates and names. Your location must be within"
                }
              />{" "}
              {item.radius_m} <T text={"metres of the pin."} />
            </p>
            <label>
              <T
                text={"Before photo (optional) · Your own photo of this spot"}
              />
              <input
                type="file"
                name="before"
                accept="image/jpeg,image/png,image/webp"
              />
            </label>
            <label>
              <T text={"After photo · 20 MB combined"} />
              <input
                type="file"
                name="photo"
                required
                accept="image/jpeg,image/png,image/webp"
              />
            </label>
            <button type="button" onClick={gps}>
              <T text={"Check my location"} />
            </button>
            {point && (
              <p>
                {Math.ceil(distance)} <T text={"m from the pin ·"} />{" "}
                {distance <= item.radius_m
                  ? "Within range"
                  : "Outside the cleanup radius. Check the case pin and retry from the original site."}
              </p>
            )}
            <p role="status">
              <T text={msg} />
            </p>
            <label className="check">
              <input name="publish" type="checkbox" value="yes" />
              <T
                text={
                  "I allow CivicSafe to share all photos in this cleanup submission on the portal and social media after review (optional)."
                }
              />
            </label>
            {!point && (
              <p>Check your location at the site to enable submission.</p>
            )}
            <button disabled={busy || distance > item.radius_m}>
              <T text={busy ? "Uploading…" : "Send proof for review"} />
            </button>
          </form>
        ))}
    </article>
  );
}
