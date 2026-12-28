"use client";
import { T } from "@/app/components/Language";
import dynamic from "next/dynamic";
import Link from "next/link";
import { shortId } from "@/lib/community";
import { date, useRegister } from "./Register";
import SectionLink from "./SectionLink";
import Recognition from "./Recognition";
import { Participate } from "./Participate";
import { ShareCard } from "./CitizenTools";
import Cleanup from "./Cleanup";
const MapView = dynamic(() => import("./CaseMap"), {
  ssr: false,
  loading: () => (
    <div className="caseMap" role="status">
      Loading map…
    </div>
  ),
});
export default function CaseDetail({
  id,
  enabled,
}: {
  id: string;
  enabled: boolean;
}) {
  const { data, failed } = useRegister(),
    item = data?.incidents.find((i) => i.id === id);
  return (
    <section className="pilot max-w-4xl">
      <Link href="/transparency">
        <T text={"← All cases"} />
      </Link>
      {!item ? (
        <article role="status">
          <h1>
            <T
              text={
                failed
                  ? "Unable to load case"
                  : data
                    ? "Case unavailable"
                    : "Finding case…"
              }
            />
          </h1>
          <p>
            <T
              text={
                failed
                  ? "Service unavailable"
                  : data
                    ? "Check the link or search the public register by ward or case ID."
                    : "Loading…"
              }
            />
          </p>
          <Link href="/transparency">
            <T text={"Search cases →"} />
          </Link>
        </article>
      ) : (
        <>
          <SectionLink />
          <p className="eyebrow">
            <T text={item.sample ? "Demo · " : ""} />
            {shortId(id)} · <T text={item.status} />
          </p>
          <h1>
            <T text={item.category} />
          </h1>
          <h3>{item.area}</h3>
          <p>
            <T text={"Updated"} /> {date(item.updated_at)} ·{" "}
            <a href="#history">
              <T text={"View history"} />
            </a>
          </p>
          <p className="caseMeaning">
            {item.status === "Verified"
              ? "Our reviewers confirmed the report. The case is still open."
              : item.status === "Authority reports resolved"
                ? "The authority says this site is clean. We still need a photo from the site."
                : item.status === "Confirmed resolved"
                  ? "A reviewer checked the cleanup photo and its location."
                  : item.status === "Disputed"
                    ? "The cleanup is being checked again."
                    : item.status === "No response"
                      ? "No reply has been recorded for at least seven days."
                      : item.authority
                        ? "With " + item.authority
                        : "This case is open."}
          </p>
          <nav className="caseActions" aria-label="Case actions">
            {item.latitude != null && item.longitude != null && (
              <>
                <a href="#location">See map</a>
                <a href="#proof">
                  {item.status === "Confirmed resolved"
                    ? "Cleanup result"
                    : enabled
                      ? "Send cleanup photo"
                      : "Cleanup details"}
                </a>
              </>
            )}
            {item.status !== "Confirmed resolved" && (
              <a href="#help">Support or volunteer ↓</a>
            )}
          </nav>
          <Recognition item={item} />
          {item.status !== "Confirmed resolved" && <Participate item={item} />}
          {item.latitude != null && item.longitude != null && (
            <>
              <p id="location">
                <T text={"Incident pin ·"} /> {item.latitude.toFixed(5)},{" "}
                {item.longitude.toFixed(5)} · {item.radius_m}{" "}
                <T text={"m cleanup radius"} />
              </p>
              <MapView cases={[item]} detail />
              <Cleanup item={item} enabled={enabled} />
            </>
          )}
          <ShareCard item={item} />
          <article id="history" className="history">
            <h2>
              <T text={"Case history"} />
            </h2>
            <p>
              <T text={"Verified ·"} /> {date(item.created_at)}
            </p>
            {item.history.map((e, n) => (
              <p key={n}>
                <T text={e.action} /> · {date(e.created_at)}
              </p>
            ))}
            {item.authority && (
              <p>
                <T text={"Authority ·"} /> {item.authority}
              </p>
            )}
          </article>
          <Link href={"/contact?case=" + shortId(id)}>
            <T text={"Report a mistake or dispute a closure"} />
          </Link>
        </>
      )}
    </section>
  );
}
