"use client";
import ReportForm from "../report/ReportForm";
import ReviewProof, { Proof } from "./ReviewProof";
import {
  candidates,
  MatchPanel,
  ContactFields,
  type Records,
} from "./Investigation";
import Image from "next/image";
import { useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { transitions } from "@/lib/pilot";
import Workspace from "./Workspace";
import Navbar from "../components/Navbar";
type Entry = {
  id: string;
  description: string;
  latitude: number;
  longitude: number;
};
export type Queue = Records & {
  dispatches: import("@/lib/portals").Dispatch[];
  plans: {
    id: string;
    incident_id: string;
    day: string;
    alias: string;
    kind: string;
  }[];
  support: Record<string, number>;
  instagram: { webhook: boolean; account: boolean; media: boolean };
  team: { id: string; name: string }[];
  proofs: Proof[];
  staff: string;
  messages: { id: string; topic: string; body: string }[];
  events: {
    actor: string;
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
    owner_id: string | null;
    priority: string;
    revision: number;
    authority: string | null;
    created_at: string;
    updated_at: string;
    sample: boolean;
    category: string;
    latitude: number;
    longitude: number;
    radius_m: number;
    pilot_reports: Entry[];
  }[];
};
class DeskError extends Error {}
export default function Admin({
  local,
  xReady,
  intake,
  passwordLogin,
}: {
  local: boolean;
  intake: boolean;
  passwordLogin: boolean;
  xReady?: boolean;
}) {
  const [token, setToken] = useState(""),
    [queue, setQueue] = useState<Queue | null>(null),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const [usePassword, togglePassword] = useState(false);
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
    } catch (err) {
      setMessage(
        err instanceof DeskError
          ? err.message
          : "Request failed. Check access and refresh.",
      );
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
    if (!r.ok)
      throw new DeskError(
        (await r.json().catch(() => null))?.message || "Review request failed.",
      );
    return r.json();
  }
  useEffect(() => {
    const clear = () => setMessage("");
    window.addEventListener("hashchange", clear);
    return () => window.removeEventListener("hashchange", clear);
  }, []);
  function login(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    run(async () => {
      if (!client) {
        const key = String(f.get("password")).trim();
        setQueue(await api(key));
        setToken(key);
        return;
      }
      const email = String(f.get("email")).trim();
      if (!otpEmail && !usePassword) {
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
      const { data, error } = usePassword
        ? await client.auth.signInWithPassword({
            email,
            password: String(f.get("password")),
          })
        : await client.auth.verifyOtp({
            email: otpEmail,
            token: String(f.get("code")).trim(),
            type: "email",
          });
      if (error || !data.session) {
        setMessage(
          usePassword
            ? "Password sign-in failed. Check your details or use an email code."
            : "Invalid or expired code. Request a new code.",
        );
        return;
      }
      setOtpEmail("");
      const key = data.session.access_token;
      try {
        setQueue(await api(key));
        setToken(key);
      } catch (err) {
        await client.auth.signOut({ scope: "local" });
        setMessage(
          err instanceof DeskError
            ? err.message
            : "Reviewer access requires enrollment by the project owner. Sign in again after enrollment.",
        );
      }
    });
  }
  const [decision, choose] = useState<{
    target: string;
    operation: string;
  } | null>(null);
  function act(target: string, operation: string, related?: string) {
    if (operation === "Contact offline") {
      choose({ target, operation: "Forwarded" });
      return;
    }
    if (operation === "Approve" && queue) {
      const report = queue.reports.find((r) => r.id === target);
      if (
        report &&
        candidates(queue, report, local).length &&
        !confirm(
          "A nearby case may match. Have you checked the evidence and confirmed this is a separate issue?",
        )
      )
        return;
    }
    if (!["Claim", "Release", "Link", "Approve"].includes(operation)) {
      choose({ target, operation });
      return;
    }
    run(async () => {
      await api(token, { target, operation, related });
      const updated: Queue = await api(token);
      setQueue(updated);
      if (operation === "Approve" || operation === "Link") {
        const match = updated.incidents.find((i) =>
          i.pilot_reports.some((r) => r.id === target),
        );
        window.location.hash = match ? "cases/" + match.id : "cases";
      }
    });
  }
  function submitDecision(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!decision) return;
    const form = new FormData(event.currentTarget);
    const office = String(form.get("office") ?? "").trim();
    const detail = String(form.get("detail") || "").trim();
    run(async () => {
      const contact = ["Forwarded", "Reminder", "Escalation"].includes(
        decision.operation,
      );
      await api(
        token,
        contact
          ? {
              ...Object.fromEntries(form),
              ...decision,
              operation:
                decision.operation === "Forwarded"
                  ? "Handoff"
                  : decision.operation,
              completed: form.has("completed"),
            }
          : { ...decision, office, detail },
      );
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
  useEffect(
    () => () => {
      if (evidence.startsWith("blob:"))
        URL.revokeObjectURL(evidence.split("#")[0]);
    },
    [evidence],
  );
  return (
    <main>
      {!queue && <Navbar />}
      <section
        className={queue ? "pilot adminShell" : "pilot max-w-xl staffEntry"}
      >
        {!queue && (
          <>
            <p className="eyebrow">CivicSafe · Staff only</p>
            <h1>Review desk</h1>
            <p role="status">{message}</p>
          </>
        )}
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
                  Use reviewer.txt in the local data folder. No email code is
                  needed.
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
              {local || usePassword ? (
                <label>
                  {local ? "Local reviewer key" : "Staff password"}
                  <input
                    type="password"
                    autoComplete="current-password"
                    name="password"
                    required
                  />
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
                {local || usePassword
                  ? "Sign in"
                  : otpEmail
                    ? "Verify code"
                    : "Email me a code"}
              </button>
              {passwordLogin && !otpEmail && (
                <button
                  type="button"
                  onClick={() => {
                    togglePassword(!usePassword);
                    setMessage("");
                  }}
                >
                  {usePassword ? "Use email code" : "Use password"}
                </button>
              )}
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
              <Workspace
                token={token}
                queue={queue}
                act={act}
                save={(data, done) =>
                  run(async () => {
                    await api(token, data);
                    setQueue(await api(token));
                    done?.();
                    setMessage("Changes saved.");
                  })
                }
                intake={intake}
                local={local}
                busy={busy}
                message={message}
                actions={
                  <>
                    {" "}
                    <button
                      onClick={() =>
                        run(async () => setQueue(await api(token)))
                      }
                    >
                      Refresh
                    </button>{" "}
                    <button
                      onClick={() => {
                        history.replaceState(null, "", location.pathname);
                        choose(null);
                        setToken("");
                        setQueue(null);
                        setEvidence("");
                        void client?.auth.signOut({ scope: "local" });
                      }}
                    >
                      Sign out
                    </button>
                  </>
                }
                account={
                  <>
                    {" "}
                    {passwordLogin && !usePassword && (
                      <details>
                        <summary>Set a reviewer password</summary>
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            const form = e.currentTarget;
                            const fields = new FormData(form);
                            const password = String(fields.get("newPassword"));
                            if (password !== fields.get("repeat")) {
                              setMessage("Passwords must match.");
                              return;
                            }
                            run(async () => {
                              if (!client) return;
                              const { error } = await client.auth.updateUser({
                                password,
                              });
                              form.reset();
                              setMessage(
                                error
                                  ? "Could not update password. Sign in again with a fresh code and retry."
                                  : "Password saved. Choose Use password next time you sign in.",
                              );
                            });
                          }}
                        >
                          <p>
                            This changes your Supabase account password. Use a
                            unique password of at least 15 characters.
                          </p>
                          <label>
                            New password
                            <input
                              type="password"
                              name="newPassword"
                              minLength={15}
                              autoComplete="new-password"
                              required
                            />
                          </label>
                          <label>
                            Repeat password
                            <input
                              type="password"
                              name="repeat"
                              minLength={15}
                              autoComplete="new-password"
                              required
                            />
                          </label>
                          <button>Save password</button>
                        </form>
                      </details>
                    )}
                  </>
                }
                messages={
                  <>
                    {" "}
                    {queue.messages.map((m) => (
                      <article key={m.id}>
                        <strong>{m.topic}</strong>
                        <p>{m.body}</p>
                        <button
                          onClick={() =>
                            run(async () => {
                              await api(token, {
                                target: m.id,
                                operation: "Handle",
                              });
                              setQueue(await api(token));
                            })
                          }
                        >
                          Mark handled
                        </button>
                      </article>
                    ))}
                  </>
                }
                inbox={
                  <>
                    {" "}
                    {xReady && (
                      <button
                        onClick={() =>
                          run(async () => {
                            const response = await fetch(
                              "/api/social?network=x",
                              {
                                method: "POST",
                                headers: { Authorization: "Bearer " + token },
                              },
                            );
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
                      <div className="planBox">
                        <h3>Instagram · @civicsafe</h3>
                        <p>
                          Configuration only. Check delivery with a real mention
                          after connection.
                        </p>
                        {Object.entries({
                          Webhook: queue.instagram.webhook,
                          Account: queue.instagram.account,
                          "Media access": queue.instagram.media,
                        }).map(([k, v]) => (
                          <p key={k}>
                            {k} · {v ? "Configured" : "Missing settings"}
                          </p>
                        ))}
                        <p>
                          Webhook endpoint <code>/api/social</code>
                        </p>
                        <p>
                          Supported caption format{" "}
                          <code>
                            @civicsafe Garbage dumping pin: 19.06000,72.83600
                          </code>
                        </p>
                        <p>
                          Use a public incident pin only. Missing media or
                          location goes to Messages for manual checks. Never
                          include a reporter’s handle in case notes.
                        </p>
                      </div>
                      <ReportForm enabled staffToken={token} />
                      <button
                        onClick={() =>
                          run(async () => setQueue(await api(token)))
                        }
                      >
                        Reload imported cases
                      </button>
                    </details>
                  </>
                }
                assign={(i, owner, priority) =>
                  run(async () => {
                    await api(token, {
                      operation: "Assign",
                      target: i.id,
                      owner,
                      priority,
                      revision: i.revision,
                    });
                    setQueue(await api(token));
                    setMessage("Assignment saved.");
                  })
                }
                report={(r) => (
                  <article key={r.id}>
                    <strong>
                      <span className="tag blue">{r.source}</span> {r.category}{" "}
                      · {r.area} ·{" "}
                      <span className="tag amber">
                        {!r.owner_id
                          ? "Unclaimed"
                          : r.owner_id === queue.staff
                            ? "Assigned to you"
                            : queue.team.find((t) => t.id === r.owner_id)
                                ?.name || "Assigned"}
                      </span>{" "}
                      {new Date(r.created_at).toLocaleString("en-IN")}
                    </strong>
                    {entry(r)}
                    <MatchPanel
                      q={queue}
                      r={r}
                      practice={local}
                      entry={entry}
                      link={(id) => act(r.id, "Link", id)}
                    />
                    <p>
                      Check the pin is a public incident site and safe to
                      publish before creating a case.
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
                      </>
                    )}
                  </article>
                )}
                incident={(i) => (
                  <article key={i.id}>
                    <strong>
                      {i.sample ? "DEMO · " : ""}
                      {i.id.slice(0, 8)} · {i.area} · {i.category} · {i.status}
                    </strong>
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
                          original={i.pilot_reports[0]?.id}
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

                    {transitions[i.status]
                      ?.filter((a) => a !== "Confirmed resolved")
                      .map((a) =>
                        a === "Forwarded" ? (
                          <a
                            key={a}
                            className="primary"
                            href={"#authorities/" + i.id}
                          >
                            File with authority
                          </a>
                        ) : (
                          <button key={a} onClick={() => act(i.id, a)}>
                            Record {a}
                          </button>
                        ),
                      )}
                  </article>
                )}
              >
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
                      <h2>
                        {decision.operation === "Forwarded"
                          ? "Record offline contact"
                          : decision.operation}
                      </h2>
                      {["Forwarded", "Reminder", "Escalation"].includes(
                        decision.operation,
                      ) && (
                        <ContactFields
                          local={local}
                          q={queue}
                          i={
                            queue.incidents.find(
                              (i) => i.id === decision.target,
                            )!
                          }
                          step={
                            decision.operation === "Forwarded"
                              ? "Handoff"
                              : decision.operation
                          }
                        />
                      )}
                      <label>
                        Private notes · reason, source and date
                        <textarea
                          name="detail"
                          required
                          minLength={3}
                          maxLength={800}
                        />
                      </label>
                      <button type="submit">Save decision</button>
                      <button type="button" onClick={() => choose(null)}>
                        Cancel
                      </button>
                      {message && <p role="alert">{message}</p>}
                    </form>
                  </div>
                )}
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
              </Workspace>
            </>
          )}
        </fieldset>
      </section>
    </main>
  );
}
