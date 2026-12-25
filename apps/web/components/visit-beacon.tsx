"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

/** Tells our own server which page was opened, once per page. Stores nothing in the browser. */
export function VisitBeacon() {
  const pathname = usePathname();
  const first = useRef(true);
  const last = useRef<string | null>(null);

  useEffect(() => {
    if (!pathname || last.current === pathname) return;
    last.current = pathname;
    const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
    if (nav.webdriver || nav.doNotTrack === "1" || nav.globalPrivacyControl) return;
    // The linking site only means something on the page the visit started on.
    let referrer = "";
    if (first.current && document.referrer) { try { referrer = new URL(document.referrer).origin; } catch { /* Invalid referrer */ } }
    const tag = first.current ? new URLSearchParams(location.search).get("utm_source") : null;
    const source = tag && /^(chatgpt|claude|perplexity|gemini|exa)(\.com|\.ai|\.google\.com)?$/i.test(tag) ? tag : null;
    // Provider links in AI assistants and API answers carry a marker (lib/provider-go.ts).
    const marker = pathname.startsWith("/go/") ? new URLSearchParams(location.search).get("src") : null;
    const via = marker === "mcp" || marker === "api" ? marker : null;
    first.current = false;
    // keepalive: provider hand-off pages leave almost at once.
    void fetch("/api/visit", { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path: pathname, referrer, source, via }) }).catch(() => undefined);
  }, [pathname]);

  return null;
}
