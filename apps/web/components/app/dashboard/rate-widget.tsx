"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { useDashboardRates } from "./use-dashboard-rates";
import { RateSparkline } from "./rate-sparkline";
import styles from "./dashboard.module.css";

/** Mid-market rate for the route this workspace checks most, over 30 days. */
export function RateWidget({ from, to }: { from: string; to: string }) {
  const { history } = useDashboardRates(from, to, true);
  if (history === undefined) return <section className={styles.card} aria-busy><div className={styles.empty} style={{ height: 150 }} /></section>;
  const points = (history?.points ?? []).filter((point): point is { date: string; rate: number } => typeof point.rate === "number");
  const first = points[0]?.rate;
  const last = points[points.length - 1]?.rate;
  const change = first && last ? ((last - first) / first) * 100 : null;
  return (
    <section className={styles.card} aria-labelledby="rate-title">
      <header className={styles.cardHead} style={{ marginBottom: 6 }}>
        <h2 id="rate-title">{from} → {to}</h2>
        <Link href={`/app/prices?from=${from}&to=${to}`}>Compare<ChevronRight size={15} aria-hidden /></Link>
      </header>
      {last ? (
        <>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
            <span className={styles.statValue} style={{ fontSize: 30 }}>{last.toLocaleString("en-US", { maximumFractionDigits: 4 })}</span>
            {change !== null ? <span className={styles.delta} data-dir={change > 0.005 ? "up" : change < -0.005 ? "down" : "flat"}>{change > 0 ? "+" : ""}{change.toFixed(2)}% · 30 days</span> : null}
          </div>
          <RateSparkline points={points} pair={`${from} → ${to}`} />
          <p className={styles.sub} style={{ marginTop: 6 }}>Mid-market, {history?.source ?? "public reference rate"}</p>
        </>
      ) : <p className={styles.sub}>The rate history for this pair isn’t available right now.</p>}
    </section>
  );
}
