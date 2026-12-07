import "server-only";
import {
  COMPLIANCE_REVIEWED_AT,
  INDIA_RECEIVING_PRODUCTS,
  KYC_REVIEWED_AT,
  PROVIDER_COMPLIANCE_RULES,
  complianceAlertsFor,
  complianceFor,
  kycFor,
  loadLiveProviderAlerts,
  loadProviderBySlug,
  type ComplianceBadgeInfo,
  type ComplianceRoute,
  type ComplianceRule,
  type CustomerContext,
} from "@railor/core";
import { DISCOVERED_PROVIDERS } from "../corridor-discovery";
import { GUIDES } from "../guides/catalog";
import { GUIDE_CONTENT, type Block } from "../guides/content";
import { stripGuideMarkup } from "../guides/schema";
import { providerFacts } from "../provider-facts";
import type { RateHistory } from "../rate-history";

/**
 * Railor's deterministic internal intelligence layer for Metabolic:
 *   1. Full-text search across all 21 verified Railor editorial guides
 *      (FY 2026-27 India LRS/TCS, NRE/NRO FEMA rules, SWIFT OUR/SHA/BEN,
 *      country bank codes, HDFC/ICICI/SBI LRS wires, freelancer e-FIRA/LUT).
 *   2. Unified first-party Provider Dossier merging `provider-facts.ts`,
 *      `provider-kyc.ts`, `provider-compliance.ts` (including live ED/FEMA
 *      alerts), `INDIA_RECEIVING_PRODUCTS`, `corridor-discovery.json`, and SQL.
 *   3. Aladdin-style deterministic FX analytics (percentile rank, high/low,
 *      volatility, timing signal) so the LLM never guesses math on raw series.
 */

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "from", "that", "this", "what", "when", "where",
  "which", "about", "into", "your", "have", "does", "should", "would", "could",
  "how", "are", "can", "you", "use", "get", "send", "money", "transfer", "abroad",
  "best", "way", "compare", "check", "right", "now", "today", "there", "their",
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9%₹$€£]+/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

function blockToPlainText(block: Block): string {
  switch (block.type) {
    case "p":
      return stripGuideMarkup(block.text);
    case "list":
      return block.items.map((item) => `• ${stripGuideMarkup(item)}`).join("\n");
    case "callout":
      return `[${block.title}] ${stripGuideMarkup(block.text)}`;
    case "table": {
      const header = block.head.join(" | ");
      const rows = block.rows.map((r) => r.map(stripGuideMarkup).join(" | ")).join("\n");
      return `${block.caption ? `${stripGuideMarkup(block.caption)}\n` : ""}${header}\n${rows}`;
    }
    case "steps":
      return block.items.map((s, i) => `${i + 1}. ${s.title}: ${stripGuideMarkup(s.text)}`).join("\n");
    case "video":
    case "figure":
      return `${block.title}: ${stripGuideMarkup(block.caption)}`;
  }
}

export interface GuideSearchMatch {
  slug: string;
  title: string;
  url: string;
  updated: string;
  summary: string;
  takeaways: string[];
  matched_sections: Array<{ heading: string; excerpt: string }>;
  matched_faqs: Array<{ q: string; a: string }>;
  sources: Array<{ label: string; url: string }>;
}

