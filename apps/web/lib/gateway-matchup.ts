/**
 * Two payment gateways side by side, from the same checked list as the Gateways
 * tab. A price is only called lower when both publish a complete rate for the
 * same market and method.
 */

import { GATEWAY_MARKETS, gatewayCost, GATEWAYS, GATEWAYS_CHECKED, methodLabel, rateText, type Gateway, type GatewayMarket } from "./gateways";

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
}

export interface MatchupSection {
  market: GatewayMarket;
  title: string;
  rows: MatchupRow[];
}

export interface GatewayMatchup {
  names: [string, string];
  /** The main difference in one sentence. */
  verdict: string;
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
const marketNames = (company: GatewayCompany) => company.entries.map((entry) => (entry.market === "GB" ? "the UK" : entry.market === "GLOBAL" ? "worldwide sales" : place(entry.market))).join(", ");
const marketList = (company: GatewayCompany) => company.entries.map((entry) => place(entry.market)).join(", ");
const tax = (entry: Gateway) => (entry.taxPct ? ` + ${entry.taxPct}% ${entry.taxName}` : "");

function section(a: GatewayCompany, b: GatewayCompany, market: GatewayMarket): MatchupSection {
  const { label, currency, methods, amounts } = GATEWAY_MARKETS[market];
  const sides = [entryIn(a, market), entryIn(b, market)] as const;
  const amount = amounts[1]!;
  const rows: MatchupRow[] = [];
  for (const method of methods) {
    if (!sides.some((entry) => entry?.rates[method])) continue;
    const costs = sides.map((entry) => (entry ? gatewayCost(entry, method, amount) : null));
    const [left, right] = sides.map((entry, index) => {
      const cost = costs[index];
      if (!entry) return "Not listed here";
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
  rows.push(both("Money arrives", (entry) => entry.settlement));
  if (sides.some((entry) => entry?.payout)) rows.push(both("Paying out", (entry) => entry.payout ?? "Not published"));
  rows.push(both("Type", (entry) => (entry.kind === "merchant_of_record" ? "Merchant of record" : "Payment gateway")));
  rows.push(both("Trading or prop firms", (entry) => entry.restriction?.text ?? "Rule not checked: ask them"));
  return { market, title: label, rows };
}

function verdict(a: GatewayCompany, b: GatewayCompany, shared: GatewayMarket[]): string {
  if (!shared.length) return `No market in common: ${a.name} is listed for ${marketNames(a)}; ${b.name} for ${marketNames(b)}.`;
  for (const market of shared) {
    const { currency, methods, amounts } = GATEWAY_MARKETS[market];
    for (const method of methods) {
      const [left, right] = [entryIn(a, market)!, entryIn(b, market)!].map((entry) => gatewayCost(entry, method, amounts[1]!));
      if (left!.fee === null || right!.fee === null || left!.rate?.plus || right!.rate?.plus) continue;
      const difference = Math.round((left!.fee + (left!.tax ?? 0) - right!.fee - (right!.tax ?? 0)) * 100) / 100;
      const where = `${place(market)}, ${methodLabel(method, market)}`;
      if (difference === 0) return `${where}: the same published fee on ${money(amounts[1]!, currency)}.`;
      const [low, high] = difference < 0 ? [a.name, b.name] : [b.name, a.name];
      return `${where}: ${low} costs ${money(Math.abs(difference), currency)} less than ${high} on ${money(amounts[1]!, currency)}.`;
    }
  }
  const silent = [a, b].filter((company) => shared.every((market) => !Object.keys(entryIn(company, market)!.rates).length));
  if (silent.length) return `${silent.map((company) => company.name).join(" and ")} publish${silent.length > 1 ? "" : "es"} no rates, so ask for a quote before comparing price.`;
  return `Their published rates in ${shared.map((market) => GATEWAY_MARKETS[market].label).join(", ")} are not like for like. See each method below.`;
}

/** The first method a company publishes in a market, written as a rate. */
function headlineRate(company: GatewayCompany, market: GatewayMarket): string {
  const { currency, methods } = GATEWAY_MARKETS[market];
  const label = place(market);
  const entry = entryIn(company, market)!;
  const method = methods.find((key) => entry.rates[key]);
  return method ? `${label} ${methodLabel(method, market)}: ${rateText(entry.rates[method]!, currency)}${tax(entry)}` : `${label}: quoted per business`;
}

export function gatewayMatchup(a: GatewayCompany, b: GatewayCompany): GatewayMatchup {
  const order = Object.keys(GATEWAY_MARKETS) as GatewayMarket[];
  const shared = order.filter((market) => entryIn(a, market) && entryIn(b, market));
  const others = order.filter((market) => !shared.includes(market) && (entryIn(a, market) || entryIn(b, market)));
  const lead = (company: GatewayCompany) => shared[0] ?? order.find((market) => entryIn(company, market))!;
  const [left, right] = [entryIn(a, lead(a))!, entryIn(b, lead(b))!];
  const card: MatchupRow[] = [
    { label: "Takes payments in", a: marketList(a), b: marketList(b) },
    { label: "Published fee", a: headlineRate(a, lead(a)), b: headlineRate(b, lead(b)) },
    { label: "Money arrives", a: left.settlement, b: right.settlement },
  ];
  return {
    names: [a.name, b.name],
    verdict: verdict(a, b, shared),
    card,
    sections: [...shared, ...others].map((market) => section(a, b, market)),
    checkedOn: GATEWAYS_CHECKED,
  };
}

export const POPULAR_MATCHUPS: Array<[string, string]> = [
  ["razorpay", "cashfree"],
  ["cashfree", "paystrax"],
  ["paystack", "flutterwave"],
  ["stripe", "paystrax"],
  ["dodo-payments", "creem"],
];
