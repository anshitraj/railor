import type { PriceCheckInput } from "../pricing.js";
import type { PaymentMethod } from "../customer-profiles.js";

export const RELAY_LOCAL = "https://relayfi.com/hc/en-us/articles/34373772497940-Sending-an-international-wire-through-the-Local-Network/";
export const RELAY_SWIFT = "https://relayfi.com/hc/en-us/articles/23261890453652-Sending-an-international-wire-through-the-Swift-Network/";
export const VERTO_WORLD = "https://verto.co/pricing/rest-of-the-world/";
export const VERTO_UK = "https://verto.co/pricing/united-kingdom/";

type BankFee = {
  amount: number;
  currency: string;
  parts: string[];
  plan: { id: string; label: string };
  sourceUrl: string;
  payMethods: PaymentMethod[];
};

const euroArea = new Set("AT BE CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK".split(" "));
const destinations: Record<string, string> = {
  GBP: "GB", CAD: "CA", AUD: "AU", SGD: "SG", HKD: "HK", JPY: "JP", CHF: "CH", NZD: "NZ",
};
const localCurrencies = new Set(["EUR", "GBP", "CAD", "AUD"]);

// Relay lists different incoming and outgoing currencies. An available USD
// wire to a country is not evidence of a wire in that country's currency.
// https://relayfi.com/hc/en-us/articles/27630221657876-Currencies-available-in-Relay/
export function relayBankFee(input: PriceCheckInput): BankFee | null {
  const { context, destinationCurrency: to } = input;
  if (!context || context.profile === "personal" || input.sourceCurrency !== "USD") return null;
  if (context.direction === "send" && context.country !== "US") return null;
  const destination = input.destinationCountry ?? (context.direction === "receive" ? context.country : undefined);
  if (!destination || (context.direction === "receive" && context.country !== destination)) return null;
  if (to === "EUR" ? !euroArea.has(destination) : destinations[to] !== destination) return null;
  const method = context.paymentMethod;
  if (method && method !== "local_bank" && method !== "wire") return null;
  const local = method !== "wire" && localCurrencies.has(to);
  if (!local && method === "local_bank") return null;
  return local ? {
    amount: 5, currency: "USD", parts: ["USD 5 per Local Network payment on Starter (Grow USD 3, Scale USD 1.50). FX costs extra"],
    plan: { id: "relay:starter-local", label: "Relay Starter · Local Network" },
    payMethods: ["local_bank"], sourceUrl: RELAY_LOCAL,
  } : {
    amount: 25, currency: "USD", parts: ["USD 25 per SWIFT wire on Starter (Grow USD 22, Scale USD 20). FX and intermediary charges may apply"],
    plan: { id: "relay:starter-swift", label: "Relay Starter · SWIFT" },
    payMethods: ["wire"], sourceUrl: RELAY_SWIFT,
  };
}

// The public exchange list includes payout-only currencies. Never use
// those as funding balances. API pricing may differ from account plans.
// https://support.verto.co/en/articles/16480868-what-currencies-does-verto-support-for-exchange
const wallet = new Set(("XOF XAF KES NGN ZAR TZS UGX USD CAD MXN HKD AUD CNH JPY NZD SGD THB GBP BGN CZK DKK EUR " +
  "HUF NOK PLN RON SEK CHF AED BHD KWD ILS OMR QAR SAR TRY").split(" "));
const payout = new Set([...wallet, ..."EGP ETB GHS MAD TND BRL INR IDR MYR PKR LKR BDT PHP".split(" ")]);

export function vertoBankFee(input: PriceCheckInput): BankFee | null {
  const { context, sourceCurrency: from, destinationCurrency: to } = input;
  if (!context || context.profile === "personal" || context.direction !== "send" || from === to ||
      !wallet.has(from) || !payout.has(to)) return null;
  const method = context.paymentMethod;
  if (method && method !== "local_bank" && method !== "wire") return null;
  const swift = method === "wire";
  return {
    amount: swift ? 20 : 0, currency: swift ? "USD" : from,
    parts: [swift ? "USD 20 SWIFT payment on standard plans, before FX and correspondent bank charges"
      : "No local payment fee on standard plans where local delivery is supported. FX costs extra. SWIFT is a separate USD 20 payment"],
    plan: swift ? { id: "verto:swift", label: "Verto · SWIFT payment" } : { id: "verto:local", label: "Verto · Local payment" },
    payMethods: [swift ? "wire" : "local_bank"], sourceUrl: context.country === "GB" ? VERTO_UK : VERTO_WORLD,
  };
}

