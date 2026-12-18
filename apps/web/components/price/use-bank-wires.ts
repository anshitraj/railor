"use client";

import { useEffect, useMemo, useState } from "react";
import { ttCurrencies, wireQuotes, type TTBank, type TTCurrency } from "../../lib/bank-tt";

type Sheets = { data: Record<TTCurrency, TTBank[]>; today: string };

export function useBankWires(from: string, to: string, amount: number) {
  const currency = to === "INR" ? ttCurrencies.find(c => c === from) : undefined;
  const [sheets, setSheets] = useState<Sheets>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [fees, setFees] = useState<Record<string, string>>({});
  const enabled = Boolean(currency);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/prices/bank-tt", { signal: controller.signal });
        if (!response.ok) throw new Error();
        const result: Sheets = await response.json();
        if (!result.data || !result.today) throw new Error();
        if (!controller.signal.aborted) { setSheets(result); setFailed(false); }
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void load();
    const timer = setInterval(load, 3600000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [enabled, attempt]);
  const rows = useMemo(() => currency && sheets
    ? wireQuotes(sheets.data[currency] ?? [], amount, fees, sheets.today) : [], [currency, sheets, amount, fees]);
  return {
    rows, fees, enabled, loading: enabled && !sheets && !failed,
    unavailable: Boolean(currency && (failed || (sheets && !sheets.data[currency]?.length))),
    retry: () => setAttempt(n => n + 1),
    changeFee: (slug: string, value: string) => setFees(previous => ({ ...previous, [slug]: value })),
  };
}
