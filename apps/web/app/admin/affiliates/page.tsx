import { and, eq, gte, sql } from "drizzle-orm";
import { getDb, productEvents } from "@railor/database";
import { AdminHeader } from "../../../components/admin/admin-shell";
import { ProviderLogo } from "../../../components/app/provider-logo";
import { ACTIVITY } from "../../../lib/activity";
import { getPartnerLinks } from "../../../lib/affiliates";
import { providerSite } from "../../../lib/provider-sites";
import { providerWordmark } from "../../../lib/provider-wordmarks";
import { removePartnerLink, savePartnerLink } from "./actions";
import { isOperatorRequest } from "../../../lib/operator-page";

export const dynamic = "force-dynamic";
export const metadata = { title: "Operations · Partner links" };

const card = "grid gap-4 rounded-2xl border border-[var(--color-line)] bg-[var(--color-surface)] p-5";
const row = "flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--color-line)] bg-[var(--color-surface)] p-4";
const input = "min-h-10 w-full rounded-xl border border-[var(--color-line-strong)] bg-[var(--color-surface)] px-3 text-[14px]";
const label = "grid gap-1 text-[12.5px] font-semibold text-[var(--color-ink-soft)]";
const hint = "text-[12px] font-normal text-[var(--color-muted)]";
const nameOf = (slug: string) => providerWordmark(slug)?.name ?? slug;

export default async function PartnerLinksPage({ searchParams }: { searchParams: Promise<{ notice?: string; error?: string }> }) {
  if (!(await isOperatorRequest())) return null;
  const params = await searchParams;
  const db = await getDb();
  const since = new Date(Date.now() - 30 * 86_400_000);
  const [links, opened] = await Promise.all([
    getPartnerLinks(),
    db.select({ slug: productEvents.targetId, clicks: sql<number>`count(*)::int` }).from(productEvents)
      .where(and(eq(productEvents.kind, ACTIVITY.providerOpened), gte(productEvents.createdAt, since)))
      .groupBy(productEvents.targetId),
  ]);
  const clicks = new Map(opened.map((item) => [item.slug, item.clicks]));
  const linked = Object.entries(links).sort(([a], [b]) => (clicks.get(b) ?? 0) - (clicks.get(a) ?? 0) || a.localeCompare(b));
  const missing = opened.filter((item) => !links[item.slug] && providerSite(item.slug)).sort((a, b) => b.clicks - a.clicks).slice(0, 10);

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <AdminHeader title="Partner links" description="Paste the link a provider’s partner programme gives you. It applies at once, never changes prices or ranking, and the visitor is told." />
      {params.notice ? <p role="status" className="rounded-xl bg-[var(--color-ok-bg)] px-4 py-3 text-[13.5px] font-semibold text-[var(--color-ok)]">{params.notice}</p> : null}
      {params.error ? <p role="alert" className="rounded-xl bg-[var(--color-bad-bg)] px-4 py-3 text-[13.5px] font-semibold text-[var(--color-bad)]">{params.error}</p> : null}

      <form action={savePartnerLink} className={card}>
        <h2 className="text-[15px] font-semibold">Add or replace a link</h2>
        <datalist id="partner-providers">{missing.map((item) => <option key={item.slug} value={item.slug}>{nameOf(item.slug)}</option>)}<option value="wise">Wise</option><option value="remitly">Remitly</option><option value="skydo">Skydo</option><option value="payoneer">Payoneer</option></datalist>
        <label className={label}>Provider <span className={hint}>Its slug, as in the /providers address</span><input name="providerSlug" list="partner-providers" required placeholder="wise" className={input} /></label>
        <label className={label}>Partner link <span className={hint}>If the programme supports deep links, put {"{url}"} where the page address goes, so the amount and currencies carry over</span><input name="link" required maxLength={800} placeholder="https://…" className={input} /></label>
        <button className="min-h-11 w-fit rounded-full bg-[var(--color-ink)] px-5 text-[14px] font-semibold text-white">Save link</button>
      </form>

      <section className="grid gap-2" aria-label="Partner links in use">
        <h2 className="text-[15px] font-semibold">In use</h2>
        {linked.length ? linked.map(([slug, link]) => (
          <article key={slug} className={row}>
            <ProviderLogo slug={slug} name={nameOf(slug)} size={32} />
            <div className="min-w-0 flex-1">
              <p className="text-[14.5px] font-semibold">{nameOf(slug)} <span className="text-[12.5px] font-normal text-[var(--color-muted)]">· {clicks.get(slug) ?? 0} signed-in clicks, 30 days</span></p>
              <p className="break-all text-[12.5px] text-[var(--color-muted)]">{link}</p>
            </div>
            <a href={`/go/${slug}`} target="_blank" rel="noopener" className="text-[12.5px] font-semibold text-[var(--color-orange-deep)]">Test</a>
            <form action={removePartnerLink}><input type="hidden" name="providerSlug" value={slug} /><button className="min-h-9 rounded-full border border-[var(--color-line-strong)] px-3 text-[12.5px] font-semibold">Remove</button></form>
          </article>
        )) : <p className="rounded-2xl border border-dashed border-[var(--color-line-strong)] p-5 text-[13px] text-[var(--color-muted)]">No partner links yet. Every “Visit” is a plain link.</p>}
      </section>

      {missing.length ? (
        <section className="grid gap-2" aria-label="Programmes worth joining">
          <h2 className="text-[15px] font-semibold">Most opened without a partner link</h2>
          <ul className={card}>
            {missing.map((item) => (
              <li key={item.slug} className="flex items-center gap-3 text-[14px]">
                <ProviderLogo slug={item.slug} name={nameOf(item.slug)} size={24} />
                <span className="flex-1 font-semibold">{nameOf(item.slug)}</span>
                <span className="text-[12.5px] text-[var(--color-muted)]">{item.clicks} {item.clicks === 1 ? "click" : "clicks"}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
