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
    // An idle callback can run between streamed chunks while the converter
    // is still hydrating. Give the first result time to paint before the SDKs.
    let idle: number | undefined;
    let timer: number | undefined;
    const start = () => {
      void import("../lib/telemetry/client").then(module => module.startTelemetry()).catch(() => undefined);
    };
    const schedule = () => {
      timer = window.setTimeout(() => {
        if ("requestIdleCallback" in window) idle = window.requestIdleCallback(start, { timeout: 3000 });
        else start();
      }, 2000);
    };
    if (document.readyState === "complete") schedule();
    else window.addEventListener("load", schedule, { once: true });
    return () => {
      window.removeEventListener("load", schedule);
      window.clearTimeout(timer);
      if (idle !== undefined) window.cancelIdleCallback(idle);
    };
  }, []);

  useEffect(() => {
    if (!ENABLED) return;
    // The path only: query strings can hold amounts and are never sent.
    // The SDK may still be loading on the first view, so retry a few times.
    let tries = 0;
    const send = () => {
      if (window.__railorTelemetry) { track("$pageview", { $current_url: `${window.location.origin}${pathname}`, $pathname: pathname }); return; }
      if (tries++ < 30) timer = globalThis.setTimeout(send, 800);
    };
    let timer = globalThis.setTimeout(send, 400);
    return () => globalThis.clearTimeout(timer);
  }, [pathname]);

  return null;
}
