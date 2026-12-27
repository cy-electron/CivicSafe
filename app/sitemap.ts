import type { MetadataRoute } from "next";
import { pages, site, indexable } from "@/lib/site";
export const dynamic = "force-dynamic";
export default function sitemap(): MetadataRoute.Sitemap {
  return indexable
    ? Object.keys(pages).map((path) => ({ url: new URL(path, site).href }))
    : [];
}
