"use client";
import { createClient } from "@supabase/supabase-js";
import { useState } from "react";
import Link from "next/link";
import { type PublicCase, shortId, caseWard } from "@/lib/community";
import { AuthoritySummary } from "../components/AuthorityPerformance";
import Monthly from "../components/Monthly";
import { Insights } from "../components/Outcomes";
type Access = { scope: string; incidents: PublicCase[] };
export default function Desk({ local }: { local: boolean }) {
  const [client] = useState(() =>
    local
      ? null
      : createClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL!,
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
          {
            auth: {
              persistSession: false,
              autoRefreshToken: false,
              detectSessionInUrl: false,
            },
          },
        ),
  );
  const [email, setEmail] = useState(""),
    [token, setToken] = useState(""),
    [data, set] = useState<Access | null>(null),
    [busy, wait] = useState(false),
    [msg, notice] = useState(""),
    [query, search] = useState(""),
    [ward, area] = useState(""),
    [filter, choose] = useState("");
  function resetFilters() {
    choose("");
    area("");
    search("");
  }
  function leave() {
    set(null);
    setToken("");
    setEmail("");
    notice("");
    resetFilters();
    void client?.auth.signOut({ scope: "local" });
  }
  async function load(key: string) {
    const r = await fetch("/api/municipal", {
      headers: { Authorization: "Bearer " + key },
      cache: "no-store",
    });
    if (!r.ok) {
      if (r.status === 403) leave();
      notice(
        r.status === 403
          ? "Officer access denied. Check your assignment."
          : "Unable to load your wards. Please retry.",
      );
      return;
    }
    set(await r.json());
    setToken(key);
  }
  async function handle(e?: React.FormEvent<HTMLFormElement>) {
    e?.preventDefault();
    wait(true);
    notice("");
    try {
      if (!e) return await load(token);
      const f = new FormData(e.currentTarget);
      if (!client) return await load(String(f.get("key")).trim());
      if (!email) {
        const address = String(f.get("email")).trim();
        const { error } = await client.auth.signInWithOtp({
          email: address,
          options: { shouldCreateUser: false },
        });
        if (error) throw Error();
        setEmail(address);
        return;
      }
      const result = await client.auth.verifyOtp({
        email,
        token: String(f.get("code")).trim(),
        type: "email",
      });
      if (!result.data.session) throw Error();
      await load(result.data.session.access_token);
    } catch {
      notice("Unable to verify access. Check your details and try again.");
    } finally {
      wait(false);
    }
  }
  const rows = data?.incidents || [];
  const outstanding = rows.filter((c) => c.status !== "Confirmed resolved");
  const wards = [...new Set(rows.map(caseWard))].sort();
  const match = query
    .trim()
    .toLowerCase()
    .replace(/^cs[ -]?(?=[0-9a-f]{8}$)/, "cs-");
  const open =
    data?.incidents
      .filter(
        (c) =>
          c.status !== "Confirmed resolved" &&
          (!filter || c.status === filter) &&
          (!ward || caseWard(c) === ward) &&
          match
            .split(/\s+/)
            .every((w) =>
              [shortId(c.id), c.area, c.category]
                .join(" ")
                .toLowerCase()
                .includes(w),
            ),
      )
      .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at)) ??
    [];
  return (
    <>
      {msg && <p role="alert">{msg}</p>}
      {!data ? (
        <article className="max-w-xl">
          <h2>Officer sign-in</h2>
          <p>
            Read-only access to assigned wards, open cases and monthly reports.
            Resident submissions and reviewer tools stay private.
          </p>
          {local && (
            <p>
              In practice mode, paste the key from
              .civicsafe/practice/officer.txt in the project folder. This
              differs from the review desk key.
            </p>
          )}
          <form onSubmit={handle}>
            <fieldset disabled={busy}>
              {local ? (
                <label>
                  Local officer key
                  <input type="password" required name="key" />
                </label>
              ) : email ? (
                <label>
                  Code sent to {email}
                  <input
                    name="code"
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    required
                  />
                </label>
              ) : (
                <label>
                  Official email
                  <input
                    type="email"
                    autoComplete="email"
                    name="email"
                    required
                  />
                </label>
              )}
              <button>
                {busy
                  ? "Checking…"
                  : local
                    ? "Open workspace"
                    : email
                      ? "Verify code"
                      : "Email me a code"}
              </button>
              {email && (
                <button type="button" onClick={leave}>
                  Start again
                </button>
              )}
            </fieldset>
          </form>
        </article>
      ) : (
        <>
          <div className="rowTitle">
            <h2>{data.scope} · Read only</h2>
            <div>
              <button disabled={busy} onClick={() => handle()}>
                Refresh
              </button>
              <button disabled={busy} onClick={leave}>
                Sign out
              </button>
            </div>
          </div>
          <div className="officerStats">
            <a href="#backlog" onClick={resetFilters}>
              <b>{outstanding.length}</b>Open cases
            </a>
            <a
              href="#backlog"
              onClick={() => {
                resetFilters();
                choose("No response");
              }}
            >
              <b>
                {outstanding.filter((c) => c.status === "No response").length}
              </b>
              No response in 7 days
            </a>
            <a href="#monthly">
              <b>{rows.length - outstanding.length}</b>Resolved · reports ↓
            </a>
          </div>
          <article id="backlog">
            <h2>Open cases · {open.length}</h2>
            <p>
              Oldest first. Public cases open in a new tab so you keep your
              filters and session. Monthly exports have separate filters.
            </p>
            <div className="officerFilters">
              <label>
                Search open cases
                <input
                  type="search"
                  placeholder="Case ID, area or category"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
              </label>
              <label>
                Ward
                <select value={ward} onChange={(e) => area(e.target.value)}>
                  <option value="">All assigned wards</option>
                  {wards.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label>
                Filter by status
                <select value={filter} onChange={(e) => choose(e.target.value)}>
                  <option value="">All open cases</option>
                  {[
                    ...new Set(
                      data.incidents
                        .filter((c) => c.status !== "Confirmed resolved")
                        .map((c) => c.status),
                    ),
                  ].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
            </div>
            <button onClick={resetFilters}>Reset filters</button>
            <div className="repeatList">
              {open.map((c) => (
                <div key={c.id}>
                  <Link
                    target="_blank"
                    rel="noopener noreferrer"
                    href={"/cases/" + c.id}
                  >
                    {c.sample ? "Demo · " : ""}
                    {shortId(c.id)} · {c.category} ↗
                  </Link>
                  <p>
                    {c.area} · {c.status} ·{" "}
                    {new Date(c.created_at).toLocaleDateString("en-IN", {
                      timeZone: "Asia/Kolkata",
                    })}
                  </p>
                </div>
              ))}
            </div>
            {!open.length && <p>No open cases in this selection.</p>}
          </article>
          <AuthoritySummary rows={data.incidents} officer />
          <Monthly rows={data.incidents} />
          <Insights rows={data.incidents} />
        </>
      )}
    </>
  );
}
