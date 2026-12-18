/**
 * The guides Railor publishes: the part of each one that menus, cards and the
 * home page need. The article text itself lives in `content.ts`, so a menu
 * never ships a whole article to the browser.
 */

export type GuideTopic = "start" | "ways" | "bank" | "rates" | "india";

export interface GuideTopicInfo {
  id: GuideTopic;
  label: string;
  blurb: string;
}

export const GUIDE_TOPICS: readonly GuideTopicInfo[] = [
  { id: "start", label: "Getting started", blurb: "Send money abroad for the first time, and know what it really costs." },
  { id: "ways", label: "Ways to send money", blurb: "Bank transfer, debit card or credit card: what changes for you." },
  { id: "bank", label: "Bank details", blurb: "The numbers you need from the person receiving the money." },
  { id: "rates", label: "Best rates", blurb: "Live comparisons for the routes people search for most." },
  { id: "india", label: "India guides", blurb: "Send money from India, receive it, and follow the rules that apply." },
];

export interface GuideMeta {
  slug: string;
  title: string;
  /** One sentence, written for someone searching for the answer. */
  summary: string;
  topic: GuideTopic;
  minutes: number;
  /** ISO date the facts in the guide were last checked. */
  updated: string;
  /** Currency symbols and country flags drawn on the guide's card. */
  art: { symbols: readonly [string, string?]; flags: readonly [string, string?] };
  /** A locally hosted editorial photograph for the card and article. Falls back to the coin art. */
  banner?: string;
  /** The route the guide's "Compare this route" button opens in Compare prices. */
  route: { from: string; to: string; country: string; label: string };
  /** Routes shown as live comparison cards in the article. Defaults to the guide's own route. */
  compare?: ReadonlyArray<{ from: string; to: string; country: string }>;
  /** A guide that shows today's ranking from Railor's own price check. */
  live?: boolean;
  /** A guide built around a live "providers at a glance" table that can be switched between routes. */
  glance?: boolean;
}

