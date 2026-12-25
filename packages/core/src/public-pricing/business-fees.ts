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

/** Outbound app fees include VAT. The separate FX board can inform a
 * dated estimate only. Never use it as a confirmed provider payout. */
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

export const MARI_BUSINESS = "https://www.maribank.sg/fees-rates/mari-business-account";
// Standard SGD tariff for a Mari Business Account. Never assume an active
// waiver. Prefer a domestic bank route unless a wire is explicitly requested.
const mariRoutes = new Map<string, [string, number, string?]>([
  ["CNY", ["CN", 0]], ["MYR", ["MY", 0]], ["USD", ["US", 0, "ACH"]],
  ["HKD", ["HK", 25]], ["KRW", ["KR", 10]], ["JPY", ["JP", 25]],
  ["THB", ["TH", 0]], ["PHP", ["PH", 0]], ["IDR", ["ID", 0, "BI-FAST"]],
  ["TWD", ["TW", 10]], ["INR", ["IN", 25, "ACH"]], ["GBP", ["GB", 0, "FPS"]],
  ["AUD", ["AU", 12, "ACH"]], ["CAD", ["CA", 4, "ACH"]], ["NZD", ["NZ", 12, "ACH"]],
  ["NOK", ["NO", 4, "ACH"]], ["SEK", ["SE", 4]], ["CHF", ["CH", 0]],
  ["AED", ["AE", 10]], ["EUR", ["DE", 0]],
]);
export function mariBankFee(input: PriceCheckInput): BankFee | null {
  const { context, amount, destinationCurrency } = input;
  const route = mariRoutes.get(destinationCurrency);
  if (!route || input.sourceCurrency !== "SGD" || context?.country !== "SG" || context.direction !== "send" ||
      context.profile !== "business" || context.purpose !== "services" || input.destinationCountry !== route[0] ||
      Math.round(amount * 100) / 100 !== amount || !Number.isFinite(amount)) return null;
  const local = context.paymentMethod !== "wire" && route[2];
  const method = local ? "local_bank" : "wire";
  const agent = local ? 0 : route[1];
  if ((context.paymentMethod && context.paymentMethod !== method) || amount <= 3 + agent) return null;
  return {
    amount: 3 + agent, currency: "SGD", sourceUrl: MARI_BUSINESS, payMethods: [method],
    plan: { id: "maribank:sg-" + route[0].toLowerCase() + "-" + method, label: "Mari Business · " + (local || "Wire") + " standard" },
    parts: ["Standard SGD 3 service fee", "SGD " + agent + " agent bank fee", "Check for a promotional waiver in the app"],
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

// Existing company balances and transfers only. No conversion based on a
// benchmark, plan subscription, wallet deposit or unverified payout rail.
// https://www.easner.com/blog/pay-overseas-suppliers-from-the-us
// https://www.easner.com/business/pay-overseas-suppliers
export const EASNER_FEES = "https://www.easner.com/pricing";
const easnerMarkets: Record<string, string> = {
  MX: "MXN", BR: "BRL", CO: "COP", AR: "ARS", PE: "PEN",
  NG: "NGN", KE: "KES", GH: "GHS", ZA: "ZAR", GB: "GBP",
  IN: "INR", PH: "PHP", ID: "IDR", TH: "THB", LK: "LKR",
};
export function easnerFee(input: PriceCheckInput): BankFee | null {
  const { context, amount, destinationCurrency: to, destinationCountry: country } = input;
  if (input.sourceCurrency !== "USD" || context?.country !== "US" || context.profile !== "business" ||
      context.direction !== "send" || context.purpose !== "services" ||
      (context.paymentMethod && context.paymentMethod !== "transfer_service") ||
      !country || (to === "EUR" ? !euroArea.has(country) : easnerMarkets[country] !== to)) return null;
  const cents = Math.round(amount * 100);
  if (!Number.isSafeInteger(cents) || Math.abs(cents / 100 - amount) > 1e-9 || cents < 100) return null;
  return {
    amount: Math.round(cents / 100) / 100, currency: "USD", payMethods: ["transfer_service"], sourceUrl: EASNER_FEES,
    parts: ["Ease plan, 1% of the instructed supplier payment from an existing USD balance, before tax. Deposit charges are separate"],
    plan: { id: "easner:ease-supplier", label: "Easner Ease · USD balance" },
  };
}

export const VENN_PRICING = "https://www.venn.ca/pricing";
// https://help.venn.ca/en/articles/10529777-are-there-fees-or-charges-for-sending-funds
// https://help.venn.ca/en/articles/9236382-what-currencies-do-you-support
const vennMarkets: Record<string, string> = {
  AU: "AUD", BH: "BHD", CA: "CAD", CN: "CNY", CZ: "CZK", DK: "DKK", HK: "HKD", HU: "HUF", IN: "INR",
  ID: "IDR", IL: "ILS", JP: "JPY", KE: "KES", KW: "KWD", MY: "MYR", NZ: "NZD", NO: "NOK", OM: "OMR",
  PH: "PHP", PL: "PLN", QA: "QAR", RO: "RON", SA: "SAR", SG: "SGD", ZA: "ZAR", CH: "CHF", TH: "THB",
  UG: "UGX", GB: "GBP", AE: "AED", US: "USD",
};
export function vennFee(input: PriceCheckInput): BankFee | null {
  const { context, sourceCurrency: from, destinationCurrency: to, destinationCountry: country } = input;
  if (!["CAD", "USD", "EUR", "GBP"].includes(from) || from === to || context?.country !== "CA" ||
      context.direction !== "send" || context.profile === "personal" || context.purpose !== "services" ||
      !country || (to === "EUR" ? !euroArea.has(country) : vennMarkets[country] !== to)) return null;
  const method = context.paymentMethod;
  if (method && method !== "local_bank" && method !== "wire") return null;
  const rail = ({ CAD: "EFT", USD: "ACH", GBP: "Faster Payments", EUR: "SEPA" } as Record<string, string>)[to];
  if (rail || method === "wire") {
    const wire = method === "wire";
    const amount = wire ? 10 : 2;
    if (from === "CAD" && input.amount <= amount) return null;
    return {
      amount, currency: "CAD", sourceUrl: VENN_PRICING, payMethods: [wire ? "wire" : "local_bank"],
      parts: ["Essentials, CAD " + amount + " per " + (wire ? "wire where available" : rail + " payment") +
        ". The 0.45% FX charge is separate. Other currency accounts pay the CAD equivalent"],
      plan: { id: wire ? "venn:essentials-wire" : "venn:essentials-local", label: "Venn Essentials · " + (wire ? "Wire" : rail) },
    };
  }
  // Local INR uses IFSC. It is absent from the CAD 2 rail list. Keep
  // the published FX component separate for this and other currencies.
  const cost = Math.round(input.amount * 0.45) / 100;
  if (!Number.isFinite(cost) || !(cost > 0)) return null;
  return {
    amount: cost, currency: from, sourceUrl: VENN_PRICING, payMethods: ["local_bank"],
    parts: ["Essentials FX charge only, 0.45% of the conversion. Check the payment fee separately"],
    plan: { id: "venn:essentials-fx", label: "Venn Essentials · FX only" },
  };
}

export const STC_WU = "https://www.stcbank.com.sa/en/web/guest/international-transfer";
export const ENJAZ_PK = "https://www.bankalbilad.com.sa/en/personal/enjaz/Pages/api-pakistan.aspx";
// Only named destinations in the STC Bank Western Union tariff. A residual
// "rest of world" fee doesn't establish that the payout country is served.
const stcMarkets: Record<string, [string, number]> = {
  AF: ["AFN", 15], BH: ["BHD", 20], BD: ["BDT", 15], CN: ["CNY", 20], EG: ["EGP", 15],
  ET: ["ETB", 20], IN: ["INR", 15], ID: ["IDR", 15], IQ: ["IQD", 20], JO: ["JOD", 20],
  KE: ["KES", 20], KW: ["KWD", 20], LB: ["LBP", 20], MA: ["MAD", 20], NP: ["NPR", 15],
  OM: ["OMR", 20], PK: ["PKR", 15], PH: ["PHP", 15], LK: ["LKR", 15], SD: ["SDG", 15],
  TR: ["TRY", 20], VN: ["VND", 15], YE: ["YER", 15],
};
function saudiApp(input: PriceCheckInput) {
  const { context, sourceCurrency, amount, destinationCountry } = input;
  if (sourceCurrency !== "SAR" || context?.profile !== "personal" || context.purpose !== "personal" ||
      !Number.isFinite(amount) || amount <= 0 ||
      (context.paymentMethod && !["transfer_service", "local_bank"].includes(context.paymentMethod))) return null;
  if (context.direction === "receive") return !destinationCountry || destinationCountry === context.country ? context.country : null;
  return context.country === "SA" && context.direction === "send" ? destinationCountry : null;
}

export function stcBankFee(input: PriceCheckInput): BankFee | null {
  const country = saudiApp(input);
  const market = country && stcMarkets[country];
  if (!market || input.destinationCurrency !== market[0]) return null;
  const free = country === "PK" && input.amount >= 375;
  const amount = free ? 0 : market[1] * 115 / 100;
  if (amount >= input.amount) return null;
  return {
    amount, currency: "SAR", sourceUrl: STC_WU, payMethods: ["local_bank", "transfer_service"],
    plan: { id: "stc-bank:western-union", label: "STC Bank · Western Union" },
    parts: [free ? "No Western Union transfer fee to Pakistan from SAR 375"
      : "SAR " + market[1] + " Western Union transfer fee plus 15% VAT" + (country === "PK" ? " below SAR 375" : "")],
  };
}

// Enjaz Easy fees vary by country and collection method. The Albilad app
// separately names a fee waiver for its instant service to Pakistan.
export function enjazBankFee(input: PriceCheckInput): BankFee | null {
  if (saudiApp(input) !== "PK" || input.destinationCurrency !== "PKR") return null;
  return {
    amount: 0, currency: "SAR", sourceUrl: ENJAZ_PK, payMethods: ["local_bank", "transfer_service"],
    plan: { id: "enjaz:albilad-instant-pk", label: "Enjaz Instant · Albilad app" },
    parts: ["No transfer fee for Enjaz Instant to a bank account in Pakistan through the Albilad app. Branch and kiosk terms differ"],
  };
}

// Business and personal online wire prices, reviewed on 25 December 2026.
// The sender chooses who pays other banks. Keep differently denominated
// charges separate unless the schedule names the debit in the same currency.
export const MAYBANK_BIZ = "https://www.maybank2u.com.my/maybank2u/malaysia/en/business/services/foreign-telegraphic-transfer.page";
export const MAYBANK_PERSONAL = "https://www.maybank2u.com.my/maybank2u/malaysia/en/personal/services/funds_transfer/overseas/foreign_telegrapic_transfer.page";
const maybankCountries: Record<string, string> = {
  ...destinations, USD: "US", AED: "AE", BDT: "BD", BND: "BN", CNY: "CN", IDR: "ID", INR: "IN",
  KRW: "KR", LKR: "LK", PHP: "PH", PKR: "PK", QAR: "QA", SAR: "SA", THB: "TH", VND: "VN", ZAR: "ZA",
  NOK: "NO", DKK: "DK", SEK: "SE",
};

export function maybankWireFee(input: PriceCheckInput): BankFee | null {
  const { amount, context, sourceCurrency, destinationCurrency: to, destinationCountry: country } = input;
  if (sourceCurrency !== "MYR" || context?.direction !== "send" || context.country !== "MY" ||
      (context.paymentMethod && context.paymentMethod !== "wire") ||
      !country || (to === "EUR" ? !euroArea.has(country) : maybankCountries[to] !== country)) return null;
  const personal = context.profile === "personal";
  if (personal ? context.purpose !== "personal" : context.profile !== "business" || context.purpose !== "services") return null;
  // MYR 1 minimum principal plus the MYR 10 service fee and 8% SST.
  if (!(amount >= 11.8 && amount <= (personal ? 49_999 : 150_000))) return null;
  const channel = personal ? "Maybank2u" : "Maybank2u Biz";
  const extra = to === "AED"
    ? "The sender-paid option adds AED 35 plus 8% SST. A bank may still deduct charges"
    : "Agent charges and their 8% SST are separate. Check the amount to be credited";
  return {
    amount: 10.8, currency: "MYR", sourceUrl: personal ? MAYBANK_PERSONAL : MAYBANK_BIZ, payMethods: ["wire"],
    parts: [channel + " online service fee only, MYR 10 plus 8% SST. " + extra],
    plan: { id: "maybank:ftt-" + (personal ? "personal" : "business"), label: channel + " · Online wire" },
  };
}

// Pages 2 and 4 of Wio Business Schedule of Fees, November 2026.
// https://desk.wio.io/support/solutions/articles/501000414615-wio-business-international-transfers-payments
export const WIO_TARIFF = "https://wio.io/file/business-fees.pdf";
const wioCurrencies: Record<string, string> = {
  USD: "US", GBP: "GB", CAD: "CA", AUD: "AU", CHF: "CH", SGD: "SG", ZAR: "ZA", SAR: "SA", INR: "IN", CNY: "CN",
};

export function wioWireFee(input: PriceCheckInput): BankFee | null {
  const { context, sourceCurrency, destinationCurrency: to, destinationCountry: country } = input;
  if (sourceCurrency !== "AED" || context?.direction !== "send" || context.country !== "AE" ||
      context.profile === "personal" || context.purpose !== "services" || !country ||
      (context.paymentMethod && context.paymentMethod !== "wire") ||
      (to === "EUR" ? !euroArea.has(country) : wioCurrencies[to] !== country)) return null;
  // Use the Essential plan and the sender-paid SWIFT option. The Wise
  // partner route has a different, dynamic processing fee.
  const correspondent = to === "INR" ? 4 : to === "SAR" ? 27 : 63;
  const amount = 52.5 + correspondent;
  if (!(input.amount > amount && Number.isFinite(input.amount))) return null;
  return {
    amount, currency: "AED", sourceUrl: WIO_TARIFF, payMethods: ["wire"],
    parts: ["Essential plan, SWIFT with sender paying all fees. AED 52.50 plus AED " + correspondent +
      " correspondent fee, including VAT. Excludes the AED 99 monthly subscription and FX"],
    plan: { id: "wio:essential-swift-our", label: "Wio Essential · SWIFT · Sender pays" },
  };
}

export const HUBPAY_TIERS = "https://hubpay.io/pricing";
const hubpayMarkets: Record<string, string> = { IN: "INR", PK: "PKR", PH: "PHP", GB: "GBP", US: "USD" };

// The Scale account supports international supplier payments. Its shared
// rate and its sender-pays rate are different. Personal remittances and the
// Starter subscription must not inherit this business payment fee.
export function hubpayBusinessFee(input: PriceCheckInput): BankFee | null {
  const { context, destinationCountry: country, destinationCurrency: to } = input;
  if (input.sourceCurrency !== "AED" || context?.country !== "AE" || context.profile !== "business" ||
      context.direction !== "send" || context.purpose !== "services" ||
      (context.paymentMethod && context.paymentMethod !== "transfer_service") ||
      !country || (to === "EUR" ? !euroArea.has(country) : hubpayMarkets[country] !== to) ||
      !(input.amount > 68.25 && Number.isFinite(input.amount))) return null;
  return {
    amount: 68.25, currency: "AED", payMethods: ["transfer_service"], sourceUrl: HUBPAY_TIERS,
    parts: ["Scale, sender pays all. AED 65 plus 5% VAT. Shared fees cost AED 52.50 before VAT. FX and the AED 299 monthly plan before VAT are separate"],
    plan: { id: "hubpay:scale-sender", label: "Hubpay Scale · Sender pays" },
  };
}

export const IBANI_RATES = "https://www.ibani.com/en/rates";

// The Swiss account receives CHF before the exchange. This is the cost
// embedded in the FX rate, never an additional transfer charge. The USD
// page quotes a dispatch time only. USD bank deductions remain unknown.
// https://www.ibani.com/en/businesses/international-payments
// https://www.ibani.com/en/currency-converter/chf-to-usd-rate
// https://www.ibani.com/en/terms-conditions
const swissMarginBps = [
  [10_000, 40], [50_000, 35], [100_000, 30], [250_000, 20], [1_000_000, 15],
] as const;
export function ibaniMargin(input: PriceCheckInput) {
  const { amount, sourceCurrency, destinationCurrency: to, destinationCountry, context } = input;
  if (sourceCurrency !== "CHF" || !destinationCountry || context?.country !== "CH" || context.direction !== "send" ||
      (to === "EUR" ? !euroArea.has(destinationCountry) : to === "GBP" ? destinationCountry !== "GB" :
        to !== "USD" || destinationCountry !== "US") ||
      (context.paymentMethod && context.paymentMethod !== "transfer_service" && context.paymentMethod !== "local_bank") ||
      (context.profile === "personal" ? context.purpose !== "personal"
        : context.profile !== "business" || context.purpose !== "services")) return null;

  // The price page includes each boundary in both adjacent ranges.
  // Skip an ambiguous threshold or a private tariff at CHF 1 million.
  const cents = Math.round(amount * 100);
  if (!Number.isSafeInteger(cents) || cents <= 0 || Math.abs(amount * 100 - cents) > 1e-7) return null;
  const tier = swissMarginBps.find(([upper]) => cents <= upper * 100);
  if (!tier || cents === tier[0] * 100) return null;
  const cost = Math.round(cents * tier[1] / 10_000) / 100;
  if (cost === 0) return null;
  const rate = (tier[1] / 100).toFixed(2) + "%";
  const payMethods: PaymentMethod[] = ["local_bank", "transfer_service"];
  return {
    amount: cost, currency: "CHF", sourceUrl: IBANI_RATES, payMethods,
    parts: [rate + " included in the exchange rate on CHF received by ibani. No separate transfer fee"],
    feeItems: [{ label: "FX margin (" + rate + ")", amount: cost, includedInRate: true }],
    plan: { id: "ibani:ch-" + to.toLowerCase(), label: "ibani · " + rate + " FX margin" },
  };
}

// https://help.veem.com/hc/en-us/articles/4416497128083-Available-Funding-Methods
// https://help.veem.com/veem-supported-countries
// https://help.veem.com/hc/en-us/articles/4417628700179-country-iso-code-and-bank-requirements-
// https://help.veem.com/hc/en-us/articles/4853645907987-temporarily-disabled-currencies
// https://help.veem.com/hc/en-us/articles/360060221253-are-there-limits-to-the-amount-of-money-i-can-send-with-veem-
// A supported country alone doesn't establish a local currency bank payout.
// Keep USD abroad, wallets, the ACH domestic tariff and the card fee out.
export const VEEM_WIRE = "https://help.veem.com/hc/en-us/articles/360033371254-veem-fees-and-timelines";
const veemLocal: Record<string, string> = {
  AE: "AED", AU: "AUD", BD: "BDT", BR: "BRL", CA: "CAD", CO: "COP", DE: "EUR", GB: "GBP",
  ID: "IDR", IN: "INR", JP: "JPY", KE: "KES", LK: "LKR", MX: "MXN", NP: "NPR", PH: "PHP",
  PK: "PKR", SG: "SGD", VN: "VND", ZA: "ZAR",
};

export function veemWireFee(input: PriceCheckInput): (BankFee & { delivery: string }) | null {
  const { sourceCurrency, destinationCountry: country, destinationCurrency, context, amount } = input;
  if (sourceCurrency !== "USD" || !country || veemLocal[country] !== destinationCurrency ||
      context?.country !== "US" || context.direction !== "send" || context.profile !== "business" ||
      context.purpose !== "services" || (context.paymentMethod && context.paymentMethod !== "wire") ||
      amount < (country === "PH" ? 10 : 50)) return null;
  const cents = Math.round(amount * 100);
  if (!Number.isSafeInteger(cents) || Math.abs(amount * 100 - cents) > 1e-7) return null;
  return {
    amount: 0, currency: "USD", sourceUrl: VEEM_WIRE, payMethods: ["wire"],
    parts: ["No Veem transfer fee from a US bank account to a bank account in " + destinationCurrency +
      ". Veem applies its own FX rate. Receiving bank fees may apply"],
    plan: { id: "veem:us-local-currency-wire", label: "Veem · International wire in local currency" },
    delivery: "1–6 business days",
  };
}

export const INDUSIND_TRADE = "https://www.indusind.bank.in/content/dam/indusind-corporate/schedule-of-charges/trade-and-forex/Standard-Trade-Remittance-Pricing-SOC.pdf";

// Standard schedule, sections 5.3 and 5.4. The bank's service-import
// instructions (section 9, p. 19) distinguish non-trade A2 remittances
// from goods, collections and advances. Special account plans may differ.
// https://www.indusind.bank.in/content/dam/indusind-corporate/Other/SOP-for-Handling-International-Trade-Transactions-under-FEMA-23R.pdf
// https://www.indusind.bank.in/content/dam/indusind-corporate/corporate-banking-form-center/trade-forms/remittance-related/Form-A2-For-Outward-Remittance.pdf
const indiaWireDestinations: Record<string, string> = { US: "USD", GB: "GBP" };

export function indusIndServiceWire(input: PriceCheckInput) {
  const { amount, context, sourceCurrency, destinationCurrency, destinationCountry } = input;
  if (sourceCurrency !== "INR" || !destinationCountry || indiaWireDestinations[destinationCountry] !== destinationCurrency ||
      context?.country !== "IN" || context.direction !== "send" || context.profile !== "business" ||
      context.purpose !== "services" || (context.paymentMethod && context.paymentMethod !== "wire")) return null;
  const remittance = 1000, swift = 500;
  const paise = Math.round(amount * 100);
  if (!Number.isSafeInteger(paise) || Math.abs(amount * 100 - paise) > 1e-7 || amount <= remittance + swift) return null;
  const payMethods: PaymentMethod[] = ["wire"];
  return {
    amount: remittance + swift, currency: "INR", sourceUrl: INDUSIND_TRADE, payMethods,
    parts: ["Standard non-trade service payment on Form A2. INR 1,000 remittance + INR 500 SWIFT, before taxes, FX and bank deductions"],
    feeItems: [{ label: "Outward remittance", amount: remittance }, { label: "SWIFT", amount: swift }],
    plan: { id: "indusind-bank:business-a2-wire", label: "IndusInd Bank · Business service wire" },
  };
}

export const MERCURY_WIRE = "https://support.mercury.com/hc/en-us/articles/28772836414228-Sending-non-USD-international-wires";
// Mercury distinguishes local-currency wires from USD wires to the same country.
// https://support.mercury.com/hc/en-us/articles/40403389534868-Sending-international-payments-in-non-USD
// https://support.mercury.com/hc/en-us/articles/28773219548180-Sending-international-payments
// https://mercury.com/pricing
const mercuryLocal: Record<string, string> = {
  AE: "AED", AR: "ARS", AU: "AUD", BM: "BMD", BR: "BRL", BW: "BWP", CA: "CAD", CH: "CHF",
  CL: "CLP", CN: "CNY", CZ: "CZK", DK: "DKK", GB: "GBP", HK: "HKD", HU: "HUF", ID: "IDR",
  IL: "ILS", IN: "INR", IS: "ISK", JP: "JPY", KR: "KRW", KY: "KYD", MA: "MAD", MU: "MUR",
  MX: "MXN", MY: "MYR", NO: "NOK", NZ: "NZD", PH: "PHP", PL: "PLN", RO: "RON", SA: "SAR",
  SE: "SEK", SG: "SGD", TH: "THB", TR: "TRY", TW: "TWD", TZ: "TZS", ZA: "ZAR",
};

export function mercuryWireFee(input: PriceCheckInput) {
  const { sourceCurrency, destinationCurrency, destinationCountry, context, amount } = input;
  if (!destinationCountry || sourceCurrency !== "USD" || context?.country !== "US" ||
      context.profile !== "business" || context.direction !== "send" || context.purpose !== "services" ||
      (context.paymentMethod && context.paymentMethod !== "wire") ||
      (destinationCurrency === "EUR" ? !euroArea.has(destinationCountry) && destinationCountry !== "BG"
        : mercuryLocal[destinationCountry] !== destinationCurrency)) return null;
  const cents = Math.round(amount * 100);
  if (!Number.isSafeInteger(cents) || Math.abs(amount * 100 - cents) > 1e-7 || cents <= 0) return null;
  // A conversion that rounds to zero cents must not look like a fee waiver.
  const cost = Math.round(cents / 100) / 100;
  if (!cost) return null;
  const payMethods: PaymentMethod[] = ["wire"];
  return {
    amount: cost, currency: "USD", sourceUrl: MERCURY_WIRE, payMethods,
    parts: ["1% currency conversion on the USD amount. No separate Mercury wire fee. Intermediary banks may deduct charges"],
    plan: { id: "mercury:business-fx-wire", label: "Mercury · US business international wire" },
    delivery: "Up to 5 business days",
  };
}

export const TELEXOO_MARGIN = "https://www.telexoo.com/marges-et-tarifications";
// Telexoo applies its margin to the interbank rate, with bank charges shared.
// https://www.telexoo.com/convertisseur-franc-suisse-dollar
// https://www.telexoo.com/conditions-du-service
const telexooMarginBps = [
  [1_000, 100], [50_000, 42], [100_000, 39], [250_000, 35], [500_000, 25],
] as const;

export function telexooMargin(input: PriceCheckInput) {
  const { amount, sourceCurrency, destinationCurrency, destinationCountry, context } = input;
  if (sourceCurrency !== "CHF" || destinationCurrency !== "USD" || destinationCountry !== "US" ||
      context?.country !== "CH" || context.direction !== "send" ||
      (context.paymentMethod && context.paymentMethod !== "transfer_service" && context.paymentMethod !== "local_bank") ||
      (context.profile === "personal" ? context.purpose !== "personal"
        : context.profile !== "business" || context.purpose !== "services")) return null;
  const cents = Math.round(amount * 100);
  if (!Number.isSafeInteger(cents) || cents <= 0 || Math.abs(amount * 100 - cents) > 1e-7) return null;
  const tier = telexooMarginBps.find(([upper]) => cents < upper * 100);
  if (!tier) return null;
  const cost = Math.round(cents * tier[1] / 10_000) / 100;
  if (!cost) return null;
  const rate = (tier[1] / 100).toFixed(2) + "%";
  const payMethods: PaymentMethod[] = ["local_bank", "transfer_service"];
  return {
    amount: cost, currency: "CHF", sourceUrl: TELEXOO_MARGIN, payMethods,
    parts: [rate + " margin included in the exchange rate. No separate Telexoo transfer fee with shared charges. Banks may deduct more"],
    feeItems: [{ label: "FX margin (" + rate + ")", amount: cost, includedInRate: true }],
    plan: { id: "telexoo:ch-us-shared", label: "Telexoo · " + rate + " FX margin" },
  };
}
