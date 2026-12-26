import { japanSupplierEvidence } from "./japan-supplier.js";
import { tapBusinessEvidence } from "./europe-business.js";
import { euSupplierEvidence } from "./eu-supplier.js";
import { usSupplierEvidence } from "./us-supplier-price.js";
import { wallexBusinessEvidence } from "./asia-business-price.js";
import { skydoInvoiceEvidence } from "./skydo-invoice.js";
import { eversendInvoiceEvidence } from "./eversend-invoice.js";
import { poplinInvoiceEvidence } from "./poplin-south.js";
import { altitudeBusinessEvidence } from "./altitude-latam.js";
import { airwallexBankEvidence } from "./airwallex-east.js";
import { techFxInvoiceEvidence } from "./techfx-invoice.js";
import { xflowBusinessEvidence } from "./xflow-business.js";
import type { PriceCheckInput, PriceRow } from "../pricing.js";
import { unconfirmedAssessment, type ProviderProfileAssessment } from "../customer-profiles.js";

/** Date the pages below were last read. */
const REVIEWED_ON = "2026-12-25";

const ALAAN_BUSINESS = "https://www.alaan.com/superpay";
const alaanDestinations = new Map([
  ["INR", "IN"], ["PHP", "PH"], ["PKR", "PK"], ["EGP", "EG"],
  ["BDT", "BD"], ["GBP", "GB"], ["USD", "US"], ["EUR", "DE"],
]);

// Only the outbound UAE pages identify the company's own price including
// its margin. Reverse rates and third-currency crosses are indicative.
export function alaanBusinessRoute(input: PriceCheckInput) {
  const { sourceCurrency, destinationCurrency: to, destinationCountry, context, amount } = input;
  if (sourceCurrency !== "AED" || !destinationCountry || alaanDestinations.get(to) !== destinationCountry ||
      context?.country !== "AE" || context.direction !== "send" || context.profile !== "business" ||
      context.purpose !== "services" || (context.paymentMethod && context.paymentMethod !== "transfer_service") ||
      !Number.isSafeInteger(amount) || amount < 1 || amount > 10_000) return null;
  return { to, id: "alaan:ae-" + destinationCountry.toLowerCase() + "-superpay",
    url: "https://www.alaan.com/fx-calculator/aed-to-" + to.toLowerCase() };
}

// The Corporate endpoint doesn't accept a sender country. Only match local
// business bank payments where the calculator agrees with the regional fee
// terms. In particular, small US and UK quotes can include a conflicting fee.
const ofxMarkets = {
  US: { currency: "USD", locale: "us" }, GB: { currency: "GBP", locale: "gb" },
  DE: { currency: "EUR", locale: "ie" }, CA: { currency: "CAD", locale: "ca" },
};

// Only countries with a reviewed local bank payout in the US business terms.
// https://www.ofx.com/en-us/legal/available-currencies/
const ofxUsBankPayouts = new Map<string, readonly [string, string, string]>([
  ["IDR", ["ID", "Indonesia", "indonesia"]],
  ["PHP", ["PH", "Philippines", "the-philippines"]],
  ["CAD", ["CA", "Canada", "canada"]],
  ["HKD", ["HK", "Hong Kong", "hong-kong"]],
]);

export function ofxBusinessRoute(input: PriceCheckInput) {
  const { context, amount, sourceCurrency, destinationCountry, destinationCurrency } = input;
  const payout = destinationCurrency === "INR" ? ["IN", "India", "india"] as const
    : context?.country === "US" ? ofxUsBankPayouts.get(destinationCurrency) : undefined;
  if (context?.direction !== "send" || context.profile !== "business" || context.purpose !== "services" ||
      !Object.hasOwn(ofxMarkets, context.country) || !payout || destinationCountry !== payout[0] ||
      !Number.isFinite(amount) || amount < 250 || amount > 10_000 ||
      Math.round(amount * 100) / 100 !== amount ||
      (context.paymentMethod && !["local_bank", "transfer_service"].includes(context.paymentMethod))) return null;
  const market = ofxMarkets[context.country as keyof typeof ofxMarkets];
  if (market.currency !== sourceCurrency) return null;
  const site = "https://www.ofx.com/en-" + market.locale + "/";
  return {
    id: "ofx:" + context.country.toLowerCase() + "-" + destinationCountry.toLowerCase() + "-business-bank",
    page: site + "send-money/" + payout[2] + "/",
    destination: payout[1],
    business: site + "faqs/how-do-i-make-a-business-transfer-with-ofx/",
    fees: site + "faqs/are-there-any-transfer-fees/",
    funding: site + "faqs/" + (context.country === "US"
      ? "how-should-i-transfer-usd-to-ofx-from-a-us-bank-account/" : "how-do-i-transfer-my-funds-to-ofx/"),
    fee: context.country === "CA" && amount < 10_000 ? 15 : 0,
  };
}

