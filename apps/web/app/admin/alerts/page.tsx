import { activeNewsDraft } from "../../../lib/provider-updates";
import { desc } from "drizzle-orm";
import { ArrowUpRight } from "lucide-react";
import { getDb, providerAlerts } from "@railor/database";
import { AdminHeader } from "../../../components/admin/admin-shell";
import { ProviderLogo } from "../../../components/app/provider-logo";
import { updateProviderAlert } from "./actions";
import { RunScanButton } from "./run-button";
import { isOperatorRequest } from "../../../lib/operator-page";

export const dynamic = "force-dynamic";
export const metadata = { title: "Operations · Provider news" };

type Alert = typeof providerAlerts.$inferSelect;

const input = "min-h-10 w-full rounded-xl border border-[var(--color-line-strong)] bg-[var(--color-surface)] px-3 text-[14px]";
const label = "grid gap-1 text-[12.5px] font-semibold text-[var(--color-ink-soft)]";
const button = "min-h-10 rounded-full border border-[var(--color-line-strong)] px-4 text-[13.5px] font-semibold";
const day = (date: Date | null) => (date ? date.toISOString().slice(0, 10) : "");
const KIND: Record<string, string> = { regulatory_action: "Regulatory action", outage: "Outage", shutdown: "Shutdown", license: "Licence", fee_change: "Fee change", other: "Other" };
const STATUS_TONE: Record<string, string> = {
  draft: "bg-[#fff1d6] text-[#7a4f0e]",
  live: "bg-[var(--color-ok-bg)] text-[var(--color-ok)]",
  dismissed: "bg-[var(--color-canvas)] text-[var(--color-muted)]",
  resolved: "bg-[var(--color-canvas)] text-[var(--color-muted)]",
};

export default async function ProviderNewsPage() {
  if (!(await isOperatorRequest())) return null;
  const db = await getDb();
  let alerts: Alert[] = [];
  let missing = false;
  try {
    alerts = await db.select().from(providerAlerts).orderBy(desc(activeNewsDraft), desc(providerAlerts.foundAt)).limit(150);
  } catch {
    missing = true;
  }
  const now = new Date();
  const expired = (alert: Alert) => alert.expiresAt !== null && alert.expiresAt <= now;
  const groups = [
    { id: "draft", title: "To review", empty: "Nothing waiting. New findings arrive here after each scan.", rows: alerts.filter((alert) => alert.status === "draft" && !expired(alert)) },
    { id: "live", title: "Showing on Railor", empty: "No news alerts are showing.", rows: alerts.filter((alert) => alert.status === "live" && !expired(alert)) },
    { id: "expired", title: "Expired", empty: "None yet.", rows: alerts.filter(alert => (alert.status === "live" || alert.status === "draft") && expired(alert)).slice(0, 30) },
    { id: "closed", title: "Dismissed and resolved", empty: "None yet.", rows: alerts.filter((alert) => alert.status === "dismissed" || alert.status === "resolved").slice(0, 30) },
  ];
  return (
    <>
      <AdminHeader
        title="Provider news"
        description="Raids, investigations, outages, shutdowns, licence and fee changes found in the last day’s news. The scan only drafts: nothing appears beside a provider’s price until you approve it. Keep the wording factual and attributed; an investigation is not a finding."
        action={<RunScanButton />}
      />
      {missing ? <p className="mt-6 rounded-2xl bg-[#fff1d6] p-4 text-[13.5px] text-[#7a4f0e]">The provider_alerts table isn’t in this database yet. Apply migration 0040 first.</p> : null}
      <div className="mt-6 grid gap-10">
        {groups.map((group) => (
          <section key={group.id} className="grid gap-4" aria-labelledby={`alerts-${group.id}`}>
            <h2 id={`alerts-${group.id}`} className="text-[17px] font-semibold">{group.title} <span className="text-[var(--color-muted)]">{group.rows.length}</span></h2>
            {group.rows.length ? group.rows.map((alert) => <AlertCard key={alert.id} alert={alert} />) : <p className="text-[13.5px] text-[var(--color-muted)]">{group.empty}</p>}
          </section>
        ))}
      </div>
    </>
  );
}