export const RUYA_BUSINESS = "https://ruyabank.ae/en/pages/Business-international-remittance";
export const RUYA_PERSONAL = "https://ruyabank.ae/en/pages/international-remittance";
const ruyaBusiness: Record<string, string> = { CN: "CNY", US: "USD", GB: "GBP", IN: "INR", LK: "LKR", PH: "PHP", ID: "IDR" };
const ruyaPersonal: Record<string, string> = { IN: "INR", GB: "GBP", PK: "PKR", LK: "LKR", EG: "EGP", NP: "NPR", BD: "BDT", PH: "PHP", ID: "IDR" };

/** Outbound app fees include VAT. The bank's separate FX board covers
 * indicative rates and cannot be used to calculate the recipient amount. */
export function ruyaBankFee(input: PriceCheckInput): BankFee | null {
  const { context, sourceCurrency: from, destinationCurrency: to, destinationCountry: country } = input;
  if (context?.country !== "AE" || context.direction !== "send" || from !== "AED" || !country ||
      (context.paymentMethod && context.paymentMethod !== "local_bank")) return null;
  const business = context.profile === "business";
  if (business ? context.purpose !== "services" || ruyaBusiness[country] !== to
    : context.profile !== "personal" || context.purpose !== "personal" ||
      (to === "EUR" ? !euroArea.has(country) : ruyaPersonal[country] !== to)) return null;
  const amount = business ? country === "CN" ? 31.5 : 42 : to === "GBP" || to === "EUR" ? 21 : 10.5;
  if (input.amount <= amount) return null;
  return {
    amount, currency: "AED",
    parts: ["AED " + amount.toFixed(2) + " per outward transfer from a ruya " + (business ? "Business" : "personal") + " account, including VAT"],
    sourceUrl: business ? RUYA_BUSINESS : RUYA_PERSONAL, payMethods: ["local_bank"],
    plan: { id: business ? "ruya:business" : "ruya:personal", label: business ? "ruya Business · International remittance" : "ruya · International remittance" },
  };
}

export const D360_OUTWARD = "https://d360.com/en/personal/international-transfers";
export const RAKUTEN_WIRE = "https://www.rakuten-bank.co.jp/business/gpa/remittance/charge/";
const d360Destinations: Record<string, string> = {
  MA: "MAD", IN: "INR", PK: "PKR", EG: "EGP", PH: "PHP", US: "USD", JO: "JOD", GB: "GBP",
};

// The app lists a transfer fee waiver by destination. Cashback is a
// separate promotion. Do not assume a fee below the published threshold.
export function d360BankFee(input: PriceCheckInput): BankFee | null {
  const { context, sourceCurrency, destinationCountry: country, destinationCurrency, amount } = input;
  if (sourceCurrency !== "SAR" || context?.country !== "SA" || context.direction !== "send" ||
      context.profile !== "personal" || context.purpose !== "personal" || !Number.isFinite(amount) ||
      amount < 200 || !country || d360Destinations[country] !== destinationCurrency ||
      (context.paymentMethod && context.paymentMethod !== "local_bank")) return null;
  return {
    amount: 0, currency: "SAR", sourceUrl: D360_OUTWARD, payMethods: ["local_bank"],
    plan: { id: "d360:app", label: "D360 Bank · Personal app transfer" },
    parts: ["No transfer fee from SAR 200 in the D360 app for this destination. Check the exchange rate and any bank deductions"],
  };
}

// Corporate outward wires from a yen account, paying the destination's
// currency. Cross-check both lists. A JPY-denominated wire has other fees.
// https://www.rakuten-bank.co.jp/business/gpa/remittance/location/country.html
// https://www.rakuten-bank.co.jp/business/gpa/remittance/location/currency.html
// https://www.rakuten-bank.co.jp/business/gpa/remittance/details.html
const rakutenDestinations: Record<string, string> = { US: "USD", GB: "GBP", AE: "AED" };
export function rakutenBankFee(input: PriceCheckInput): BankFee | null {
  const { context, sourceCurrency, destinationCountry: country, destinationCurrency, amount } = input;
  if (sourceCurrency !== "JPY" || context?.country !== "JP" || context.direction !== "send" ||
      context.profile !== "business" || context.purpose !== "services" ||
      !Number.isSafeInteger(amount) || amount <= 1_000 || amount >= 30_000_000 ||
      !country || rakutenDestinations[country] !== destinationCurrency ||
      (context.paymentMethod && context.paymentMethod !== "wire")) return null;
  return {
    amount: 1_000, currency: "JPY", sourceUrl: RAKUTEN_WIRE, payMethods: ["wire"],
    plan: { id: "rakuten-bank:business-wire", label: "Rakuten Bank · Business wire" },
    parts: ["JPY 1,000 per corporate transfer. Add JPY 1,000 if the sender covers intermediary charges. FX costs and bank deductions can still apply"],
  };
}
