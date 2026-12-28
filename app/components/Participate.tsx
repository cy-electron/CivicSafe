"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Heart, CalendarDays, UsersRound } from "lucide-react";
import { shortId } from "@/lib/community";
import { date, useRegister, type Incident } from "./Register";
import SpamTrap from "./SpamTrap";

type Community = {
  open: boolean;
  today: string;
  profile: { alias: string; kind: string } | null;
  support: Record<string, { count: number; mine: boolean }>;
  plans: Record<string, { day: string; mine: boolean; id: string | null }>;
};
const pretty = (d: string) => date(d + "T00:00:00Z");
function useParticipation() {
  const [data, set] = useState<Community | null>(null),
    [message, notice] = useState(""),
    [busy, wait] = useState(false);
  useEffect(() => {
    const ctrl = new AbortController();
    fetch("/api/participation", { signal: ctrl.signal, cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw Error();
        set(await r.json());
      })
      .catch(() => {
        if (!ctrl.signal.aborted)
          notice("Unable to load participation. Refresh to retry.");
      });
    return () => ctrl.abort();
  }, []);
  async function change(
    command: string,
    fields: Record<string, unknown>,
    success: string,
  ) {
    wait(true);
    notice("");
    try {
      const r = await fetch("/api/participation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...fields, command }),
      });
      const result = await r.json();
      if (!r.ok) {
        notice(result.message || "Could not save. Try again.");
        return;
      }
      if (command === "Forget") {
        location.reload();
        return;
      }
      set(result);
      notice(success);
    } catch {
      notice("Could not confirm your change. Refresh to check.");
    } finally {
      wait(false);
    }
  }
  return { data, message, busy, change };
}
export function Participate({ item }: { item: Incident }) {
  const { data, message, busy, change } = useParticipation();
  const target = item.id;
  const active = Object.keys(data?.plans || {}).find(
    (id) => data?.plans[id].mine,
  );
  const plan = data?.plans[target],
    support = data?.support[target];
  const days = data
    ? Array.from({ length: 7 }, (_, n) =>
        new Date(Date.parse(data.today + "T00:00:00Z") + n * 86400000)
          .toISOString()
          .slice(0, 10),
      )
    : [];
  return (
    <article id="help" className="participate">
      <h2>Help with this case</h2>
      {item.sample && (
        <p className="demoHint">
          Practice only. This location is fictional. Do not visit it.
        </p>
      )}
      {!data && !message && <p>Checking for a cleanup plan…</p>}
      {data && (
        <fieldset disabled={busy}>
          <div className="citizenFlex">
            <div>
              <strong>
                {support?.count || 0}{" "}
                {support?.count === 1 ? "supporter" : "supporters"}
              </strong>
              <p>
                Support saves this case on this browser. Each browser can add
                support once.
              </p>
            </div>
            {(support?.mine || data.open) && (
              <button
                aria-pressed={!!support?.mine}
                onClick={() =>
                  change(
                    support?.mine ? "Withdraw" : "Support",
                    { target },
                    support?.mine
                      ? "Support removed."
                      : "Saved in Track report on this browser.",
                  )
                }
              >
                <Heart
                  size={17}
                  fill={support?.mine ? "currentColor" : "none"}
                />
                {support?.mine ? "Remove support" : "Support this case"}
              </button>
            )}
          </div>
          {!data.open && <p>New participation is paused.</p>}
          {plan ? (
            <div className="planBox">
              <strong>
                <CalendarDays size={19} />
                {plan.mine ? "Your cleanup" : "Cleanup planned"} ·{" "}
                {pretty(plan.day)}
              </strong>
              <p>
                {plan.mine
                  ? "After cleanup, submit photos below for verification."
                  : "Another volunteer is coordinating this site. You can still submit evidence."}
              </p>
              {plan.mine && (
                <button
                  onClick={() =>
                    change(
                      "Cancel",
                      { target, plan: plan.id },
                      "Your plan was cancelled.",
                    )
                  }
                >
                  Cancel plan
                </button>
              )}
            </div>
          ) : item.status === "Authority reports resolved" ? (
            <p>
              The authority reports this site is clear. A new photo can help
              verify it.
            </p>
          ) : (
            data.open &&
            item.latitude != null &&
            item.longitude != null &&
            (active ? (
              <p>
                You already have an active plan.{" "}
                <Link href={"/cases/" + active + "#help"}>Manage it here</Link>.
              </p>
            ) : (
              <details
                className="volunteer"
                open={
                  data.profile &&
                  message === "Registration saved. Choose a cleanup day."
                    ? true
                    : undefined
                }
              >
                <summary>
                  <UsersRound size={20} />
                  Plan a cleanup
                </summary>
                {!data.profile ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      change(
                        "Register",
                        {
                          ...Object.fromEntries(new FormData(e.currentTarget)),
                          agree: true,
                        },
                        "Registration saved. Choose a cleanup day.",
                      );
                    }}
                  >
                    <h3>Register as a volunteer</h3>
                    <SpamTrap />
                    <label>
                      Private alias or group name
                      <input
                        name="alias"
                        minLength={2}
                        maxLength={50}
                        required
                        placeholder="e.g. Green Lane Group"
                      />
                    </label>
                    <label>
                      Participating as
                      <select name="kind">
                        <option>Individual</option>
                        <option>Group</option>
                      </select>
                    </label>
                    <p>
                      Only reviewers and you see this alias. Leave out phone
                      numbers and addresses. This browser holds your access for
                      up to 90 days. You can remove the profile in Track report.
                    </p>
                    <label className="check">
                      <input type="checkbox" required />I agree to store this
                      volunteer profile and use a private browser.
                    </label>
                    <button>Register volunteer</button>
                  </form>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      change(
                        "Plan",
                        {
                          target,
                          ...Object.fromEntries(new FormData(e.currentTarget)),
                          agree: true,
                        },
                        "Plan saved. Your case stays open until cleanup is verified.",
                      );
                    }}
                  >
                    <SpamTrap />
                    <label>
                      Cleanup day in Mumbai
                      <select name="day" required>
                        {days.map((d) => (
                          <option key={d} value={d}>
                            {pretty(d)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <p>
                      Registered as {data.profile.alias}. The chosen date will
                      be public. One plan per site and volunteer, through the
                      end of that day in Mumbai.
                    </p>
                    <label className="check">
                      <input type="checkbox" required />I will only help at a
                      safe, permitted site and leave hazardous waste to
                      professionals.
                    </label>
                    <button>Confirm cleanup plan</button>
                  </form>
                )}
              </details>
            ))
          )}
          <div className="helpLinks">
            {data.open && item.latitude != null && item.longitude != null && (
              <a href="#proof">Submit cleanup evidence ↓</a>
            )}
            <Link href="/dashboard">My tracker →</Link>
          </div>
        </fieldset>
      )}
      <p role="status">{message}</p>
    </article>
  );
}
export function MyCases() {
  const { data: items, failed } = useRegister();
  const { data, change, message, busy } = useParticipation();
  const saved = items?.incidents.filter(
    (i) => data?.support[i.id]?.mine || data?.plans[i.id]?.mine,
  );
  return (
    <article className="savedCases">
      <h2>My cases on this browser</h2>
      {data?.profile && <p>Volunteer · {data.profile.alias}</p>}
      {!data || !items ? (
        <p>
          {message ||
            (failed
              ? "Saved cases unavailable. Please refresh."
              : "Loading saved cases…")}
        </p>
      ) : !saved?.length ? (
        <p>
          Tap <b>Support this case</b> on an open case to follow it here.{" "}
          <Link href="/community#help">Find a case →</Link>
        </p>
      ) : (
        saved.map((i) => (
          <Link className="peopleRow" key={i.id} href={"/cases/" + i.id}>
            <span>
              <b>
                {i.category} · {i.area}
              </b>
              <small>
                {shortId(i.id)} · {i.status}
              </small>
            </span>
            <strong>
              {data.plans[i.id]?.mine
                ? "Your plan · " + pretty(data.plans[i.id].day)
                : "Open →"}
            </strong>
          </Link>
        ))
      )}
      {data?.profile || saved?.length ? (
        <details>
          <summary>Manage my data</summary>
          <p>
            Removing your profile also cancels your plan and removes your
            support. Your anonymous reports stay separate. Clearing browser
            cookies loses access.
          </p>
          <button
            disabled={busy}
            onClick={() => {
              if (
                confirm(
                  "Delete volunteer profile, cancel your plan and withdraw all support?",
                )
              )
                change("Forget", {}, "");
            }}
          >
            Remove participation data
          </button>
        </details>
      ) : null}
      {data && <p role="status">{message}</p>}
    </article>
  );
}
export function OpenWork({ items }: { items: Incident[] }) {
  const { data, message } = useParticipation();
  const [work, filter] = useState("all");
  const [area, select] = useState(""),
    [limit, show] = useState(4);
  const open = items.filter((i) => i.status !== "Confirmed resolved");
  const matches = open
    .filter((i) => !area || area === i.area)
    .filter(
      (i) =>
        work === "all" ||
        (work === "verify"
          ? i.status === "Authority reports resolved"
          : work === "planned"
            ? !!data?.plans[i.id]
            : !!data?.open &&
              !data.plans[i.id] &&
              i.status !== "Authority reports resolved" &&
              i.latitude != null &&
              i.longitude != null),
    )
    .sort(
      (a, b) =>
        Number(!!data?.plans[a.id]) - Number(!!data?.plans[b.id]) ||
        (data?.support[b.id]?.count || 0) - (data?.support[a.id]?.count || 0),
    );
  return (
    <article id="help">
      <h2>Where can I help?</h2>
      <p>
        Support an open case, plan a cleanup or send a photo of a site that’s
        already clean.
      </p>
      <div className="workFilters">
        <label>
          Choose an area
          <select
            value={area}
            onChange={(e) => {
              select(e.target.value);
              show(4);
            }}
          >
            <option value="">All of Mumbai</option>
            {[...new Set(open.map((i) => i.area))].sort().map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        </label>
        {message && <p role="status">{message}</p>}
        <label>
          How do you want to help?
          <select
            value={work}
            onChange={(e) => {
              filter(e.target.value);
              show(4);
            }}
          >
            <option value="all">All open cases</option>
            <option value="available" disabled={!data?.open}>
              Plan a cleanup
            </option>
            <option value="planned" disabled={!data}>
              See scheduled cleanups
            </option>
            <option value="verify">Verify a reported cleanup</option>
          </select>
        </label>
      </div>
      <p role="status">
        {matches.length} {matches.length === 1 ? "case" : "cases"} in this
        selection.{" "}
        {work === "planned"
          ? "Only the date is public. Do not visit demo sites."
          : ""}
      </p>
      {!matches.length && (
        <button
          onClick={() => {
            filter("all");
            select("");
            show(4);
          }}
        >
          Show all areas and cases
        </button>
      )}
      {matches.slice(0, limit).map((i) => (
        <Link
          key={i.id}
          className="peopleRow"
          href={"/cases/" + i.id + (work === "verify" ? "#proof" : "#help")}
        >
          <span>
            <b>
              {i.sample ? "Demo · " : ""}
              {i.category}
            </b>
            <small>
              {i.area}
              {data ? " · Support " + (data.support[i.id]?.count || 0) : ""}
            </small>
          </span>
          <strong>
            {data?.plans[i.id]
              ? "Planned · " + pretty(data.plans[i.id].day)
              : i.status === "Authority reports resolved"
                ? "Verify cleanup →"
                : "How to help →"}
          </strong>
        </Link>
      ))}
      {limit < matches.length && (
        <button onClick={() => show(limit + 6)}>Show more cases</button>
      )}
    </article>
  );
}
