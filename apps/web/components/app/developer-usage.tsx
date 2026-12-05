import Link from "next/link";
import { Activity, ArrowRight, Gauge, Timer, TriangleAlert } from "lucide-react";
import { DeveloperHeading } from "./developer-heading";
import type { DailyUsagePoint, KeyRow, QuotaInfo, UsageRow } from "./developer-portal";
import styles from "./developer-portal.module.css";
import usage from "./developer-usage.module.css";

const number = (value: number) => value.toLocaleString("en-US");
const day = (value: string) => new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export function DeveloperUsage({ keys, usage: endpoints, dailySeries, quota }: {
  keys: KeyRow[]; usage: UsageRow[]; dailySeries: DailyUsagePoint[]; quota: QuotaInfo | null;
}) {
  const requests30 = dailySeries.reduce((sum, point) => sum + point.count, 0);
  const errors30 = dailySeries.reduce((sum, point) => sum + point.errors, 0);
  const errorRate = requests30 ? (errors30 / requests30) * 100 : null;
  const slowest = endpoints.reduce<UsageRow | null>((worst, row) => (!worst || row.p95 > worst.p95 ? row : worst), null);
  const peak = Math.max(1, ...dailySeries.map((point) => point.count));
  const usedPct = quota ? Math.min(100, (quota.used / Math.max(1, quota.cap)) * 100) : 0;
  const activeKeys = keys.filter((key) => !key.revoked);

  return (
    <div className={styles.portal}>
      <DeveloperHeading title="Usage" description="Requests made with your workspace’s API keys, from your code and your AI tools." />

      <section className={usage.stats} aria-label="Usage summary">
        <article>
          <span className={usage.icon}><Gauge size={18} aria-hidden /></span>
          <h2>This month</h2>
          <strong>{quota ? number(quota.used) : "0"}{quota ? <small> / {number(quota.cap)}</small> : null}</strong>
          {quota ? <div className={styles.miniMeter} role="meter" aria-valuemin={0} aria-valuemax={quota.cap} aria-valuenow={quota.used} aria-label="Requests used this month"><span style={{ width: `${usedPct}%` }} /></div> : <p>Appears once you have an active key</p>}
        </article>
        <article>
          <span className={usage.icon}><Activity size={18} aria-hidden /></span>
          <h2>Last 30 days</h2>
          <strong>{number(requests30)}</strong>
          <p>requests</p>
        </article>
        <article>
          <span className={usage.icon}><TriangleAlert size={18} aria-hidden /></span>
          <h2>Error rate</h2>
          <strong>{errorRate === null ? "—" : `${errorRate < 10 ? errorRate.toFixed(1) : Math.round(errorRate)}%`}</strong>
          <p>{errorRate === null ? "No requests yet" : `${number(errors30)} failed in 30 days`}</p>
        </article>
        <article>
          <span className={usage.icon}><Timer size={18} aria-hidden /></span>
          <h2>Slowest p95</h2>
          <strong>{slowest ? `${number(slowest.p95)} ms` : "—"}</strong>
          <p>{slowest ? <code>{slowest.endpoint}</code> : "No requests yet"}</p>
        </article>
      </section>

      <section className={styles.card} aria-labelledby="daily-title">
        <div className={styles.cardHeading}><h2 id="daily-title">Requests per day</h2><span className={styles.usageNumbers}>Last 30 days</span></div>
        {requests30 ? (
          <>
            <div className={usage.chart} role="img" aria-label={`Daily API requests over the last 30 days, ${number(requests30)} in total`}>
              {dailySeries.map((point) => (
                <span key={point.day} title={`${day(point.day)}: ${number(point.count)} requests, ${number(point.errors)} errors`} style={{ height: `${Math.max(3, (point.count / peak) * 100)}%` }}>
                  {point.errors ? <i style={{ height: `${Math.min(100, (point.errors / point.count) * 100)}%` }} /> : null}
                </span>
              ))}
            </div>
            <div className={usage.axis} aria-hidden><span>{day(dailySeries[0]!.day)}</span><span>{day(dailySeries[dailySeries.length - 1]!.day)}</span></div>
            <p className={usage.legend}><span /> Requests <span data-tone="error" /> Errors</p>
          </>
        ) : <p className={styles.note}>No requests in the last 30 days. Run the quick start request to see activity here.</p>}
      </section>

      <section className={styles.card} aria-labelledby="endpoints-title">
        <div className={styles.cardHeading}><h2 id="endpoints-title">By endpoint</h2></div>
        {endpoints.length ? (
          <div className={styles.scroll}>
            <table>
              <thead><tr><th>Endpoint</th><th>Requests</th><th>Errors</th><th>p95</th></tr></thead>
              <tbody>{endpoints.map((row) => <tr key={row.endpoint}><td><code>{row.endpoint}</code></td><td>{number(row.count)}</td><td>{number(row.errors)}</td><td>{number(row.p95)} ms</td></tr>)}</tbody>
            </table>
          </div>
        ) : <p className={styles.note}>No requests yet this month.</p>}
      </section>

      <section className={styles.card} aria-labelledby="by-key-title">
        <div className={styles.cardHeading}>
          <h2 id="by-key-title">By key</h2>
          <Link href="/app/developers" className={styles.textButton}>Manage keys<ArrowRight size={13} aria-hidden /></Link>
        </div>
        {activeKeys.length ? (
          <ul className={usage.keys}>
            {activeKeys.map((key) => (
              <li key={key.id}>
                <div className={styles.keyMeta}><strong>{key.label}</strong><small><code>{key.prefix}…</code> · <span className={styles.mode} data-mode={key.mode}>{key.mode === "live" ? "Live" : "Legacy"}</span></small></div>
                <div className={styles.keyUsage}>
                  <small>{number(key.monthlyUsed ?? 0)}{key.monthlyCap ? ` / ${number(key.monthlyCap)} requests` : " requests"}</small>
                  {key.monthlyCap ? <div className={styles.miniMeter} aria-hidden><span style={{ width: `${Math.min(100, ((key.monthlyUsed ?? 0) / Math.max(1, key.monthlyCap)) * 100)}%` }} /></div> : null}
                </div>
              </li>
            ))}
          </ul>
        ) : <p className={styles.note}>Create a key to start tracking usage.</p>}
      </section>
    </div>
  );
}
