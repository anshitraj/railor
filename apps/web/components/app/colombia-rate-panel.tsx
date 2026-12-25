"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useState } from "react";
import { trmSource, type TrmReport } from "../../lib/colombia";
import s from "./bank-rate-panel.module.css";

export function ColombiaRatePanel({ compact }: { compact?: boolean }) {
  const [report, setReport] = useState<TrmReport | null>(null);
  useEffect(() => {
    let controller: AbortController | undefined;
    let timer: number | undefined, expires = 0;
    async function load() {
      if (controller || document.hidden) return;
      window.clearTimeout(timer);
      setReport(null);
      const request = new AbortController();
      controller = request;
      const start = Date.now();
      const timeout = window.setTimeout(() => request.abort(), 8_000);
      try {
        const result = await fetch("/api/prices/colombia", { signal: request.signal });
        if (!result.ok) return;
        const { report, serverTime, currency, base, indicative } = await result.json();
        if (request.signal.aborted || indicative !== true || base !== "COP" || currency !== "USD" ||
            !Array.isArray(report?.intervals) || !report.intervals.length) return;
        // Use server time for the boundary, even on a device set to another date.
        const remaining = report.expiresAt - serverTime - (Date.now() - start);
        if (!(remaining > 0 && remaining <= 10 * 86_400_000)) return;
        setReport(report);
        expires = Date.now() + remaining;
        timer = window.setTimeout(() => { setReport(null); void load(); }, remaining);
      } catch { /* This panel is independent of provider quotes. */ }
      finally { window.clearTimeout(timeout); controller = undefined; }
    }
    function resume() {
      if (!document.hidden && Date.now() >= expires) void load();
    }
    document.addEventListener("visibilitychange", resume);
    void load();
    return () => {
      document.removeEventListener("visibilitychange", resume);
      window.clearTimeout(timer);
      controller?.abort();
    };
  }, []);
  return <ColombiaRateRows report={report} compact={compact} />;
}

const formatDay = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "2-digit", timeZone: "UTC" });
function DateCell({ date }: { date: string }) {
  return <time dateTime={date}>{formatDay.format(new Date(date))}</time>;
}

export function ColombiaRateRows({ report, compact }: { report: TrmReport | null; compact?: boolean }) {
  if (!report?.intervals.length) return null;
  return <details className={s.bankRates} data-compact={compact || undefined}>
    <summary>Colombian peso rates<ChevronDown size={16} aria-hidden /></summary>
    <p>Colombia’s official market rate (TRM) in pesos per US dollar. Banks set their own rates and fees. Dates are in Colombia.</p>
    <table className={s.ringgit} aria-label="Official Colombian pesos per US dollar">
      <thead><tr><th scope="col">Valid from</th><th scope="col">Through</th><th scope="col">COP / USD</th></tr></thead>
      <tbody>{report.intervals.map(({ from, through, rate }) => <tr key={from}>
        <th scope="row"><DateCell date={from} /></th>
        <td><DateCell date={through} /></td>
        <td>{rate}</td>
      </tr>)}</tbody>
    </table>
    <small><a href={trmSource.definition} target="_blank" rel="noreferrer">{trmSource.publisher}</a>
      {" · "}Updated <time dateTime={report.updated}>{report.updated}</time><br />
      <a href={trmSource.url} target="_blank" rel="noreferrer" lang="es">{trmSource.label}</a>
      {" · "}<a href={trmSource.licenseUrl} target="_blank" rel="noreferrer">{trmSource.license}</a>
    </small>
  </details>;
}
