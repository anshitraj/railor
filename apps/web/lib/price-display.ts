import type { PriceCheckInput, PriceRow } from "@railor/core";
import { isCompleteLivePublicQuote } from "@railor/core/live-completeness";

/** Fresh consumer observations belong beside prices, with their origin and conditions intact. */
export function freshComparison(row: PriceRow, input: PriceCheckInput, now: number): boolean {
  const reference = row.publicComparison;
  if (row.basis !== "market_estimate" || !reference || row.partial || row.costComplete === false
    || input.context?.profile !== "personal" || input.context.purpose !== "personal"
    || row.webChecks?.some(check => check.state === "contradicted")) return false;
  const observed = Date.parse(row.observedAt), until = Date.parse(reference.freshUntil);
  if (!Number.isFinite(observed) || !Number.isFinite(until) || observed > now + 60_000 || now >= until
    || now - observed > 86_400_000 || until - observed > 86_400_000
    || reference.amount !== input.amount || reference.sourceCurrency !== input.sourceCurrency
    || reference.destinationCurrency !== input.destinationCurrency) return false;
  const destination = input.destinationCountry ?? (input.context.direction === "receive" ? input.context.country : undefined);
  if (destination && destination !== reference.destinationCountry) return false;
  // For sending, a price collected for a different sender country cannot describe this user.
  if (input.context.direction === "send" && reference.sourceCountry !== input.context.country) return false;
  return true;
}

export function providerIdentity(slug: string): string { return slug.replace(/^market:/, "").toLowerCase(); }

/** One provider can return different checkout and receiving-account products. */
export function priceRowKey(row: PriceRow): string {
  return [row.providerSlug, row.product?.id ?? row.side ?? "", row.basis].join("/");
}
export function hasPromotion(row: PriceRow): boolean {
  return Boolean(row.publicOffer || row.reportedDiscount || row.feeItems?.some(item => item.amount < 0));
}

export const QUOTE_AGE_LIMIT = 2 * 60 * 60_000;
export const RATE_AGE_LIMIT = 24 * 60 * 60_000;

/** Apply the same public price window to the label and to the payout comparison. */
export function currentPrice(row: PriceRow, now: number): boolean {
  if ((row.expiresAt != null && !(Date.parse(row.expiresAt) > now)) ||
    (row.publicOffer && !(Date.parse(row.publicOffer.displayUntil) > now))) return false;
  if (row.basis === "live_public" || row.basis === "exact") {
    const age = now - Date.parse(row.observedAt);
    if (!(age >= 0 && age < QUOTE_AGE_LIMIT)) return false;
  }
  // A published schedule can be months old. Its FX observation must still be current.
  if (row.rateSource) {
    const age = now - Date.parse(row.rateSource.observedAt);
    if (!(age >= 0 && age < RATE_AGE_LIMIT)) return false;
  }
  return true;
}

export function needsEligibilityCheck(row: PriceRow): boolean {
  return row.profileAssessment?.status === "unconfirmed" || row.profileAssessment?.priceApplicable === false;
}

export function highestPriceLabel(row: PriceRow): string {
  return row.basis === "published" ? "Highest estimate" : "Highest quote";
}

export function payoutLabel(row: PriceRow): string {
  if (row.feeAmount == null) return "Before fees";
  if (row.publicOffer) return "First-transfer payout";
  if (hasPromotion(row)) return "Discounted payout";
  if (row.partial || row.costComplete === false || row.missing?.length || row.profileAssessment?.priceApplicable === false ||
    (row.basis === "live_public" && !isCompleteLivePublicQuote(row))) return "Reference amount";
  return row.basis === "exact" || row.basis === "live_public" ? "Quoted payout" : "Estimated payout";
}

