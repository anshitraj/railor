/**
 * Companies Sunday can name when a fintech asks who can move money in a market.
 *
 * Every record was read by hand on `checkedOn` from the company's own pages
 * and, where one exists, the regulator's register. A record says what those
 * pages said, not that Railor tested the service.
 *
 * Contacts are channels a company publishes for business enquiries. Never add
 * a named person's email or phone number.
 *
 * Nobody pays to appear here or to rank higher: the order is licence status,
 * then name.
 */

export type PartnerService = "collect" | "payout" | "onramp" | "offramp";

export interface PartnerRecord {
  name: string;
  /** ISO 3166-1 alpha-2 market this record covers. */
  country: string;
  currencies: string[];
  services: PartnerService[];
  rails: string;
  /** Whether the company, under this or its legal name, is on the market regulator's register. */
  registered: boolean;
  licence: string;
  fees?: string;
  limits?: string;
  contact: string;
  /** Public pages the record was read from; the first is the company's own. */
  sources: string[];
  caveat?: string;
  checkedOn: string;
}

export const PARTNER_REGISTERS: Record<string, { regulator: string; url: string; asOf: string; note: string }> = {
  CD: {
    regulator: "Banque Centrale du Congo (BCC)",
    url: "https://www.bcc.cd/intermediaires-financiers/prestataires-services-connexes",
    asOf: "2026-07-15",
    note: "Official register of approved related-service providers (payment aggregators among them): 48 entries. Each is filed under a legal name, often with a different product name inside the entry.",
  },
};

const CHECKED = "2026-12-08";
const listed = (entry: string) => `On the BCC register (15 July 2026) as ${entry}.`;
const NOT_LISTED = "Not found on the BCC register (15 July 2026) as a company or product name. It may work through a licensed partner: ask for the licence.";