function AlertCard({ alert }: { alert: Alert }) {
  const closed = alert.status === "dismissed" || alert.status === "resolved";
  return (
    <article className="grid gap-4 rounded-3xl border border-[var(--color-line)] bg-[var(--color-surface)] p-5">
      <header className="flex flex-wrap items-center gap-3">
        <ProviderLogo slug={alert.providerSlug} name={alert.providerName} size={36} />
        <div className="min-w-0 flex-1">
          <p className="text-[15.5px] font-semibold">{alert.providerName} <span className="font-mono text-[12px] font-normal text-[var(--color-muted)]">{alert.providerSlug}</span></p>
          <p className="text-[12.5px] text-[var(--color-muted)]">
            {KIND[alert.kind] ?? alert.kind} · found {day(alert.foundAt)}{alert.eventDate ? ` · event ${alert.eventDate}` : ""} · {alert.confidence}% confident · {alert.sources.length} {alert.sources.length === 1 ? "source" : "sources"}
          </p>
        </div>
        <span className={`rounded-full px-2.5 py-0.5 text-[12px] font-bold capitalize ${STATUS_TONE[alert.status] ?? ""}`}>{alert.status}</span>
      </header>

      <ul className="grid gap-2">
        {alert.sources.map((source) => (
          <li key={source.url} className="rounded-2xl bg-[var(--color-canvas)] px-4 py-3 text-[13.5px]">
            <a href={source.url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 font-semibold hover:underline">{source.title}<ArrowUpRight size={13} aria-hidden /></a>
            <span className="block text-[12px] text-[var(--color-muted)]">{source.publisher ?? ""}{source.publishedAt ? ` · ${source.publishedAt.slice(0, 10)}` : ""}</span>
            {source.quote ? <q className="mt-1 block text-[13px] text-[var(--color-ink-soft)]">{source.quote}</q> : null}
          </li>
        ))}
      </ul>

      <form action={updateProviderAlert} className="grid gap-3">
        {/* Not "id": a field with that name hides form.id, and React then leaves out which button was pressed. */}
        <input type="hidden" name="alertId" value={alert.id} />
        <div className="grid gap-3 sm:grid-cols-3">
          <label className={label}>Provider slug<input name="providerSlug" defaultValue={alert.providerSlug} className={`${input} font-mono`} /></label>
          <label className={label}>Provider name<input name="providerName" defaultValue={alert.providerName} className={input} /></label>
          <label className={label}>Severity
            <select name="severity" defaultValue={alert.severity} className={input}><option value="alert">Alert (red)</option><option value="caution">Caution (amber)</option></select>
          </label>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className={label}>Badge label<input name="label" defaultValue={alert.label} maxLength={40} className={input} /></label>
          <label className={`${label} sm:col-span-2`}>Title<input name="title" defaultValue={alert.title} maxLength={140} className={input} /></label>
        </div>
        <label className={label}>Detail<textarea name="detail" defaultValue={alert.detail} maxLength={700} rows={3} className={`${input} py-2`} /></label>
        <div className="grid gap-3 sm:grid-cols-4">
          <label className={label}>Authority<input name="regime" defaultValue={alert.regime} maxLength={40} className={input} /></label>
          <label className={label}>Currencies<input name="currencies" defaultValue={alert.currencies.join(", ")} placeholder="All" className={`${input} uppercase`} /></label>
          <label className={label}>Countries<input name="countries" defaultValue={alert.countries.join(", ")} placeholder="All" className={`${input} uppercase`} /></label>
          <label className={label}>Show until<input type="date" name="expiresAt" defaultValue={day(alert.expiresAt)} className={input} /></label>
        </div>
        <label className={label}>Note under the detail<input name="extra" defaultValue={alert.extra ?? ""} maxLength={300} className={input} /></label>
        <div className="flex flex-wrap gap-2">
          {/* Save comes first so that pressing Enter in a field saves, and never publishes. */}
          <button name="intent" value="save" className={button}>Save</button>
          {alert.status !== "live" && !closed ? <button name="intent" value="approve" className="order-first min-h-10 rounded-full bg-[var(--color-ok)] px-4 text-[13.5px] font-semibold text-white">Approve and show</button> : null}
          {alert.status === "draft" ? <button name="intent" value="dismiss" className={`${button} text-[var(--color-muted)]`}>Dismiss</button> : null}
          {alert.status === "live" ? <button name="intent" value="resolve" className={button}>Resolve (stop showing)</button> : null}
          {closed ? <button name="intent" value="reopen" className={button}>Back to review</button> : null}
        </div>
      </form>
    </article>
  );
}