export const GUIDES: readonly GuideMeta[] = [
  {
    slug: "how-to-send-money-abroad",
    title: "How to send money abroad, step by step",
    summary: "Compare Wise, Remitly, PayPal, banks, and local rails—what details to ask for and how to lock the highest payout.",
    topic: "start",
    minutes: 10,
    updated: "2026-12-04",
    art: { symbols: ["$", "€"], flags: ["US", "DE"] },
    banner: "/images/guides/how-to-send-money-abroad.webp",
    route: { from: "USD", to: "EUR", country: "DE", label: "USD to EUR" },
  },
  {
    slug: "real-cost-of-sending-money",
    title: "The real cost of sending money: fees and the exchange-rate markup",
    summary: "Why \"zero fee\" quotes often cost twice as much, how real providers price FX spreads, and the one formula to compare instead.",
    topic: "start",
    minutes: 9,
    updated: "2026-12-04",
    art: { symbols: ["%", "$"], flags: ["US", "GB"] },
    banner: "/images/guides/real-cost-of-sending-money.webp",
    route: { from: "USD", to: "GBP", country: "GB", label: "USD to GBP" },
  },
  {
    slug: "send-money-to-india",
    title: "How to send money from the US to India",
    summary: "Bank deposit, UPI, or cash pickup: Wise vs. Remitly vs. Xoom vs. Western Union, IFSC details, and how to land the most rupees.",
    topic: "start",
    minutes: 10,
    updated: "2026-12-04",
    art: { symbols: ["$", "₹"], flags: ["US", "IN"] },
    banner: "/images/guides/send-money-to-india.webp",
    route: { from: "USD", to: "INR", country: "IN", label: "USD to INR" },
  },
  {
    slug: "debit-card-vs-bank-transfer",
    title: "Bank transfer, debit card or credit card: how to pay for a transfer",
    summary: "ACH, Faster Payments, debit cards, credit card cash-advance traps, and bank wires compared on cost, speed, and limits.",
    topic: "ways",
    minutes: 8,
    updated: "2026-12-04",
    art: { symbols: ["$", "£"], flags: ["US", "GB"] },
    banner: "/images/guides/debit-card-vs-bank-transfer.webp",
    route: { from: "USD", to: "GBP", country: "GB", label: "USD to GBP" },
  },
  {
    slug: "iban-swift-bic-explained",
    title: "IBAN, SWIFT, routing number, sort code and IFSC explained",
    summary: "Country-by-country bank code cheat sheet—so you ask for the exact right numbers on your first message.",
    topic: "bank",
    minutes: 9,
    updated: "2026-12-04",
    art: { symbols: ["€", "£"], flags: ["DE", "GB"] },
    banner: "/images/guides/iban-swift-bic-explained.webp",
    route: { from: "USD", to: "EUR", country: "DE", label: "USD to EUR" },
  },
  {
    slug: "usd-to-inr",
    title: "Top 10 ways to send US dollars to India, ranked live",
    summary: "The ten services Railor checks for USD to INR, ordered strictly by the rupees that arrive—plus how amount changes the winner.",
    topic: "rates",
    minutes: 7,
    updated: "2026-12-04",
    art: { symbols: ["$", "₹"], flags: ["US", "IN"] },
    banner: "/images/guides/usd-to-inr.webp",
    route: { from: "USD", to: "INR", country: "IN", label: "USD to INR" },
    live: true,
  },
  {
    slug: "best-money-transfer-services",
    title: "The best money transfer services, ranked live",
    summary: "Wise, Remitly, Atlantic Money, Revolut, PayPal, Western Union, and banks compared head-to-head—plus a live switchable ranking table.",
    topic: "rates",
    minutes: 11,
    updated: "2026-12-04",
    art: { symbols: ["$", "€"], flags: ["US", "DE"] },
    banner: "/images/guides/best-money-transfer-services.webp",
    route: { from: "USD", to: "EUR", country: "DE", label: "USD to EUR" },
    glance: true,
  },
  {
    slug: "send-money-from-india-to-usa",
    title: "How to send money from India to the USA: LRS rules, documents and cost",
    summary: "RBI LRS limits, FY 2026–27 TCS slabs, US ABA wire vs. ACH routing numbers, and Indian banks vs. forex dealers compared.",
    topic: "india",
    minutes: 11,
    updated: "2026-12-04",
    art: { symbols: ["₹", "$"], flags: ["IN", "US"] },
    banner: "/images/guides/send-money-from-india-to-usa.webp",
    route: { from: "INR", to: "USD", country: "US", label: "INR to USD" },
    compare: [{ from: "INR", to: "USD", country: "US" }],
  },
  {
    slug: "best-money-transfer-app-in-india",
    title: "Best money transfer app in India: what to check before you pick one",
    summary: "Outward LRS apps, freelancer receiving accounts (DashX, Infinity, Zendt, Skydo), and inward remittance apps compared fairly.",
    topic: "india",
    minutes: 10,
    updated: "2026-12-04",
    art: { symbols: ["₹", "$"], flags: ["IN", "US"] },
    banner: "/images/guides/best-money-transfer-app-in-india.webp",
    route: { from: "INR", to: "USD", country: "US", label: "INR to USD" },
    compare: [{ from: "INR", to: "USD", country: "US" }, { from: "INR", to: "GBP", country: "GB" }],
  },
  {
    slug: "cheapest-way-to-send-money-abroad-from-india",
    title: "Cheapest way to send money abroad from India",
    summary: "HDFC, ICICI Money2World, SBI, forex dealers, and Flywire compared across wire fees, TT FX spreads, GST slabs, and SWIFT OUR.",
    topic: "india",
    minutes: 10,
    updated: "2026-12-04",
    art: { symbols: ["₹", "£"], flags: ["IN", "GB"] },
    banner: "/images/guides/cheapest-way-to-send-money-abroad-from-india.webp",
    route: { from: "INR", to: "GBP", country: "GB", label: "INR to GBP" },
    compare: [{ from: "INR", to: "USD", country: "US" }, { from: "INR", to: "GBP", country: "GB" }, { from: "INR", to: "AED", country: "AE" }],
  },
  {
    slug: "lrs-limit-and-tcs-explained",
    title: "LRS limit and TCS on foreign remittances, explained",
    summary: "RBI's USD 250,000 LRS ceiling and Union Budget 2026 TCS rates (0% loan, 2% self-funded study/medical, 20% general above ₹10 lakh).",
    topic: "india",
    minutes: 10,
    updated: "2026-12-04",
    art: { symbols: ["₹", "$"], flags: ["IN", "US"] },
    banner: "/images/guides/lrs-limit-and-tcs-explained.webp",
    route: { from: "INR", to: "USD", country: "US", label: "INR to USD" },
    compare: [{ from: "INR", to: "USD", country: "US" }],
  },
  {
    slug: "receive-money-from-abroad-in-india",
    title: "How to receive money from abroad in India",
    summary: "DashX, Infinity, Zendt, Skydo, PayGlocal, Wise Business, and PayPal India compared for freelancers & exporters—plus e-FIRA & GST LUT.",
    topic: "india",
    minutes: 12,
    updated: "2026-12-04",
    art: { symbols: ["$", "₹"], flags: ["US", "IN"] },
    banner: "/images/guides/receive-money-from-abroad-in-india.webp",
    route: { from: "USD", to: "INR", country: "IN", label: "USD to INR" },
    compare: [{ from: "USD", to: "INR", country: "IN" }, { from: "GBP", to: "INR", country: "IN" }, { from: "EUR", to: "INR", country: "IN" }],
  },
  {
    slug: "send-money-from-india-to-uk",
    title: "How to send money from India to the UK",
    summary: "UK Sort Code & GB IBAN details, LRS & FY 2026–27 TCS rules, Flywire vs. Indian banks, and how to land the most pounds.",
    topic: "india",
    minutes: 10,
    updated: "2026-12-04",
    art: { symbols: ["₹", "£"], flags: ["IN", "GB"] },
    banner: "/images/guides/send-money-from-india-to-uk.webp",
    route: { from: "INR", to: "GBP", country: "GB", label: "INR to GBP" },
    compare: [{ from: "INR", to: "GBP", country: "GB" }],
  },
  {
    slug: "send-money-from-india-to-canada",
    title: "How to send money from India to Canada",
    summary: "Institution & Transit numbers, CAD 20,635 student GIC funding rules, LRS/TCS slabs, and how to compare CAD payouts.",
    topic: "india",
    minutes: 10,
    updated: "2026-12-04",
    art: { symbols: ["₹", "$"], flags: ["IN", "CA"] },
    banner: "/images/guides/send-money-from-india-to-canada.webp",
    route: { from: "INR", to: "CAD", country: "CA", label: "INR to CAD" },
    compare: [{ from: "INR", to: "CAD", country: "CA" }],
  },
  {
    slug: "send-money-from-india-to-australia",
    title: "How to send money from India to Australia",
    summary: "Australian BSB & SWIFT codes, CoE university tuition & OSHC tips, LRS/TCS rules, and how to compare AUD payouts.",
    topic: "india",
    minutes: 10,
    updated: "2026-12-04",
    art: { symbols: ["₹", "$"], flags: ["IN", "AU"] },
    banner: "/images/guides/send-money-from-india-to-australia.webp",
    route: { from: "INR", to: "AUD", country: "AU", label: "INR to AUD" },
    compare: [{ from: "INR", to: "AUD", country: "AU" }],
  },
  {
    slug: "send-money-from-india-to-uae",
    title: "How to send money from India to the UAE",
    summary: "23-character AE IBAN rules, the USD-pegged dirham rate, LRS & TCS thresholds, and how to land the most AED.",
    topic: "india",
    minutes: 10,
    updated: "2026-12-04",
    art: { symbols: ["₹", "د"], flags: ["IN", "AE"] },
    banner: "/images/guides/send-money-from-india-to-uae.webp",
    route: { from: "INR", to: "AED", country: "AE", label: "INR to AED" },
    compare: [{ from: "INR", to: "AED", country: "AE" }],
  },
  {
    slug: "send-money-from-india-to-singapore",
    title: "How to send money from India to Singapore",
    summary: "DBS/OCBC/UOB bank codes, UPI–PayNow vs. LRS bank wires, FY 2026–27 TCS slabs, and how to compare SGD payouts.",
    topic: "india",
    minutes: 10,
    updated: "2026-12-04",
    art: { symbols: ["₹", "$"], flags: ["IN", "SG"] },
    banner: "/images/guides/send-money-from-india-to-singapore.webp",
    route: { from: "INR", to: "SGD", country: "SG", label: "INR to SGD" },
    compare: [{ from: "INR", to: "SGD", country: "SG" }],
  },
  {
    slug: "send-money-abroad-for-study-from-india",
    title: "How to send money abroad for study from India",
    summary: "0% Section 80E loan TCS vs. 2% self-funded TCS, Flywire/Convera vs. negotiated bank wires, GIC rules, and Railor checklists.",
    topic: "india",
    minutes: 11,
    updated: "2026-12-04",
    art: { symbols: ["₹", "$"], flags: ["IN", "US"] },
    banner: "/images/guides/send-money-abroad-for-study-from-india.webp",
    route: { from: "INR", to: "USD", country: "US", label: "INR to USD" },
    compare: [{ from: "INR", to: "USD", country: "US" }, { from: "INR", to: "GBP", country: "GB" }, { from: "INR", to: "CAD", country: "CA" }],
  },
  {
    slug: "swift-charges-our-sha-ben-explained",
    title: "SWIFT charges explained: OUR, SHA and BEN",
    summary: "Why intermediary correspondent banks shave $15–$30 off wires, when to pick OUR vs. SHA, and how local-rail apps skip SWIFT.",
    topic: "bank",
    minutes: 8,
    updated: "2026-12-04",
    art: { symbols: ["$", "€"], flags: ["US", "DE"] },
    banner: "/images/guides/swift-charges-our-sha-ben-explained.webp",
    route: { from: "INR", to: "USD", country: "US", label: "INR to USD" },
  },
  {
    slug: "is-this-money-transfer-service-safe-in-india",
    title: "Is this money transfer service safe? How to check in India",
    summary: "Verify RBI AD-I, AD-II, FFMC, and PA-CB authorisations on rbi.org.in, spot hawala/scam red flags, and protect your lakhs.",
    topic: "india",
    minutes: 9,
    updated: "2026-12-04",
    art: { symbols: ["₹", "$"], flags: ["IN", "US"] },
    banner: "/images/guides/is-this-money-transfer-service-safe-in-india.webp",
    route: { from: "INR", to: "USD", country: "US", label: "INR to USD" },
  },
  {
    slug: "send-money-to-india-nre-nro-accounts",
    title: "Sending money to India: NRE, NRO and resident accounts",
    summary: "NRE tax-free repatriation vs. NRO 30% TDS & USD 1M FEMA cap (Form 15CA/15CB), FCNR(B) deposits, and provider compatibility.",
    topic: "india",
    minutes: 10,
    updated: "2026-12-04",
    art: { symbols: ["$", "₹"], flags: ["US", "IN"] },
    banner: "/images/guides/send-money-to-india-nre-nro-accounts.webp",
    route: { from: "USD", to: "INR", country: "IN", label: "USD to INR" },
    compare: [{ from: "USD", to: "INR", country: "IN" }, { from: "GBP", to: "INR", country: "IN" }],
  },
];