export const GLOBALWEBPAY_FAQ = "https://www.globalwebpay.com/faq";
export const GLOBALWEBPAY_BUSINESS = "https://www.globalwebpay.com/international-business-payments";
// UK companies and individuals use the same public local-currency bank
// calculator. Never substitute a cross-currency SWIFT payment. Local BDT
// and PKR only pay individuals. Indian B2B transfers can require SWIFT.
// https://www.globalwebpay.com/business-payments-to-bangladesh
// https://www.globalwebpay.com/business-payments-to-pakistan
// https://www.globalwebpay.com/business-payments-to-india
const globalWebPayMarkets = new Map([
  ["EUR", ["DE", "germany"]], ["USD", ["US", "usa"]], ["AUD", ["AU", "australia"]],
  ["CAD", ["CA", "canada"]], ["NZD", ["NZ", "new-zealand"]], ["SGD", ["SG", "singapore"]],
  ["ZAR", ["ZA", "south-africa"]], ["KES", ["KE", "kenya"]], ["PHP", ["PH", "philippines"]],
]);

export function globalWebPayPage(to: string) {
  const market = globalWebPayMarkets.get(to);
  return market ? "https://www.globalwebpay.com/" + market[1] : null;
}

export function globalWebPayRoute(input: PriceCheckInput) {
  const { context, sourceCurrency, amount, destinationCurrency: to, destinationCountry: country } = input;
  const url = globalWebPayPage(to);
  if (!url || !country || globalWebPayMarkets.get(to)?.[0] !== country ||
      sourceCurrency !== "GBP" || context?.country !== "GB" || context.direction !== "send" ||
      (context.profile === "business" ? context.purpose !== "services"
        : context.profile !== "personal" || context.purpose !== "personal") ||
      (context.paymentMethod && !["local_bank", "transfer_service"].includes(context.paymentMethod)) ||
      !(amount >= 100 && amount <= 10_000) || Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-8) return null;
  const profile: "personal" | "business" = context.profile === "business" ? "business" : "personal";
  return { country, to, url, profile,
    id: "globalwebpay:gb-" + country.toLowerCase() + "-" + context.profile + "-bank" };
}

const WISE_HELP = "https://wise.com/help/articles/";
const WISE_CURRENCIES = `${WISE_HELP}2571907/what-currencies-can-i-send-to-and-from`;

export const TRANSFERGO_BUSINESS = "https://www.transfergo.com/business";
export const REMITBEE_BUSINESS = "https://www.remitbee.com/business-money-transfers";
export const atlanticBusiness = (origin: string) => `https://atlantic.money/${origin === "GB" ? "gb" : "eu"}/en/business`;

/**
 * Currencies a business can pay to Wise from its own bank, by home country.
 * AED, MYR and INR are left out on purpose: Wise's guides say businesses can't
 * send from them.
 */
const WISE_SENDERS: Record<string, string> = {
  USD: "US", EUR: "DE", GBP: "GB", CAD: "CA", AUD: "AU", SGD: "SG", CHF: "CH", JPY: "JP", PHP: "PH",
};

/**
 * Where Wise's currency guides document a payment for a business sender, and
 * the published ceiling per transfer. PKR is refused below. COP is left out
 * because Wise's own pages disagree: its COP guide allows some businesses, its
 * currency list says it can't send business payments to COP.
 */
