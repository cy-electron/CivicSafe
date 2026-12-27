import type { Metadata } from "next";
const configured = process.env.SITE_URL || process.env.RENDER_EXTERNAL_URL;
export const site = new URL(configured || "http://localhost:3000");
export const indexable =
  process.env.CIVIC_LOCAL !== "yes" &&
  site.protocol === "https:" &&
  process.env.NODE_ENV === "production";
export const pages = {
  "/": [
    "CivicSafe Mumbai | Report waste and track cleanups",
    "Report waste in Mumbai City and Mumbai Suburban without an account. Follow verified cases and help confirm cleanups with location-matched photos.",
  ],
  "/report": [
    "Report garbage in Mumbai | CivicSafe",
    "Mark a waste issue on the Mumbai map, add a photo or video and get a private receipt to follow the review.",
  ],
  "/about": [
    "How CivicSafe works | Greater Mumbai",
    "Learn how CivicSafe protects reporter privacy, reviews waste reports and verifies cleanup evidence across Mumbai.",
  ],
  "/transparency": [
    "Mumbai waste map and ward scorecards | CivicSafe",
    "Explore verified Mumbai waste cases, recurring hotspots, monthly ward comparisons and confirmed cleanup rates.",
  ],
  "/community": [
    "Verified community cleanups | CivicSafe Mumbai",
    "Browse confirmed cleanups by Mumbai ward and celebrate anonymous contributions from residents and local groups.",
  ],
} as const;
export function pageMetadata(path: keyof typeof pages): Metadata {
  const [title, description] = pages[path];
  return {
    title,
    description,
    alternates: { canonical: new URL(path, site) },
    robots: { index: indexable, follow: true },
    openGraph: {
      title,
      description,
      url: new URL(path, site),
      locale: "en_IN",
      siteName: "CivicSafe",
      type: "website",
    },
    twitter: { card: "summary", title, description },
  };
}
