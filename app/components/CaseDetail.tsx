"use client";
import { T } from "@/app/components/Language";
import dynamic from "next/dynamic";
import Link from "next/link";
import { shortId } from "@/lib/community";
import { date, useRegister } from "./Register";
import Recognition from "./Recognition";
import Cleanup from "./Cleanup";
const MapView = dynamic(() => import("./CaseMap"), { ssr: false });
export default function CaseDetail({ id }: { id: string }) {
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
          <Recognition item={item} />
          {item.latitude != null && item.longitude != null && (
            <>
              <p>
                <T text={"Incident pin ·"} /> {item.latitude.toFixed(5)},{" "}
                {item.longitude.toFixed(5)} · {item.radius_m}{" "}
                <T text={"m cleanup radius"} />
              </p>
              <MapView cases={[item]} detail />
              <Cleanup item={item} />
            </>
          )}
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
