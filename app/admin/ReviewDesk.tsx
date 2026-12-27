"use client";
import ReportForm from "../report/ReportForm";
import ReviewProof, { Proof } from "./ReviewProof";
import { metres } from "@/lib/community";
import Image from "next/image";
import { useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { transitions } from "@/lib/pilot";
import ReviewerInsights from "./ReviewerInsights";
import Navbar from "../components/Navbar";
type Entry = {
  id: string;
  description: string;
  latitude: number;
  longitude: number;
};
type Queue = {
  proofs: Proof[];
  staff: string;
  messages: { id: string; topic: string; body: string }[];
  events: {
    incident_id: string;
    action: string;
    note: string;
    created_at: string;
  }[];
  reports: (Entry & {
    owner_id: string | null;
    source: string;
    category: string;
    area: string;
    created_at: string;
  })[];
  incidents: {
    id: string;
    area: string;
    status: string;
    updated_at: string;
    sample: boolean;
    category: string;
    latitude: number;
    longitude: number;
    radius_m: number;
    pilot_reports: Entry[];
  }[];
};
export default function Admin({
  local,
  xReady,
}: {
  local: boolean;
  xReady?: boolean;
}) {
  const [token, setToken] = useState(""),
    [queue, setQueue] = useState<Queue | null>(null),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const [otpEmail, setOtpEmail] = useState("");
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
  async function run(work: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    try {
      await work();
    } catch {
      setMessage("Request failed. Check access and refresh.");
    } finally {
      setBusy(false);
    }
  }
  async function api(key: string, body?: unknown, path = "") {
    const r = await fetch("/api/admin" + path, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
    });
    if (r.status === 403) {
      setQueue(null);
      setToken("");
    }
    if (!r.ok) throw Error();
    return r.json();
  }
  function login(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    run(async () => {
      if (!client) {
        const key = String(f.get("password"));
        setQueue(await api(key));
        setToken(key);
        return;
      }
      const email = String(f.get("email")).trim();
      if (!otpEmail) {
        const { error } = await client.auth.signInWithOtp({
          email,
          options: { shouldCreateUser: false },
        });
        if (error) {
          setMessage(
            "Code unavailable. Check your enrollment, mail settings or retry later.",
          );
          return;
        }
        setOtpEmail(email);
        setMessage("Enter the verification code from your email.");
        return;
      }
      const { data, error } = await client.auth.verifyOtp({
        email: otpEmail,
        token: String(f.get("code")).trim(),
        type: "email",
      });
      if (error || !data.session) {
        setMessage("Invalid or expired code. Request a new code.");
        return;
      }
      setOtpEmail("");
      const key = data.session.access_token;
      try {
        setQueue(await api(key));
        setToken(key);
      } catch {
        await client.auth.signOut({ scope: "local" });
        setMessage(
          "Email verified. Reviewer access requires enrollment by the project owner. Sign in again after enrollment.",
        );
      }
    });
  }
  const [decision, choose] = useState<{
    target: string;
    operation: string;
  } | null>(null);
  function act(target: string, operation: string, related?: string) {
    if (!["Claim", "Release", "Link", "Approve"].includes(operation)) {
      choose({ target, operation });
      return;
    }
    run(async () => {
      await api(token, { target, operation, related });
      setQueue(await api(token));
    });
  }
  function submitDecision(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!decision) return;
    const form = new FormData(event.currentTarget);
    const office = String(form.get("office") ?? "").trim();
    const detail = [
      form.get("channel"),
      form.get("reference"),
      form.get("detail"),
    ]
      .filter(Boolean)
      .join(" · ")
      .trim();
    run(async () => {
      await api(token, { ...decision, office, detail });
      choose(null);
      setQueue(await api(token));
    });
  }
  function entry(r: Entry) {
    return (
      <div key={r.id}>
        <p className="break-words">{r.description}</p>
        <small>
          {r.latitude.toFixed(5)}, {r.longitude.toFixed(5)}
        </small>{" "}
        <button
          onClick={() =>
            run(async () => {
              if (local) {
                const res = await fetch("/api/admin?evidence=" + r.id, {
                  headers: { Authorization: "Bearer " + token },
                });
                if (!res.ok) throw Error();
                const blob = await res.blob();
                setEvidence(
                  URL.createObjectURL(blob) +
                    (blob.type === "video/mp4" ? "#.mp4?" : ""),
                );
                return;
              }
              const { url } = await api(token, undefined, "?evidence=" + r.id);
              setEvidence(url);
            })
          }
        >
          View evidence
        </button>
      </div>
    );
  }
  const [evidence, setEvidence] = useState("");
  return (
    <main>
      <Navbar />
      <section
        className={queue ? "pilot max-w-4xl" : "pilot max-w-xl staffEntry"}
      >
        <p className="eyebrow">CivicSafe · Staff only</p>
        <h1>Review desk</h1>
        <p role="status">{message}</p>
        <fieldset disabled={busy}>
          {!queue ? (
            <form className="panel" onSubmit={login}>
              <h2>Reviewer sign-in</h2>
              <p>
                Access is limited to the review team. To follow your own report,
                use <a href="/dashboard">private tracking</a>.
              </p>
              {local ? (
                <p>
                  Enter the local reviewer key from .civicsafe/reviewer.txt in
                  the project folder.
                </p>
              ) : (
                <label>
                  Staff email
                  <input
                    type="email"
                    name="email"
                    autoComplete="email"
                    readOnly={!!otpEmail}
                    required
                  />
                </label>
              )}
              {local ? (
                <label>
                  Local reviewer key
                  <input type="password" name="password" required />
                </label>
              ) : (
                otpEmail && (
                  <label>
                    Email code
                    <input
                      name="code"
                      autoComplete="one-time-code"
                      inputMode="numeric"
                      required
                    />
                  </label>
                )
              )}
              <button>
                {local
                  ? "Sign in"
                  : otpEmail
                    ? "Verify code"
                    : "Email me a code"}
              </button>
              {otpEmail && (
                <button
                  type="button"
                  onClick={() => {
                    setOtpEmail("");
                    setMessage("");
                  }}
                >
                  Start again
                </button>
              )}
            </form>
          ) : (
            <>
              <button
                onClick={() => run(async () => setQueue(await api(token)))}
              >
                Refresh
              </button>{" "}
              <button
                onClick={() => {
                  choose(null);
                  setToken("");
                  setQueue(null);
                  setEvidence("");
                  void client?.auth.signOut({ scope: "local" });
                }}
              >
                Sign out
              </button>
              {evidence && (
                <dialog
                  open
                  className="fixed inset-0 m-auto p-6 rounded-xl z-50 shadow-xl"
                >
                  <button
                    onClick={() => {
                      if (evidence.startsWith("blob:"))
                        URL.revokeObjectURL(evidence.split("#")[0]);
                      setEvidence("");
                    }}
                  >
                    Close
                  </button>
                  {evidence.includes(".mp4?") ? (
                    <video controls src={evidence} className="max-h-[65vh]" />
                  ) : (
                    <Image
                      width={900}
                      height={700}
                      unoptimized
                      alt="Report evidence"
                      src={evidence}
                      className="max-h-[65vh] object-contain"
                    />
                  )}
                </dialog>
              )}
              <nav className="support tools" aria-label="Reviewer queues">
                <a href="#reports">Reports ({queue.reports.length})</a>
                <a href="#cleanup">Cleanup proofs ({queue.proofs.length})</a>
                <a href="#messages">Messages ({queue.messages.length})</a>
              </nav>
              <ReviewerInsights
                key={
                  queue.incidents.map((i) => i.updated_at).join(",") +
                  queue.reports.length
                }
                reports={queue.reports}
                proofs={queue.proofs.length}
              />
              <h2 id="messages">Messages · {queue.messages.length}</h2>
              {queue.messages.map((m) => (
                <article key={m.id}>
                  <strong>{m.topic}</strong>
                  <p>{m.body}</p>
                  <button
                    onClick={() =>
                      run(async () => {
                        await api(token, { target: m.id, operation: "Handle" });
                        setQueue(await api(token));
                      })
                    }
                  >
                    Mark handled
                  </button>
                </article>
              ))}
              {xReady && (
                <button
                  onClick={() =>
                    run(async () => {
                      const response = await fetch("/api/social?network=x", {
                        method: "POST",
                        headers: { Authorization: "Bearer " + token },
                      });
                      if (!response.ok) throw Error();
                      setQueue(await api(token));
                    })
                  }
                >
                  Check X mentions
                </button>
              )}
              <details>
                <summary>Import a post from social media</summary>
                <ReportForm enabled staffToken={token} />
                <button
                  onClick={() => run(async () => setQueue(await api(token)))}
                >
                  Reload imported cases
                </button>
              </details>
              <h2 id="reports">Awaiting review · {queue.reports.length}</h2>
              {!queue.reports.length && (
                <article>
                  No reports waiting. <a href="/report">Submit a report</a> to
                  begin.
                </article>
              )}
              {queue.reports.map((r) => (
                <article key={r.id}>
                  <strong>
                    {r.source} · {r.category} · {r.area} ·{" "}
                    {new Date(r.created_at).toLocaleString("en-IN")}
                  </strong>
                  {entry(r)}
                  <p>
                    Check the pin is a public incident site and safe to publish
                    before creating a case.
                  </p>
                  {!r.owner_id ? (
                    <button onClick={() => act(r.id, "Claim")}>Claim</button>
                  ) : r.owner_id !== queue.staff ? (
                    <p>Assigned to another reviewer</p>
                  ) : (
                    <>
                      {["Approve", "Reject", "Release"].map((a) => (
                        <button key={a} onClick={() => act(r.id, a)}>
                          {a === "Approve" ? "Create incident" : a}
                        </button>
                      ))}
                      <label>
                        Or link to an existing incident
                        <select
                          value=""
                          onChange={(e) => {
                            if (
                              e.target.value &&
                              confirm(
                                "Link this report to the selected incident?",
                              )
                            )
                              act(r.id, "Link", e.target.value);
                          }}
                        >
                          <option value="">
                            Select after comparing evidence
                          </option>
                          {queue.incidents
                            .filter(
                              (i) =>
                                !i.sample &&
                                i.area === r.area &&
                                i.category === r.category &&
                                metres(
                                  i.latitude,
                                  i.longitude,
                                  r.latitude,
                                  r.longitude,
                                ) <= 20 &&
                                i.status !== "Confirmed resolved",
                            )
                            .map((i) => (
                              <option key={i.id} value={i.id}>
                                {i.id.slice(0, 8)} ·{" "}
                                {i.pilot_reports?.[0]?.description.slice(0, 60)}
                              </option>
                            ))}
                        </select>
                      </label>
                    </>
                  )}
                </article>
              ))}
              {decision && (
                <div className="veil">
                  <form
                    className="desk"
                    onSubmit={submitDecision}
                    role="dialog"
                    aria-label="Record decision"
                  >
                    <p className="eyebrow">
                      Case {decision.target.slice(0, 8)}
                    </p>
                    <h2>{decision.operation}</h2>
                    {decision.operation === "Forwarded" && (
                      <>
                        <p>
                          Record only a completed handoff. This does not send a
                          message.
                        </p>
                        <label>
                          Authority name (public)
                          <input name="office" maxLength={100} required />
                        </label>
                        <label>
                          Channel
                          <select name="channel">
                            <option>Municipal portal</option>
                            <option>Email</option>
                            <option>In person</option>
                            <option>Phone</option>
                          </select>
                        </label>
                        <label>
                          Official reference, if provided
                          <input name="reference" maxLength={120} />
                        </label>
                      </>
                    )}
                    <label>
                      Private notes · reason, source and date
                      <textarea name="detail" required maxLength={800} />
                    </label>
                    <button type="submit">Save decision</button>
                    <button type="button" onClick={() => choose(null)}>
                      Cancel
                    </button>
                    {message && <p role="alert">{message}</p>}
                  </form>
                </div>
              )}
              <h2 id="cleanup">
                Cases · {queue.proofs.length} cleanup submissions waiting
              </h2>
              <p>
                Record actions already taken. These buttons do not send
                messages.
              </p>
              {queue.incidents
                .slice()
                .sort(
                  (a, b) =>
                    Number(queue.proofs.some((p) => p.incident_id === b.id)) -
                    Number(queue.proofs.some((p) => p.incident_id === a.id)),
                )
                .map((i) => (
                  <article key={i.id}>
                    <strong>
                      {i.sample ? "DEMO · " : ""}
                      {i.id.slice(0, 8)} · {i.area} · {i.category} · {i.status}
                    </strong>
                    {i.status === "Forwarded" && (
                      <p>
                        Follow-up due{" "}
                        {new Date(
                          Date.parse(i.updated_at) + 7 * 86400000,
                        ).toLocaleDateString("en-IN", {
                          timeZone: "Asia/Kolkata",
                        })}{" "}
                        · Check for a response
                      </p>
                    )}
                    {i.pilot_reports?.map(entry)}
                    <p>
                      <a
                        href={"/cases/" + i.id}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Check public pin ↗
                      </a>{" "}
                      · {i.radius_m} m
                    </p>
                    {queue.proofs
                      .filter((p) => p.incident_id === i.id)
                      .map((p) => (
                        <ReviewProof
                          key={p.id}
                          item={p}
                          token={token}
                          decide={(accepted, share) =>
                            run(async () => {
                              await api(token, {
                                target: p.id,
                                operation: "Review proof",
                                accepted,
                                share,
                              });
                              setQueue(await api(token));
                            })
                          }
                        />
                      ))}
                    <details>
                      <summary>Action history</summary>
                      {queue.events
                        .filter((e) => e.incident_id === i.id)
                        .map((e, n) => (
                          <p key={n}>
                            {new Date(e.created_at).toLocaleString("en-IN")} ·{" "}
                            {e.action} {e.note}
                          </p>
                        ))}
                    </details>
                    {transitions[i.status]
                      ?.filter((a) => a !== "Confirmed resolved")
                      .map((a) => (
                        <button key={a} onClick={() => act(i.id, a)}>
                          Record {a}
                        </button>
                      ))}
                  </article>
                ))}
            </>
          )}
        </fieldset>
      </section>
    </main>
  );
}
