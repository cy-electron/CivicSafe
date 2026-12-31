"use client";
import { Complaint, TrackTicket, url } from "./Portal";
import dynamic from "next/dynamic";
import { useState, type ReactNode } from "react";
import { metres, shortId } from "@/lib/community";
import type { Queue } from "./ReviewDesk";
const CaseMap = dynamic(() => import("../components/CaseMap"), { ssr: false });
export type Office = {
  id: string;
  name: string;
  department: string;
  ward: string;
  contact: string;
  tier: string;
  revision: number;
  active: boolean;
};
export type Records = {
  offices: Office[];
  schedule: {
    incident_id: string;
    next_step: string;
    due_at: string;
    last_office: string | null;
  }[];
  journal: {
    id: number;
    action: string;
    note: string;
    office: string | null;
    office_id: string | null;
    actor: string;
    incident_id: string | null;
    created_at: string;
    channel: string | null;
    reference: string | null;
  }[];
  origins: Record<string, { created_at: string; source: string }>;
  evidenceLog: {
    incident_id: string;
    created_at: string;
    distance_m: number;
    publish: boolean;
    decision: string;
  }[];
};
type Case = Queue["incidents"][number];
type Report = Queue["reports"][number];
export type Save = (data: Record<string, unknown>, done?: () => void) => void;
const stamp = (v: string) =>
  new Date(v).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  }) + " IST";
const terms = (s: string) =>
  new Set(
    s
      .toLowerCase()
      .match(/[\p{L}\p{N}]{3,}/gu)
      ?.filter(
        (w) =>
          !["the", "and", "for", "near", "demo", "this", "from"].includes(w),
      ),
  );