/** Searches all 21 Railor guides and returns the highest-signal chapters, tables, and FAQs. */
export function searchRailorGuides(query: string, limit = 3): GuideSearchMatch[] {
  const tokens = tokenize(query);
  const rawLower = query.toLowerCase();
  if (!tokens.length && rawLower.trim().length < 2) return [];

  const scored = GUIDES.map((meta) => {
    const content = GUIDE_CONTENT[meta.slug];
    if (!content) return null;

    const titleHay = `${meta.slug.replaceAll("-", " ")} ${meta.title} ${meta.summary} ${meta.route.label}`.toLowerCase();
    let baseScore = 0;
    for (const token of tokens) {
      if (titleHay.includes(token)) baseScore += 8;
      if (meta.slug.includes(token)) baseScore += 6;
    }
    if (rawLower.includes("tcs") || rawLower.includes("lrs")) {
      if (meta.slug === "lrs-limit-and-tcs-explained" || meta.slug === "send-money-abroad-for-study-from-india") baseScore += 18;
    }
    if (rawLower.includes("nre") || rawLower.includes("nro") || rawLower.includes("fcnr") || rawLower.includes("15ca") || rawLower.includes("15cb")) {
      if (meta.slug === "send-money-to-india-nre-nro-accounts") baseScore += 22;
    }
    if (rawLower.includes("swift") || /\b(our|sha|ben)\b/.test(rawLower)) {
      if (meta.slug === "swift-charges-our-sha-ben-explained") baseScore += 22;
    }
    if (rawLower.includes("iban") || rawLower.includes("ifsc") || rawLower.includes("bsb") || rawLower.includes("sort code") || rawLower.includes("clabe") || rawLower.includes("aba")) {
      if (meta.slug === "iban-swift-bic-explained") baseScore += 20;
    }
    if (rawLower.includes("fira") || rawLower.includes("firc") || rawLower.includes("lut") || rawLower.includes("freelanc") || rawLower.includes("p0802")) {
      if (meta.slug === "receive-money-from-abroad-in-india") baseScore += 20;
    }
    if (rawLower.includes("hawala") || rawLower.includes("safe") || rawLower.includes("rbi") || rawLower.includes("ffmc") || rawLower.includes("scam") || rawLower.includes("pa-cb")) {
      if (meta.slug === "is-this-money-transfer-service-safe-in-india") baseScore += 20;
    }
    if (rawLower.includes("gic") || rawLower.includes("20635") || rawLower.includes("20,635") || rawLower.includes("flywire") || rawLower.includes("tuition") || rawLower.includes("study")) {
      if (meta.slug === "send-money-abroad-for-study-from-india" || meta.slug === "send-money-from-india-to-canada") baseScore += 18;
    }
    if (rawLower.includes("credit card") || rawLower.includes("debit card") || rawLower.includes("cash advance") || rawLower.includes("ach")) {
      if (meta.slug === "debit-card-vs-bank-transfer") baseScore += 18;
    }
    if (rawLower.includes("hdfc") || rawLower.includes("icici") || rawLower.includes("sbi") || rawLower.includes("cheapest")) {
      if (meta.slug === "cheapest-way-to-send-money-abroad-from-india") baseScore += 14;
    }

    const sectionScores = content.sections
      .filter((s) => s.id !== "use-railor")
      .map((section) => {
        const text = section.blocks.map(blockToPlainText).join("\n\n");
        const hay = `${section.heading} ${section.lead ?? ""} ${text}`.toLowerCase();
        let sScore = 0;
        for (const token of tokens) {
          if (section.heading.toLowerCase().includes(token)) sScore += 5;
          if (hay.includes(token)) sScore += 2;
        }
        if (section.blocks.some((b) => b.type === "table") && sScore > 0) sScore += 3;
        return { section, text, sScore };
      })
      .sort((a, b) => b.sScore - a.sScore);

    const faqScores = content.faq
      .map((faq) => {
        const hay = `${faq.q} ${faq.a}`.toLowerCase();
        const fScore = tokens.reduce((sum, token) => sum + (hay.includes(token) ? 3 : 0), 0);
        return { faq, fScore };
      })
      .filter((x) => x.fScore > 0)
      .sort((a, b) => b.fScore - a.fScore);

    const topSectionScore = sectionScores.slice(0, 2).reduce((sum, x) => sum + x.sScore, 0);
    const total = baseScore + topSectionScore + (faqScores[0]?.fScore ?? 0);
    if (total <= 0) return null;

    return {
      total,
      match: {
        slug: meta.slug,
        title: meta.title,
        url: `/guides/${meta.slug}`,
        updated: meta.updated,
        summary: meta.summary,
        takeaways: (content.takeaways ?? []).map(stripGuideMarkup),
        matched_sections: sectionScores.slice(0, 3).map(({ section, text }) => ({
          heading: section.heading,
          excerpt: text.length > 2_200 ? `${text.slice(0, 2_200)}…` : text,
        })),
        matched_faqs: faqScores.slice(0, 3).map(({ faq }) => ({ q: faq.q, a: stripGuideMarkup(faq.a) })),
        sources: (content.sources ?? []).slice(0, 6),
      },
    };
  })
    .filter((item): item is { total: number; match: GuideSearchMatch } => item !== null)
    .sort((a, b) => b.total - a.total);

  return scored.slice(0, Math.min(Math.max(limit, 1), 4)).map((x) => x.match);
}

