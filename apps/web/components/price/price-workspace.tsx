"use client";

import { Suspense, useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { RowsSkeleton } from "../loaders";
import { ModeNavigation, PriceModeTabs, type PriceMode } from "./price-mode-tabs";
import { GatewayCompare, StablecoinQuote, loadGateways, loadStablecoin } from "./price-modes";

// Warm only code. The bank form stays mounted with its own input and expiry
// checks. Other modes request their prices only when the user opens them.
export function PriceWorkspace({ children, base, stablecoin, country, lockedGateway }: {
  children: ReactNode;
  base: string;
  stablecoin: ComponentProps<typeof StablecoinQuote>["initial"];
  country: string | null;
  lockedGateway?: ReactNode;
}) {
  const [mode, setMode] = useState<PriceMode>("bank");
  const bankUrl = useRef(base);
  const locked = Boolean(lockedGateway);
  const navigation = useMemo(() => ({
    open(next: PriceMode) {
      const current = new URLSearchParams(location.search).get("mode");
      if (current !== "gateways" && current !== "stablecoin") bankUrl.current = location.pathname + location.search;
      history.pushState(null, "", next === "bank" ? bankUrl.current : base + "?mode=" + next);
      setMode(next);
    },
    rememberBank(url: string) { bankUrl.current = url; },
    warm(next: PriceMode) {
      if (next === "stablecoin") void loadStablecoin().catch(() => {});
      if (next === "gateways" && !locked) void loadGateways().catch(() => {});
    },
  }), [base, locked]);

  useEffect(() => {
    const restore = () => {
      if (location.pathname !== base) return;
      const next = new URLSearchParams(location.search).get("mode");
      setMode(next === "stablecoin" || next === "gateways" ? next : "bank");
    };
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [base]);

  useEffect(() => {
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (connection?.saveData || connection?.effectiveType?.includes("2g")) return;
    let idle: number | undefined;
    const warm = () => {
      if (document.hidden) return;
      navigation.warm("stablecoin");
      navigation.warm("gateways");
    };
    const timer = window.setTimeout(() => {
      if (window.requestIdleCallback) idle = window.requestIdleCallback(warm);
      else warm();
    }, 1200);
    return () => {
      window.clearTimeout(timer);
      if (idle !== undefined) window.cancelIdleCallback(idle);
    };
  }, [navigation]);

  return <ModeNavigation.Provider value={navigation}>
    <div hidden={mode !== "bank"} style={{ display: mode === "bank" ? "contents" : "none" }}>{children}</div>
    {mode !== "bank" && <Suspense fallback={<section className="price-surface p-3">
      <PriceModeTabs mode={mode} base={base} />
      <RowsSkeleton label="Loading comparison" />
    </section>}>
      {mode === "gateways"
        ? lockedGateway ?? <GatewayCompare basePath={base} country={country} />
        : <StablecoinQuote basePath={base} initial={stablecoin} locked={locked} />}
    </Suspense>}
  </ModeNavigation.Provider>;
}
