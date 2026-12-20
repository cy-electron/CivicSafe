"use client";
import { useState } from "react";
import Navbar from "../components/Navbar";
export default function Contact() {
  const [msg, set] = useState(""),
    [busy, wait] = useState(false);
  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    wait(true);
    set("");
    try {
      const r = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      if (!r.ok) throw Error();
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
      <section className="pilot max-w-2xl">
        <p className="eyebrow">Feedback & corrections</p>
        <h1>Contact the team</h1>
        <p>
          For corrections, include the public incident ID. Never share your
          private receipt. This inbox does not send email replies.
        </p>
        <article>
          <form onSubmit={send}>
            <label>
              Topic
              <select name="topic">
                <option>Correction</option>
                <option>Feedback</option>
                <option>Privacy</option>
              </select>
            </label>
            <label>
              Message
              <textarea
                required
                minLength={10}
                maxLength={1500}
                name="body"
                placeholder="What should the team review?"
              />
            </label>
            <button disabled={busy}>
              {busy ? "Saving…" : "Send to review inbox"}
            </button>
            <p role="status">{msg}</p>
          </form>
        </article>
      </section>
    </main>
  );
}
