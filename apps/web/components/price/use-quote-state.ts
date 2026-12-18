"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { PriceCheckResult } from "@railor/core";

export type InitialQuote = Promise<{ result: PriceCheckResult | null; error?: string }>;

/** The first server result and subsequent browser requests share a cancellation guard.
 * Editing or refreshing the form supersedes any still-streaming initial quote. */
export function useQuoteState(initialQuote?: InitialQuote, initialPrices?: Promise<PriceCheckResult | null>) {
  const [early, setEarly] = useState<PriceCheckResult | null>(null);
  const [firstBatch] = useState(() => initialPrices);
  const [response, setResponse] = useState<PriceCheckResult | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(Boolean(initialQuote));
  const [fetchedAt, setFetchedAt] = useState(0);
  const [now, setNow] = useState(0);
  const controller = useRef<AbortController | null>(null);
  const [first] = useState(() => initialQuote);
  const initialController = useRef<AbortController | null>(null);
  const settled = useRef(false);

  // Subscribe before the first paint so an already-streamed quote does not
  // queue behind unrelated passive effects. Never block on the network here.
  useLayoutEffect(() => {
    // Suspense can reconnect layout effects when a detail panel loads.
    // Only resume an unfinished initial subscription, never replace a later
    // browser check (including one that already cleared its controller).
    if (!first || settled.current || controller.current !== initialController.current) return;
    const ctl = new AbortController();
    initialController.current = controller.current = ctl;
    void first.then(({ result, error }) => {
      if (ctl.signal.aborted || controller.current !== ctl) return;
      settled.current = true;
      const time = Date.now();
      setResponse(result);
      setError(error ?? "");
      setFetchedAt(Date.parse(result?.generatedAt ?? "") || time);
      setNow(time);
      setLoading(false);
    }, () => {
      if (ctl.signal.aborted || controller.current !== ctl) return;
      settled.current = true;
      setError("Prices couldn’t load right now. Please refresh.");
      setFetchedAt(Date.now());
      setLoading(false);
    });
    // React Flight may have delivered both batches before hydration. Subscribe
    // to the final one first so the preview cannot queue a redundant render.
    void firstBatch?.then(prices => {
      if (prices && !settled.current && !ctl.signal.aborted && controller.current === ctl) {
        setEarly(prices);
        setNow(Date.now());
      }
    }, () => undefined);
    return () => ctl.abort();
  }, [first, firstBatch]);

  useEffect(() => () => controller.current?.abort(), []);
  return { early: loading ? early : null, setEarly, response, setResponse, error, setError, loading, setLoading, fetchedAt, setFetchedAt, now, setNow, controller };
}
