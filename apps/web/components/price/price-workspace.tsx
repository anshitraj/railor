"use client";

import { useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { RowsSkeleton } from "../loaders";
import { ModeNavigation, PriceModeTabs, type PriceMode } from "./price-mode-tabs";
import { loadGateways, loadStablecoin, type StablecoinQuote } from "./price-modes";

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
  // Render an already downloaded module directly. Re-entering a lazy
  // boundary here used to flash a loader even when the chunk was in memory.
  const [Stable, setStable] = useState<Awaited<ReturnType<typeof loadStablecoin>>>();
  const [Gateways, setGateways] = useState<Awaited<ReturnType<typeof loadGateways>>>();
  const [failed, setFailed] = useState<PriceMode>();
  const bankUrl = useRef(base);
  const locked = Boolean(lockedGateway);
  const navigation = useMemo(() => ({
    open(next: PriceMode) {
      const current = new URLSearchParams(location.search).get("mode");
      if (current !== "gateways" && current !== "stablecoin") bankUrl.current = location.pathname + location.search;
      history.pushState(null, "", next === "bank" ? bankUrl.current : base + "?mode=" + next);
      setMode(next);
      if (next === "bank") queueMicrotask(() => window.dispatchEvent(new Event("railor:bank-visible")));
    },
    rememberBank(url: string) { bankUrl.current = url; },
    warm(next: PriceMode) {
      if (next === "stablecoin") void loadStablecoin().then(component => setStable(() => component), () => setFailed(next));
      if (next === "gateways" && !locked) void loadGateways().then(component => setGateways(() => component), () => setFailed(next));
    },
  }), [base, locked]);

  useEffect(() => {
    if (mode === "stablecoin" && !Stable || mode === "gateways" && !locked && !Gateways) navigation.warm(mode);
  }, [mode, Stable, Gateways, locked, navigation]);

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
    // Touch users already warm a mode on pointer-down. Parsing both alternate
    // calculators at startup competes with the first quote edit on phones.
    if (connection?.saveData || connection?.effectiveType?.includes("2g") || window.matchMedia("(pointer: coarse), (max-width: 767px)").matches) return;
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

  const panel = mode === "gateways"
    ? lockedGateway ?? (Gateways && <Gateways basePath={base} country={country} />)
    : mode === "stablecoin" && Stable && <Stable basePath={base} initial={stablecoin} locked={locked} />;
  return <ModeNavigation.Provider value={navigation}>
    <div hidden={mode !== "bank"} style={{ display: mode === "bank" ? "contents" : "none" }}>{children}</div>
    {mode !== "bank" && (panel || <section className="price-surface p-3">
      <PriceModeTabs mode={mode} base={base} />
      {failed === mode
        ? <a href={base + "?mode=" + mode}>Reload comparison</a>
        : <RowsSkeleton label="Loading comparison" />}
    </section>)}
  </ModeNavigation.Provider>;
}