/** A provider's quote describes the price for a transfer, not approval of the customer's account. */
export function pricingSourceLabel(row: PriceRow, now = Date.now()): string {
  if (row.profileAssessment?.status === "not_supported" || row.webChecks?.some(check => check.state === "contradicted")) return "Unavailable";
  if (!currentPrice(row, now)) return "Refresh required";
  if (row.publicOffer) return "First-transfer offer";
  if (hasPromotion(row)) return "Discounted price";
  if (row.basis === "market_estimate") return "Comparison estimate";
  const incomplete = row.partial || row.costComplete === false || row.missing?.length ||
    row.feeAmount == null || !Number.isFinite(row.feeAmount) || row.feeAmount < 0;
  if (row.basis === "published") return incomplete ? "Partial estimate" : "Calculated estimate";
  if (row.basis === "exact") return incomplete ? "Partial account quote" : "Account quote";
  if (!row.recipientAmount || !Number.isFinite(row.recipientAmount) || row.recipientAmount < 0 ||
    !row.rate || !Number.isFinite(row.rate) || row.rate < 0) return "Quote required";
  if (row.feeAmount == null || row.providerSlug === "revolut") return "Rate only";
  if (incomplete || !isCompleteLivePublicQuote(row) || row.profileAssessment?.priceApplicable === false) return "Public reference";
  return "Public quote";
}

export type PriceStatusKind = "comparable" | "offer" | "confirm";

/**
 * One plain status per price, so a payout figure never looks firmer than it
 * is: a complete price that can be compared like for like, a first-transfer
 * offer, or a figure the provider still has to confirm (and why).
 */
export function priceStatus(row: PriceRow): { kind: PriceStatusKind; label: string; reason: string } {
  const confirm = (reason: string) => ({ kind: "confirm" as const, label: "Confirm at provider", reason });
  if (row.profileAssessment?.status === "not_supported") return confirm("This provider does not support the selected profile.");
  if (row.webChecks?.some(check => check.state === "contradicted")) return confirm("Sources disagree on this price.");
  if (row.publicOffer) return { kind: "offer", label: "First-transfer offer", reason: `Only for a first transfer paid by ${row.publicOffer.fundingMethod}. Confirm the standard price for later transfers.` };
  if (hasPromotion(row)) return { kind: "offer", label: "Discounted price", reason: "Confirm the discount terms and any payment method charges with the provider." };
  if (row.basis === "market_estimate") return confirm("A comparison site's estimate. Check the current price with the provider.");
  if (row.missing?.[0]) return confirm(row.missing[0]);
  if (row.feeAmount == null || !Number.isFinite(row.feeAmount) || row.feeAmount < 0) return confirm("The transfer fee is unknown. The payout may be lower.");
  if (row.costComplete === false) return confirm("Some costs are unknown. The payout may be lower.");
  if (row.profileAssessment?.priceApplicable === false || row.partial) return confirm(row.profileAssessment?.reasons?.[0] ?? "Check that this price applies to your account and transfer.");
  if (row.basis === "live_public" && !isCompleteLivePublicQuote(row)) return confirm("Check the rate and transfer fees with the provider.");
  return {
    kind: "comparable",
    label: "Comparable price",
    reason: needsEligibilityCheck(row)
      ? "The price includes the rate and fee. Confirm account eligibility and the final payout with the provider."
      : "The price includes the rate and fee for this amount.",
  };
}

