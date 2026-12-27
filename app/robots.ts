import type { MetadataRoute } from "next";
import { site, indexable } from "@/lib/site";
export const dynamic = "force-dynamic";
export default function robots(): MetadataRoute.Robots {
  return indexable
    ? {
        rules: {
          userAgent: "*",
          allow: "/",
          disallow: ["/api/", "/admin", "/municipal", "/dashboard"],
        },
        sitemap: new URL("/sitemap.xml", site).href,
      }
    : { rules: { userAgent: "*", disallow: "/" } };
}
