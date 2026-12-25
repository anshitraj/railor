/**
 * Two payment gateways side by side, from the same checked list as the Gateways
 * tab. A price is only called lower when both publish a complete rate for the
 * same market and method.
 */

import { GATEWAY_KYC } from "./gateway-kyc";
import { GATEWAY_MARKETS, gatewayCost, GATEWAYS, GATEWAYS_CHECKED, methodLabel, rateText, type Gateway, type GatewayMarket, type GatewayMethod, type GatewayRate } from "./gateways";

export interface GatewayCompany {
  slug: string;
  name: string;
  website: string;
  entries: Gateway[];
}

export const gatewaySlug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export const GATEWAY_COMPANIES: GatewayCompany[] = [...new Set(GATEWAYS.map((gateway) => gateway.name))]
  .sort((a, b) => a.localeCompare(b))
  .map((name) => {
    const entries = GATEWAYS.filter((gateway) => gateway.name === name);
    return { slug: gatewaySlug(name), name, website: entries[0]!.website, entries };
  });

export const gatewayCompany = (slug: string) => GATEWAY_COMPANIES.find((company) => company.slug === slug) ?? null;

export function initialGatewayPair(params: Record<string, string | string[] | undefined>): [string, string] {
  const known = (value: string | string[] | undefined) => typeof value === "string" && gatewayCompany(value) ? value : null;
  const first = known(params.a) ?? POPULAR_MATCHUPS[0]![0];
  const second = known(params.b);
  return [first, second && second !== first ? second : POPULAR_MATCHUPS.find(([a]) => a === first)?.[1] ?? (first === "razorpay" ? "cashfree" : "razorpay")];
}

export const matchupPath = (a: string, b: string) => `/vs/${a}-vs-${b}`;

/** "cashfree-vs-paystrax" → the two companies, or null. */
export function parseMatchup(pair: string): [GatewayCompany, GatewayCompany] | null {
  const parts = pair.split("-vs-");
  if (parts.length !== 2) return null;
  const a = gatewayCompany(parts[0]!);
  const b = gatewayCompany(parts[1]!);
  return a && b && a !== b ? [a, b] : null;
}

export interface MatchupRow {
  label: string;
  a: string;
  b: string;
  /** Which side costs less, only for complete like-for-like fees. */
  better?: "a" | "b";
  /** For a share card: the same two sides as short chips, where a list reads better than a sentence. */
  chips?: [string[], string[]];
}

export interface MatchupSection {
  market: GatewayMarket;
  title: string;
  rows: MatchupRow[];
  kycStart: number;
}

export interface MatchupBrand {
  slug: string;
  name: string;
  website: string | null;
}

export interface GatewayMatchup {
  names: [string, string];
  markets: [string, string];
  /** Who is compared, with what a logo is fetched from. */
  brands: [MatchupBrand, MatchupBrand];
  /** The main difference in one sentence. */
  verdict: string;
  example?: { where: string; amount: string; fees: [string,string]; settlement: [string,string]; winner: 0 | 1 | null; gap: string };
  /** The few rows a share card has room for. */
  card: MatchupRow[];
  sections: MatchupSection[];
  checkedOn: string;
}

const money = (value: number, currency: string) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency, currencyDisplay: "code", maximumFractionDigits: Number.isInteger(value) ? 0 : 2, minimumFractionDigits: Number.isInteger(value) ? 0 : 2 })
    .format(value)
    .replace(/\u00a0/g, " ");