export const PARTNERS: PartnerRecord[] = [
  {
    name: "Nomba",
    country: "CD",
    currencies: ["CDF", "USD"],
    services: ["collect", "payout"],
    rails: "M-Pesa, Airtel Money, Orange Money and bank transfer",
    registered: true,
    licence: listed("NOMBA FINANCIAL SERVICES DRC"),
    contact: "Business account sign-up on https://nomba.com/drc/en",
    sources: ["https://nomba.com/drc/en"],
    checkedOn: CHECKED,
  },
  {
    name: "Onafriq",
    country: "CD",
    currencies: ["CDF"],
    services: ["collect", "payout"],
    rails: "Mobile money and bank payouts by API or portal",
    registered: true,
    licence: listed("MFS AFRICA SARL, Onafriq's former name"),
    contact: "Contact sales on https://onafriq.com/contact",
    sources: ["https://onafriq.com/services/payouts", "https://onafriq.com/article/mfs-africa-announces-rebrand-to-onafriq"],
    caveat: "Its pages say it is licensed in DR Congo but do not list CDF operators or prices.",
    checkedOn: CHECKED,
  },
  {
    name: "Moko Afrika (FreshPay)",
    country: "CD",
    currencies: ["CDF"],
    services: ["collect"],
    rails: "M-Pesa, Airtel Money, Orange Money and cards, with an API",
    registered: true,
    licence: listed("FRESHBAKERY CONGO SARL (FreshPay)"),
    contact: "support@mokoafrika.com (published company address)",
    sources: ["https://mokoafrika.com/about"],
    caveat: "Lists transfer services, but payouts by API are not confirmed.",
    checkedOn: CHECKED,
  },
  {
    name: "CinetPay",
    country: "CD",
    currencies: ["CDF"],
    services: ["collect", "payout"],
    rails: "Mobile money and cards by payment and transfer API",
    registered: true,
    licence: listed("CINETPAY RDC"),
    contact: "https://cinetpay.com",
    sources: ["https://cinetpay.com/products/api-direct"],
    caveat: "Its product page blocked a full read: confirm DR Congo payouts with them.",
    checkedOn: CHECKED,
  },
  {
    name: "FlexPay (Infoset)",
    country: "CD",
    currencies: ["CDF"],
    services: ["collect"],
    rails: "Merchant payments across DR Congo networks",
    registered: true,
    licence: listed("INFOSET (FLEX PAY)"),
    contact: "https://flexpay.cd",
    sources: ["https://flexpay.cd/accueil/tc"],
    caveat: "Payouts by API not confirmed.",
    checkedOn: CHECKED,
  },
  {
    name: "pawaPay",
    country: "CD",
    currencies: ["CDF", "USD"],
    services: ["collect", "payout"],
    rails: "Vodacom M-Pesa, Airtel and Orange by API",
    registered: true,
    licence: listed("KERRY PAYMENTS SARLU (product PAWAPAY)"),
    fees: "Published Airtel rates: collections 3.2%, payouts 2.16%",
    contact: "https://www.pawapay.io/contact-sales",
    sources: ["https://docs.pawapay.io/v2/docs/providers", "https://www.pawapay.io/fees", "https://www.bcc.cd/intermediaires-financiers/prestataires-services-connexes/kerry-payments-sarlu"],
    checkedOn: CHECKED,
  },
  {
    name: "Monerails",
    country: "CD",
    currencies: ["CDF"],
    services: ["collect", "payout"],
    rails: "Airtel Money, M-Pesa, Orange Money, Afrimoney and Vodacom by API",
    registered: false,
    licence: NOT_LISTED,
    fees: "Published: collections 5%, payouts 4%",
    contact: "contact@monerails.com (published for accounts and partnerships)",
    sources: ["https://monerails.com/coverage/dr-congo", "https://monerails.com/contact"],
    caveat: "Run by a company based in the United States.",
    checkedOn: CHECKED,
  },
  {
    name: "EasyPay Gateway",
    country: "CD",
    currencies: ["CDF", "USD"],
    services: ["collect", "payout"],
    rails: "Vodacom M-Pesa, Orange Money, Airtel Money and Africell by API",
    registered: true,
    licence: listed("SYCAMORE SARL (product EASY PAY GATEWAY)"),
    contact: "Contact form on https://easypay-gateway.com",
    sources: ["https://easypay-gateway.com", "https://www.bcc.cd/intermediaires-financiers/prestataires-services-connexes/sycamore-sarl"],
    checkedOn: CHECKED,
  },
  {
    name: "Niobi",
    country: "CD",
    currencies: ["CDF"],
    services: ["collect", "payout"],
    rails: "Airtel, Orange and Vodacom by API",
    registered: false,
    licence: NOT_LISTED,
    limits: "Per transaction in CDF: Airtel 500 to 6,250,000; Orange 500 to 1,000,000; Vodacom 1,000 to 1,000,000",
    contact: "https://docs.niobi.co/countries/drc",
    sources: ["https://docs.niobi.co/countries/drc", "https://docs.niobi.co/transaction-limits"],
    checkedOn: CHECKED,
  },
  {
    name: "RioPay",
    country: "CD",
    currencies: ["CDF", "USD"],
    services: ["payout"],
    rails: "Vodacom, Orange, Airtel and Africell mobile money by API",
    registered: false,
    licence: NOT_LISTED,
    contact: "https://docs.riopay.online",
    sources: ["https://docs.riopay.online/en/docs/payouts/africa/dr-congo"],
    caveat: "Its docs say this destination is not enabled for all merchants.",
    checkedOn: CHECKED,
  },
  {
    name: "Fonbnk",
    country: "CD",
    currencies: ["CDF"],
    services: ["onramp", "offramp"],
    rails: "Stablecoin to and from Airtel, Orange and Vodacom mobile money by API",
    registered: false,
    licence: NOT_LISTED,
    limits: "Airtel per order: off-ramp 2,248 to 1,000,000 CDF; on-ramp 2,475 to 1,237,193 CDF",
    contact: "https://docs.fonbnk.com/countries/dr-congo",
    sources: ["https://docs.fonbnk.com/countries/dr-congo", "https://docs.fonbnk.com/countries/dr-congo/mobile-money"],
    caveat: "Its docs mark DR Congo as beta; order limits are small.",
    checkedOn: CHECKED,
  },
];

