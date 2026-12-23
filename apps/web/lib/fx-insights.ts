import type { ProviderHistory } from "./provider-history";
import { CURRENCY_HOME_COUNTRY } from "./price-destination";

export const currencies = Object.keys(CURRENCY_HOME_COUNTRY).sort();
export const defaultRoute = { from: "USD", to: "EUR", amount: 1000 };
export type Route = typeof defaultRoute;
export type Segment = "business" | "personal" | "freelancer";
export type WindowDays = 7 | 30 | 90;
export function validRoute({ from, to, amount }: Route) {
  return currencies.includes(from) && currencies.includes(to) && from !== to &&
    amount >= 1 && amount <= 10_000_000 && Math.round(amount * 100) / 100 === amount;
}

export function priceParams({ from, to, amount }: Route, profile: Segment) {
  return new URLSearchParams({ from, to, amount: String(amount), profile, direction: "send",
    purpose: profile === "personal" ? "personal" : "services", country: CURRENCY_HOME_COUNTRY[from]!,
    destinationCountry: CURRENCY_HOME_COUNTRY[to]! });
}

export function fmt(value: number) {
  return value.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

export type BasisFilter = "both" | "live_public" | "published";
type Obs = { date: string; slug: string; name: string; payout: number; basis: string; bps: number | null;
  fee: number | null; feeCurrency: string | null; rate: number | null; url: string | null; savedAt?: string };
type DailyQuote = ProviderHistory["days"][number]["quotes"][number];

// Source quality decides which observation represents a provider and day.
// A high tariff estimate must never displace an observed public quote.
function priority(q: DailyQuote) {
  return (q.basis === "live_public" ? 0 : 2) + Number(/^market:/i.test(q.providerSlug));
}

export function summarize(history: ProviderHistory, filter: BasisFilter) {
  const providers = new Map<string, { latest: Obs; observations: Obs[]; leads: number; contested: number }>();
  // Keep one stable identity when a collected slug loses its historical market: prefix.
  const canonical = new Map<string,string>();
  for (const day of history.days) for (const {providerSlug:slug} of day.quotes) {
    const key = slug.toLowerCase().replace(/^market:/,"");
    if (!canonical.has(key) || !/^market:/i.test(slug)) canonical.set(key,slug);
  }
  const days = history.days.map(day => {
    const rows: Obs[] = [];
    const selected = new Map<string, DailyQuote>();
    for (const q of day.quotes) {
      if (q.basis !== "live_public" && q.basis !== "published") continue;
      if (filter !== "both" && q.basis !== filter) continue;
      const key = q.providerSlug.toLowerCase().replace(/^market:/, "");
      if (!key || !Number.isFinite(q.recipientAmount) || q.recipientAmount <= 0) continue;
      const prior = selected.get(key);
      if (!prior || priority(q) < priority(prior) ||
        (priority(q) === priority(prior) && (q.savedAt ?? "") > (prior.savedAt ?? ""))) selected.set(key, q);
    }
    for (const [key,q] of selected) {
      const ref = day.midMarket;
      rows.push({ name: q.providerName, slug: canonical.get(key)!, date: day.date, payout: q.recipientAmount,
        fee: q.fee, feeCurrency: q.feeCurrency, rate: q.rate, url: q.sourceUrl, basis: q.basis, savedAt: q.savedAt,
        bps: ref && Number.isFinite(ref) && ref > 0 ? Math.round((1 - q.recipientAmount / ref) * 10000) : null });
    }
    rows.sort((a,b) => b.payout - a.payout || a.slug.localeCompare(b.slug));
    const leaders = new Map<string, number>();
    const contested = new Set<string>();
    for (const row of rows) {
      if (leaders.has(row.basis)) contested.add(row.basis);
      else leaders.set(row.basis, row.payout);
    }
    for (const row of rows) {
      const value = providers.get(row.slug) ?? { latest: row, observations: [], leads: 0, contested: 0 };
      value.latest = row;
      value.observations.push(row);
      if (contested.has(row.basis)) {
        value.contested++;
        if (row.payout === leaders.get(row.basis)) value.leads++;
      }
      providers.set(row.slug, value);
    }
    return { date: day.date, rows, reference: day.midMarket };
  });
  const stats = Array.from(providers.values(), item => {
    const costs = item.observations.flatMap(o => o.bps === null ? [] : [o.bps]);
    return { ...item, mean: costs.length ? Math.round(costs.reduce((a,b) => a+b, 0) / costs.length) : null };
  }).sort((a,b) => b.latest.date.localeCompare(a.latest.date) || b.latest.payout - a.latest.payout);
  const route = { from: history.from, to: history.to, amount: history.amount };
  return { days, stats, route, covered: days.filter(d => d.rows.length).length };
}
export type Insights = ReturnType<typeof summarize>;

export function csvCell(value: string | number | null) {
    const raw = String(value ?? "");
    const safe = typeof value === "string" && /^\s*[=+@-]/.test(raw) ? "'" + raw : raw;
    return '"' + safe.replaceAll('"','""') + '"';
}

export function observationsCsv(history: ProviderHistory, report: Insights) {
  return ["date_utc,profile,from,to,amount,provider,basis,quoted_payout,fee,fee_currency,rate,reference_payout,gap_bps,source",
    ...report.days.flatMap(day => day.rows.map(q => [day.date,history.profile,history.from,history.to,history.amount,
      q.name,q.basis,q.payout,q.fee,q.feeCurrency,q.rate,day.reference,q.bps,q.url].map(csvCell).join(",")))].join("\r\n");
}
