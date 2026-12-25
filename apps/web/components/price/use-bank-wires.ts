"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { ttCurrencies, wireQuotes, type TTBank, type TTCurrency } from "../../lib/bank-tt";

type Sheets = { data: Partial<Record<TTCurrency, TTBank[]>>; today: string };
export type InitialBanks = Promise<{ currency: TTCurrency; banks: TTBank[]; today: string } | null>;

export function useBankSheets(currency?: TTCurrency, initialBanks?: InitialBanks) {
  const [sheets, setSheets] = useState<Sheets>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const enabled = Boolean(currency);
  const initialCurrency = useRef(currency);
  useLayoutEffect(() => {
    if (currency !== initialCurrency.current) initialCurrency.current = undefined;
    if (!currency) return;
    const controller = new AbortController();
    async function load(fresh = false) {
      try {
        const response = await fetch(fresh ? "/api/prices/bank-tt?fresh=1" : "/api/prices/bank-tt", { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error();
        const result: Sheets = await response.json();
        if (!result.data || !result.today) throw new Error();
        if (!controller.signal.aborted) { setSheets(result); setFailed(false); }
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    if (initialBanks && initialCurrency.current === currency && attempt === 0) {
      void initialBanks.then(sheet => {
        if (controller.signal.aborted) return;
        if (!sheet || sheet.currency !== currency || !sheet.banks.length) return load();
        setSheets({ data: { [currency]: sheet.banks }, today: sheet.today });
        setFailed(false);
      });
    } else void load(attempt > 0);
    const timer = setInterval(load, 3600000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [currency, attempt, initialBanks]);
  return {
    banks: currency ? sheets?.data[currency] : undefined, today: sheets?.today, enabled,
    loading: Boolean(currency && !sheets?.data[currency] && !failed),
    unavailable: Boolean(currency && (failed || (sheets?.data[currency]?.length === 0))),
    retry: () => setAttempt(n => n + 1),
  };
}

export function useBankWires(from: string, to: string, amount: number, initialBanks?: InitialBanks) {
  const currency = to === "INR" ? ttCurrencies.find(c => c === from) : undefined;
  const { banks, today, ...status } = useBankSheets(currency, initialBanks);
  const rows = useMemo(() => banks && today
    ? wireQuotes(banks, amount, {}, today) : [], [banks, today, amount]);
  return { rows, ...status };
}
