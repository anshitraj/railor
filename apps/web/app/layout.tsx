import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import { MobileViewportManager } from "../components/mobile-viewport";
import { PageMotion } from "../components/page-motion";
import { Telemetry } from "../components/telemetry";
import { Toaster } from "../components/toast";
import { VisitBeacon } from "../components/visit-beacon";
import { ARD_PATH } from "../lib/agent-discovery";
import { SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE, siteOrigin } from "../lib/seo";
import "./globals.css";
import "../components/marketing/home/heading-font.css";

export const metadata: Metadata = {
  title: {
    default: `${SITE_NAME} | ${SITE_TAGLINE}`,
    template: `%s · ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  metadataBase: new URL(siteOrigin()),
  // "./" resolves against each page's own path on the canonical host, so every page that doesn't set
  // its own canonical still gets one, with query strings and trailing slashes stripped.
  alternates: { canonical: "./" },
  // Search Console / Bing Webmaster ownership tags. Set GOOGLE_SITE_VERIFICATION and BING_SITE_VERIFICATION
  // to the token only (not the whole <meta> tag) on the web service; nothing is rendered while they are unset.
  verification: {
    ...(process.env.GOOGLE_SITE_VERIFICATION ? { google: process.env.GOOGLE_SITE_VERIFICATION } : {}),
    ...(process.env.BING_SITE_VERIFICATION ? { other: { "msvalidate.01": process.env.BING_SITE_VERIFICATION } } : {}),
  },
  openGraph: { siteName: SITE_NAME, type: "website", locale: "en_US", title: `${SITE_NAME} | ${SITE_TAGLINE}`, description: SITE_DESCRIPTION },
  twitter: { card: "summary_large_image", title: `${SITE_NAME} | ${SITE_TAGLINE}`, description: SITE_DESCRIPTION },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f6f3ed",
  // Android: the on-screen keyboard shrinks the page instead of covering it,
  // so sheets and the chat composer stay above the keyboard. iOS is handled
  // symmetrically via MobileViewportManager (--vvh / --kb-offset).
  interactiveWidget: "resizes-content",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Nonce CSP requires request-time rendering; static HTML would contain a different nonce.
  const path = (await headers()).get("x-railor-path");
  // The invitation page clears a private link fragment before entering the app.
  if (path === "/sunday/invite") {
    return <html lang="en"><body>{children}</body></html>;
  }
  if (path?.startsWith("/embed/compare/")) {
    return <html lang="en"><body style={{ background: "transparent" }}>{children}</body></html>;
  }
  return (
    <html lang="en">
      <body className="min-h-dvh antialiased">
        {/* Agentic Resource Discovery: React moves this into <head>. */}
        <link rel="ard" href={ARD_PATH} />
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[200] focus:rounded-full focus:bg-white focus:px-4 focus:py-2 focus:shadow"
        >
          Skip to content
        </a>
        {/* Keep loading boundaries on private routes. A global loading.tsx hides
            the public HTML until the browser executes React's reveal script. */}
        {children}
        <MobileViewportManager />
        <Suspense fallback={null}><PageMotion /></Suspense>
        <Telemetry />
        <VisitBeacon />
        <Toaster />
      </body>
    </html>
  );
}
