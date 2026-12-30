import type { Metadata } from "next";

/** Public address, fixed at build time because static pages contain it. */
export const SITE_URL = process.env.SITE_URL || "http://localhost:3009";

/** Every page search engines may list. Each one must call `publicMetadata`. */
export const PUBLIC_PATHS = ["/", "/register", "/login"] as const;

type PublicPage = { path: (typeof PUBLIC_PATHS)[number]; title: string; description: string };

export function publicMetadata({ path, title, description }: PublicPage): Metadata {
  return {
    // The home title already names the product, so it skips the "| Kíp" suffix
    title: path === "/" ? { absolute: title } : title,
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", siteName: "Kíp", locale: "vi_VN", url: path, title, description },
  };
}
