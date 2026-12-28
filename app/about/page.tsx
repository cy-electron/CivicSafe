import { pageMetadata } from "@/lib/site";
export const metadata = pageMetadata("/about");
import { T } from "@/app/components/Language";
import Link from "next/link";
import Navbar from "../components/Navbar";
import { Camera, MapPinCheck, ShieldCheck } from "lucide-react";

export default function About() {
  return (
    <main>
      <Navbar />
      <section className="pilot max-w-4xl">
        <p className="eyebrow">
          <T text={"About CivicSafe"} />
        </p>
        <h1>
          <T text={"From a street report to a verified cleanup"} />
        </h1>
        <p>
          <T
            text={
              "CivicSafe is an independent service for Mumbai City and Mumbai Suburban. Residents report waste, our team checks the evidence and local groups can help document the cleanup. Submitting here does not automatically open a municipal complaint."
            }
          />
        </p>
        <article className="guide">
          <Camera />
          <h2>
            <T text={"Report what you see"} />
          </h2>
          <p>
            <T
              text={
                "We cover garbage dumping, overflowing bins, construction debris and plastic waste. Add a photo or video and mark the incident itself. Save your private receipt to follow the review."
              }
            />
          </p>
          <Link href="/report">
            <T text={"Report waste →"} />
          </Link>
        </article>
        <article className="guide">
          <MapPinCheck />
          <h2>
            <T text={"Follow one shared case"} />
          </h2>
          <p>
            <T
              text={
                "Reviewers check the pin and evidence, link related reports and record contact with the responsible authority. Multiple reports can lead to one public case. We cannot guarantee a response or cleanup time."
              }
            />
          </p>
          <Link href="/dashboard">
            <T text={"Track your report →"} />
          </Link>
        </article>
        <article className="guide">
          <ShieldCheck />
          <h2>
            <T text={"Show what changed"} />
          </h2>
          <p>
            <T
              text={
                "Anyone can submit a cleanup photo from the site. The case shows the allowed distance, usually 20 metres or 30 metres for grouped reports. A reviewer compares the evidence before confirming resolution. If the problem remains, send a correction with the public case ID."
              }
            />
          </p>
          <Link href="/transparency">
            <T text={"Find a case →"} />
          </Link>
        </article>
        <article>
          <h2>Support and volunteer privacy</h2>
          <p>
            Reporting requires no account. A first-party cookie lets this
            browser manage support and cleanup plans. Counts reflect browsers.
            Planning a cleanup requires an alias or group name. Reviewers see it
            on active plans. The public sees the planned day and no volunteer
            names.
          </p>
          <p>
            Use a private browser. Under{" "}
            <Link href="/dashboard">Track report</Link>, choose Manage my data
            to remove your volunteer profile, support and active plan. Clearing
            cookies loses access. Save report receipts separately and keep them
            private.
          </p>
        </article>
        <article id="privacy">
          <h2>
            <T text={"Privacy and corrections"} />
          </h2>
          <p>
            <T
              text={
                "Reviewers can access the submitted file, description and coordinates. The public record includes the exact pin, ward, category, dates, authority and status. Avoid faces, addresses and personal information in evidence."
              }
            />
          </p>
          <p>
            <T
              text={
                "We do not publish a reporter’s identity or link to their social post. The original may still be visible on its network. Cleanup photos require permission and staff approval before publication."
              }
            />
          </p>
          <p>
            <T
              text={
                "Keep your receipt private. For corrections or removal requests,"
              }
            />{" "}
            <Link href="/contact">
              <T text={"contact the team"} />
            </Link>{" "}
            <T text={"with the public case ID."} />
          </p>
        </article>
      </section>
    </main>
  );
}
