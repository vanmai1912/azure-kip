import type { Metadata } from "next";
import { Be_Vietnam_Pro } from "next/font/google";

import { AuthProvider } from "@/components/auth-provider";
import { SESSION_HINT_SCRIPT } from "@/lib/session-hint";
import { SITE_URL } from "@/lib/site";

import "./globals.css";

// Apple devices use the system font; this one is for the others
const beVietnam = Be_Vietnam_Pro({
  variable: "--font-be-vietnam",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  preload: false,
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Kíp", template: "%s | Kíp" },
  description: "Phần mềm chấm công miễn phí cho quán và cửa hàng",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The script below adds an attribute before React starts
    <html lang="vi" className={`${beVietnam.variable} antialiased`} suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: SESSION_HINT_SCRIPT }} />
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
