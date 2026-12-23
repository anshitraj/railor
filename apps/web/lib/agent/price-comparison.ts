import type { AnswerOption } from "./engine";
import { extractAmounts } from "./fast-path";

export interface ComparisonSummary {
  from: string;
  to: string;
  amount: number;
  providerCount: number;
  direction?: "send" | "receive";
  senderCountry?: string;
}

export interface PriceComparison extends ComparisonSummary {
  quotes: { slug: string; name: string; payout: number }[];
}

function key(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]/g, "");
}

// Retain only comparable first-party results, before the writer's context is
// shortened. Partial prices, promotions and market estimates aren't payouts.
export function collectComparison(raw: Record<string, unknown>, context: unknown): PriceComparison | null {
  const { source_currency: from, destination_currency: to, amount, prices } = raw;
  if (typeof from !== "string" || typeof to !== "string" || !/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to)
    || typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0 || !Array.isArray(prices)) return null;
  const profile = context as { country?: string; direction?: string } | undefined;
  const direction = profile?.direction;
  const senderCountry = direction === "send" && typeof profile?.country === "string" ? profile.country.toUpperCase() : undefined;
  const quotes = prices.flatMap(row => {
    if (!row?.provider || !row.provider_name || row.cost_complete !== true || row.needs_confirmation
      || row.is_first_transfer_offer || row.basis === "market_estimate" || row.compliance?.status === "alert"
      || ["not_supported", "ineligible"].includes(row.eligibility)
      || (row.sender_country_restriction && row.sender_country_restriction !== senderCountry)
      || !Number.isFinite(row.recipient_amount) || row.recipient_amount <= 0) return [];
    return [{ slug: String(row.provider), name: String(row.provider_name), payout: Number(row.recipient_amount) }];
  });
  if (!quotes.length) return null;
  return {
    from, to, amount, quotes, providerCount: new Set(quotes.map(q => key(q.slug))).size,
    ...(direction === "send" || direction === "receive" ? { direction } : {}),
    ...(senderCountry ? { senderCountry } : {}),
  };
}

function missingPayout(value: string | null | undefined) {
  return !value?.trim() || /^(?:[-–—]+|n\/?a|unknown|not (?:available|provided)|null)$/i.test(value.trim());
}

// A tiered tool call shares one evidence ID across multiple amounts. Never
// substitute its first tier or the last streamed preview for the requested one.
export function applyComparison(
  comparisons: Map<string, PriceComparison[]>, options: AnswerOption[], question: string, headline: string,
): ComparisonSummary | undefined {
  if (!options.length || !comparisons.size) return;
  const referenced = new Set(options.flatMap(o => o.evidence));
  const groups = [...comparisons].filter(([id]) => referenced.has(id));
  const candidates = (groups.length ? groups : [...comparisons]).flatMap(([id, entries]) => entries.map(data => ({ id, data })));
  if (new Set(candidates.map(({ data }) => data.from + data.to)).size !== 1) return;
  const { from, to } = candidates[0]!.data;
  const pairs = [...(question + " " + headline).matchAll(/\b([A-Z]{3})\s*(?:to|→|->|\/)\s*([A-Z]{3})\b/g)];
  if (pairs.some(([, source, destination]) => source !== from || destination !== to)) return;
  const amounts = (text: string) => [...new Set(extractAmounts(text).filter(v => v.symbolCurrency === from).map(v => v.amount))];
  const requested = amounts(question);
  const stated = amounts(headline);
  if (requested.length > 1 || stated.length > 1 || (requested.length && stated.length && requested[0] !== stated[0])) return;
  const amount = requested[0] ?? stated[0];
  const matches = candidates.filter(({ data }) => amount === undefined || data.amount === amount);
  if (matches.length !== 1) return;
  const { id, data } = matches[0]!;
  let matched = false;
  for (const option of options) {
    if (/\b(promo|first[- ]transfer|new customers?|introductory)\b/i.test(option.name)) continue;
    const name = key(option.name.replace(/\s*\((?:standard|recurring|returning users?)\)$/i, ""));
    const rows = data.quotes.filter(q => (!option.slug || key(option.slug) === key(q.slug))
      && (key(q.name) === name || key(q.slug) === name));
    if (rows.length !== 1) continue;
    if (/\b(promo|first[- ]transfer|partial|estimate only)\b/i.test(option.note ?? "")) continue;
    const payout = rows[0]!.payout;
    if (!missingPayout(option.receives)) {
      // Keep the writer's existing label. Don't give an unrelated quote the
      // comparison's send basis just because the provider name matched.
      const values = extractAmounts(option.receives!);
      if (values.length === 1 && values[0]!.symbolCurrency === to && Math.abs(values[0]!.amount - payout) < 0.005) {
        option.quotedAmount = data.amount;
        matched = true;
      }
      continue;
    }
    option.quotedAmount = data.amount;
    matched = true;
    option.receives = payout.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 6 }) + " " + to;
    if (!option.evidence.includes(id)) option.evidence.push(id);
  }
  if (!matched) return;
  const { quotes: _quotes, ...summary } = data;
  return summary;
}