const CURRENCY_COUNTRY: Record<string, string> = { CDF: "CD" };

export interface PartnerSearch {
  country?: string;
  currency?: string;
  service?: string;
}

export interface PartnerResult {
  /** Markets Railor has checked by hand. */
  checkedMarkets: string[];
  /** Null when this market has not been checked. */
  country: string | null;
  partners: PartnerRecord[];
}

export function findPartners({ country, currency, service }: PartnerSearch): PartnerResult {
  const code = currency?.trim().toUpperCase() ?? "";
  const market = country?.trim().toUpperCase() || CURRENCY_COUNTRY[code] || "";
  const checkedMarkets = [...new Set(PARTNERS.map((p) => p.country))];
  const wanted = ["collect", "payout", "onramp", "offramp"].includes(service ?? "") ? (service as PartnerService) : null;
  const partners = PARTNERS.filter(
    (p) => p.country === market && (!code || p.currencies.includes(code)) && (!wanted || p.services.includes(wanted)),
  ).sort((a, b) => Number(b.registered) - Number(a.registered) || a.name.localeCompare(b.name));
  return { checkedMarkets, country: checkedMarkets.includes(market) ? market : null, partners };
}

const PARTNER_ASK =
  /\bpartners?\b|\b(on|off)[\s/-]*(and\s+|\/\s*off[\s-]*)?ramp(s|ping)?\b|\bon\/off[\s-]?ramp|\baggregators?\b|\b(collect(ions?)?|pay[\s-]?outs?|pay[\s-]?ins?|disbursements?)\b[^?.]*\b(api|partners?|providers?)\b|\bwho (can|does|offers|handles|supports)\b[^?.]*\b(pay[\s-]?outs?|collect|ramp|disburse)|\btransact\b[^?.]*\bapi\b/i;
const PRICE_ASK = /\b(bps|price leader|cheapest|fx margins?|changed? fees|fee changes?)\b/i;

// Asking for a way to reach a company, not reporting that customers cannot.
const CONTACT_ASK =
  /\b(get|give|find|share|send|show|need|want|looking for)\b[^?.]*\b(contacts?|e-?mail( address)?)\b|\bcontacts?\s+(for|of|details|info(rmation)?|person|at)\b|\b(their|its)\s+(contacts?|e-?mail)\b|\bhow (can|do|should) (i|we) (reach|contact|get in touch)\b|\bget in touch with\b|\breach out to\b|^\s*[\w .'&()-]{0,40}\bcontacts?\s*\??\s*$/i;

// Taking money from customers: gateways, UPI, cards, mobile money and what they charge.
const GATEWAY_ASK =
  /\b(payment[\s-]?(gateway|processor|aggregator)s?|(upi|mobile money|m-?pesa|momo)\b[^?.]{0,40}\b(provider|gateway|pay[\s-]?ins?|acceptance|collections?|processor)s?|payment (service )?providers?|psps\b|merchant of record|merchant (fees?|discount rate|account)|mdr\b|card processing|settlement (times?|cycles?|period)|accept(ing)? (upi|cards?|mobile money|m-?pesa|(online |card |local )?payments))|\b(pay[\s-]?ins?)\b[^?.]{0,60}\b(provider|gateway)s?|\b(provider|gateway)s?\b[^?.]{0,60}\b(upi|m-?pesa|momo|pay[\s-]?ins?)\b/i;

/** "Who can take payments from our customers, and what do they charge?" */
export function isGatewayQuestion(question: string): boolean {
  return GATEWAY_ASK.test(question);
}

/** "How do we reach them?" */
export function isContactQuestion(question: string): boolean {
  return CONTACT_ASK.test(question) && !PRICE_ASK.test(question);
}

/** "Who can do this for us here, and how do we reach them?" rather than "how do we compare on price?". */
export function isPartnerQuestion(question: string): boolean {
  // "Cheapest gateway" is still about gateways, not about transfer prices.
  return isGatewayQuestion(question) || ((PARTNER_ASK.test(question) || CONTACT_ASK.test(question)) && !PRICE_ASK.test(question));
}
