"use client";

import { useEffect, useState } from "react";
import { deliverySummary, estimatedArrival } from "../../lib/delivery-window";
import styles from "../app/price-check.module.css";

export function useLocalMinute() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const update = () => { if (!document.hidden) setNow(Date.now()); };
    update();
    const timer = window.setInterval(update, 60_000);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  return now;
}

export function ArrivalWindow({ label, detail, fallback, durationOnly }: { label: string | null; detail?: string; fallback?: string; durationOnly?: boolean }) {
  if (durationOnly) return <dd title={detail ?? undefined}>{deliverySummary(label)}</dd>;
  return <ArrivalWithDate label={label} detail={detail} fallback={fallback} />;
}

function ArrivalWithDate({ label, detail, fallback }: { label: string | null; detail?: string; fallback?: string }) {
  const now = useLocalMinute();
  const date = now === null ? null : estimatedArrival(label, new Date(now), detail);
  const summary = label && /^[TD]\+\d+ business days?$/i.test(label) ? label : deliverySummary(label);
  return <dd title={detail ?? label ?? undefined}>
    {summary === "Check timing" && fallback ? fallback : summary}
    {date && <span className={styles.arrivalDate}>Est. by {date} if processing starts now</span>}
  </dd>;
}
