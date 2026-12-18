"use client";

import { useEffect, useRef, useState } from "react";
import type { QuickQuoteProps } from "../../price/quick-quote";
import styles from "./dashboard.module.css";

type CalculatorComponent = typeof import("../../price/quick-quote").QuickQuote;

export function DesktopQuote(props: Pick<QuickQuoteProps, "initial" | "currencies" | "entityCountry">) {
  const placeholder = useRef<HTMLDivElement>(null);
  const [Calculator, setCalculator] = useState<CalculatorComponent>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (Calculator || failed || !placeholder.current) return;
    let active = true;
    // Load only for visible desktops. Mount the resolved module directly so
    // the calculator doesn't go through a second Suspense fallback on return.
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting || matchMedia("(max-width: 767px)").matches) return;
      observer.disconnect();
      void import("../../price/quick-quote").then(
        module => { if (active) setCalculator(() => module.QuickQuote); },
        () => { if (active) setFailed(true); },
      );
    }, { rootMargin: "220px" });
    observer.observe(placeholder.current);
    return () => { active = false; observer.disconnect(); };
  }, [Calculator, failed]);

  if (failed) return <button className={styles.pill} onClick={() => setFailed(false)}>Retry calculator</button>;
  if (!Calculator) return <div ref={placeholder} className={styles.quotePlaceholder} aria-busy="true" aria-label="Loading prices" />;
  return <>
    <div className={styles.quoteBackdrop} aria-hidden />
    <div className={styles.quoteInner}>
      <Calculator {...props} variant="app" compareBase="/app/prices" />
    </div>
  </>;
}