function similarity(a: Set<string>, s: string) {
  const b = terms(s);
  return (
    [...a].filter((w) => b.has(w)).length /
    Math.max(1, new Set([...a, ...b]).size)
  );
}
export function candidates(q: Queue, r: Report, practice: boolean) {
  const a = terms(r.description);
  return q.incidents
    .flatMap((i) => {
      if (
        i.category !== r.category ||
        i.status === "Confirmed resolved" ||
        (!practice && i.sample) ||
        i.latitude == null ||
        i.longitude == null
      )
        return [];
      const distance = metres(i.latitude, i.longitude, r.latitude, r.longitude);
      if (distance > 20) return [];
      const overlap = i.pilot_reports.reduce(
        (m, x) => Math.max(m, similarity(a, x.description)),
        0,
      );
      const hours =
        Math.abs(Date.parse(i.created_at) - Date.parse(r.created_at)) / 3600000;
      const rank =
        0.55 * (1 - distance / 20) + 0.3 * overlap + 0.15 / (1 + hours / 48);
      return [
        { i, distance, overlap, hours, rank, eligible: i.area === r.area },
      ];
    })
    .sort((a, b) => Number(b.eligible) - Number(a.eligible) || b.rank - a.rank);
}
export function MatchPanel({
  q,
  r,
  practice,
  entry,
  link,
}: {
  q: Queue;
  r: Report;
  practice: boolean;
  entry: (e: Case["pilot_reports"][number]) => ReactNode;
  link: (id: string) => void;
}) {
  const options = candidates(q, r, practice);
  const pending = q.reports.filter(
    (x) =>
      x.id !== r.id &&
      r.category === x.category &&
      metres(x.latitude, x.longitude, r.latitude, r.longitude) <= 20,
  );
  if (!options.length && !pending.length) return null;
  return (
    <section className="matchBox">
      <h3>Possible duplicates</h3>
      <p>
        Same issue category within 20 m. Compare the site and evidence before
        linking. Linking expands the cleanup radius to 30 m.
      </p>
      {options.map(({ i, distance, overlap, hours, eligible }, n) => (
        <details key={i.id} open={n === 0}>
          <summary>
            {shortId(i.id)} · {i.area} · {distance.toFixed(1)} m away ·{" "}
            {i.status}
          </summary>
          <p>
            {i.pilot_reports.length
              ? Math.round(100 * overlap) + "% shared wording"
              : "No text comparison"}{" "}
            · {Math.round(hours)} hours between case creation and report ·{" "}
            <a href={"#cases/" + i.id}>Investigate case</a>
          </p>
          {i.pilot_reports.map(entry)}
          {!eligible ? (
            <p>Different area label. Review separately.</p>
          ) : r.owner_id === q.staff ? (
            <button
              onClick={() => {
                if (
                  confirm(
                    "Link to " +
                      shortId(i.id) +
                      "? This groups both reports under one public case.",
                  )
                )
                  link(i.id);
              }}
            >
              Link to {shortId(i.id)}
            </button>
          ) : (
            <small>Claim this report to link it.</small>
          )}
        </details>
      ))}
      {pending.map((x) => (
        <details key={x.id}>
          <summary>
            Nearby pending report · {x.area} · {x.source}
          </summary>
          {entry(x)}
          <p>Review one first, then compare the other with the created case.</p>
        </details>
      ))}
    </section>
  );
}
function EditOffice({
  office: o,
  save,
  close,
}: {
  office?: Office;
  save: Save;
  close: () => void;
}) {
  return (
    <form
      className="officeForm"
      onSubmit={(e) => {
        e.preventDefault();
        save(
          {
            ...Object.fromEntries(new FormData(e.currentTarget)),
            operation: o ? "Office updated" : "Office added",
            target: o?.id || crypto.randomUUID(),
            revision: o?.revision || 0,
          },
          close,
        );
      }}
    >
      <h3>{o ? "Edit authority" : "New authority"}</h3>
      <label>
        Public office name
        <input
          name="name"
          required
          minLength={2}
          maxLength={100}
          defaultValue={o?.name}
        />
      </label>
      <label>
        Ward or All
        <input name="ward" required maxLength={40} defaultValue={o?.ward} />
      </label>
      <label>
        Department
        <input
          name="department"
          required
          minLength={2}
          maxLength={80}
          defaultValue={o?.department}
        />
      </label>
      <label>
        Office level
        <select name="tier" defaultValue={o?.tier}>
          <option>Ward</option>
          <option>Supervisor</option>
          <option>City</option>
        </select>
      </label>
      <label>
        Contact details · staff only
        <input
          required
          minLength={3}
          name="contact"
          maxLength={180}
          defaultValue={o?.contact}
        />
      </label>
      <div>
        <button>Save office</button>
        <button type="button" onClick={close}>
          Cancel
        </button>
      </div>
    </form>
  );
}
export function Directory({ q, save }: { q: Queue; save: Save }) {
  const [editing, edit] = useState(""),
    [query, search] = useState(""),
    [archived, archive] = useState(false);
  const list = q.offices.filter(
    (o) =>
      o.active !== archived &&
      [o.name, o.department, o.ward, o.tier, o.contact]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <section>
        <h2>Authority directory</h2>

        <p>
          Only the office name is public after handoff. Verify contact details
          before use.
        </p>
        <input
          type="search"
          aria-label="Search directory"
          value={query}
          placeholder="Find a ward, department or office"
          onChange={(e) => search(e.target.value)}
        />
        <button onClick={() => edit("new")}>Add authority</button>
        <button
          onClick={() => {
            archive(!archived);
            edit("");
          }}
        >
          {archived ? "Active offices" : "Archived offices"}
        </button>
        {editing && (
          <EditOffice
            key={editing}
            office={q.offices.find((o) => o.id === editing)}
            close={() => {
              edit("");
              search("");
              archive(false);
            }}
            save={save}
          />
        )}
      </section>
      {!list.length && <p>No matching offices.</p>}
      {list.map((o) => (
        <article key={o.id}>
          <span className="tag blue">
            {o.tier} · {o.ward}
          </span>
          <h3>{o.name}</h3>
          <p>
            {o.department} · {o.contact}
          </p>
          <small>
            {
              q.journal.filter((j) => j.office_id === o.id && j.incident_id)
                .length
            }{" "}
            contacts recorded
          </small>
          <br />
          {o.active && (
            <button
              onClick={() => {
                edit(o.id);
                window.scrollTo(0, 0);
              }}
            >
              Edit office
            </button>
          )}
          <button
            onClick={() => {
              if (confirm((o.active ? "Archive " : "Restore ") + o.name + "?"))
                save(
                  {
                    target: o.id,
                    operation: o.active ? "Office archived" : "Office restored",
                    revision: o.revision,
                  },
                  () => edit(""),
                );
            }}
          >
            {o.active ? "Archive" : "Restore"}
          </button>
        </article>
      ))}
    </>
  );
}
export function Followups({ q, now }: { q: Queue; now: number }) {
  const [view, filter] = useState("All");
  const list = q.schedule.filter(
    (t) =>
      view === "All" ||
      (view === "Upcoming"
        ? Date.parse(t.due_at) > now
        : Date.parse(t.due_at) <= now && view === t.next_step),
  );
  return (
    <section>
      <h2>Contact deadlines</h2>
      <p>
        Follow up after 7 days without progress, or 24 hours for disputes. After
        contact, escalate every 72 hours until status changes. All contact is
        manual.
      </p>
      <select
        aria-label="Deadline filter"
        value={view}
        onChange={(e) => filter(e.target.value)}
      >
        <option>All</option>
        <option value="Reminder">Reminders due</option>
        <option value="Escalation">Escalations due</option>
        <option>Upcoming</option>
      </select>
      {!list.length && <p>Nothing scheduled in this view.</p>}
      {list.map((t) => {
        const i = q.incidents.find((c) => c.id === t.incident_id)!;
        const late = Date.parse(t.due_at) <= now;
        return (
          <a key={i.id} className="opsRow" href={"#cases/" + i.id}>
            <span>
              <strong>
                {shortId(i.id)} · {i.area}
              </strong>
              <small>
                {i.category} · {i.status} ·{" "}
                {i.authority || "No recorded office"}
              </small>
              <small>{stamp(t.due_at)}</small>
            </span>
            <span className={"tag " + (late ? "red" : "blue")}>
              {t.next_step} {late ? "due" : "scheduled"}
            </span>
          </a>
        );
      })}
    </section>
  );
}
export function ContactFields({
  q,
  i,
  step,
  local,
}: {
  local: boolean;
  q: Queue;
  i: Case;
  step: string;
}) {
  const task = q.schedule.find((t) => t.incident_id === i.id);
  const offices = q.offices.filter(
    (o) => o.active && (step !== "Escalation" || o.tier !== "Ward"),
  );
  const ward = i.area.split("Ward ")[1]?.trim().toUpperCase();
  const score = (o: Office) =>
    o.id === task?.last_office && step !== "Escalation"
      ? 3
      : o.ward === ward
        ? 2
        : o.ward === "ALL"
          ? 1
          : 0;
  offices.sort((a, b) => score(b) - score(a));
  const [id, set] = useState(
    offices.find((o) => o.contact === url && step === "Handoff")?.id || "",
  );
  const [channel, change] = useState(
    step === "Handoff" ? "Phone" : "Municipal portal",
  );
  const selected = offices.find((o) => o.id === id);
  return (
    <>
      <p>
        Record completed contact only.{" "}
        {step === "Handoff" && "The office name will be public."}
      </p>
      {!offices.length && (
        <p>
          Add an active {step === "Escalation" ? "supervisor or city " : ""}
          office in Authorities first.
        </p>
      )}
      <label>
        Contacted office
        <select
          name="office"
          required
          value={id}
          onChange={(e) => set(e.target.value)}
        >
          <option value="">Select an office</option>
          {offices.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name} · {o.ward} · {o.tier}
            </option>
          ))}
        </select>
      </label>
      {selected && (
        <p>
          {selected.department} · {selected.contact}
        </p>
      )}
      <input type="hidden" name="revision" value={selected?.revision || 0} />
      <input type="hidden" name="updated" value={i.updated_at} />
      <label>
        Channel
        <select
          name="channel"
          value={channel}
          onChange={(e) => change(e.target.value)}
        >
          {step !== "Handoff" && <option>Municipal portal</option>}
          <option>Email</option>
          <option>In person</option>
          <option>Phone</option>
        </select>
      </label>
      {selected && channel === "Municipal portal" && (
        <Complaint
          key={id}
          q={q}
          i={i}
          step={step}
          local={local}
          isBmc={selected.contact === url}
        />
      )}
      <label>
        {channel === "Municipal portal"
          ? "Official complaint ID (required)"
          : "Official reference, if provided"}
        <input
          key={id + channel}
          name="reference"
          required={channel === "Municipal portal"}
          pattern={channel === "Municipal portal" ? ".*\\S.*" : undefined}
          maxLength={120}
        />
      </label>
      <label className="check">
        <input type="checkbox" key={id + channel} name="completed" required />I
        contacted this office and verified the details.
      </label>
    </>
  );
}
export function Investigation({
  q,
  i,
  save,
  now,
  act,
  local,
}: {
  local: boolean;
  q: Queue;
  i: Case;
  save: Save;
  now: number;
  act: (id: string, command: string) => void;
}) {
  const [showMap, toggle] = useState(false);
  const task = q.schedule.find((t) => t.incident_id === i.id);
  const records = q.journal.filter((j) => j.incident_id === i.id);
  const prior = records.find((j) => j.office);
  const log = q.evidenceLog.filter((e) => e.incident_id === i.id);
  const timeline = [
    ...q.events.filter((e) => e.incident_id === i.id),
    ...records.map((j) => ({
      ...j,
      note: [j.office, j.channel, j.reference, j.note]
        .filter(Boolean)
        .join(" · "),
    })),
  ].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  const office = q.offices.find((o) => o.id === prior?.office_id);
  return (
    <section className="investigation">
      <h3>Case investigation · {shortId(i.id)}</h3>
      <div className="caseFacts">
        <div>
          Community support<strong>{q.support[i.id] || 0}</strong>
        </div>
        <div>
          Volunteer plan
          <strong>
            {q.plans.find((p) => p.incident_id === i.id)?.day ||
              "No active plan"}
          </strong>
        </div>
        <div>
          Opened<strong>{stamp(i.created_at)}</strong>
        </div>
        <div>
          Public authority<strong>{i.authority || "Awaiting handoff"}</strong>
        </div>
        <div>
          Evidence
          <strong>
            {i.pilot_reports.length} report
            {i.pilot_reports.length === 1 ? "" : "s"} · {log.length} proof
            {log.length === 1 ? "" : "s"}
          </strong>
        </div>
        <div>
          Cleanup radius<strong>{i.radius_m} m</strong>
        </div>
      </div>
      <TrackTicket i={i} q={q} local={local} />
      {i.latitude != null && i.longitude != null && (
        <>
          <button onClick={() => toggle(!showMap)}>
            {showMap ? "Hide location" : "Inspect location"}
          </button>
          <small>
            {i.latitude.toFixed(5)}, {i.longitude.toFixed(5)}
          </small>
          {showMap && <CaseMap cases={[{ ...i, photo: false }]} detail />}
        </>
      )}
      {task && (
        <div className="taskNotice">
          <strong>
            {task.next_step} due · {stamp(task.due_at)}
          </strong>
          {prior && (
            <p>
              Last contact · {prior.office} ·{" "}
              {prior.reference || "No reference"} ·{" "}
              {office?.active ? office.contact : "Archived office"}
            </p>
          )}
          {Date.parse(task.due_at) <= now && (
            <button onClick={() => act(i.id, task.next_step)}>
              Record {task.next_step}
            </button>
          )}
        </div>
      )}
      {i.status !== "Confirmed resolved" && (
        <details>
          <summary>Prepare contact draft</summary>
          <p>
            Review and send manually through a verified channel. No reporter
            details are included.
          </p>
          <textarea
            aria-label="Contact draft"
            readOnly
            value={`${task?.next_step === "Escalation" ? "Please escalate" : "Please review"} CivicSafe case ${shortId(i.id)} concerning ${i.category} in ${i.area}. Current status is ${i.status}.${prior?.reference ? " Previous reference " + prior.reference + "." : ""} Please confirm the action taken and expected completion date. ${location.origin}/cases/${i.id}`}
          />
        </details>
      )}
      <details>
        <summary>Investigation timeline ({timeline.length})</summary>
        {timeline.map((e, n) => (
          <div className="opsRow" key={n}>
            <span>
              <strong>
                {e.action} ·{" "}
                {q.team.find((t) => t.id === e.actor)?.name ||
                  "Former reviewer"}
              </strong>
              <small>{stamp(e.created_at)}</small>
              {e.note}
            </span>
          </div>
        ))}
      </details>
      <details>
        <summary>
          Evidence history ({log.length + i.pilot_reports.length})
        </summary>
        {i.pilot_reports.map((r) => (
          <p key={r.id}>
            {q.origins[r.id]?.source} · {stamp(q.origins[r.id].created_at)} ·{" "}
            {metres(i.latitude, i.longitude, r.latitude, r.longitude).toFixed(
              1,
            )}{" "}
            m from pin · {r.description}
          </p>
        ))}
        {log.map((e, n) => (
          <p key={n}>
            Cleanup · {stamp(e.created_at)} · {e.distance_m.toFixed(1)} m ·{" "}
            {e.decision} · {e.publish ? "Publication approved" : "Private"}
          </p>
        ))}
      </details>
      <details>
        <summary>Add private note</summary>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = e.currentTarget;
            save(
              {
                operation: "Private note",
                target: i.id,
                detail: String(new FormData(f).get("note")).trim(),
              },
              () => f.reset(),
            );
          }}
        >
          <label>
            Investigation note
            <textarea required name="note" maxLength={1000} />
          </label>
          <button>Save private note</button>
        </form>
      </details>
    </section>
  );
}