export function guideBySlug(slug: string): GuideMeta | undefined {
  return GUIDES.find((guide) => guide.slug === slug);
}

export function guidesInTopic(topic: GuideTopic): GuideMeta[] {
  return GUIDES.filter((guide) => guide.topic === topic);
}

export const guideHref = (slug: string) => `/guides/${slug}`;

/** Guides that are true for any route. They fill a row only when nothing is written about the pair itself. */
const GENERAL_GUIDES = ["how-to-send-money-abroad", "real-cost-of-sending-money", "debit-card-vs-bank-transfer", "best-money-transfer-services", "iban-swift-bic-explained"];

/** Guides written about this exact pair, in either direction, best match first. */
export function pairGuides(from: string, to: string, limit = 3): GuideMeta[] {
  const a = from.toUpperCase();
  const b = to.toUpperCase();
  return GUIDES.map((guide, index) => {
    const routes = [guide.route, ...(guide.compare ?? [])];
    const points = routes.some((route) => route.from === a && route.to === b) ? 6 : routes.some((route) => route.from === b && route.to === a) ? 4 : 0;
    return { guide, index, points };
  })
    .filter((item) => item.points > 0)
    .sort((x, y) => y.points - x.points || x.index - y.index)
    .slice(0, limit)
    .map((item) => item.guide);
}

export function relatedGuides(from: string, to: string, limit = 3): GuideMeta[] {
  const a = from.toUpperCase();
  const b = to.toUpperCase();
  const matched = pairGuides(a, b, limit);
  const general = GENERAL_GUIDES.map((slug) => GUIDES.find((guide) => guide.slug === slug)).filter((guide): guide is GuideMeta => Boolean(guide) && !matched.includes(guide!));
  return [...matched, ...general].slice(0, limit);
}
