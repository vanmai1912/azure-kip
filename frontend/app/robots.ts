import type { MetadataRoute } from "next";

import { SITE_URL } from "@/lib/site";

// Pages behind the login stay crawlable on purpose: a crawler must open them to see "noindex"
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/api/" },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