// The shell imports price helpers on every route. Construct each formatter
// only when its first timestamp is actually displayed.
function utcFormatter(options: Intl.DateTimeFormatOptions) {
  let formatter: Intl.DateTimeFormat | undefined;
  return (date: Date) => (formatter ??= new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" })).format(date);
}
const utcDay = utcFormatter({ day: "numeric", month: "short" });
const utcTime = utcFormatter({ hour: "2-digit", minute: "2-digit" });
const utcDate = utcFormatter({ day: "numeric", month: "short", year: "numeric" });
const utcDateTime = utcFormatter({ day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** Age of the provider observation, independent of when the comparison was fetched. */
export function marketReferenceAge(observedAt: string, now: number): string | null {
  const time = Date.parse(observedAt);
  if (!Number.isFinite(time) || time > now) return null;
  const minutes = Math.floor((now - time) / 60_000);
  if (minutes < 1) return "Updated just now";
  if (minutes < 60) return `Updated ${minutes} min ago`;
  if (minutes < 1440) return `Updated ${Math.floor(minutes / 60)} h ago`;
  const date = new Date(time);
  return "Updated " + (date.getUTCFullYear() === new Date(now).getUTCFullYear() ? utcDay(date) : utcDate(date));
}

/** When this specific price was collected, short enough for a row. */
export function priceCollectedLabel(row: Pick<PriceRow, "observedAt" | "basis" | "rateSource">): string {
  const date = new Date(row.observedAt);
  if (!row.observedAt || Number.isNaN(date.getTime())) return "Time not given by source";
  const day = utcDay(date);
  const time = utcTime(date);
  if (row.basis === "published") {
    const rateDate = row.rateSource?.observedAt ? new Date(row.rateSource.observedAt) : null;
    if (rateDate && Number.isFinite(rateDate.getTime())) {
      const rateDay = utcDay(rateDate);
      const rateTime = utcTime(rateDate);
      return `Live FX ${rateDay}, ${rateTime} UTC · Schedule ${day}`;
    }
    return `Fee schedule from ${day}`;
  }
  return `Collected ${day}, ${time} UTC`;
}

/**
 * How fresh a price is, in words people read at a glance: "Live · 4 min ago",
 * "Updated 3 h ago", "Updated 28 Nov", or for published schedules "Live FX · Schedule 4 Dec"
 * when calculated against a live reference FX feed. The exact UTC time goes in the title.
 */
export function priceFreshness(
  row: Pick<PriceRow, "observedAt" | "basis" | "rateSource">,
  now: number,
): { text: string; title: string; tone: "live" | "recent" | "old" | "schedule" | "unknown" } {
  const time = Date.parse(row.observedAt);
  if (!row.observedAt || Number.isNaN(time)) return { text: "Time not stated", title: "The source gives no collection time.", tone: "unknown" };
  const day = utcDay(new Date(time));
  const scheduleFull = utcDate(new Date(time));
  const title = `${row.basis === "published" ? "Fee schedule verified" : "Price collected"} ${utcDateTime(new Date(time))} UTC`;
  if (row.basis === "published") {
    const rateTime = row.rateSource?.observedAt ? Date.parse(row.rateSource.observedAt) : Number.NaN;
    if (Number.isFinite(rateTime)) {
      const rateUtc = utcDateTime(new Date(rateTime));
      const rateMinutes = Math.max(0, Math.round((now - rateTime) / 60_000));
      const fullTitle = `Live FX rate collected ${rateUtc} UTC · Fee schedule verified ${scheduleFull}`;
      if (rateMinutes < 60) return { text: `Live FX · Schedule ${day}`, title: fullTitle, tone: "schedule" };
      const rateHours = Math.round(rateMinutes / 60);
      if (rateHours < 24) return { text: `FX ${rateHours} h ago · Schedule ${day}`, title: fullTitle, tone: "schedule" };
      return { text: `Fee schedule · ${day}`, title: fullTitle, tone: "schedule" };
    }
    return { text: `Fee schedule · ${day}`, title: `Fee schedule verified ${scheduleFull}`, tone: "schedule" };
  }
  const minutes = Math.max(0, Math.round((now - time) / 60_000));
  if (minutes < 1) return { text: "Live · just now", title, tone: "live" };
  if (minutes < 30) return { text: `Live · ${minutes} min ago`, title, tone: "live" };
  if (minutes < 60) return { text: `Updated ${minutes} min ago`, title, tone: "recent" };
  const hours = Math.round(minutes / 60);
  if (hours < 24) return { text: `Updated ${hours} h ago`, title, tone: "recent" };
  return { text: `Updated ${day}`, title, tone: "old" };
}

const STRIP_QUALIFIER_RE = /\b(?:business|working)\s+(?=(?:days?|h(?:(?:ou)?rs?)?)\b)|\bbanking\s+(?=days?\b)|(?<=\d\s*)\bbanking\s+(?=h(?:(?:ou)?rs?)?\b)/gi;

/** "Minutes to 1 business day" → "≈ Minutes to 1 day": an estimate, and everyone knows banks keep business days. */
export function approxDelivery(text: string): string {
  const clean = text.replace(STRIP_QUALIFIER_RE, "").replace(/\s{2,}/g, " ").trim();
  return /^(≈|~|approx|instant|same)/i.test(clean) ? clean : `≈ ${clean}`;
}

/** Keep the outer bounds of published delivery windows. Leave qualified estimates intact. */
export function overviewDeliveryRange(text: string): string {
  const parts = text.trim().split(/\s+(?:to|[-–—])\s+/i);
  if (parts.length !== 2) return text.replace(/^(\d+)\s*[-–—]\s*(\d+)(?= (?:business |working )?(?:seconds|minutes|hours|days)$)/i, "$1–$2");
  const [start, end] = parts as [string, string];
  const duration = /^(?:(\d+)(?:\s*[-–—]\s*(\d+))?\s+)?((?:business |working )?days?|hours?|minutes?|seconds?)$/i;
  const first = start.match(duration);
  const last = end.match(duration);
  if (!last || (!first && !/^(?:same[ -]day|instant|immediate)$/i.test(start))) return text;
  const min = first?.[2] ? first[1] + " " + (first[1] === "1" ? first[3]!.replace(/s$/i, "") : first[3]) : start;
  const max = last[2] ? last[2] + " " + last[3] : end;
  return min + " – " + max;
}

/**
 * Condenses broad delivery ranges ("Minutes (Express) to 3–5 days", "Seconds to minutes",
 * "Immediate to 2 days") into one crisp approximate duration ("~15 min (approx)",
 * "~2 min (approx)", "~2 hrs (approx)") so mobile comparison cards stay on a single line.
 * Callers preserve the verbatim source string in `title` and the Delivery tab.
 */
export function shortApproxDelivery(text: string): string {
  const raw = text.replace(STRIP_QUALIFIER_RE, "").replace(/\s{2,}/g, " ").trim();
  if (!raw) return "";
  if (/\(approx\)/i.test(raw)) return raw;

  // Already a live specific ETA from a provider quote (e.g. "by Monday", "in 4 hours", "in seconds").
  if (/^by\s+/i.test(raw)) return `${raw} (approx)`;
  const inMatch = raw.match(/^in\s+(\d+)\s*(sec(?:ond)?s?|min(?:ute)?s?|h(?:(?:ou)?rs?)?|days?)\b/i);
  if (inMatch) {
    const n = Math.max(1, Number(inMatch[1]));
    const u = inMatch[2]!.toLowerCase();
    const unit = u.startsWith("sec") ? "sec" : u.startsWith("min") ? "min" : u.startsWith("h") ? (n === 1 ? "hr" : "hrs") : (n === 1 ? "day" : "days");
    return `~${n} ${unit} (approx)`;
  }
  if (/^in\s+seconds\b/i.test(raw)) return "~1 min (approx)";

  // Express + multi-day economy ranges (e.g. "Minutes (Express) to 3–5 days").
  if (/minutes?\s*\(express\)/i.test(raw)) return "~15 min (approx)";
  if (/near\s+real-?time\s*\(seconds?\)/i.test(raw)) return "~2 min (approx)";

  const noParen = raw.replace(/\([^)]*\)/g, " ").replace(/\s{2,}/g, " ").trim();
  const scan = noParen || raw;

  // Sub-minute / seconds-to-minutes / pure instant rails.
  const secSingle = scan.match(/(?:under|within|~|≈)?\s*(\d+)(?:\s*[-–]\s*(\d+))?\s*sec(?:ond)?s?\b/i);
  if (secSingle && !/day|hour|hr|\bh\b/i.test(scan)) {
    const a = Number(secSingle[1]);
    const b = secSingle[2] ? Number(secSingle[2]) : a;
    return `~${Math.max(1, Math.round((a + b) / 2))} sec (approx)`;
  }
  if (/seconds?\s+to\s+minutes?/i.test(scan)) return "~2 min (approx)";
  if (/^(?:instant|immediate(?:ly)?|real-?time|near-?instant|near-?real-?time|24\/7(?:\/365)?(?:\s+real-?time)?)$/i.test(scan)) {
    return "~1 min (approx)";
  }

  // "Minutes to 60 min / 1 hour" must precede minMatch so "60 min" isn't returned verbatim.
  if (/\bminutes?\s+(?:to|[-–—])\s+(?:60\s*min(?:ute)?s?|1\s*h(?:(?:ou)?r)?)\b/i.test(scan)) return "~20 min (approx)";

  // Explicit minute ranges or single-minute targets (without multi-day/hour range).
  const minMatch = scan.match(/(?:under|within|~|≈)?\s*(\d+)(?:\s*[-–]\s*(\d+))?\s*min(?:ute)?s?\b/i);
  if (minMatch && !/\bto\s+\d+\s*[-–]?\s*\d*\s*(?:days?|h(?:(?:ou)?rs?)?)\b/i.test(scan)) {
    const a = Number(minMatch[1]);
    const b = minMatch[2] ? Number(minMatch[2]) : a;
    return `~${Math.max(1, Math.round((a + b) / 2))} min (approx)`;
  }

  // Immediate/instant/seconds/minutes to hours or 1–2 days.
  const toHours = scan.match(/(?:instant|immediate|seconds?|minutes?)\s+(?:to|[-–—])\s+(\d+)\s*h(?:(?:ou)?rs?)?\b/i);
  if (toHours) {
    const h = Math.max(1, Math.round(Number(toHours[1]) / 2));
    return `~${h} ${h === 1 ? "hr" : "hrs"} (approx)`;
  }
  if (/(?:instant|immediate|seconds?|minutes?)\s+(?:to|[-–—/])\s+(?:\d+\s*[-–]\s*)?\d+\s*\+?\s*days?/i.test(scan)) {
    if (/\b(?:instant|seconds?)\b/i.test(scan)) return "~2 min (approx)";
    if (/\bminutes?\b/i.test(scan)) return "~15 min (approx)";
    return "~2 hrs (approx)";
  }
  if (/hours?\s+(?:to|[-–—])\s+(?:\d+\s*[-–]\s*)?\d+\s*\+?\s*days?/i.test(scan)) return "~4 hrs (approx)";

  // Explicit hour range or single hour value.
  const hrMatch = scan.match(/(?:under|within|~|≈)?\s*(\d+)(?:\s*(?:[-–]|\bto\b)\s*(\d+))?\s*h(?:(?:ou)?rs?)?\b/i);
  if (hrMatch) {
    const a = Number(hrMatch[1]);
    const b = hrMatch[2] ? Number(hrMatch[2]) : a;
    const mid = Math.max(1, Math.round((a + b) / 2));
    return `~${mid} ${mid === 1 ? "hr" : "hrs"} (approx)`;
  }

  // Same-day / same-to-next / next-day / D+N / T+N settlement.
  if (/\bsame\s+(?:or|to)\s+next\b/i.test(scan)) return "~12 hrs (approx)";
  if (/same[\s-]day/i.test(scan)) return "~4 hrs (approx)";
  if (/\bnext[\s-]+day\b/i.test(scan)) return "~1 day (approx)";
  const tPlus = raw.match(/\b[DT]\+(\d+)\b/i);
  if (tPlus) {
    const n = Number(tPlus[1]);
    return n === 0 ? "~2 hrs (approx)" : `~${n} ${n === 1 ? "day" : "days"} (approx)`;
  }

  // Explicit day range or single day count.
  const dayMatch = scan.match(/(\d+)\s*\+?(?:\s*[-–]\s*(\d+)\s*\+?)?\s*days?\b/i)
    ?? raw.match(/(\d+)\s*\+?(?:\s*[-–]\s*(\d+)\s*\+?)?\s*days?\b/i);
  if (dayMatch) {
    const a = Number(dayMatch[1]);
    const b = dayMatch[2] ? Number(dayMatch[2]) : a;
    const mid = Math.max(1, b > a ? Math.round((a + b) / 2) : a);
    return `~${mid} ${mid === 1 ? "day" : "days"} (approx)`;
  }

  if (/minutes?/i.test(scan)) return "~15 min (approx)";
  if (/instant|immediate|real-?time/i.test(scan)) return "~2 min (approx)";
  return `${raw.replace(/^[≈~]\s*/, "~")} (approx)`;
}

export interface SpecialOfferInfo {
  badge: string;
  /** The mark in the chip; "%" for an offer. */
  glyph?: string;
  title: string;
  detail: string;
  extra?: string;
  footnote: string;
}

export interface CorridorOfferSummary {
  headline: string;
  terms: string;
  newCustomersOnly: boolean;
  endsAt?: string | null;
}

const PROMO_NOTE_RE = /promotional|promo|new-customer|first-transfer|welcome|discount|waiv/i;

/** Extracts structured details for providers offering a one-time, first-transfer, or corridor special offer. */
export function specialOfferInfo(
  quote: Pick<PriceRow, "publicOffer" | "reportedDiscount" | "notes"> | null | undefined,
  offer?: CorridorOfferSummary | null,
): SpecialOfferInfo | null {
  if (quote?.publicOffer) {
    const promoNote = quote.notes?.find((note) => PROMO_NOTE_RE.test(note));
    const funding = `${quote.publicOffer.fundingMethod} → ${quote.publicOffer.payoutMethod}`;
    const defaultDetail = `One-time first-transfer offer for ${funding}. Later transfers use standard rates and fees.`;
    const extraParts: string[] = [];
    if (promoNote) extraParts.push(`Applies to a one-time first transfer (${funding}).`);
    if (offer) extraParts.push(`${offer.headline}: ${offer.terms}`);
    return {
      badge: "Special offer",
      title: "One-time special offer",
      detail: promoNote ?? defaultDetail,
      ...(extraParts.length ? { extra: extraParts.join(" ") } : {}),
      footnote: "New customers / first transfer only · confirm eligibility at provider",
    };
  }
  if (quote?.reportedDiscount) return {
    badge:"Special offer",title:"Promotional price",
    detail:quote.notes[0] ?? "The provider is showing a conditional discount.",
    footnote:"Check eligibility and any extra payment charges before sending.",
  };
  if (offer) {
    const ends = offer.endsAt && Number.isFinite(Date.parse(offer.endsAt))
      ? `Ends ${utcDate(new Date(offer.endsAt))}`
      : undefined;
    return {
      badge: "Special offer",
      title: offer.headline,
      detail: offer.terms,
      ...(ends ? { extra: ends } : {}),
      footnote: offer.newCustomersOnly
        ? "New customers / one-time offer only · confirm eligibility at provider"
        : "Promotional offer · terms apply at provider",
    };
  }
  return null;
}

/**
 * Providers whose price assumes the sender pays with cash by hand rather than an instant
 * in-app or bank payment. The price is real, but it is more effort, so these rows are never
 * what a comparison opens with: they are tagged "Cash" and ranked below the easy options.
 *
 * When a quote explicitly specifies bank funding / bank deposit (without cash funding or
 * cash pickup), it is NOT classified as cash-first.
 */
const CASH_FIRST_PROVIDERS = new Set(["ria"]);
/** Fourth place (zero-based): behind the easiest options, still easy to find. */
export const CASH_FIRST_POSITION = 3;

export type CashCheckQuote = Partial<
  Pick<PriceRow, "fundingLabel" | "paymentMethods" | "product" | "publicOffer" | "notes" | "basis">
>;

const CASH_WORD_RE = /\bcash\b/i;
const BANK_FUNDING_LABEL_RE = /\b(bank|ach|wire|sepa|faster payments?|transfer)\b/i;
const BANK_PRODUCT_LABEL_RE = /\b(bank[- ]?funded|bank transfer|bank deposit|bank account|ach)\b/i;

function isCashFirstSlug(slug: string): boolean {
  const id = providerIdentity(slug);
  return [...CASH_FIRST_PROVIDERS].some((cash) => id === cash || id.startsWith(`${cash}-`));
}

/**
 * True when this provider/quote requires manual cash payment or cash pickup.
 * Live bank-to-bank quotes (e.g. Ria BankAccount → BankDeposit) are NOT flagged as cash-first.
 */
export function needsCashPayment(slug: string, quote?: CashCheckQuote | null): boolean {
  if (!isCashFirstSlug(slug)) return false;
  if (!quote) return true;

  const cashMentioned = [
    quote.fundingLabel,
    quote.publicOffer?.fundingMethod,
    quote.publicOffer?.payoutMethod,
    quote.product?.label,
  ].some((text) => typeof text === "string" && CASH_WORD_RE.test(text));
  if (cashMentioned) return true;

  const hasBankFundingLabel = typeof quote.fundingLabel === "string" && BANK_FUNDING_LABEL_RE.test(quote.fundingLabel);
  const hasBankOfferFunding =
    typeof quote.publicOffer?.fundingMethod === "string" && BANK_FUNDING_LABEL_RE.test(quote.publicOffer.fundingMethod);
  const hasBankProductLabel =
    typeof quote.product?.label === "string" && BANK_PRODUCT_LABEL_RE.test(quote.product.label);
  const hasBankMethod =
    Array.isArray(quote.paymentMethods) && quote.paymentMethods.some((m) => m === "local_bank" || m === "wire");

  if (hasBankFundingLabel || hasBankOfferFunding || hasBankProductLabel || hasBankMethod) {
    return false;
  }

  return true;
}

/** Also matches the longer slugs comparison feeds use, such as "market:ria-money-transfer". */
export const isCashFirstProvider = (slug: string, quote?: CashCheckQuote | null) => needsCashPayment(slug, quote);

/** The "Cash" tag and what it means, for a provider that needs cash paid by hand. */
export function cashNeededInfo(slug: string, quote?: CashCheckQuote | null): SpecialOfferInfo | null {
  if (!needsCashPayment(slug, quote)) return null;
  return {
    badge: "Cash",
    glyph: "$",
    title: "Needs a manual cash payment",
    detail: "Ria is mostly paid by handing over cash in person, so it takes more effort than paying from an app or bank account.",
    extra: "Check the funding method, fee and pickup details at Ria before you send.",
    footnote: "Slower to set up than app or bank transfers · confirm at provider",
  };
}

function extractCashQuote(entry: { providerSlug: string }): CashCheckQuote | undefined {
  const rec = entry as { quote?: CashCheckQuote } & CashCheckQuote;
  if (rec.quote && typeof rec.quote === "object") return rec.quote;
  if (
    rec.fundingLabel !== undefined
    || rec.paymentMethods !== undefined
    || rec.product !== undefined
    || rec.publicOffer !== undefined
    || rec.basis !== undefined
  ) {
    return rec;
  }
  return undefined;
}

/** Moves cash-first providers down to fourth place; the rest keep their order. Rows without a price stay at the end. */
export function demoteCashFirst<T extends { providerSlug: string }>(entries: readonly T[], hasPrice: (entry: T) => boolean = () => true): T[] {
  const list = [...entries];
  for (const entry of entries.filter((item) => needsCashPayment(item.providerSlug, extractCashQuote(item)) && hasPrice(item))) {
    const at = list.indexOf(entry);
    if (at < 0 || at >= CASH_FIRST_POSITION) continue;
    list.splice(at, 1);
    const lastPriced = list.reduce((last, item, index) => (hasPrice(item) ? index : last), -1);
    list.splice(Math.min(CASH_FIRST_POSITION, lastPriced + 1), 0, entry);
  }
  return list;
}
