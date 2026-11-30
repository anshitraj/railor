import type { PriceCheckInput, PriceRow } from "@railor/core";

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
/**
 * Data status in plain words: an account quote (from the customer's own
 * connected account), a published estimate (the provider's published fees,
 * complete), a partial estimate (published, with a cost still unknown), or a
 * market reference (a public quote or a dated consumer price).
 */
export function pricingSourceLabel(row: PriceRow): string {
  if (row.publicOffer) return "First-transfer offer";
  if (row.basis === "exact") return "Account quote";
  if (row.basis === "published") return row.partial ? "Partial estimate" : "Published estimate";
  return "Market reference";
}

export type PriceStatusKind = "comparable" | "offer" | "confirm";

/**
 * One plain status per price, so a payout figure never looks firmer than it
 * is: a complete price that can be compared like for like, a first-transfer
 * offer, or a figure the provider still has to confirm (and why).
 */
export function priceStatus(row: PriceRow): { kind: PriceStatusKind; label: string; reason: string } {
  if (row.publicOffer) return { kind: "offer", label: "First-transfer offer", reason: `Only for a first transfer paid by ${row.publicOffer.fundingMethod}. Later transfers cost more.` };
  const reason = row.missing?.[0]
    ?? (row.basis === "market_estimate" ? "A comparison site's estimate, not the provider's own quote."
      : row.profileAssessment?.priceApplicable === false ? row.profileAssessment.reasons[0] ?? "This price may not apply to your account."
        : row.costComplete === false ? "Part of the cost isn't published."
          : row.publicComparison ? "Observed for another sender country or funding method."
            : row.partial ? row.profileAssessment?.reasons[0] ?? "The provider has to confirm your account and route."
              : null);
  return reason ? { kind: "confirm", label: "Confirm at provider", reason } : { kind: "comparable", label: "Comparable price", reason: "A complete price for this amount, comparable with the others." };
}

/** When this specific price was collected, short enough for a row. */
export function priceCollectedLabel(row: Pick<PriceRow, "observedAt" | "basis">): string {
  const date = new Date(row.observedAt);
  if (!row.observedAt || Number.isNaN(date.getTime())) return "Time not given by source";
  const day = date.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  const time = date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
  return row.basis === "published" ? `Fee schedule from ${day}` : `Collected ${day}, ${time} UTC`;
}

/**
 * How fresh a price is, in words people read at a glance: "Live · 4 min ago",
 * "Updated 3 h ago", "Updated 28 Nov", or "Fee schedule · 28 Nov" for a
 * published schedule. The exact UTC time goes in the title.
 */
export function priceFreshness(row: Pick<PriceRow, "observedAt" | "basis">, now: number): { text: string; title: string; tone: "live" | "recent" | "old" | "schedule" | "unknown" } {
  const time = Date.parse(row.observedAt);
  if (!row.observedAt || Number.isNaN(time)) return { text: "Time not stated", title: "The source gives no collection time.", tone: "unknown" };
  const day = new Date(time).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  const title = `${row.basis === "published" ? "Fee schedule checked" : "Price collected"} ${new Date(time).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" })} UTC`;
  if (row.basis === "published") return { text: `Fee schedule · ${day}`, title, tone: "schedule" };
  const minutes = Math.max(0, Math.round((now - time) / 60_000));
  if (minutes < 1) return { text: "Live · just now", title, tone: "live" };
  if (minutes < 30) return { text: `Live · ${minutes} min ago`, title, tone: "live" };
  if (minutes < 60) return { text: `Updated ${minutes} min ago`, title, tone: "recent" };
  const hours = Math.round(minutes / 60);
  if (hours < 24) return { text: `Updated ${hours} h ago`, title, tone: "recent" };
  return { text: `Updated ${day}`, title, tone: "old" };
}

/** "Minutes to 1 business day" → "≈ Minutes to 1 day": an estimate, and everyone knows banks keep business days. */
export function approxDelivery(text: string): string {
  const clean = text.replace(/\b(business|working|banking)\s+/gi, "").replace(/\s{2,}/g, " ").trim();
  return /^(≈|~|approx|instant|same)/i.test(clean) ? clean : `≈ ${clean}`;
}

export interface SpecialOfferInfo {
  badge: string;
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
  quote: Pick<PriceRow, "publicOffer" | "notes"> | null | undefined,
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
  if (offer) {
    const ends = offer.endsAt
      ? `Ends ${new Date(offer.endsAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}`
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
