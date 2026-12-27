"use client";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  ArrowUpRight,
  ArrowRight,
  Camera,
  ClipboardCheck,
  Route,
  MapPin,
  ShieldCheck,
} from "lucide-react";
import { useRegister } from "./Register";
const Coverage = dynamic(() => import("./IncidentPin"), {
  ssr: false,
  loading: () => (
    <div className="h-[410px] grid place-items-center">Loading coverage…</div>
  ),
});
export default function Hero() {
  const { data, failed } = useRegister();
  return (
    <>
      <section className="wrap intro">
        <div className="lead">
          <span className="badge">
            <i /> GREATER MUMBAI
          </span>
          <h1>
            Report waste.
            <br />
            <em>Track the cleanup.</em>
          </h1>
          <p>
            Mark the exact spot and add a photo or video. See cases near you,
            follow updates or help confirm a cleanup.
          </p>
          <div className="actions">
            <Link className="primary" href="/report">
              <MapPin size={19} />
              Report an issue
            </Link>
            <Link href="/transparency" className="secondary">
              Explore cases <ArrowRight size={18} />
            </Link>
          </div>
          <small className="inline-flex gap-2 items-center">
            <ShieldCheck size={17} />
            No sign-in. The incident pin is public. Your original evidence stays
            private.
          </small>
        </div>
        <div className="atlas pilot">
          <Coverage cases={data?.incidents} />
          <div className="mapfoot">
            <strong>Service area</strong>
            <span>Mumbai City & Suburban</span>
          </div>
        </div>
      </section>
      <section className="wrap counts">
        <div>
          <span>
            {data?.incidents.some((i) => i.sample)
              ? "Includes demo cases"
              : "Public register"}
          </span>
          <Link href="/transparency">
            View incidents <ArrowUpRight size={16} />
          </Link>
        </div>
        {["Verified incidents", "Forwarded", "Confirmed resolved"].map(
          (name, n) => (
            <div key={name}>
              <b>
                {data
                  ? [
                      data.incidents.length,
                      data.incidents.filter((i) => i.authority).length,
                      data.incidents.filter(
                        (i) => i.status === "Confirmed resolved",
                      ).length,
                    ][n]
                  : failed
                    ? "—"
                    : "…"}
              </b>
              <span>{name}</span>
            </div>
          ),
        )}
      </section>
      {failed && (
        <p className="wrap">
          Incident totals unavailable. Please try again later.
        </p>
      )}
      <section className="wrap steps">
        <h2>What happens after you report?</h2>
        <div>
          {[
            [
              Camera,
              "Save your receipt",
              "Keep the private code shown after submission. It’s how you can check progress.",
            ],
            [
              ClipboardCheck,
              "A reviewer checks the details",
              "Related reports are linked to one incident. Only approved cases appear publicly.",
            ],
            [
              Route,
              "Follow the response",
              "The team records the handoff and updates. Closing a case requires a cleanup photo at the same location.",
            ],
          ].map(([Icon, title, copy]) => (
            <div key={String(title)}>
              <Icon />
              <h3>{String(title)}</h3>
              <p>{String(copy)}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
