"use client";
import { useState } from "react";
import { shortId } from "@/lib/community";
import type { Queue } from "./ReviewDesk";

import { portals } from "@/lib/portals";
export const url = portals.bmc.contact;
type Incident = Queue["incidents"][number];
export function ticket(q: Queue, i: Incident) {
  return q.journal.find(
    (j) =>
      j.incident_id === i.id &&
      j.action === "Handoff" &&
      j.channel === "Municipal portal" &&
      j.reference,
  );
}
export function TrackTicket({
  q,
  i,
  local,
}: {
  q: Queue;
  i: Incident;
  local: boolean;
}) {
  const entry = ticket(q, i);
  if (!entry) return null;
  const office = q.offices.find((o) => o.id === entry.office_id);
  return (
    <div className="portalGuide">
      <strong>Portal receipt · {entry.reference}</strong>{" "}
      {q.dispatches.some(
        (d) => d.incident_id === i.id && d.phase === "Filed",
      ) && <a href={"#authorities/" + i.id}>Review filing history →</a>}
      <p>
        {entry.office} · Search by complaint ID before following up. Record the
        response in the case history.
      </p>
      {office?.contact === url && !local && !i.sample && (
        <a href={url} target="_blank" rel="noreferrer">
          Check status on BMC MARG ↗
        </a>
      )}
    </div>
  );
}

export function Complaint({
  i,
  q,
  step,
  local,
  isBmc,
}: {
  i: Incident;
  q: Queue;
  step: string;
  local: boolean;
  isBmc: boolean;
}) {
  const [feedback, set] = useState("");
  const first = step === "Handoff";
  const test = local || i.sample;
  const previous = ticket(q, i)?.reference;
  const pin =
    i.latitude != null && i.longitude != null
      ? i.latitude.toFixed(6) + ", " + i.longitude.toFixed(6)
      : "";
  const request: Record<string, string> = {
    "Garbage dumping":
      "Please remove the dumped waste and check for repeat dumping.",
    "Overflowing bin":
      "Please empty the overflowing bin and clean the surrounding area.",
    "Plastic waste":
      "Please collect the plastic waste and arrange appropriate disposal.",
    "Construction debris":
      "Please inspect the dumped construction debris and arrange removal through the responsible team.",
  };
  const body = [
    test ? "PRACTICE ONLY - DO NOT FILE" : null,
    first
      ? "Waste complaint"
      : step + " - " + (previous || "check existing complaint"),
    i.category + " | " + i.area,
    pin ? "Incident coordinates: " + pin : "Location needs verification",
    request[i.category] || "Please inspect and address the reported waste.",
    "Please confirm the action taken and expected completion date.",
    shortId(i.id),
    test ? null : location.origin + "/cases/" + i.id,
  ]
    .filter(Boolean)
    .join("\n");
  return (
    <div className="portalGuide">
      <h3>{first ? "Prepare complaint" : "Follow up on existing complaint"}</h3>
      {isBmc && (
        <p>
          BMC MARG · Solid Waste Management · {i.area}. Confirm the ward,
          landowner and closest category on the portal.
        </p>
      )}
      {!first && (
        <p>
          Check the original complaint {previous} before contacting the office.
          Avoid filing a second grievance.
        </p>
      )}
      <textarea
        aria-label="Complaint for the authority"
        readOnly
        rows={7}
        value={body}
        onFocus={(e) => e.target.select()}
      />
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(body);
            set("Complaint copied.");
          } catch {
            set("Select the text above and copy it manually.");
          }
        }}
      >
        Copy complaint
      </button>
      <span role="status">{feedback}</span>
      <p>
        Use a team contact. Only attach authorised, redacted evidence. Keep
        reporter details, private receipts and social handles out of the portal.
      </p>
      {test ? (
        <strong>Practice only. External filing disabled.</strong>
      ) : !pin ? (
        <strong>Verify the pin before filing.</strong>
      ) : isBmc ? (
        <>
          <a href={url} target="_blank" rel="noreferrer">
            {first ? "Open BMC MARG to file" : "Open BMC MARG to check status"}{" "}
            ↗
          </a>
          <p>
            {first
              ? "Choose Citizen and New Grievance. Complete mobile verification there, submit once and return with the complaint ID."
              : "Use the complaint ID lookup."}{" "}
            If unavailable, call 1916 and record the call under Phone.
          </p>
        </>
      ) : (
        <p>
          Use the verified contact shown above to access this office’s own
          portal.
        </p>
      )}
    </div>
  );
}
