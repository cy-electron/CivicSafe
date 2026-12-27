"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { shortId } from "@/lib/community";
import { date, useRegister } from "./Register";
import Cleanup from "./Cleanup";
const MapView = dynamic(() => import("./CaseMap"), { ssr: false });
export default function CaseDetail({ id }: { id: string }) {
  const { data, failed } = useRegister(),
    item = data?.incidents.find((i) => i.id === id);
  return (
    <section className="pilot max-w-4xl">
      <Link href="/transparency">← All cases</Link>
      {!item ? (
        <p>
          {failed
            ? "Service unavailable"
            : data
              ? "Case not found."
              : "Loading…"}
        </p>
      ) : (
        <>
          <p className="eyebrow">
            {item.sample ? "Demo · " : ""}
            {shortId(id)} · {item.status}
          </p>
          <h1>{item.category}</h1>
          <h3>{item.area}</h3>
          {item.latitude != null && item.longitude != null && (
            <>
              <p>
                Incident pin · {item.latitude.toFixed(5)},{" "}
                {item.longitude.toFixed(5)} · {item.radius_m} m cleanup radius
              </p>
              <MapView cases={[item]} detail />
              <Cleanup item={item} />
            </>
          )}
          <article>
            <h2>Case history</h2>
            <p>Verified · {date(item.created_at)}</p>
            {item.history.map((e, n) => (
              <p key={n}>
                {e.action} · {date(e.created_at)}
              </p>
            ))}
            {item.authority && <p>Authority · {item.authority}</p>}
          </article>
          <Link href="/contact">Report a mistake or dispute a closure</Link>
        </>
      )}
    </section>
  );
}