/** Loads reviewed live provider alerts from DB, returning an empty list if DB is unavailable. */
export async function safeLoadLiveAlerts(): Promise<ComplianceRule[]> {
  try {
    return await loadLiveProviderAlerts();
  } catch {
    return [];
  }
}

/** Returns active compliance rules & ED/FEMA/RBI alerts filtered by provider, country, or currency. */
export async function queryRegulatoryAlerts(opts: {
  provider?: string;
  country?: string;
  currency?: string;
  alertsOnly?: boolean;
}) {
  const live = await safeLoadLiveAlerts();
  const all = [...live, ...PROVIDER_COMPLIANCE_RULES];
  const slug = opts.provider?.trim().toLowerCase();
  const country = opts.country?.trim().toUpperCase();
  const currency = opts.currency?.trim().toUpperCase();

  const seen = new Set<string>();
  const matched = all.filter((rule) => {
    if (opts.alertsOnly && rule.status !== "alert") return false;
    if (slug && rule.slug.toLowerCase() !== slug && !rule.slug.toLowerCase().includes(slug)) return false;
    if (country && rule.countries?.length && !rule.countries.includes(country)) return false;
    if (currency && rule.currencies?.length && !rule.currencies.includes(currency)) return false;
    const key = `${rule.slug}:${rule.title}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  // Always sort alerts first, then cautions, then compliant regimes.
  const rank = { alert: 0, caution: 1, compliant: 2 } as const;
  matched.sort((a, b) => rank[a.status] - rank[b.status]);

  return {
    reviewed_at: COMPLIANCE_REVIEWED_AT,
    count: matched.length,
    rules: matched.slice(0, 20).map((r) => ({
      provider: r.slug,
      status: r.status,
      label: r.label,
      regime: r.regime,
      title: r.title,
      detail: r.detail,
      extra: r.extra ?? null,
      currencies: r.currencies ?? null,
      countries: r.countries ?? null,
      source: { label: r.sourceLabel, url: r.sourceUrl },
      updated_at: r.updatedAt,
    })),
  };
}

/**
 * Unified first-party provider dossier: merges published fees/limits/tax/delivery
 * (`provider-facts.ts`), country-specific KYC documents & approval times
 * (`provider-kyc.ts`), regulatory alerts (`provider-compliance.ts`), India
 * receiving schedules, corridor discovery, and SQL metadata.
 */
export async function buildProviderProfile(
  slug: string,
  opts: {
    from?: string;
    to?: string;
    profile?: CustomerContext["profile"];
    country?: string;
    direction?: CustomerContext["direction"];
  } = {},
) {
  const clean = slug.trim().toLowerCase();
  const from = (opts.from || "USD").toUpperCase();
  const to = (opts.to || (from === "INR" ? "USD" : "INR")).toUpperCase();
  const profile = opts.profile ?? "personal";
  const inferredCountry =
    opts.country ||
    (from === "GBP" ? "GB" : from === "EUR" ? "DE" : from === "JPY" ? "JP" : from === "AED" ? "AE" : from === "SGD" ? "SG" : from === "CHF" ? "CH" : from === "CAD" ? "CA" : from === "AUD" ? "AU" : from === "USD" && to !== "INR" ? "US" : "IN");
  const country = inferredCountry.toUpperCase();
  const direction = opts.direction ?? "send";

  const [dbRow, liveAlerts] = await Promise.all([
    loadProviderBySlug(clean).catch(() => null),
    safeLoadLiveAlerts(),
  ]);

  const facts = providerFacts(clean, { from, to });
  const kycPrimary = kycFor(clean, { profile, country, direction });
  const kycAlt =
    direction === "send"
      ? kycFor(clean, { profile: "business", country, direction: "receive" })
      : kycFor(clean, { profile: "personal", country, direction: "send" });

  const route: ComplianceRoute = {
    from,
    to,
    ...(direction === "send" ? { sourceCountry: country } : { destinationCountry: country }),
  };
  const compliance: ComplianceBadgeInfo | null = complianceFor(clean, route, liveAlerts);
  const alerts = complianceAlertsFor(clean, route, liveAlerts);
  const indiaReceiving = INDIA_RECEIVING_PRODUCTS.find((p) => p.slug === clean) ?? null;
  const discovered = DISCOVERED_PROVIDERS.find((p) => p.slug === clean) ?? null;

  if (!facts && !kycPrimary && !compliance && !indiaReceiving && !discovered && !dbRow) {
    return null;
  }

  return {
    provider: clean,
    name: dbRow?.provider.name ?? indiaReceiving?.name ?? discovered?.name ?? clean,
    website: dbRow?.provider.websiteUrl ?? indiaReceiving?.url ?? discovered?.website ?? null,
    route_context: { from, to, profile, country, direction },
    compliance_status: compliance,
    active_regulatory_alerts: alerts,
    published_facts: facts
      ? {
          reviewed_at: facts.reviewedAt,
          fees: facts.fees?.lines ?? null,
          limits: facts.limits?.lines ?? null,
          tax: facts.tax?.lines ?? null,
          delivery: facts.delivery ? { label: facts.delivery.label, detail: facts.delivery.detail } : null,
          paperwork: facts.paperwork?.lines ?? null,
          sources: [
            ...(facts.fees?.sources ?? []),
            ...(facts.limits?.sources ?? []),
            ...(facts.tax?.sources ?? []),
            ...(facts.delivery?.sources ?? []),
            ...(facts.paperwork?.sources ?? []),
          ].filter((s, idx, arr) => arr.findIndex((x) => x.url === s.url) === idx),
        }
      : null,
    kyc: kycPrimary
      ? {
          reviewed_at: KYC_REVIEWED_AT,
          applies_to: kycPrimary.appliesTo,
          country: kycPrimary.country ?? country,
          match: kycPrimary.match,
          scope: kycPrimary.scope,
          approval_time: kycPrimary.approvalTime?.label ?? null,
          approval_detail: kycPrimary.approvalTime?.detail ?? null,
          verified_by: kycPrimary.verifiedBy ?? [],
          documents: kycPrimary.documents,
          documents_note: kycPrimary.documentsNote ?? null,
          source_url: kycPrimary.documentsUrl,
        }
      : null,
    alternate_flow_kyc:
      kycAlt && kycAlt.scope !== kycPrimary?.scope
        ? {
            scope: kycAlt.scope,
            approval_time: kycAlt.approvalTime?.label ?? null,
            verified_by: kycAlt.verifiedBy ?? [],
            documents: kycAlt.documents,
            source_url: kycAlt.documentsUrl,
          }
        : null,
    india_export_receiving: indiaReceiving
      ? { currencies: indiaReceiving.currencies, fee_summary: indiaReceiving.fee, url: indiaReceiving.url }
      : null,
    corridor_discovery: discovered
      ? {
          reviewed_at: discovered.reviewedAt,
          pricing_note: discovered.pricingNote,
          routes: discovered.routes.slice(0, 12),
          sources: discovered.sources,
        }
      : null,
    sql_summary: dbRow
      ? {
          category: dbRow.provider.category,
          products: dbRow.products.map((p) => p.product),
          has_api: dbRow.provider.hasApi,
          has_sandbox: dbRow.provider.hasSandbox,
          kyb_requirements: dbRow.requirements.slice(0, 12).map((r) => ({ key: r.key, label: r.label, mandatory: r.mandatory, note: r.note })),
          verified_at: dbRow.provider.lastVerifiedAt?.toISOString() ?? null,
        }
      : null,
  };
}

export interface FxAnalytics {
  pair: string;
  observations: number;
  start_date: string;
  start_rate: number;
  latest_date: string;
  latest_rate: number;
  period_change_abs: number;
  period_change_pct: number;
  period_high: { rate: number; date: string };
  period_low: { rate: number; date: string };
  period_mean: number;
  /** 0 = at period low, 100 = at period high. */
  percentile_in_range: number;
  timing_signal: string;
  daily_volatility_pct: number | null;
  annualized_volatility_pct: number | null;
  largest_daily_move: { date: string; change_pct: number } | null;
}

function roundRate(n: number): number {
  const abs = Math.abs(n);
  const factor = abs === 0 ? 10_000 : abs >= 0.05 ? 10_000 : abs >= 0.005 ? 100_000 : abs >= 0.0005 ? 1_000_000 : abs >= 0.00005 ? 10_000_000 : 100_000_000;
  return Math.round(n * factor) / factor;
}
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Deterministic quantitative FX summary computed in code (never LLM guesswork). */
export function computeFxAnalytics(history: RateHistory): FxAnalytics | null {
  const valid = history.points.filter((pt): pt is { date: string; rate: number } => typeof pt.rate === "number" && Number.isFinite(pt.rate) && pt.rate > 0);
  if (!valid.length) return null;

  const first = valid[0]!;
  const latest = valid[valid.length - 1]!;
  let high = valid[0]!;
  let low = valid[0]!;
  let sum = 0;
  for (const pt of valid) {
    sum += pt.rate;
    if (pt.rate > high.rate) high = pt;
    if (pt.rate < low.rate) low = pt;
  }
  const mean = sum / valid.length;
  const range = high.rate - low.rate;
  const percentile = range > 0 ? r2(((latest.rate - low.rate) / range) * 100) : 50;
  const changeAbs = latest.rate - first.rate;
  const changePct = (changeAbs / first.rate) * 100;

  // Daily log/simple returns for realized volatility
  const returns: Array<{ date: string; pct: number }> = [];
  for (let i = 1; i < valid.length; i += 1) {
    const prev = valid[i - 1]!.rate;
    const curr = valid[i]!.rate;
    returns.push({ date: valid[i]!.date, pct: ((curr - prev) / prev) * 100 });
  }
  let dailyVol: number | null = null;
  let annVol: number | null = null;
  let largestMove: { date: string; change_pct: number } | null = null;
  if (returns.length >= 2) {
    const meanRet = returns.reduce((acc, x) => acc + x.pct, 0) / returns.length;
    const variance = returns.reduce((acc, x) => acc + (x.pct - meanRet) ** 2, 0) / (returns.length - 1);
    dailyVol = r2(Math.sqrt(variance));
    annVol = r2(Math.sqrt(variance) * Math.sqrt(252));
    const maxItem = returns.reduce((best, cur) => (Math.abs(cur.pct) > Math.abs(best.pct) ? cur : best), returns[0]!);
    largestMove = { date: maxItem.date, change_pct: r2(maxItem.pct) };
  }

  let timingSignal: string;
  if (percentile >= 80) {
    timingSignal = `Near the top of its range (${percentile}th percentile): favorable for converting ${history.from} → ${history.to} (receiving more ${history.to} per ${history.from}).`;
  } else if (percentile <= 20) {
    timingSignal = `Near the bottom of its range (${percentile}th percentile): weaker for ${history.from} → ${history.to} senders, stronger for ${history.to} → ${history.from}.`;
  } else {
    timingSignal = `Middle of its range (${percentile}th percentile): near the period average of ${roundRate(mean)}.`;
  }

  return {
    pair: `${history.from}/${history.to}`,
    observations: valid.length,
    start_date: first.date,
    start_rate: roundRate(first.rate),
    latest_date: latest.date,
    latest_rate: roundRate(latest.rate),
    period_change_abs: roundRate(changeAbs),
    period_change_pct: r2(changePct),
    period_high: { rate: roundRate(high.rate), date: high.date },
    period_low: { rate: roundRate(low.rate), date: low.date },
    period_mean: roundRate(mean),
    percentile_in_range: percentile,
    timing_signal: timingSignal,
    daily_volatility_pct: dailyVol,
    annualized_volatility_pct: annVol,
    largest_daily_move: largestMove,
  };
}

export type IndiaRemittancePurpose =
  | "education_loan_80e"
  | "education_self_funded"
  | "medical"
  | "gift_or_other_lrs"
  | "tour_package"
  | "vda_crypto";

/**
 * Deterministic FY 2026-27 India outbound remittance tax calculator:
 *   1. Section 206C(1G) LRS TCS (Finance Act / Union Budget 2026 rates effective April 1, 2026):
 *      - ₹10,00,000 cumulative zero-TCS threshold per PAN per financial year
 *      - Section 80E education loan: 0% (Nil) TCS
 *      - Self-funded overseas education / medical: 2% above ₹10,00,000
 *      - Overseas tour package: 2% (flat, no threshold under Budget 2026 rationalization)
 *      - Gifts / investments / maintenance / other LRS: 20% above ₹10,00,000
 *   2. CGST Rule 32(2)(b) statutory GST on currency conversion slabs:
 *      - Up to ₹1,00,000: 1% of gross amount (min ₹250) × 18% GST = ₹45 to ₹180
 *      - ₹1,00,001 to ₹10,00,000: ₹180 + 0.09% of excess above ₹1,00,000
 *      - Above ₹10,00,000: ₹990 + 0.018% of excess above ₹10,00,000 (capped at ₹10,800)
 *   3. 18% GST on bank wire commission (optional `bankFeeInr`)
 *   4. Section 194S 1% TDS on VDA / crypto liquidation (when `purpose === "vda_crypto"`)
 */
export interface PanAllocationInput {
  label?: string;
  amountInr: number;
  priorLrsUsedInr?: number;
}

export function calculateIndiaRemittanceTaxes(opts: {
  amountInr: number;
  purpose: IndiaRemittancePurpose;
  priorLrsUsedInr?: number;
  numPans?: number;
  panAllocations?: PanAllocationInput[];
  bankFeeInr?: number;
}) {
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const amount = Math.max(0, opts.amountInr);
  const prior = Math.max(0, opts.priorLrsUsedInr ?? 0);
  const threshold = 1_000_000; // ₹10 lakh per PAN per FY (FY 2026-27)

  const calcForexGst = (grossInr: number) => {
    if (grossInr <= 0) return { slab: "none", gstInr: 0 };
    if (grossInr <= 100_000) {
      const taxable = Math.max(250, grossInr * 0.01);
      return { slab: "Up to ₹1,00,000 (1% taxable value, min ₹250 × 18% GST)", gstInr: r2(taxable * 0.18) };
    }
    if (grossInr <= 1_000_000) {
      return {
        slab: "₹1,00,001–₹10,00,000 (₹180 + 0.09% on excess above ₹1,00,000)",
        gstInr: r2(180 + (grossInr - 100_000) * 0.0009),
      };
    }
    const rawGst = 990 + (grossInr - 1_000_000) * 0.00018;
    return {
      slab: "Above ₹10,00,000 (₹990 + 0.018% on excess above ₹10,00,000, capped at ₹10,800)",
      gstInr: r2(Math.min(10_800, rawGst)),
    };
  };

  const tcsRate =
    opts.purpose === "education_loan_80e"
      ? 0
      : opts.purpose === "education_self_funded" || opts.purpose === "medical" || opts.purpose === "tour_package"
        ? 0.02
        : opts.purpose === "gift_or_other_lrs"
          ? 0.2
          : 0;

  const calcSinglePanTcs = (remitInr: number, alreadyUsedInr: number) => {
    if (opts.purpose === "vda_crypto" || opts.purpose === "education_loan_80e") {
      return { taxableExcessInr: 0, tcsRatePct: 0, tcsInr: 0 };
    }
    if (opts.purpose === "tour_package") {
      return { taxableExcessInr: r2(remitInr), tcsRatePct: 2, tcsInr: r2(remitInr * 0.02) };
    }
    const remainingFree = Math.max(0, threshold - alreadyUsedInr);
    const excess = Math.max(0, remitInr - remainingFree);
    return { taxableExcessInr: r2(excess), tcsRatePct: r2(tcsRate * 100), tcsInr: r2(excess * tcsRate) };
  };

  const singlePan = calcSinglePanTcs(amount, prior);
  const forexGstSingle = calcForexGst(amount);

  const validAllocations = (opts.panAllocations ?? [])
    .filter((p) => Number.isFinite(p.amountInr) && p.amountInr > 0)
    .slice(0, 4);
  const pans = validAllocations.length > 1 ? validAllocations.length : Math.max(1, Math.min(4, Math.floor(opts.numPans ?? 1)));

  const buildAllocationSummary = (allocs: Array<{ label: string; amountInr: number; priorLrsUsedInr: number }>) => {
    const perPan = allocs.map((a) => {
      const tcs = calcSinglePanTcs(a.amountInr, a.priorLrsUsedInr);
      const gst = calcForexGst(a.amountInr);
      return {
        label: a.label,
        amount_inr: r2(a.amountInr),
        prior_lrs_used_inr: r2(a.priorLrsUsedInr),
        cumulative_lrs_inr: r2(a.priorLrsUsedInr + a.amountInr),
        taxable_excess_inr: tcs.taxableExcessInr,
        tcs_inr: tcs.tcsInr,
        forex_gst_inr: gst.gstInr,
        forex_gst_slab: gst.slab,
      };
    });
    const totalTcs = r2(perPan.reduce((sum, p) => sum + p.tcs_inr, 0));
    const totalGst = r2(perPan.reduce((sum, p) => sum + p.forex_gst_inr, 0));
    const allEqual = perPan.every((p) => p.amount_inr === perPan[0]!.amount_inr);
    return {
      pans: perPan.length,
      ...(allEqual ? { amount_per_pan_inr: perPan[0]!.amount_inr, tcs_per_pan_inr: perPan[0]!.tcs_inr } : {}),
      per_pan_breakdown: perPan,
      total_tcs_inr: totalTcs,
      tcs_cashflow_saved_inr: r2(singlePan.tcsInr - totalTcs),
      total_forex_gst_across_splits_inr: totalGst,
      extra_forex_gst_vs_single_inr: r2(totalGst - forexGstSingle.gstInr),
      condition:
        "Valid only if each remitter sends from their own bank account using their own PAN with independent source of funds and honors their own cumulative FY 2026-27 ₹10,00,000 LRS threshold.",
    };
  };

  let splitSummary: ReturnType<typeof buildAllocationSummary> | null = null;
  if (validAllocations.length > 1) {
    splitSummary = buildAllocationSummary(
      validAllocations.map((a, idx) => ({
        label: a.label?.trim() || `PAN ${idx + 1}`,
        amountInr: a.amountInr,
        priorLrsUsedInr: Math.max(0, a.priorLrsUsedInr ?? 0),
      })),
    );
  } else if (pans > 1) {
    if (prior === 0) {
      const perPanAmount = r2(amount / pans);
      splitSummary = buildAllocationSummary(
        Array.from({ length: pans }, (_, idx) => ({
          label: `PAN ${idx + 1}`,
          amountInr: perPanAmount,
          priorLrsUsedInr: 0,
        })),
      );
    } else {
      // Optimal asymmetric split: fill each secondary PAN's ₹10L zero-TCS headroom first before overflowing PAN 1 (which already has prior LRS).
      let remaining = amount;
      const allocs: Array<{ label: string; amountInr: number; priorLrsUsedInr: number }> = [];
      for (let i = 2; i <= pans; i += 1) {
        const take = Math.min(remaining, threshold);
        if (take > 0) {
          allocs.push({ label: `PAN ${i} (zero prior LRS)`, amountInr: r2(take), priorLrsUsedInr: 0 });
          remaining = r2(remaining - take);
        }
      }
      if (remaining > 0) {
        allocs.unshift({ label: "PAN 1 (primary with prior LRS)", amountInr: r2(remaining), priorLrsUsedInr: prior });
      }
      splitSummary = buildAllocationSummary(allocs);
    }
  }

  const bankFee = typeof opts.bankFeeInr === "number" && opts.bankFeeInr > 0 ? r2(opts.bankFeeInr) : null;
  const bankFeeGst = bankFee !== null ? r2(bankFee * 0.18) : null;
  const bankFeeTotal = bankFee !== null && bankFeeGst !== null ? r2(bankFee + bankFeeGst) : null;
  const vdaTdsInr = opts.purpose === "vda_crypto" ? r2(amount * 0.01) : null;

  return {
    regime: "India FY 2026-27 (Section 206C(1G) LRS TCS & CGST Rule 32(2)(b) Forex GST)",
    input: {
      amount_inr: r2(amount),
      purpose: opts.purpose,
      prior_lrs_used_inr: r2(prior),
      cumulative_lrs_after_remittance_inr: r2(prior + amount),
      num_pans: pans,
      ...(bankFee !== null ? { bank_fee_inr: bankFee } : {}),
    },
    single_pan_tcs: {
      zero_tcs_threshold_inr: threshold,
      cumulative_lrs_inr: r2(prior + amount),
      taxable_excess_inr: singlePan.taxableExcessInr,
      tcs_rate_pct: singlePan.tcsRatePct,
      tcs_amount_inr: singlePan.tcsInr,
      note:
        singlePan.tcsInr > 0
          ? "TCS is an advance tax credit visible in Form 26AS / AIS and adjustable/refundable via ITR (not a permanent expense)."
          : "₹0 TCS applies under FY 2026-27 rules.",
    },
    ...(splitSummary ? { split_across_pans: splitSummary } : {}),
    forex_conversion_gst: {
      rule: "CGST Rule 32(2)(b)",
      slab: forexGstSingle.slab,
      gst_amount_inr: forexGstSingle.gstInr,
    },
    ...(bankFee !== null
      ? {
          bank_fee_with_gst: {
            base_fee_inr: bankFee,
            gst_18_pct_inr: bankFeeGst,
            total_fee_incl_gst_inr: bankFeeTotal,
          },
        }
      : {}),
    ...(vdaTdsInr !== null
      ? {
          vda_tds_section_194s: {
            rate_pct: 1,
            tds_amount_inr: vdaTdsInr,
          },
        }
      : {}),
    common_bank_fee_benchmarks_incl_18_pct_gst: {
      inr_500_plus_gst: 590,
      inr_750_plus_gst: 885,
      inr_1000_plus_gst: 1180,
      inr_1500_plus_gst: 1770,
    },
  };
}
