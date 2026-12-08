import {
  GATEWAY_MARKETS,
  GATEWAYS,
  GATEWAYS_CHECKED,
  isTradingBusiness,
  methodLabel,
  rateText,
  RBI_ALERT_LIST,
  type GatewayMarket,
  type GatewayMethod,
} from "../gateways";
import type { EvidenceLedger } from "./evidence";

const ALL_MARKETS = Object.keys(GATEWAY_MARKETS) as GatewayMarket[];

/** Checked gateways for the markets asked about, written the way the evidence ledger can quote them. */
export function findGateways(countries: string[], business: string) {
  const asked = [...new Set(countries.map((code) => code.trim().toUpperCase()).filter(Boolean))];
  const known = asked.filter((code): code is GatewayMarket => code in GATEWAY_MARKETS);
  const markets = asked.length ? known : ALL_MARKETS;
  const trading = isTradingBusiness(business);
  const gateways = markets.flatMap((market) =>
    GATEWAYS.filter((gateway) => gateway.market === market).map((gateway) => ({
      name: gateway.name,
      market: GATEWAY_MARKETS[market].label,
      kind: gateway.kind === "merchant_of_record" ? "merchant of record" : "payment gateway",
      fees: Object.fromEntries(
        Object.entries(gateway.rates).map(([method, rate]) => [methodLabel(method as GatewayMethod, market), rateText(rate, GATEWAY_MARKETS[market].currency)]),
      ),
      fees_published: Object.keys(gateway.rates).length > 0,
      tax_on_fee: gateway.taxPct ? `${gateway.taxPct}% ${gateway.taxName}` : null,
      settlement: gateway.settlement,
      payout_fee: gateway.payout ?? null,
      offer: gateway.offer ?? null,
      note: gateway.note ?? null,
      rule_for_trading_businesses: gateway.restriction?.text ?? "Not checked. Ask the gateway.",
      rule_page: gateway.restriction?.url ?? null,
      website: gateway.website,
      sources: gateway.sources,
    })),
  );
  return {
    checkedOn: GATEWAYS_CHECKED,
    markets,
    unchecked: asked.filter((code) => !(code in GATEWAY_MARKETS)),
    trading,
    alert: trading && markets.includes("IN") ? RBI_ALERT_LIST : null,
    gateways,
  };
}

/**
 * The one thing a trading or prop firm must not miss, in fixed words so no model
 * can soften it. Cites whatever the run collected about those rules.
 */
export function tradingGatewayWarning(question: string, ledger: EvidenceLedger) {
  if (!isTradingBusiness(question)) return null;
  const banned = [...new Set(GATEWAYS.filter((gateway) => gateway.restriction).map((gateway) => gateway.name))];
  const evidence = ledger
    .all()
    .filter((item) => item.title.startsWith("RBI Alert List") || banned.some((name) => item.title.startsWith(`${name} (`)))
    .map((item) => item.id);
  const text = `Many gateways refuse trading and prop firms: Stripe bans funded prop trading, PayU bans unauthorised forex merchants and Cashfree takes no trading platforms. For India, check forex law first: the Reserve Bank of India lists some prop firms as unauthorised. Get written approval of your business type before you integrate.`;
  return { text, evidence, status: (evidence.length ? "verified" : "uncited") as "verified" | "uncited" };
}

/**
 * UPI "gateways" built on personal accounts, or paying collections out in crypto,
 * are how a refused merchant gets funds frozen. They are never a suggestion.
 */
export function isWorkaroundOffer(option: { name: string; fee?: string | null; note?: string | null }): boolean {
  return /\bp2p\b|\bUSD[TC]\b/i.test(`${option.name} ${option.fee ?? ""} ${option.note ?? ""}`);
}

export const WORKAROUND_WARNING =
  "Left out: services that collect through personal accounts or settle pay-ins in crypto. Money taken that way can be frozen, and using them can break forex and money-laundering law.";
