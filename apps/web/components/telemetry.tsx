"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { track } from "../lib/telemetry/track";

const ENABLED = Boolean(process.env.NEXT_PUBLIC_SENTRY_DSN || process.env.NEXT_PUBLIC_POSTHOG_KEY);

/**
 * Starts error monitoring and cookieless analytics once the page is idle, then
 * records a page view per route. Renders nothing; does nothing without keys. The SDKs
 * are loaded with a dynamic import, so they are never part of the first-load JavaScript.
 */
export function Telemetry() {
  const pathname = usePathname();

  useEffect(() => {
    if (!ENABLED) return;
    const start = () => { void import("../lib/telemetry/client").then((module) => module.startTelemetry()); };
    if ("requestIdleCallback" in window) {
      const id = window.requestIdleCallback(start, { timeout: 4000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = globalThis.setTimeout(start, 1500);
    return () => globalThis.clearTimeout(id);
  }, []);

  useEffect(() => {
    if (!ENABLED) return;
    // The path only: query strings can hold amounts and are never sent.
    // The SDK may still be loading on the first view, so retry a few times.
    let tries = 0;
    const send = () => {
      if (window.__railorTelemetry) { track("$pageview", { $current_url: `${window.location.origin}${pathname}`, $pathname: pathname }); return; }
      if (tries++ < 8) timer = globalThis.setTimeout(send, 800);
    };
    let timer = globalThis.setTimeout(send, 400);
    return () => globalThis.clearTimeout(timer);
  }, [pathname]);

  return null;
}
