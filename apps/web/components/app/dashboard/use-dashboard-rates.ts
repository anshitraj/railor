"use client";

import { useEffect, useState } from "react";
import type { RateHistory } from "../../../lib/rate-history";

/** Only the visible chart requests history. Keep the provider off the navigation response. */
export function useDashboardRates(from: string, to: string, desktopOnly = false) {
  const [history, setHistory] = useState<RateHistory | null>();
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    // Hydration renders the desktop tree once even on phones.
    if (desktopOnly && matchMedia("(max-width: 767px)").matches) return;
    const abort = new AbortController();
    fetch("/api/prices/history?" + new URLSearchParams({ from, to, mode: "bank", days: "30" }), { signal: abort.signal })
      .then(async res => res.ok ? await res.json() as RateHistory : null)
      .then(value => { if (!abort.signal.aborted) setHistory(value); })
      .catch(() => { if (!abort.signal.aborted) setHistory(null); });
    return () => abort.abort();
  }, [from, to, retry, desktopOnly]);
  return { history, retry: () => { setHistory(undefined); setRetry(n => n + 1); } };
}