const WISE_RECIPIENTS: Record<string, { country: string; guide: string; max?: number; maxUsd?: number }> = {
  ZAR: { country: "ZA", guide: "2932359" },
  EUR: { country: "DE", guide: "2932149", max: 20_000_000 },
  GBP: { country: "GB", guide: "2932148", max: 20_000_000 },
  USD: { country: "US", guide: "2932150", max: 1_000_000 },
  CAD: { country: "CA", guide: "2932153" },
  NZD: { country: "NZ", guide: "2955297", max: 2_000_000 },
  AUD: { country: "AU", guide: "2932154", max: 5_000_000 },
  SGD: { country: "SG", guide: "2932159", max: 2_000_000 },
  JPY: { country: "JP", guide: "2932156", max: 150_000_000 },
  AED: { country: "AE", guide: "2932360" },
  PLN: { country: "PL", guide: "2932343", max: 5_000_000 },
  MXN: { country: "MX", guide: "2932354" },
  PHP: { country: "PH", guide: "2932333", max: 70_000_000 },
  IDR: { country: "ID", guide: "2932330", max: 10_000_000_000 },
  VND: { country: "VN", guide: "2932336", max: 499_999_999 },
  MYR: { country: "MY", guide: "2932332", max: 9_800_000 },
  MAD: { country: "MA", guide: "2932363", max: 3_000_000 },
  LKR: { country: "LK", guide: "2955300", max: 4_980_000 },
  NGN: { country: "NG", guide: "2jVJxXsvpfBLkvb6RpOGk5", max: 95_000_000 },
  // Applies when the sender or the recipient is a business.
  INR: { country: "IN", guide: "2932151", max: 1_500_000 },
  // Above this Wise pays by Swift, where a bank on the way may take a fee.
  KES: { country: "KE", guide: "2932362", max: 1_000_000 },
  // Business accounts: USD 3,000 to a person, USD 10,000 to a company. The
  // request doesn't say which one is paid, so the lower ceiling applies.
  BRL: { country: "BR", guide: "2932353", maxUsd: 3_000 },
};

/**
 * Countries with a Remitly Business page for US companies. Every page says it
 * pays a supplier's bank account there.
 */
const REMITLY_BUSINESS_PAGES: Record<string, string> = {
  IN: "india", PK: "pakistan", NG: "nigeria", KE: "kenya", CO: "colombia", GH: "ghana", JM: "jamaica",
  PH: "philippines", BD: "bangladesh", DO: "dominican-republic", MX: "mexico",
};
/**
 * These pages charge by delivery method, so the quote has to name a bank
 * deposit. The others publish one price for every payout and leave it blank.
 */
const REMITLY_PRICED_BY_PAYOUT = new Set(["PH", "BD", "DO", "MX"]);
export const REMITLY_SEND_LIMITS = "https://www.remitly.com/us/en/landing/send-limits";

export function remitlyBusinessPage(country: string | undefined): string | null {
  return country && Object.hasOwn(REMITLY_BUSINESS_PAGES, country)
    ? `https://www.remitly.com/us/en/business/send-money-to-${REMITLY_BUSINESS_PAGES[country]}` : null;
}

// OrbitRemit asks the sender to use the transfer calculator before choosing
// Business Account. Its fee guide prices the currency pair, amount and payout
// method. Only the standard bank quote qualifies here, never the welcome rate.
const ORBIT_HELP = "https://support.orbitremit.com/hc/en-us/articles/";
const ORBIT_SETUP = ORBIT_HELP + "360005825414-Creating-a-business-account";
const ORBIT_FUNDING = { label: "OrbitRemit bank funding in Australia", url: ORBIT_HELP + "360006036453-What-payment-options-do-I-have-to-pay-for-transfers" };
export const ORBIT_SOURCES = [
  { label: "OrbitRemit verification for Australian companies", url: ORBIT_HELP + "360005904253-Verifying-your-business-account-Australia" },
  { label: "OrbitRemit business invoices", url: ORBIT_HELP + "360005144254-Creating-a-recipient" },
  { label: "OrbitRemit transfer fees and waivers", url: ORBIT_HELP + "360003229093-How-much-does-it-cost-to-make-a-transfer" },
  { label: "OrbitRemit bank payout limits", url: ORBIT_HELP + "360005903873-Is-there-a-maximum-amount-I-can-transfer-or-my-recipient-can-receive" },
];

