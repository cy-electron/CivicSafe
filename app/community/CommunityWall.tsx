"use client";
import { useState } from "react";
import Link from "next/link";
import { BadgeCheck, MapPin } from "lucide-react";
import { caseWard, shortId } from "@/lib/community";
import { date, useRegister } from "../components/Register";
import { confirmedAt } from "@/lib/recognition";
export default function CommunityWall() {
  const { data, failed } = useRegister();
  const [ward, choose] = useState(""),
    [photos, filter] = useState(false),
    [limit, show] = useState(12);
  if (!data)
    return (
      <article role="status">
        {failed
          ? "Unable to load cleanups. Please refresh."
          : "Loading community cleanups…"}
      </article>
    );
  const items = data.incidents
    .flatMap((item) => {
      const at = confirmedAt(item);
      return at ? [{ item, at }] : [];
    })
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const wards = [...new Set(items.map(({ item }) => caseWard(item)))].sort();
  const visible = items.filter(
    ({ item }) => (!ward || caseWard(item) === ward) && (!photos || item.photo),
  );
  return (
    <>
      {failed && (
        <p role="alert">Refresh failed. Showing the last loaded results.</p>
      )}
      <div className="thanksBanner">
        <BadgeCheck size={42} />
        <div>
          <strong>
            {items.length} confirmed{" "}
            {items.length === 1 ? "cleanup" : "cleanups"} across {wards.length}{" "}
            {wards.length === 1 ? "ward" : "wards"}
          </strong>
          <p>
            {items.some(({ item }) => item.sample)
              ? "Includes fictional demo cases. "
              : ""}
            Only currently confirmed cases appear here. Disputed closures are
            removed.
          </p>
        </div>
      </div>
      <div className="wallTools">
        <label>
          Filter by ward
          <select
            value={ward}
            onChange={(e) => {
              choose(e.target.value);
              show(12);
            }}
          >
            <option value="">All wards</option>
            {wards.map((w) => (
              <option key={w}>{w}</option>
            ))}
          </select>
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={photos}
            onChange={(e) => {
              filter(e.target.checked);
              show(12);
            }}
          />
          With approved public photos only
        </label>
      </div>
      <p role="status" className="sr-only">
        {visible.length} matching cleanups
      </p>
      {!visible.length && (
        <article>
          <h2>
            {!items.length
              ? "No confirmed cleanups yet"
              : "No matching cleanups"}
          </h2>
          <p>
            {!items.length
              ? "A reviewer must verify a cleanup photo at the reported site before it appears here."
              : "Try a different ward or clear the photo filter."}
          </p>
          <Link href="/transparency">Explore cases →</Link>
        </article>
      )}
      <div className="wallCards">
        {visible.slice(0, limit).map(({ item, at }) => (
          <Link key={item.id} href={"/cases/" + item.id + "#thanks"}>
            <span>
              <BadgeCheck size={18} />
              {item.sample ? "Demo · " : ""}Confirmed {date(at)}
            </span>
            <h2>{item.category}</h2>
            <p>
              <MapPin size={16} />
              {item.area}
            </p>
            <small>
              {item.photo ? "Public photo · " : ""}
              {shortId(item.id)} →
            </small>
          </Link>
        ))}
      </div>
      {visible.length > limit && (
        <button onClick={() => show(limit + 12)}>Show more cleanups</button>
      )}
      <article>
        <h2>Help confirm the next cleanup</h2>
        <p>
          Found a reported site that has been cleaned? Open its case and submit
          a new photo from the location. Sharing it publicly is optional.
        </p>
        <Link href="/transparency">Find an open case →</Link>
      </article>
    </>
  );
}
