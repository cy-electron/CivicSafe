"use client";
import { T, useLanguage } from "@/app/components/Language";
import { useState } from "react";
import { shortId } from "@/lib/community";
import Link from "next/link";
import { date } from "./Register";
type Report = {
  status: string;
  area: string;
  category: string;
  incident: string;
  authority: string;
  created_at: string;
  history?: { action: string; created_at: string }[];
};
export default function Tracker({ receiptCode }: { receiptCode?: string }) {
  const t = useLanguage();
  const [result, set] = useState<Report | null>(null),
    [error, notice] = useState(""),
    [busy, wait] = useState(false);
  async function lookup(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    set(null);
    notice("");
    wait(true);
    const receipt = String(new FormData(e.currentTarget).get("receipt")).trim();
    try {
      const r = await fetch("/api/report/case", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ receipt }),
      });
      const data = await r.json();
      if (!r.ok) notice(data.message);
      else {
        set(data.report);
        requestAnimationFrame(() =>
          document.getElementById("statusResult")?.focus(),
        );
      }
    } catch {
      notice("Could not check this receipt. Try again.");
    } finally {
      wait(false);
    }
  }
  return (
    <>
      {" "}
      <article>
        <form onSubmit={lookup}>
          {receiptCode ? (
            <input type="hidden" value={receiptCode} name="receipt" />
          ) : (
            <label>
              <T text={"Private receipt"} />
              <input
                required
                autoComplete="off"
                placeholder={t("Paste your receipt here")}
                name="receipt"
                spellCheck={false}
                autoCapitalize="none"
                disabled={busy}
                onChange={() => {
                  set(null);
                  notice("");
                }}
              />
            </label>
          )}
          <button disabled={busy}>
            <T text={busy ? "Checking…" : "Check status"} />
          </button>
          <p role="status">
            <T text={error} />
          </p>
        </form>
      </article>
      {result && (
        <article
          className="history"
          tabIndex={-1}
          id="statusResult"
          aria-live="polite"
        >
          <p className="eyebrow">{result.area}</p>
          <h2>
            <span
              className="state"
              data-closed={result.status === "Confirmed resolved"}
            >
              <T text={result.status} />
            </span>
          </h2>
          <p>
            <T text={result.category} /> <T text={"· Received"} />{" "}
            {date(result.created_at)}
          </p>
          {result.authority && (
            <p>
              <T text={"Forwarded to"} /> {result.authority}
            </p>
          )}
          {result.incident && (
            <Link className="caseJump" href={"/cases/" + result.incident}>
              <T text={"View public case"} /> {shortId(result.incident)} →
            </Link>
          )}
          {result.status === "Declined" && (
            <p>
              <T
                text={
                  "This report was declined. Check the location and evidence before reporting again."
                }
              />
            </p>
          )}
          {result.status === "Confirmed resolved" && (
            <p>
              <T
                text={
                  "A reviewer verified the cleanup. Open the public case to see any approved photo or dispute the closure."
                }
              />
            </p>
          )}
          {result.incident && result.status === "Confirmed resolved" && (
            <aside className="support">
              <strong>Thank you for reporting this issue.</strong>
              <p>
                Your report helped document a verified cleanup. Keep your
                receipt private.
              </p>
              <Link href={"/cases/" + result.incident + "#thanks"}>
                Get your community thank-you card →
              </Link>
            </aside>
          )}
          {Boolean(result.history?.length) && (
            <h3>
              <T text={"Case history"} />
            </h3>
          )}
          {result.history?.map((h, i) => (
            <p key={i}>
              {date(h.created_at)} · <T text={h.action} />
            </p>
          ))}
          {result.status === "Under review" && (
            <p>
              <T
                text={
                  "A reviewer will check the evidence and location before publication."
                }
              />
            </p>
          )}
          <Link
            href={
              result.incident
                ? "/contact?case=" + shortId(result.incident)
                : "/contact"
            }
          >
            <T text={"Request a correction →"} />
          </Link>
        </article>
      )}
    </>
  );
}
