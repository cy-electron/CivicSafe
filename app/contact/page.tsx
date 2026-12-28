"use client";
import SpamTrap from "@/app/components/SpamTrap";
import { T, useLanguage } from "@/app/components/Language";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import Navbar from "../components/Navbar";
export default function Contact() {
  const t = useLanguage();
  const [msg, set] = useState(""),
    [busy, wait] = useState(false);
  const code = useSearchParams().get("case") || "";
  const caseId = /^CS-[0-9A-F]{8}$/.test(code) ? code : "";
  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    if (
      /[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}/i.test(
        String(new FormData(form).get("body")),
      )
    ) {
      set(
        "Remove the private receipt. For a correction, use the public CS- case ID.",
      );
      return;
    }
    wait(true);
    set("");
    try {
      const r = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      if (!r.ok) {
        set((await r.json()).message || "Could not save your message.");
        return;
      }
      form.reset();
      set("Your message is in the review inbox.");
    } catch {
      set("Message could not be saved. Please try again.");
    } finally {
      wait(false);
    }
  }
  return (
    <main>
      <Navbar />
      <section className="pilot max-w-3xl">
        <p className="eyebrow">
          <T text={"Feedback & corrections"} />
        </p>
        <h1>
          <T text={"Contact the team"} />
        </h1>
        <p>
          <T
            text={
              "For corrections, include the public incident ID. Never share your private receipt. This inbox does not send email replies."
            }
          />
        </p>
        <article>
          <form onSubmit={send}>
            <SpamTrap />
            <label>
              <T text={"Topic"} />
              <select name="topic">
                <option value="Correction">
                  <T text={"Correction"} />
                </option>
                <option value="Feedback">
                  <T text={"Feedback"} />
                </option>
                <option value="Privacy">
                  <T text={"Privacy"} />
                </option>
              </select>
            </label>
            <label>
              <T text={"Message · at least 10 characters"} />
              <textarea
                required
                minLength={caseId ? caseId.length + 13 : 10}
                maxLength={1500}
                name="body"
                key={caseId}
                defaultValue={caseId ? caseId + " · " : ""}
                placeholder={t("What should the team review?")}
              />
            </label>
            <button disabled={busy}>
              <T text={busy ? "Saving…" : "Send to review inbox"} />
            </button>
            <p role="status">
              <T text={msg} />
            </p>
          </form>
        </article>
        <aside className="support">
          <T text={"Reporting waste?"} />{" "}
          <a href="/report">
            <T text={"Start a report"} />
          </a>{" "}
          <T text={"so the team receives the location and evidence."} />
        </aside>
      </section>
    </main>
  );
}
