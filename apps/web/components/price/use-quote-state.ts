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

  // Subscribe before the first paint so an already-streamed quote does not
  // queue behind unrelated passive effects. Never block on the network here.
  useLayoutEffect(() => {
    if (!first) return;
    const ctl = new AbortController();
    controller.current = ctl;
    let complete = false;
    void firstBatch?.then(prices => {
      if (prices && !complete && !ctl.signal.aborted) {
        setEarly(prices);
        setNow(Date.now());
      }
    }, () => undefined);
    void first.then(({ result, error }) => {
      if (ctl.signal.aborted) return;
      complete = true;
      const time = Date.now();
      setResponse(result);
      setError(error ?? "");
      setFetchedAt(Date.parse(result?.generatedAt ?? "") || time);
      setNow(time);
      setLoading(false);
    }, () => {
      if (ctl.signal.aborted) return;
      complete = true;
      setError("Prices couldn’t load right now. Please refresh.");
      setFetchedAt(Date.now());
      setLoading(false);
    });
    return () => ctl.abort();
  }, [first, firstBatch]);

  useEffect(() => () => controller.current?.abort(), []);
  return { early: loading ? early : null, setEarly, response, setResponse, error, setError, loading, setLoading, fetchedAt, setFetchedAt, now, setNow, controller };
}
