"use client";
import { useEffect, useRef, useState } from "react";
import { packet, receiptOK, type Dispatch } from "@/lib/portals";
import type { Queue } from "./ReviewDesk";
export default function DirectFiling({
  d,
  token,
  practice,
  receive,
}: {
  d: Dispatch;
  token: string;
  practice: boolean;
  receive: (value: string) => void;
}) {
  const [message, set] = useState(""),
    [pending, wait] = useState(false);
  const channel = useRef(""),
    timer = useRef<number>(0),
    callback = useRef(receive);
  useEffect(() => {
    callback.current = receive;
  }, [receive]);
  useEffect(() => {
    const listener = (e: MessageEvent) => {
      const data = e.data;
      if (
        e.origin !== location.origin ||
        e.source !== window ||
        data?.type !== "CS_ASSIST_RESULT" ||
        !channel.current ||
        channel.current !== data.channel
      )
        return;
      window.clearTimeout(timer.current);
      wait(false);
      if (typeof data.receipt === "string" && receiptOK(data.receipt)) {
        callback.current(data.receipt);
        set(
          "Receipt returned. Compare the ID with the portal, enter a note and confirm to save.",
        );
        return;
      }
      if (typeof data.message === "string") set(data.message.slice(0, 240));
    };
    window.addEventListener("message", listener);
    return () => {
      window.removeEventListener("message", listener);
      window.clearTimeout(timer.current);
      if (channel.current)
        window.postMessage(
          { type: "CS_ASSIST_END", channel: channel.current },
          location.origin,
        );
      channel.current = "";
    };
  }, []);
  async function launch() {
    const id = crypto.randomUUID();
    channel.current = id;
    wait(true);
    set("Checking your reservation…");
    try {
      const result = await fetch("/api/admin", {
        cache: "no-store",
        headers: { Authorization: "Bearer " + token },
        signal: AbortSignal.timeout(12000),
      });
      if (!result.ok) throw Error();
      const q: Queue = await result.json();
      const fresh = q.dispatches.find(
        (a) =>
          a.id === d.id &&
          a.actor === q.staff &&
          a.phase === "Reserved" &&
          a.changed_at === d.changed_at &&
          a.route === d.route,
      );
      const incident = q.incidents.find(
        (i) => i.id === d.incident_id && i.status === "Verified",
      );
      if (
        !fresh ||
        !incident ||
        (!practice && incident.sample) ||
        !q.offices.some(
          (o) =>
            o.id === fresh.office_id &&
            o.active &&
            o.revision === fresh.revision,
        )
      )
        throw Error();
      if (channel.current !== id) return;
      set("Connecting to the CivicSafe extension…");
      timer.current = window.setTimeout(() => {
        wait(false);
        set(
          "Install or reload CivicSafe filing assistant 2, then refresh this page. Manual copy is still available.",
        );
      }, 4500);
      window.postMessage(
        {
          type: "CS_ASSIST_BEGIN",
          channel: id,
          attempt: d.id,
          bundle: packet(incident, d.route, practice),
        },
        location.origin,
      );
    } catch {
      if (channel.current === id) {
        wait(false);
        set(
          "Could not verify this reservation. Refresh the desk and check the case before proceeding.",
        );
      }
    }
  }
  return (
    <div className="portalGuide">
      <strong>Assisted forwarding</strong>
      <p>
        Keep this tab open. The desktop extension fills supported required
        fields. Review all entries and complete any authentication yourself.
      </p>
      <button
        type="button"
        data-civic-launch={d.id}
        disabled={pending}
        onClick={launch}
      >
        {practice ? "Open practice form" : "Open and fill complaint"}
      </button>
      <p role="status">
        {message ||
          "The connection expires after 15 minutes. Use the extension to return the receipt."}
      </p>
    </div>
  );
}
