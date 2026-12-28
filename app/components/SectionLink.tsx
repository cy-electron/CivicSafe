"use client";
import { useEffect } from "react";

// The register arrives after the initial browser fragment navigation.
export default function SectionLink() {
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (
      ![
        "help",
        "proof",
        "gallery",
        "wards",
        "history",
        "thanks",
        "location",
      ].includes(id)
    )
      return;
    const section = document.getElementById(id);
    if (!section) return;
    const frame = requestAnimationFrame(() => {
      section.tabIndex = -1;
      section.focus({ preventScroll: true });
      section.scrollIntoView({ block: "start" });
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  return null;
}
