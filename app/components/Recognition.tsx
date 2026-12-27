"use client";
import Link from "next/link";
import { BadgeCheck, Download } from "lucide-react";
import { useState } from "react";
import { shortId, caseWard, type PublicCase } from "@/lib/community";
import { confirmedAt } from "@/lib/recognition";
import { date } from "./Register";
export default function Recognition({ item }: { item: PublicCase }) {
  const [error, notice] = useState("");
  const at = confirmedAt(item);
  if (!at) return null;
  const stamp = date(at),
    ward = caseWard(item),
    code = shortId(item.id);
  function download() {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 1200;
      canvas.height = 630;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw Error();
      const gradient = ctx.createLinearGradient(0, 0, 1200, 630);
      gradient.addColorStop(0, "#092441");
      gradient.addColorStop(1, "#104f71");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 1200, 630);
      function line(
        value: string,
        x: number,
        y: number,
        size: number,
        color = "#ffffff",
        bold = true,
      ) {
        ctx!.fillStyle = color;
        ctx!.font = (bold ? "700 " : "400 ") + size + "px Arial";
        ctx!.fillText(value, x, y, 1060);
      }
      const mint = "#83efd0";
      line("CivicSafe   /   Mumbai", 70, 85, 33, mint);
      if (item.sample) line("DEMO • FICTIONAL CASE", 770, 85, 28, "#ffe295");
      ctx.fillStyle = mint;
      ctx.beginPath();
      ctx.arc(1040, 244, 84, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 14;
      ctx.strokeStyle = "#093952";
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(1001, 244);
      ctx.lineTo(1031, 275);
      ctx.lineTo(1084, 213);
      ctx.stroke();
      line("Cleanup confirmed", 66, 251, 86);
      line(ward + "  /  " + item.category, 70, 321, 43, mint);
      line(
        "Thank you to everyone who reported, cleaned and verified this site.",
        70,
        430,
        33,
        "#f1f8ff",
        false,
      );
      ctx.fillStyle = "#ffffff40";
      ctx.fillRect(70, 497, 1060, 2);
      line(stamp + "   •   " + code, 70, 565, 28);
      line("Community recognition", 790, 565, 28, mint);
      const a = document.createElement("a");
      a.href = canvas.toDataURL("image/png");
      a.download = (item.sample ? "Demo-" : "") + code + "-cleanup.png";
      a.click();
      notice("");
    } catch {
      notice("Unable to create the card. Please try again.");
    }
  }
  return (
    <article id="thanks" className="thanksCard">
      <span className="state" data-closed="true">
        <BadgeCheck size={18} /> {item.sample ? "Demo · " : ""}Confirmed {stamp}
      </span>
      <h2>Thank you, {ward === "Unassigned" ? "Mumbai" : ward}</h2>
      <p>
        This card celebrates everyone who helped. It shows the ward, category,
        confirmation date and public case code. It includes no names, photos or
        exact coordinates.
      </p>
      <button onClick={download}>
        <Download size={17} />
        Download thank-you card
      </button>{" "}
      <Link href="/community">All community cleanups →</Link>
      {error && <p role="alert">{error}</p>}
    </article>
  );
}
