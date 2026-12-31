"use client";
import { useState } from "react";
import type { Queue } from "./ReviewDesk";
import type { Save } from "./Investigation";
import {
  packet,
  portals,
  routes,
  receiptOK,
  type Route,
  type Dispatch,
} from "@/lib/portals";
import { shortId, metres } from "@/lib/community";
import { transitions } from "@/lib/pilot";
import Attachment from "./Attachment";
import DirectFiling from "./DirectFiling";
type Props = {
  q: Queue;
  focus: string;
  save: Save;
  local: boolean;
  token: string;
  now: number;
  act: (id: string, command: string) => void;
};
type Incident = Queue["incidents"][number];
function stamp(t: string) {
  return (
    new Date(t).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) + " IST"
  );
}
function officeFor(q: Queue, r: Route) {
  return q.offices.find((o) => o.contact === portals[r].contact && o.active);
}
export function RouteList({ q, save }: { q: Queue; save: Save }) {
  return (
    <section className="forward">
      <h2>Official filing destinations</h2>
      <p>
        Directory setup only. No complaint is sent. Check agency ownership for
        each location.
      </p>
      {routes.map((r) => {
        const a = portals[r],
          office = officeFor(q, r);
        return (
          <div className="opsRow" key={r}>
            <span>
              <strong>{a.name}</strong>
              <small>
                {new URL(a.contact).hostname} · {a.department}
              </small>
            </span>
            {office ? (
              <b>Ready</b>
            ) : q.offices.some((o) => o.contact === a.contact) ? (
              <span>Restore archived office</span>
            ) : (
              <button
                onClick={() =>
                  save({
                    operation: "Office added",
                    target: crypto.randomUUID(),
                    name: a.name,
                    department: a.department,
                    contact: a.contact,
                    ward: "ALL",
                    tier: "City",
                    revision: 0,
                  })
                }
              >
                Add {r === "bmc" ? "BMC MARG" : a.name} to directory
              </button>
            )}
          </div>
        );
      })}
    </section>
  );
}
export default function Forwarding(props: Props) {
  const { q, focus, local, save, act } = props;
  const [stage, filter] = useState("Active"),
    [query, search] = useState("");
  const latest = new Map(
    [...q.dispatches].reverse().map((d) => [d.incident_id, d]),
  );
  const i = q.incidents.find((c) => c.id === focus);
  if (!i) {
    const list = q.incidents
      .map((c) => ({ c, d: latest.get(c.id) }))
      .filter(({ c, d }) => d?.phase === "Filed" || c.status === "Verified")
      .filter(
        ({ c, d }) =>
          (stage === "All" ||
            (stage === "Active"
              ? d?.phase !== "Filed"
              : stage === (d?.phase || "Ready"))) &&
          [shortId(c.id), c.area, c.category, d?.reference, d?.office]
            .join(" ")
            .toLowerCase()
            .includes(query.trim().toLowerCase()),
      );
    return (
      <section className="forward">
        <h2>Forwarding queue · {list.length}</h2>
        <p>
          Reserve one verified case at a time. Check any uncertain filing before
          trying again. Earlier handoffs without an attempt are in Cases.
        </p>
        <div className="filters">
          <label>
            Filing stage
            <select value={stage} onChange={(e) => filter(e.target.value)}>
              {[
                "Active",
                "Ready",
                "Reserved",
                "Uncertain",
                "Failed",
                "Filed",
                "All",
              ].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            Find a filing
            <input
              type="search"
              value={query}
              placeholder="Case, ward or receipt"
              onChange={(e) => search(e.target.value)}
            />
          </label>
        </div>
        {list.map(({ c, d }) => (
          <a className="opsRow" key={c.id} href={"#authorities/" + c.id}>
            <span>
              <strong>
                {c.area} · {c.category}
              </strong>
              <small>
                {shortId(c.id)} · {d?.office || "Confirm jurisdiction"}{" "}
                {d?.reference}
              </small>
            </span>
            <b>{d?.phase || "Ready"} →</b>
          </a>
        ))}
        {!list.length && <p>No matching filings.</p>}
      </section>
    );
  }
  const attempts = q.dispatches.filter((d) => d.incident_id === i.id),
    current = attempts[0],
    test = local || i.sample;
  return (
    <section className="forward">
      <a href="#authorities/queue">← Forwarding queue</a>
      <h2>
        {shortId(i.id)} · {i.category}
      </h2>
      <p>
        {i.area} · {i.status} ·{" "}
        <a href={"#cases/" + i.id}>Inspect pin and evidence</a>
      </p>
      {test && (
        <p className="routeAlert">
          Practice only. Live portal links are disabled.
        </p>
      )}
      {current && current.phase !== "Failed" ? (
        <Work
          key={current.id + current.changed_at}
          {...props}
          i={i}
          d={current}
        />
      ) : i.status === "Verified" ? (
        <>
          <Start q={q} i={i} save={save} />
          <button type="button" onClick={() => act(i.id, "Contact offline")}>
            Record completed phone, email or in-person contact
          </button>
        </>
      ) : (
        <p>Check existing case history before contacting this office again.</p>
      )}
      {attempts.length > 0 && (
        <details>
          <summary>Filing history ({attempts.length})</summary>
          {attempts.map((d) => (
            <p key={d.id}>
              {stamp(d.created_at)} · {d.office} · {d.phase} · {d.reason}
            </p>
          ))}
          {q.journal
            .filter(
              (j) => j.incident_id === i.id && j.note.startsWith("Portal "),
            )
            .map((j) => (
              <p key={j.id}>
                {stamp(j.created_at)} · {j.note}
              </p>
            ))}
        </details>
      )}
    </section>
  );
}
function Start({ q, i, save }: { q: Queue; i: Incident; save: Save }) {
  const [site, set] = useState(""),
    [route, choose] = useState<Route | "">("");
  const office = route && officeFor(q, route);
  const other = q.incidents.filter(
    (c) =>
      c.id !== i.id &&
      c.status !== "Confirmed resolved" &&
      c.category === i.category &&
      c.latitude != null &&
      c.longitude != null &&
      metres(c.latitude, c.longitude, i.latitude, i.longitude) <= 30,
  );
  if (i.latitude == null || i.longitude == null)
    return <p>Verify the incident location before filing.</p>;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!office) return;
        save({
          operation: "Reserve",
          target: i.id,
          office: office.id,
          revision: office.revision,
          updated: i.updated_at,
          route,
          site,
          confirmed: true,
          detail: new FormData(e.currentTarget).get("detail"),
        });
      }}
    >
      <h3>1 · Confirm jurisdiction</h3>
      {other.length > 0 && (
        <div className="routeAlert">
          Similar cases within 30 m. Check for an existing complaint first.{" "}
          {other.map((c) => (
            <a href={"#cases/" + c.id} key={c.id}>
              {shortId(c.id)} · {c.status}{" "}
            </a>
          ))}
        </div>
      )}
      <label>
        Who maintains this site?
        <select
          required
          value={site}
          onChange={(e) => {
            set(e.target.value);
            choose(
              routes.find((r) => portals[r].site === e.target.value) || "",
            );
          }}
        >
          <option value="">Confirm ownership first</option>
          <option value="Street">
            BMC street, public bin or municipal space
          </option>
          <option value="Station">Indian Railways station premises</option>
          <option value="State asset">
            Verified Maharashtra department asset
          </option>
          <option value="Other">Other or unclear ownership</option>
        </select>
      </label>
      {site === "Other" && (
        <p className="routeAlert">
          Pause for ownership checks. A railway station, metro station and
          approach road may have different operators. Use the directory for
          another verified office.
        </p>
      )}
      {site && (
        <>
          <label>
            Filing destination
            <select
              required
              value={route}
              onChange={(e) => choose(e.target.value as Route | "")}
            >
              <option value="">Choose only after verification</option>
              {routes.map((r) => (
                <option key={r} value={r}>
                  {portals[r].name}
                </option>
              ))}
            </select>
          </label>
          {route && (
            <div key={site + route}>
              <p>{portals[route].help}</p>
              {office ? (
                <>
                  <label>
                    Private routing reason{" "}
                    {site !== portals[route].site
                      ? "· explain override (15 characters minimum)"
                      : ""}
                    <input
                      name="detail"
                      required
                      minLength={site !== portals[route].site ? 15 : 3}
                      maxLength={600}
                      placeholder="How did you verify responsibility?"
                    />
                  </label>
                  <label className="check">
                    <input type="checkbox" required />I checked the pin,
                    responsible office and existing complaints. This is a
                    separate incident.
                  </label>
                  <button>Reserve for filing</button>
                </>
              ) : (
                <a href="#authorities">
                  Set up or restore this portal in Directory →
                </a>
              )}
            </div>
          )}
        </>
      )}
    </form>
  );
}
function Work({
  i,
  d,
  q,
  now,
  save,
  token,
  local,
}: Props & { i: Incident; d: Dispatch }) {
  const [action, select] = useState(d.phase === "Filed" ? "Reconcile" : "File"),
    [candidate, suggest] = useState(""),
    [copied, notify] = useState(""),
    [err, error] = useState("");
  const filed = d.phase === "Filed",
    mine = d.actor === q.staff,
    held = !filed && !mine,
    practice = local || i.sample,
    portal = portals[d.route];
  const bundle = packet(i, d.route, practice);
  const active = q.offices.some(
    (o) => o.id === d.office_id && o.contact === portal.contact && o.active,
  );
  const preparing = d.phase === "Reserved" && mine && active;
  const command = held ? "Take over" : action;
  return (
    <>
      <div className="portalGuide">
        <strong>
          {d.office} · {d.phase}
        </strong>
        <p>{portal.help}</p>
        {d.reference && (
          <p>
            Complaint ID <strong>{d.reference}</strong> ·{" "}
            {d.checked_at
              ? "Last checked " + stamp(d.checked_at)
              : "Awaiting first check"}
          </p>
        )}
        {held ? (
          <p>
            Reserved by{" "}
            {q.team.find((t) => t.id === d.actor)?.name || "another reviewer"}.
            Contact them before taking over. A takeover puts the case on hold
            for a status check.
          </p>
        ) : !active ? (
          <p>Directory changed. Recheck responsibility before proceeding.</p>
        ) : (
          !practice && (
            <a target="_blank" rel="noreferrer" href={portal.contact}>
              {preparing ? "Open official portal" : "Check existing complaint"}{" "}
              ↗
            </a>
          )
        )}
      </div>
      {held && now - Date.parse(d.changed_at) < 1800000 ? (
        <p>Takeover is available after 30 minutes.</p>
      ) : (
        <>
          {preparing && (
            <>
              <h3>2 · Prepare the complaint</h3>
              <p>
                Complete OTP and submission yourself. Use an authorised contact,
                never a reporter’s details. If interrupted, check for a receipt
                before retrying.
              </p>
              <textarea
                rows={5}
                readOnly
                aria-label="Complaint for the authority"
                value={bundle.fields.description}
                onFocus={(e) => e.target.select()}
              />
              <div>
                {Object.entries(bundle.fields).map(
                  ([k, v]) =>
                    v && (
                      <button
                        type="button"
                        key={k}
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(v);
                            notify("Copied " + k);
                          } catch {
                            notify("Copy manually: " + v);
                          }
                        }}
                      >
                        Copy {k}
                      </button>
                    ),
                )}
              </div>
              <p role="status">{copied}</p>
              <DirectFiling
                d={d}
                practice={practice}
                token={token}
                receive={(value) => {
                  suggest(value);
                  select("File");
                  error("");
                }}
              />
              <Attachment
                token={token}
                ids={i.pilot_reports.map((r) => r.id)}
                local={local}
                code={shortId(i.id)}
              />
            </>
          )}
          {d.phase === "Uncertain" && (
            <p className="routeAlert">
              Do not submit again. Search portal history or contact support.
              Recover the ID or confirm there is no complaint.
            </p>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const data = Object.fromEntries(new FormData(e.currentTarget));
              const reference = String(data.reference || "")
                .trim()
                .toUpperCase();
              if (command === "File" && !receiptOK(reference))
                return error(
                  "Use the official ID, 4–60 characters including a digit. Letters, numbers, slash, underscore and hyphen only.",
                );
              if (
                command === "File" &&
                q.dispatches.some(
                  (x) => x.route === d.route && x.reference === reference,
                )
              )
                return error(
                  "Receipt already linked. Search the forwarding queue before proceeding.",
                );
              if (filed && reference !== d.reference)
                return error("The ID must match this filing.");
              error("");
              save({
                ...data,
                target: i.id,
                operation: command,
                confirmed: true,
                reference,
                attempt: d.id,
                changed: d.changed_at,
                status: i.status,
              });
            }}
          >
            <h3>
              {held
                ? "Verify before takeover"
                : filed
                  ? "Check the authority response"
                  : "3 · Record the result"}
            </h3>
            {!filed && !held && (
              <label>
                Portal result
                <select
                  value={action}
                  onChange={(e) => {
                    select(e.target.value);
                    error("");
                  }}
                >
                  <option value="File">Submitted · receipt available</option>
                  {d.phase === "Reserved" && (
                    <option value="Uncertain">
                      Uncertain · check before retry
                    </option>
                  )}
                  <option value="Failed">
                    Confirmed no submission · release
                  </option>
                </select>
              </label>
            )}
            <div key={command + candidate}>
              {(filed || command === "File") && (
                <label>
                  {candidate && "Returned by helper · verify before saving. "}
                  Official complaint ID
                  <input
                    name="reference"
                    defaultValue={candidate}
                    autoComplete="off"
                    required
                    minLength={4}
                    maxLength={60}
                  />
                </label>
              )}
              {filed && (
                <label>
                  Portal status
                  <select name="outcome">
                    <option>No change</option>
                    {transitions[i.status]
                      ?.filter(
                        (a) => !["Confirmed resolved", "Forwarded"].includes(a),
                      )
                      .map((a) => (
                        <option key={a}>{a}</option>
                      ))}
                  </select>
                </label>
              )}
              <label>
                Private note · source and result
                <textarea
                  required
                  minLength={3}
                  maxLength={600}
                  name="detail"
                />
              </label>
              <label className="check">
                <input type="checkbox" name="completed" required />
                {command === "Failed"
                  ? "I checked the portal and confirmed nothing was filed."
                  : held
                    ? "I coordinated with the previous reviewer and will check the portal first."
                    : command === "Uncertain"
                      ? "I will check this attempt before retrying."
                      : "I verified this receipt and result against the official portal."}
              </label>
              {err && <p role="alert">{err}</p>}
              <button>
                {filed
                  ? "Save status check"
                  : held
                    ? "Take over for review"
                    : command === "File"
                      ? "Save filing"
                      : "Save attempt"}
              </button>
            </div>
          </form>
        </>
      )}
    </>
  );
}
