"use client";
import { T } from "@/app/components/Language";
import { FindCase } from "./CitizenTools";
import { Outcomes } from "./Outcomes";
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
import { date, useRegister } from "./Register";
const Coverage = dynamic(() => import("./IncidentPin"), {
  ssr: false,
  loading: () => (
    <div className="h-[410px] grid place-items-center">
      <T text={"Loading coverage…"} />
    </div>
  ),
});
export default function Hero({ enabled }: { enabled: boolean }) {
  const { data, failed } = useRegister();
  return (
    <>
      <div className="coast">
        <section className="wrap intro">
          <div className="lead">
            <span className="badge">
              <i /> <T text={"MUMBAI CITY & SUBURBAN"} />
            </span>
            <h1>
              <T text={"See waste?"} />
              <br />
              <em>
                <T text={"Report it here."} />
              </em>
            </h1>
            <p>
              <T
                text={
                  "Add a photo or video and mark the spot. Track what happens next, or help your neighbourhood clean up."
                }
              />
            </p>
            {!enabled && (
              <p className="paused">
                <T
                  text={
                    "New reports are paused. You can still track a report or explore public cases."
                  }
                />
              </p>
            )}
            <div className="actions">
              {enabled && (
                <>
                  <Link className="primary" href="/report">
                    <MapPin size={19} />
                    <T text={"Report waste"} />
                  </Link>
                </>
              )}
              <Link
                href="/dashboard"
                className={enabled ? "secondary" : "primary"}
              >
                <T text={"Track report"} /> <ArrowRight size={17} />
              </Link>
              {!enabled && (
                <Link href="/transparency" className="secondary">
                  <T text={"Explore cases"} /> <ArrowRight size={18} />
                </Link>
              )}
            </div>
            {enabled && (
              <Link className="helpJump" href="/community#help">
                Want to help with a cleanup? <ArrowRight size={17} />
              </Link>
            )}
            <small className="inline-flex gap-2 items-center">
              <ShieldCheck size={17} />
              <T
                text={
                  "No account needed. Only reviewers see your original files."
                }
              />
            </small>
          </div>
          <div className="atlas pilot">
            <Coverage cases={data?.incidents} />
            <div className="mapfoot">
              <strong>
                <T text={"Greater Mumbai"} />
              </strong>
              <Link href="/transparency">
                <T text={"Explore cases ↗"} />
              </Link>
            </div>
          </div>
        </section>
      </div>
      <section className="wrap counts">
        <div>
          <span>
            <T
              text={
                data?.incidents.some((i) => i.sample)
                  ? "Includes demo cases"
                  : "Public register"
              }
            />
          </span>
          <Link href="/transparency">
            <T text={"View cases"} /> <ArrowUpRight size={16} />
          </Link>
        </div>
        {["Published cases", "Still open", "Verified cleanups"].map(
          (name, n) => (
            <div key={name}>
              <b>
                <T
                  text={
                    data
                      ? [
                          data.incidents.length,
                          data.incidents.filter(
                            (i) => i.status !== "Confirmed resolved",
                          ).length,
                          data.incidents.filter(
                            (i) => i.status === "Confirmed resolved",
                          ).length,
                        ][n]
                      : failed
                        ? "—"
                        : "…"
                  }
                />
              </b>
              <span>
                <T text={name} />
              </span>
            </div>
          ),
        )}
      </section>
      {data && <FindCase items={data.incidents} enabled={enabled} />}
      {failed && (
        <p className="wrap">
          <T text={"Incident totals unavailable. Please try again later."} />
        </p>
      )}
      {data && data.incidents.length > 0 && (
        <section className="wrap activity">
          <Outcomes rows={data.incidents} compact />
          <div className="communityCall">
            <div>
              <strong>See the difference in your ward</strong>
              <p>
                Compare cleanup rates and see verified before-and-after photos.
              </p>
            </div>
            <Link href="/community">Community cleanups →</Link>
          </div>
          <div className="rowTitle">
            <h2>
              <T text={"Recently updated"} />
            </h2>
            <Link href="/transparency">
              <T text={"All cases →"} />
            </Link>
          </div>
          {[...data.incidents]
            .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at))
            .slice(0, 3)
            .map((i) => (
              <Link key={i.id} href={"/cases/" + i.id}>
                <MapPin />
                <div>
                  <strong>
                    <T text={i.sample ? "Demo · " : ""} />
                    <T text={i.category} />
                  </strong>
                  <p>
                    {i.area} · {date(i.updated_at)}
                  </p>
                </div>
                <span
                  className="state"
                  data-closed={i.status === "Confirmed resolved"}
                >
                  <T text={i.status} />
                </span>
              </Link>
            ))}
        </section>
      )}
      <section className="wrap steps">
        <h2>
          <T text={"What happens after you report?"} />
        </h2>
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
              <h3>
                <T text={String(title)} />
              </h3>
              <p>
                <T text={String(copy)} />
              </p>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