type OrbitMarket = { country: string; path: string; fee: number; max?: number };
const orbitMarkets: Record<string, OrbitMarket> = {
  INR: { country: "IN", path: "india", fee: 0, max: 1_500_000 },
  // The per-transfer limit is lower than the daily bank limit. A wallet
  // waiver doesn't apply to this product.
  PHP: { country: "PH", path: "philippines", fee: 4, max: 5_000_000 },
  GBP: { country: "GB", path: "united-kingdom", fee: 0 },
  USD: { country: "US", path: "usa", fee: 4, max: 80_000 },
};

export function orbitBusinessRoute(input: PriceCheckInput) {
  const context = input.context;
  const market = orbitMarkets[input.destinationCurrency];
  if (!market || context?.direction !== "send" || context.profile !== "business" || context.purpose !== "services" ||
      context.country !== "AU" || input.sourceCurrency !== "AUD" || input.destinationCountry !== market.country ||
      (context.paymentMethod && !["local_bank", "transfer_service"].includes(context.paymentMethod)) ||
      !Number.isFinite(input.amount) || input.amount < 10 || Math.round(input.amount * 100) / 100 !== input.amount) return null;
  return {
    id: "orbitremit:au-" + market.country.toLowerCase() + "-business-bank",
    url: "https://www.orbitremit.com/" + market.path,
    max: market.max,
    fee: input.amount >= 10_000 ? 0 : market.fee,
  };
}

const ATLANTIC_FUNDING = { label: "Atlantic Money payment guidelines", url: "https://support.atlantic.money/en/support/solutions/articles/101000407740-payment-guidelines" };
const REMITBEE_FUNDING = { label: "RemitBee fees by payment method", url: "https://www.remitbee.com/our-fees" };

/**
 * Providers whose own business pages say companies pay employees with the same
 * transfers. Wise adds that it does so in every country it covers, at the price
 * of a single transfer. Atlantic Money's pages don't mention salaries, so its
 * price stays unconfirmed for payroll.
 */
const PAYS_EMPLOYEES: Record<string, { label: string; url: string }> = {
  wise: { label: "Wise Business payroll", url: "https://wise.com/gb/business/payroll" },
  transfergo: { label: "TransferGo Business: paying employees", url: TRANSFERGO_BUSINESS },
  remitbee: { label: "RemitBee: paying employees", url: REMITBEE_BUSINESS },
  remitly: { label: "Remitly Business: who you can pay", url: "https://www.remitly.com/blog/money-transfer/how-to-make-international-business-payments-with-the-remitly-app" },
};

export interface BusinessEvidence {
  label: string; url: string; reviewedOn: string;
  /** Page that says this price is paid from a bank account, when the quote itself doesn't name the funding method. */
  bankFunding?: { label: string; url: string };
  /** Page that says the provider pays employees, when the payment is a salary. */
  salary?: { label: string; url: string };
}

function scopedTo(input: PriceCheckInput, row: PriceRow): boolean {
  const scope = row.optionScope;
  return row.requestedProfile === "business" && scope?.profile === "business"
    && scope.from === input.sourceCurrency && scope.to === input.destinationCurrency && scope.amount === input.amount;
}

/**
 * The provider's own page or calculator that offers this exact price to a
 * business sender, or null when nothing published ties the two together. A
 * price from a consumer calculator is never enough.
 */