const entryIn = (company: GatewayCompany, market: GatewayMarket) => company.entries.find((entry) => entry.market === market);
/** The market as it reads inside a sentence or beside a rate. */
const place = (market: GatewayMarket) => (market === "GLOBAL" ? "Worldwide" : GATEWAY_MARKETS[market].label);
const marketNames = (company: GatewayCompany) => company.entries.map((entry) => (
  entry.market === "GB" ? "the UK"
    : entry.market === "US" ? "the US"
      : entry.market === "AE" ? "the UAE"
        : entry.market === "PH" ? "the Philippines"
          : entry.market === "GLOBAL" ? "worldwide sales"
            : place(entry.market)
)).join(", ");
const FLAG: Record<GatewayMarket, string> = {
  IN: "🇮🇳", US: "🇺🇸", GB: "🇬🇧", EU: "🇪🇺", CA: "🇨🇦", AU: "🇦🇺", SG: "🇸🇬", AE: "🇦🇪",
  BR: "🇧🇷", MX: "🇲🇽", PH: "🇵🇭", NG: "🇳🇬", KE: "🇰🇪", GH: "🇬🇭", ZA: "🇿🇦", GLOBAL: "🌍",
};
/** Where a company takes payments: a flag and the currency, short enough for a chip. */
const countryChips = (company: GatewayCompany) => company.entries.map((entry) => `${FLAG[entry.market]} ${GATEWAY_MARKETS[entry.market].currency}`);
const tax = (entry: Gateway) => (entry.taxPct ? ` + ${entry.taxPct}% ${entry.taxName}` : "");
const kycText = (entry: Gateway, joiner: string) => GATEWAY_KYC[entry.id]?.documents.join(joiner) ?? "Not checked yet: ask them";
const kycChips = (entry: Gateway) => GATEWAY_KYC[entry.id]?.chips.slice(0, 4) ?? [];
/** "2 working days (T+2); foreign payments typically 7" is "2 working days" on a card. */
const shortSettlement = (text: string) => (text.startsWith("Not stated") ? "Not stated" : text.split(/[;(]/)[0]!.trim());
/** Percent plus fixed part only: the rate without its caps and thresholds. */
const plainRate = (rate: GatewayRate, currency: string) =>
  `${rate.pct}%${rate.fixed ? ` + ${currency} ${rate.fixed.toLocaleString("en-US", Number.isInteger(rate.fixed) ? {} : { minimumFractionDigits: 2 })}` : ""}${rate.plus ? " + other fees" : ""}`;

function section(a: GatewayCompany, b: GatewayCompany, market: GatewayMarket, sampleAmount?: number): MatchupSection {
  const { label, currency, methods, amounts } = GATEWAY_MARKETS[market];
  const sides = [entryIn(a, market), entryIn(b, market)] as const;
  const amount = sampleAmount ?? amounts[1]!;
  const rows: MatchupRow[] = [];
  for (const method of methods) {
    if (!sides.some((entry) => entry?.rates[method] || (method === "international_card" && entry?.internationalTerms))) continue;
    const costs = sides.map((entry) => (entry ? gatewayCost(entry, method, amount) : null));
    const [left, right] = sides.map((entry, index) => {
      const cost = costs[index];
      if (!entry) return "Not listed here";
      if (method === "international_card" && !cost?.rate && entry.internationalTerms) {
        const { label, summary } = entry.internationalTerms;
        return `${label} · ${summary}`;
      }
      if (!cost?.rate || cost.fee === null) return "Rate not published";
      return `${money(cost.fee + (cost.tax ?? 0), currency)} (${rateText(cost.rate, currency)}${tax(entry)})`;
    });
    const totals = costs.map((cost) => (cost?.fee !== null && cost?.fee !== undefined && !cost.rate?.plus ? cost.fee + (cost.tax ?? 0) : null));
    const better = totals[0] !== null && totals[1] !== null && totals[0] !== totals[1] ? (totals[0]! < totals[1]! ? "a" : "b") : undefined;
    rows.push({ label: `${methodLabel(method, market)}, on ${money(amount, currency)}`, a: left!, b: right!, ...(better ? { better } : {}) });
  }
  const text = (pick: (entry: Gateway) => string) => sides.map((entry) => (entry ? pick(entry) : "Not listed here")) as [string, string];
  const both = (name: string, pick: (entry: Gateway) => string): MatchupRow => {
    const [left, right] = text(pick);
    return { label: name, a: left, b: right };
  };
  rows.push(both("Money arrives", (entry) => entry.internationalSettlement && entry.internationalSettlement !== "Not published"
    ? `${entry.settlement}. International cards · ${entry.internationalSettlement}` : entry.settlement));
  if (sides.some((entry) => entry?.payout)) rows.push(both("Paying out", (entry) => entry.payout ?? "Not published"));
  rows.push(both("Type", (entry) => (entry.kind === "merchant_of_record" ? "Merchant of record" : "Payment gateway")));
  const kycStart = rows.length;
  rows.push(both("Sign-up documents", (entry) => kycText(entry, "; ")));
  if (sides.some((entry) => entry && GATEWAY_KYC[entry.id]?.review)) rows.push(both("Approval time", (entry) => GATEWAY_KYC[entry.id]?.review ?? "Not stated on the pages read"));
  return { market, title: label, rows, kycStart };
}

function verdict(a: GatewayCompany, b: GatewayCompany, shared: GatewayMarket[], sampleAmount?: number): Pick<GatewayMatchup, "verdict" | "example"> {
  if (!shared.length) return { verdict: `No market in common: ${a.name} is listed for ${marketNames(a)}; ${b.name} for ${marketNames(b)}.` };
  for (const market of shared) {
    const { currency, methods, amounts } = GATEWAY_MARKETS[market];
    const amount = sampleAmount ?? amounts[1]!;
    for (const method of methods) {
      const [left, right] = [entryIn(a, market)!, entryIn(b, market)!].map((entry) => gatewayCost(entry, method, amount));
      if (left!.fee === null || right!.fee === null || left!.rate?.plus || right!.rate?.plus) continue;
      const difference = Math.round((left!.fee + (left!.tax ?? 0) - right!.fee - (right!.tax ?? 0)) * 100) / 100;
      const where = `${place(market)}, ${methodLabel(method, market)}`;
      const example: NonNullable<GatewayMatchup["example"]> = {
        where, amount: money(amount, currency),
        fees: [money(left!.fee + (left!.tax ?? 0), currency), money(right!.fee + (right!.tax ?? 0), currency)],
        settlement: [shortSettlement(entryIn(a, market)!.settlement), shortSettlement(entryIn(b, market)!.settlement)],
        winner: difference === 0 ? null : difference < 0 ? 0 : 1,
        gap: money(Math.abs(difference), currency),
      };
      if (difference === 0) return { example, verdict: `${where}: the same published fee on ${money(amount, currency)}.` };
      const [low, high] = difference < 0 ? [a.name, b.name] : [b.name, a.name];
      return { example, verdict: `${where}: ${low} costs ${money(Math.abs(difference), currency)} less than ${high} on ${money(amount, currency)}.` };
    }
  }
  const silent = [a, b].filter((company) => shared.every((market) => !Object.keys(entryIn(company, market)!.rates).length));
  if (silent.length) return { verdict: `${silent.map((company) => company.name).join(" and ")} publish${silent.length > 1 ? "" : "es"} no rates, so ask for a quote before comparing price.` };
  return { verdict: `Their published rates in ${shared.map((market) => GATEWAY_MARKETS[market].label).join(", ")} are not like for like. See each method below.` };
}

/** One simple fee row: the first method both publish, else each side's own first method. */
function feeRow(a: GatewayCompany, b: GatewayCompany, leadA: GatewayMarket, leadB: GatewayMarket): MatchupRow {
  const sides = [{ entry: entryIn(a, leadA)!, market: leadA }, { entry: entryIn(b, leadB)!, market: leadB }] as const;
  const first = (side: (typeof sides)[number], only?: GatewayMethod) => GATEWAY_MARKETS[side.market].methods.find((key) => side.entry.rates[key] && (!only || key === only));
  const common = leadA === leadB ? GATEWAY_MARKETS[leadA].methods.find((key) => sides.every((side) => side.entry.rates[key])) : undefined;
  const text = (side: (typeof sides)[number]) => {
    const method = first(side, common);
    if (!method) return "Quoted per business";
    const rate = `${plainRate(side.entry.rates[method]!, GATEWAY_MARKETS[side.market].currency)}${tax(side.entry)}`;
    return common ? rate : `${methodLabel(method, side.market)}: ${rate}`;
  };
  return { label: common ? `Fee, ${methodLabel(common, leadA)}` : "Fee", a: text(sides[0]), b: text(sides[1]) };
}

export function gatewayMatchup(a: GatewayCompany, b: GatewayCompany, sampleAmount?: number): GatewayMatchup {
  const order = Object.keys(GATEWAY_MARKETS) as GatewayMarket[];
  const shared = order.filter((market) => entryIn(a, market) && entryIn(b, market));
  const others = order.filter((market) => !shared.includes(market) && (entryIn(a, market) || entryIn(b, market)));
  const lead = (company: GatewayCompany) => shared[0] ?? order.find((market) => entryIn(company, market))!;
  const [left, right] = [entryIn(a, lead(a))!, entryIn(b, lead(b))!];
  const card: MatchupRow[] = [
    { label: "Countries", a: countryChips(a).join("  "), b: countryChips(b).join("  "), chips: [countryChips(a), countryChips(b)] },
    feeRow(a, b, lead(a), lead(b)),
    { label: "Money arrives", a: shortSettlement(left.settlement), b: shortSettlement(right.settlement) },
    { label: "Sign-up documents", a: kycChips(left).join(", ") || "Not checked yet", b: kycChips(right).join(", ") || "Not checked yet", chips: [kycChips(left), kycChips(right)] },
  ];
  return {
    names: [a.name, b.name],
    markets: [marketNames(a), marketNames(b)],
    brands: [{ slug: a.slug, name: a.name, website: a.website }, { slug: b.slug, name: b.name, website: b.website }],
    ...verdict(a, b, shared, sampleAmount),
    card,
    sections: [...shared, ...others].map((market) => section(a, b, market, sampleAmount)),
    checkedOn: [...a.entries, ...b.entries].map(entry => entry.checkedOn ?? GATEWAYS_CHECKED).sort()[0] ?? GATEWAYS_CHECKED,
  };
}

export const POPULAR_MATCHUPS: Array<[string, string]> = [
  ["razorpay", "cashfree"],
  ["cashfree", "paystrax"],
  ["paystack", "flutterwave"],
  ["stripe", "paystrax"],
  ["dodo-payments", "creem"],
];
