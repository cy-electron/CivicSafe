"use client";
import { createClient } from "@supabase/supabase-js";
import { useState } from "react";
import Link from "next/link";
import { type PublicCase, shortId } from "@/lib/community";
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
    [filter, choose] = useState("");
  function leave() {
    set(null);
    setToken("");
    setEmail("");
    notice("");
    choose("");
    void client?.auth.signOut({ scope: "local" });
  }
  async function load(key: string) {
    const r = await fetch("/api/municipal", {
      headers: { Authorization: "Bearer " + key },
      cache: "no-store",
    });
    if (!r.ok) {
      leave();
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
      if (!client) return await load(String(f.get("key")));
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
  const open =
    data?.incidents
      .filter(
        (c) =>
          c.status !== "Confirmed resolved" && (!filter || c.status === filter),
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
          <article>
            <h2>Open cases · {open.length}</h2>
            <p>
              Oldest verified cases first. Open a public case to share its
              location or submit cleanup evidence.
            </p>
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
            <div className="repeatList">
              {open.map((c) => (
                <div key={c.id}>
                  <Link href={"/cases/" + c.id}>
                    {shortId(c.id)} · {c.category}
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
          <Monthly rows={data.incidents} />
          <Insights rows={data.incidents} />
        </>
      )}
    </>
  );
}
