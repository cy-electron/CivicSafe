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
  const [found, list] = useState<
    {
      id: string;
      area: string;
      category: string;
      status: string;
      updated_at: string;
    }[]
  >([]);
  const [code, fill] = useState("");
  const [result, set] = useState<Report | null>(null),
    [error, notice] = useState(""),
    [busy, wait] = useState(false);
  async function lookup(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    set(null);
    list([]);
    notice("");
    wait(true);
    const receipt = String(new FormData(e.currentTarget).get("receipt")).trim();
    try {
      const publicCode = receipt.replace(/^cs[ -]?(?=[a-f0-9]{8}$)/i, "CS-");
      if (/^CS/i.test(publicCode)) {
        if (!/^CS-[0-9a-f]{8}$/i.test(publicCode))
          return notice("Enter the full case ID, for example CS-1234ABCD.");
        const response = await fetch("/api/report/stats", {
          cache: "no-store",
        });
        if (!response.ok) throw Error();
        const cases = (await response.json()).incidents.filter(
          (c: { id: string }) => shortId(c.id) === publicCode.toUpperCase(),
        );
        if (!cases.length)
          notice("No public case found. Check the code or browse cases.");
        list(cases);
        return;
      }
      if (
        !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(
          receipt,
        )
      )
        return notice(
          "That doesn’t look like a receipt. Paste the full private code, open the saved file or enter a CS- case ID.",
        );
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
            <>
              <label>
                <T text={"Private receipt or public case ID"} />
                <input
                  required
                  autoComplete="off"
                  placeholder={t("Receipt or CS-1234ABCD")}
                  name="receipt"
                  spellCheck={false}
                  autoCapitalize="none"
                  disabled={busy}
                  value={code}
                  onChange={(e) => {
                    fill(e.target.value);
                    set(null);
                    list([]);
                    notice("");
                  }}
                />
              </label>
              <details className="receiptImport">
                <summary>Open a saved receipt file</summary>
                <p>
                  The file is read here on your device. Only the receipt code is
                  used to check status.
                </p>
                <input
                  aria-label="Saved receipt file"
                  type="file"
                  accept=".txt,text/plain"
                  disabled={busy}
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    e.target.value = "";
                    set(null);
                    list([]);
                    fill("");
                    try {
                      const match =
                        f.size <= 2048 &&
                        (await f.text()).match(
                          /^CivicSafe private receipt\r?\n([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})(?:\r?\n|$)/i,
                        );
                      if (!match) throw Error();
                      fill(match[1]);
                      notice("Receipt loaded. Select Check status.");
                    } catch {
                      notice(
                        "Choose the text file downloaded after submitting your report.",
                      );
                    }
                  }}
                />
              </details>
            </>
          )}
          <button disabled={busy}>
            <T text={busy ? "Checking…" : "Check status"} />
          </button>
          <p role="status">
            <T text={error} />
          </p>
        </form>
      </article>
      {found.map((item) => (
        <Link className="peopleRow" key={item.id} href={"/cases/" + item.id}>
          <span>
            {item.category} · {item.area}
            <small>
              {item.status} · Updated {date(item.updated_at)}
            </small>
          </span>
          View {shortId(item.id)} →
        </Link>
      ))}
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