export function businessSendEvidence(input: PriceCheckInput, row: PriceRow, amountUsd: number | null): BusinessEvidence | null {
  const country = input.context?.country;
  const salary = input.context?.purpose === "salary" ? PAYS_EMPLOYEES[row.providerSlug] : undefined;
  if (input.context?.purpose === "salary" && !salary) return null;
  const found = (label: string, url: string): BusinessEvidence => ({ label, url, reviewedOn: REVIEWED_ON, ...(salary ? { salary } : {}) });
  if (row.providerSlug === "wise") {
    // Wise is asked for a BUSINESS quote and must list that profile on the
    // enabled bank-to-bank option it priced.
    const market = WISE_RECIPIENTS[input.destinationCurrency];
    // Only the reviewed PHP sender routes and domestic South African
    // payouts qualify. Larger amounts may use a wire with additional fees.
    if (input.sourceCurrency === "PHP" && (!["GBP", "ZAR"].includes(input.destinationCurrency) ||
        input.amount > 9_000_000 || (amountUsd ?? input.amount) > 10_000)) return null;
    if (input.destinationCurrency === "ZAR" && (!["USD", "GBP", "PHP"].includes(input.sourceCurrency)
        || (input.sourceCurrency !== "PHP" && input.amount > 10_000))) return null;
    if (row.basis !== "live_public" || !scopedTo(input, row) || !market || !country || WISE_SENDERS[input.sourceCurrency] !== country
      || !input.destinationCountry || input.destinationCountry !== market.country || (row.senderCountry && row.senderCountry !== country)
      || row.observedMethods?.payIn !== "BANK_TRANSFER" || row.observedMethods.payOut !== "BANK_TRANSFER"
      || (market.max !== undefined && (row.recipientAmount === null || row.recipientAmount > market.max))
      || (market.maxUsd !== undefined && (amountUsd === null || amountUsd > market.maxUsd))) return null;
    return found(`Wise guide to ${input.destinationCurrency} transfers`, `${WISE_HELP}${market.guide}/guide-to-${input.destinationCurrency.toLowerCase()}-transfers`);
  }
  if (!country || row.senderCountry !== country) return null;
  if (row.providerSlug === "gmo-aozora") return japanSupplierEvidence(input, row);
  if (row.providerSlug === "currencyfair") return usSupplierEvidence(input, row) ?? euSupplierEvidence(input, row);
  if (row.providerSlug === "taptap-send") return tapBusinessEvidence(input, row);
  if (row.providerSlug === "wallex") return wallexBusinessEvidence(input, row);
  if (row.providerSlug === "eversend") return eversendInvoiceEvidence(input, row);
  if (row.providerSlug === "poplin") return poplinInvoiceEvidence(input, row);
  if (row.providerSlug === "altitude") return altitudeBusinessEvidence(input, row);
  if (row.providerSlug === "airwallex") return airwallexBankEvidence(input, row);
  if (row.providerSlug === "techfx") return techFxInvoiceEvidence(input, row);
  if (row.providerSlug === "skydo") return skydoInvoiceEvidence(input, row, amountUsd);
  if (row.providerSlug === "xflow") return xflowBusinessEvidence(input, row, amountUsd);
  if (row.providerSlug === "ofx") {
    const route = ofxBusinessRoute(input);
    return route && row.basis === "live_public" && scopedTo(input, row) && row.product?.id === route.id &&
      row.costComplete && row.source.url === route.page && row.feeAmount === route.fee &&
      row.feeCurrency === input.sourceCurrency && row.rate !== null && row.rate > 0 &&
      row.recipientAmount !== null && row.recipientAmount > 0 &&
      Math.abs((input.amount - route.fee) * row.rate - row.recipientAmount) <= 0.010001 &&
      row.observedMethods?.payIn === "" && row.observedMethods.payOut === "Bank deposit" &&
      !row.reportedDiscount && !row.publicOffer
      ? { ...found("OFX business payments", route.business), bankFunding: { label: "OFX bank funding", url: route.funding } } : null;
  }
  if (row.providerSlug === "globalwebpay") {
    const route = globalWebPayRoute(input);
    const scope = row.optionScope;
    return route?.profile === "business" && row.basis === "live_public" && row.product?.id === route.id &&
      row.source.url === route.url && scope?.selection === "published_band" && scope.profile === "business" &&
      scope.amount === input.amount && scope.from === "GBP" && scope.to === route.to &&
      row.observedMethods?.payIn === "Bank transfer" && row.observedMethods.payOut === "Bank deposit" &&
      row.feeCurrency === "GBP" && row.feeAmount != null && row.feeAmount >= 0 && row.feeAmount < input.amount &&
      row.rate !== null && row.rate > 0 && row.recipientAmount !== null && row.recipientAmount > 0 &&
      Math.abs((input.amount - row.feeAmount) * row.rate - row.recipientAmount) <= 0.005001 &&
      !row.reportedDiscount && !row.publicOffer ? found("GlobalWebPay UK business payments", GLOBALWEBPAY_BUSINESS) : null;
  }
  if (row.providerSlug === "alaan") {
    const route = alaanBusinessRoute(input);
    return route && row.basis === "live_public" && scopedTo(input, row) && row.product?.id === route.id &&
      row.source.url === route.url && row.observedMethods?.payIn === "Balance" && row.observedMethods.payOut === "Bank deposit" &&
      row.feeCurrency === "AED" && row.feeAmount === 0 && !row.reportedDiscount && !row.publicOffer &&
      row.recipientAmount !== null && row.recipientAmount > 0 && row.rate === row.recipientAmount / input.amount
      ? found("Alaan SuperPay invoice payments and settlement", ALAAN_BUSINESS) : null;
  }
  if (row.providerSlug === "orbitremit") {
    const route = orbitBusinessRoute(input);
    return route && row.basis === "live_public" && scopedTo(input, row) &&
      row.product?.id === route.id && row.source.url === route.url && row.feeCurrency === "AUD" &&
      row.feeAmount === route.fee && row.recipientAmount !== null && row.recipientAmount > 0 &&
      (route.max === undefined || row.recipientAmount <= route.max) && !row.reportedDiscount && !row.publicOffer &&
      row.observedMethods?.payIn === "" && row.observedMethods.payOut === "Bank deposit"
      ? { ...found("OrbitRemit business calculator setup", ORBIT_SETUP), bankFunding: ORBIT_FUNDING } : null;
  }
  if (row.providerSlug === "transfergo") {
    return row.basis === "live_public" && scopedTo(input, row) && row.source.url === TRANSFERGO_BUSINESS
      && row.product?.id === ("transfergo:" + country.toLowerCase() + "-" + input.destinationCountry?.toLowerCase() + "-business")
      && row.observedMethods?.payIn === "Bank transfer" && row.observedMethods.payOut === "Bank deposit"
      ? found("TransferGo Business calculator", TRANSFERGO_BUSINESS) : null;
  }
  if (row.providerSlug === "atlantic-money") {
    // One public estimate serves everyone. The business page publishes the
    // same standard fee. Higher tiers need individual approval.
    const page = atlanticBusiness(country);
    return row.basis === "live_public" && row.source.url === page && row.feeAmount === 3 && input.amount <= 30_000
      && scopedTo(input, row) && row.observedMethods?.payIn === "Bank transfer" && row.observedMethods.payOut === "Bank deposit"
      // Its payment guidelines accept bank transfers only.
      ? { ...found("Atlantic Money for business", page), bankFunding: ATLANTIC_FUNDING } : null;
  }
  if (row.providerSlug === "remitly") {
    // The business page's own calculator, asked for its everyday price. The
    // ceiling is Remitly's published maximum for one transfer from the US.
    const page = remitlyBusinessPage(input.destinationCountry);
    const payOut = row.observedMethods?.payOut;
    return row.basis === "live_public" && scopedTo(input, row) && country === "US" && input.sourceCurrency === "USD"
      && page !== null && row.source.url === page && input.amount <= 300_000
      && row.product?.id === "remitly:us-" + input.destinationCountry!.toLowerCase() + "-business"
      && row.observedMethods?.payIn === "BANK"
      && (payOut === "BANK_DEPOSIT" || (payOut === "" && !REMITLY_PRICED_BY_PAYOUT.has(input.destinationCountry!)))
      ? found("Remitly Business", page) : null;
  }
  if (row.providerSlug === "remitbee") {
    // The rate is read from the business page, which also publishes no fee
    // from CAD 500 and a CAD 100,000 daily ceiling.
    return row.basis === "published" && row.rateSource?.url === REMITBEE_BUSINESS && row.feeAmount === 0
      && input.amount >= 500 && input.amount <= 100_000
      // The free tier covers EFT, bill payment and Interac, never a card.
      ? { ...found("RemitBee business transfers", REMITBEE_BUSINESS), bankFunding: REMITBEE_FUNDING } : null;
  }
  return null;
}

/** Routes a provider prices for a business but says it won't carry. */
export function businessSendRefusal(input: PriceCheckInput, row: PriceRow): ProviderProfileAssessment | null {
  const context = input.context;
  if (row.providerSlug !== "wise" || row.basis !== "live_public" || context?.direction !== "send"
    || context.profile !== "business" || input.destinationCurrency !== "PKR") return null;
  return {
    ...unconfirmedAssessment(), status: "not_supported", reviewedAt: REVIEWED_ON,
    reasons: ["Wise says it can't send business payments to Pakistani rupees, so its calculator price isn't compared."],
    corridors: "Wise pays personal accounts in Pakistan for personal senders only.",
    sources: [{ label: "Wise: currencies you can send", url: WISE_CURRENCIES }],
  };
}
