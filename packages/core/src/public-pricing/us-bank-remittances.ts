import { z } from "zod";
import { calculatorPause } from "./calculator-pause.js";
import type { PriceCheckInput, PriceRow } from "../pricing.js";
import { normalizeFeeOnTopPayout } from "./net-payout.js";
import { ofxBusinessRoute, remitlyBusinessPage } from "./business-send.js";
import { registerCacheReset, shared } from "./shared-cache.js";

const asporaSite = "https://www.aspora.com/";
const asporaSources = {
  USD: { senders: ["US"], help: "https://www.aspora.com/help/us/transfers" },
  GBP: { senders: ["GB"], help: "https://www.aspora.com/help/gb/transfers" },
  AED: { senders: ["AE"], help: "https://www.aspora.com/help/ae/transfers" },
  EUR: { senders: ["DE", "IE", "IT"], help: "https://www.aspora.com/help/gb/referrals" },
};
type AsporaCurrency = keyof typeof asporaSources;
const corridors = {
  INR: { country: "IN", xoomPath: "india", xoomPayoutIncrement: 1 },
  SGD: { country: "SG", xoomPath: "singapore", xoomPayoutIncrement: 0.01 },
  PHP: { country: "PH", xoomPath: "philippines", xoomPayoutIncrement: 0.01 },
  MXN: { country: "MX", xoomPath: "mexico", xoomPayoutIncrement: 1 },
  PKR: { country: "PK", xoomPath: "pakistan", xoomPayoutIncrement: 0.01 },
  NPR: { country: "NP", xoomPath: "nepal", xoomPayoutIncrement: 0.01 },
  BDT: { country: "BD", xoomPath: "bangladesh", xoomPayoutIncrement: 0.01 },
  KES: { country: "KE", xoomPath: "kenya", xoomPayoutIncrement: 0.01 },
  VND: { country: "VN", xoomPath: "vietnam", xoomPayoutIncrement: 100 },
  IDR: { country: "ID", xoomPath: "indonesia", xoomPayoutIncrement: 1 },
  DOP: { country: "DO", xoomPath: "dominican-republic", xoomPayoutIncrement: 1 },
  LKR: { country: "LK", xoomPath: "sri-lanka", xoomPayoutIncrement: 1 },
  RWF: { country: "RW", xoomPath: "rwanda", xoomPayoutIncrement: 1 },
  XAF: { country: "CM", xoomPath: "cameroon", xoomPayoutIncrement: 1 },
  BRL: { country: "BR", xoomPath: "brazil", xoomPayoutIncrement: 0.01 },
} as const;
type Corridor = keyof typeof corridors;
const remitlyCorridors = {
  INR: { remitlyCountry: "IND", source: "https://www.remitly.com/us/en/currency-converter/usd-to-inr-rate" },
  SGD: { remitlyCountry: "SGP", source: "https://www.remitly.com/us/en/money-transfer/send-money-to-singapore" },
  XAF: { remitlyCountry: "CMR", source: "https://www.remitly.com/us/en/cameroon/pricing" },
  BRL: { remitlyCountry: "BRA", source: "https://www.remitly.com/us/en/currency-converter/usd-to-brl-rate" },
  // Expanded verified Remitly corridors (2026-11-26)
  PHP: { remitlyCountry: "PHL", source: "https://www.remitly.com/us/en/philippines/pricing" },
  MXN: { remitlyCountry: "MEX", source: "https://www.remitly.com/us/en/mexico/pricing" },
  PKR: { remitlyCountry: "PAK", source: "https://www.remitly.com/us/en/pakistan/pricing" },
  BDT: { remitlyCountry: "BGD", source: "https://www.remitly.com/us/en/bangladesh/pricing" },
  NPR: { remitlyCountry: "NPL", source: "https://www.remitly.com/us/en/nepal/pricing" },
  KES: { remitlyCountry: "KEN", source: "https://www.remitly.com/us/en/kenya/pricing" },
  VND: { remitlyCountry: "VNM", source: "https://www.remitly.com/us/en/vietnam/pricing" },
  IDR: { remitlyCountry: "IDN", source: "https://www.remitly.com/us/en/indonesia/pricing" },
  DOP: { remitlyCountry: "DOM", source: "https://www.remitly.com/us/en/dominican-republic/pricing" },
  LKR: { remitlyCountry: "LKA", source: "https://www.remitly.com/us/en/sri-lanka/pricing" },
  RWF: { remitlyCountry: "RWA", source: "https://www.remitly.com/us/en/rwanda/pricing" },
} as const;
const xoomOrigin = "https://www.xoom.com";

const asporaQuote = z.object({
  base_currency: z.enum(["USD", "GBP", "AED", "EUR"]),
  quote_currency: z.literal("INR"),
  send_amount: z.number().finite().positive(),
  providers: z.array(z.object({
    name: z.string(),
    quote: z.object({
      rate: z.number().finite().positive(),
      fee: z.number().finite().nonnegative(),
      received_amount: z.number().finite().positive(),
    }).optional(),
  })),
});

const numberString = z.string().regex(/^\d+(\.\d+)?$/).transform(Number).pipe(z.number().finite());
const remitlyQuote = z.object({
  estimate: z.object({
    conduit: z.object({
      source_country: z.literal("USA"),
      target_country: z.string().regex(/^[A-Z]{3}$/),
      source_currency: z.object({ alpha3: z.literal("USD") }),
      target_currency: z.object({ alpha3: z.string().regex(/^[A-Z]{3}$/) }),
    }),
    pay_in_method: z.string(),
    pay_out_method: z.string(),
    send_amount: numberString,
    receive_amount: numberString,
    total_charge_amount: numberString,
    exchange_rate: z.object({
      base_rate: numberString.nullish(),
      promotional_exchange_rate: numberString.nullish(),
      capped_promotional_exchange_rate_amount: numberString.nullish(),
    }),
    fee: z.object({ total_fee_amount: numberString }),
    discount: z.object({ fee_discount_amount: numberString.nullish(), send_discount_amount: numberString.nullish() }).nullish(),
    tax_details: z.array(z.object({ amount: numberString, type: z.string() })).nullish(),
  }),
});

export function usBankRemittanceCorridor(input: PriceCheckInput): Corridor | null {
  if (!Object.hasOwn(corridors, input.destinationCurrency)) return null;
  const currency = input.destinationCurrency as Corridor;
  const { country } = corridors[currency];
  const context = input.context;
  if (currency === "XAF" && !input.destinationCountry && (context?.direction !== "receive" || context.country !== "CM")) return null;
  return input.sourceCurrency === "USD" && (!input.destinationCountry || input.destinationCountry === country)
    && context?.profile === "personal" && context.purpose === "personal"
    && (context.direction === "receive" ? context.country === country || input.destinationCountry === country : context.country === "US")
    && (!context.paymentMethod || context.paymentMethod === "local_bank" || context.paymentMethod === "transfer_service") ? currency : null;
}

function baseRow(): Pick<PriceRow, "basis" | "side" | "senderCountry" | "paymentMethods" | "feeCurrency" | "partial" | "delivery" | "totalCostPct"> {
  return {
    basis: "live_public",
    side: "payer",
    senderCountry: "US",
    paymentMethods: ["local_bank", "transfer_service"],
    feeCurrency: "USD",
    partial: true,
    delivery: null,
    totalCostPct: null,
  };
}

export function asporaQuoteCurrency(input: PriceCheckInput): AsporaCurrency | null {
  const context = input.context;
  if (input.destinationCurrency !== "INR" || (input.destinationCountry && input.destinationCountry !== "IN")
    || context?.profile !== "personal" || context.purpose !== "personal"
    || (context.paymentMethod && !["local_bank", "transfer_service"].includes(context.paymentMethod))
    || !Object.hasOwn(asporaSources, input.sourceCurrency)) return null;
  const currency = input.sourceCurrency as AsporaCurrency;
  return (context.direction === "send" ? asporaSources[currency].senders.includes(context.country) : context.country === "IN") ? currency : null;
}

export async function asporaBankQuote(currency: AsporaCurrency, amount: number, fetcher: typeof fetch, now: Date): Promise<PriceRow | null> {
  const response = await fetcher("https://api-z1.aspora.com/appserver/public-forex-provider/get-rates", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ base_currency: currency, quote_currency: "INR", amount, payment_method: "" }),
    signal: AbortSignal.timeout(4_000),
    redirect: "error",
    cache: "no-store",
  });
  if (!response.ok) return null;

  const parsed = asporaQuote.safeParse(await response.json());
  if (!parsed.success || parsed.data.base_currency !== currency || parsed.data.send_amount !== amount) return null;
  const quote = parsed.data.providers.find(provider => provider.name === "Aspora")?.quote;
  if (!quote || quote.fee >= amount || Math.abs(quote.received_amount - (amount - quote.fee) * quote.rate) > Math.max(0.05, quote.received_amount * 0.001)) return null;

  return {
    ...baseRow(),
    senderCountry: asporaSources[currency].senders.length === 1 ? asporaSources[currency].senders[0] : undefined,
    feeCurrency: currency,
    providerSlug: "aspora",
    providerName: "Aspora",
    product: { id: `aspora:${currency.toLowerCase()}-inr-bank`, label: `Aspora · ${currency} to INR calculator` },
    recipientAmount: quote.received_amount,
    feeAmount: quote.fee,
    rate: quote.rate,
    observedAt: now.toISOString(),
    source: { label: "Aspora public calculator", url: asporaSite },
    notes: [
      "The public calculator supplies the fee and payout after that fee. Confirm which funding option and rate apply in the sender’s account.",
      "This estimate uses the public comparison calculator. Aspora may show a different fee, first-transfer offer or rate in the sender’s account.",
      asporaSources[currency].help,
    ],
  };
}

const remitlyPause = calculatorPause();

async function remitlyBankQuote(currency: keyof typeof remitlyCorridors, amount: number, fetcher: typeof fetch, now: Date): Promise<PriceRow | null> {
  if (remitlyPause.active()) return null;
  const { remitlyCountry, source } = remitlyCorridors[currency];
  const params = new URLSearchParams({
    conduit: "USA:USD-" + remitlyCountry + ":" + currency, anchor: "SEND", amount: String(amount), purpose: "OTHER",
    customer_segment: "STANDARD", customer_recognition: "UNRECOGNIZED", strict_promo: "false",
  });
  const response = await fetcher("https://api.remitly.com/v3/calculator/estimate?" + params, {
    headers: { Accept: "application/json", "Accept-Language": "en-US" },
    signal: AbortSignal.timeout(4_000),
    redirect: "error",
    cache: "no-store",
  });
  remitlyPause.record(response);
  if (!response.ok) return null;

  const parsed = remitlyQuote.safeParse(await response.json());
  if (!parsed.success) return null;
  const quote = parsed.data.estimate;
  const { base_rate: baseRate, promotional_exchange_rate: promoRate, capped_promotional_exchange_rate_amount: cap } = quote.exchange_rate;
  const promoAmount = promoRate ? (cap ? Math.min(amount, cap) : amount) : 0;
  const remaining = amount - promoAmount;
  if (remaining > 0 && !(baseRate && baseRate > 0)) return null;
  const received = promoAmount * (promoRate ?? 0) + remaining * (baseRate ?? 0);
  const grossFee = quote.fee.total_fee_amount;
  const feeDiscount = quote.discount?.fee_discount_amount ?? 0;
  const sendDiscount = quote.discount?.send_discount_amount ?? 0;
  const taxes = quote.tax_details ?? [];
  const tax = taxes.reduce((total, entry) => total + entry.amount, 0);
  const netDelta = Math.round((quote.total_charge_amount - amount) * 100) / 100;
  const fee = Math.max(0, Math.round((grossFee + tax - feeDiscount) * 100) / 100);
  const hasPromo = promoAmount > 0 || sendDiscount > 0;
  if (quote.conduit.target_country !== remitlyCountry || quote.conduit.target_currency.alpha3 !== currency
    || quote.send_amount !== amount || feeDiscount > grossFee + 0.011
    || !(quote.receive_amount > 0) || Math.abs(received - quote.receive_amount) > Math.max(quote.receive_amount * 0.005, 1)
    || Math.abs(grossFee + tax - feeDiscount - sendDiscount - netDelta) > .011) return null;

  const effectiveRate = received / amount;
  const recipientAmount = normalizeFeeOnTopPayout(quote.receive_amount, amount, fee, effectiveRate);
  if (!recipientAmount) return null;
  const payout = ({ BANK_DEPOSIT: "Bank deposit", CASH_PICKUP: "Cash pickup", MOBILE_MONEY: "Mobile money", DEBIT_CARD: "Debit card deposit" } as Record<string, string>)[quote.pay_out_method]
    ?? "Confirm payout method at checkout";
  const isBank = quote.pay_in_method === "BANK";
  const fundingLabel = ({ BANK: "US bank account", DEBIT: "US debit card", CREDIT: "US credit card" } as Record<string, string>)[quote.pay_in_method]
    ?? "US funding method";
  const paymentMethods: PriceRow["paymentMethods"] = isBank
    ? ["local_bank", "transfer_service"]
    : quote.pay_in_method === "DEBIT" || quote.pay_in_method === "CREDIT"
      ? ["card", "transfer_service"]
      : ["transfer_service"];
  const expiresAt = new Date(now.getTime() + 15 * 60_000).toISOString();
  return {
    ...baseRow(),
    paymentMethods,
    providerSlug: "remitly",
    providerName: "Remitly",
    observedMethods: { payIn: quote.pay_in_method, payOut: quote.pay_out_method },
    product: { id: "remitly:usd-" + currency.toLowerCase() + (isBank ? "-bank" : "-transfer"), label: hasPromo ? (isBank ? "Remitly · US bank-funded welcome offer" : "Remitly · US welcome offer") : (isBank ? "Remitly · US bank-funded transfer" : "Remitly · US transfer") },
    fundingLabel,
    recipientAmount,
    feeAmount: fee,
    ...(tax || feeDiscount ? { feeItems: [
      { label: "Provider fee", amount: grossFee },
      ...(feeDiscount ? [{ label: "Fee discount", amount: -feeDiscount }] : []),
      ...taxes.map(entry => ({ label: entry.type.trim() || "Tax", amount: entry.amount, tax: true })),
    ] } : {}),
    rate: effectiveRate,
    observedAt: now.toISOString(),
    expiresAt,
    source: { label: "Remitly public calculator", url: source },
    ...(hasPromo ? { publicOffer: {
      kind: "first_transfer" as const, fundingMethod: fundingLabel, payoutMethod: payout, displayUntil: expiresAt,
      standardRate: baseRate, standardFee: Math.round((grossFee + tax) * 100) / 100,
      ...(sendDiscount > 0 ? { checkoutCredit: sendDiscount } : {}),
    } } : {}),
    ...(tax ? {
      taxIncluded: true,
      taxNote: `Remitly’s total includes ${taxes.map(entry => `USD ${entry.amount.toFixed(2)} ${entry.type}`).join(" + ")}.`,
      feeBreakdown: `USD ${grossFee.toFixed(2)} quoted fee − USD ${feeDiscount.toFixed(2)} fee discount + USD ${tax.toFixed(2)} tax${sendDiscount ? ` − USD ${sendDiscount.toFixed(2)} transfer discount` : ""}`,
    } : {}),
    notes: [
      isBank ? "The calculator used funding from a US bank account." : `The calculator used funding via ${fundingLabel}.`,
      ...(promoAmount ? ["Welcome rates are for eligible first transfers."] : []),
      ...(sendDiscount > 0 ? [`Includes a first-transfer USD ${sendDiscount.toFixed(2)} send discount (total charged USD ${quote.total_charge_amount.toFixed(2)}).`] : []),
      ...(promoAmount && remaining > 0 ? [`The calculator applied its welcome rate to the first USD ${cap} and its standard rate to the rest.`] : []),
      `Payout method: ${payout}. Confirm final charges and delivery in the sender’s account.`,
    ],
  };
}

const xoomMoney = z.object({ rawValue: numberString, currencyCode: z.string() });
const xoomResponse = z.object({
  sourceCurrency: z.literal("USD"),
  destinationCurrency: z.string().regex(/^[A-Z]{3}$/),
  destinationCountry: z.string().regex(/^[A-Z]{2}$/),
  validations: z.array(z.unknown()).optional(),
  quote: z.object({ pricing: z.array(z.object({
    paymentType: z.object({ type: z.string() }),
    disbursementType: z.string(),
    validations: z.array(z.unknown()).optional(),
    sendAmount: xoomMoney,
    receiveAmount: xoomMoney,
    feeAmount: xoomMoney,
    fxRate: z.object({ rate: numberString }),
    tags: z.array(z.object({ type: z.string() })).nullish(),
  })) }),
});

export function xoomCalculatorUrl(currency: Corridor): string {
  return xoomOrigin + "/" + corridors[currency].xoomPath + "/send-money?locale=en-us";
}

export function remitlyCalculatorUrl(currency: Corridor): string | null {
  return Object.hasOwn(remitlyCorridors, currency) ? remitlyCorridors[currency as keyof typeof remitlyCorridors].source : null;
}

export function remitlyBrowserQuoteRow(currency: Corridor, amount: number, quote: {
  received: number; rate: number; fee: number; firstTransfer: boolean | null;
}, now: Date): PriceRow | null {
  const url = remitlyCalculatorUrl(currency);
  if (!url || !(quote.received > 0) || !(quote.rate > 0) || !(quote.fee >= 0)
    || Math.abs(amount * quote.rate - quote.received) > Math.max(quote.received * 0.005, 1)) return null;
  const recipientAmount = normalizeFeeOnTopPayout(quote.received, amount, quote.fee, quote.rate);
  if (!recipientAmount) return null;
  const expiresAt = new Date(now.getTime() + 15 * 60_000).toISOString();
  return {
    ...baseRow(), providerSlug: "remitly", providerName: "Remitly",
    product: { id: `remitly:usd-${currency.toLowerCase()}-bank`, label: "Remitly · US bank-funded deposit" },
    fundingLabel: "US bank account",
    observedMethods: { payIn: "US bank account", payOut: "Bank deposit" },
    recipientAmount, rate: quote.rate, feeAmount: quote.fee,
    observedAt: now.toISOString(), expiresAt,
    source: { label: "Remitly public calculator", url },
    ...(quote.firstTransfer ? { publicOffer: { kind: "first_transfer" as const, fundingMethod: "US bank account", payoutMethod: "Bank deposit", displayUntil: expiresAt } } : {}),
    notes: ["Public US bank funding and bank deposit. Verify the final offer, charges and applicable taxes in the sender’s account."],
  };
}

export function xoomBankQuoteRow(currency: Corridor, amount: number, quote: {
  received: number; rate: number; fee: number; firstTransfer: boolean | null;
}, now: Date): PriceRow | null {
  // The calculator rounds the recipient amount differently on each corridor.
  const tolerance = corridors[currency].xoomPayoutIncrement / 2 + .01;
  if (!(quote.received > 0) || !(quote.rate > 0) || !(quote.fee >= 0)
    || Math.abs(amount * quote.rate - quote.received) > tolerance) return null;
  const recipientAmount = normalizeFeeOnTopPayout(quote.received, amount, quote.fee, quote.rate);
  if (!recipientAmount) return null;
  const expiresAt = new Date(now.getTime() + 15 * 60_000).toISOString();
  return {
    ...baseRow(),
    providerSlug: "xoom",
    providerName: "Xoom",
    product: { id: "xoom:usd-" + currency.toLowerCase() + "-bank", label: "Xoom · US bank-funded deposit" },
    fundingLabel: "US bank account (ACH)",
    observedMethods: { payIn: "US bank account (ACH)", payOut: "Bank deposit" },
    recipientAmount,
    feeAmount: quote.fee,
    rate: quote.rate,
    observedAt: now.toISOString(),
    expiresAt,
    source: { label: "Xoom public calculator", url: xoomCalculatorUrl(currency) },
    ...(quote.firstTransfer ? { publicOffer: { kind: "first_transfer" as const, fundingMethod: "US bank account (ACH)", payoutMethod: "Bank deposit", displayUntil: expiresAt } } : {}),
    notes: [
      "US bank funding (ACH) and bank deposit. The funding fee is charged separately from the amount sent.",
      quote.firstTransfer ? "The FX rate is for an eligible first transfer." : "Confirm the applicable rate and any offer at checkout.",
    ],
  };
}

async function xoomBankQuote(currency: Corridor, amount: number, fetcher: typeof fetch, now: Date): Promise<PriceRow | null> {
  const source = xoomCalculatorUrl(currency);
  // Xoom issues its guest calculator cookies on the public page. Use separate budgets for the page GET and quote POST.
  const page = await fetcher(source, { signal: AbortSignal.timeout(8_000), redirect: "error", cache: "no-store", headers: { "Accept-Language": "en-US" } });
  if (!page.ok) return null;
  const cookies = page.headers.getSetCookie().map(header => header.split(";", 1)[0]);
  await page.body?.cancel().catch(() => {});
  if (!cookies.some(cookie => cookie?.startsWith("CSRF="))) return null;

  const country = corridors[currency].country;
  const response = await fetcher(xoomOrigin + "/wapi/guest-app/remittance", {
    method: "POST",
    headers: { Cookie: cookies.join("; "), Origin: xoomOrigin, Referer: source, Accept: "application/json", "Content-Type": "application/json", "Accept-Language": "en-US" },
    body: JSON.stringify({ variables: { sourceCurrency: "USD", destinationCountry: country, destinationCurrency: currency, amount: String(amount), target: "SEND_AMOUNT" } }),
    signal: AbortSignal.timeout(6_000),
    redirect: "error",
    cache: "no-store",
  });
  if (!response.ok) return null;
  const parsed = xoomResponse.safeParse(await response.json());
  if (!parsed.success || parsed.data.destinationCountry !== country || parsed.data.destinationCurrency !== currency || parsed.data.validations?.length) return null;
  const quote = parsed.data.quote.pricing.find(item => item.disbursementType === "DEPOSIT" && item.paymentType.type === "ACH");
  if (!quote || quote.validations?.length || quote.sendAmount.rawValue !== amount || quote.sendAmount.currencyCode !== "USD"
    || quote.receiveAmount.currencyCode !== currency || quote.feeAmount.currencyCode !== "USD") return null;

  return xoomBankQuoteRow(currency, amount, {
    received: quote.receiveAmount.rawValue, rate: quote.fxRate.rate, fee: quote.feeAmount.rawValue,
    firstTransfer: quote.tags?.some(tag => tag.type === "FIRST_TIME_RATE") ?? null,
  }, now);
}

async function ofxIndiaPublicCalculator(amount: number, fetcher: typeof fetch, now: Date): Promise<PriceRow | null> {
  if (amount < 150) return null;
  const source = "https://www.ofx.com/en-us/send-money/india/";
  const endpoint = `https://api.ofx.com/PublicSite.ApiService/OFX/spotrate/Individual/USD/INR/${amount}`;
  const response = await fetcher(endpoint, { signal: AbortSignal.timeout(6000), redirect: "error", headers: { Accept: "application/json" } });
  if (!response.ok) return null;
  const quote = z.object({
    CustomerRate: z.number().finite().positive(),
    CustomerAmount: z.number().finite().positive(),
    Fee: z.number().finite().nonnegative(),
    DeliveryCountry: z.literal("India"),
  }).safeParse(await response.json());
  if (!quote.success) return null;
  const { CustomerRate: rate, CustomerAmount: received, Fee: fee } = quote.data;
  // The API does not echo the send amount. Independently check the payout
  // against the requested principal and the displayed four-decimal rate.
  if (Math.abs(received - rate * amount) > 0.02 + amount * 0.00005) return null;
  const recipientAmount = normalizeFeeOnTopPayout(received, amount, fee, rate);
  if (!recipientAmount) return null;
  return {
    ...baseRow(), providerSlug: "ofx", providerName: "OFX",
    product: { id: "ofx:us-india-individual", label: "OFX · US personal transfer to India" },
    rate, recipientAmount, feeAmount: fee, costComplete: false,
    feeBreakdown: "OFX fee added to the transfer principal",
    observedAt: now.toISOString(), expiresAt: new Date(now.getTime() + 5 * 60_000).toISOString(),
    missing: ["Rate and charges for your chosen funding method and account."],
    notes: ["OFX’s US-to-India calculator returns an amount-specific customer rate and provider fee. Custom account rates and any third-party bank deductions are confirmed separately."],
    source: { label: "OFX US-to-India public calculator", url: source },
  };
}

const worldRemitCalculation = z.object({
  data: z.object({ createCalculation: z.object({
    errors: z.tuple([]),
    calculation: z.object({
      id: z.null(),
      send: z.object({ currency: z.literal("USD"), amount: z.number().finite().positive() }),
      receive: z.object({ currency: z.literal("INR"), amount: z.number().finite().positive() }),
      rounding: z.object({ receiveRoundingSeed: z.number().finite().positive().max(1) }),
      exchangeRate: z.object({ value: z.number().finite().positive(), crossedOutValue: z.null() }),
      informativeSummary: z.object({
        fee: z.object({ value: z.object({ amount: z.number().finite().nonnegative(), currency: z.literal("USD") }) }),
        discount: z.null(),
        appliedPromotions: z.union([z.null(), z.tuple([])]),
        totalToPay: z.object({ amount: z.number().finite().positive() }),
      }),
    }),
  }) }),
});

async function worldRemitIndiaPublicCalculator(amount: number, fetcher: typeof fetch, now: Date): Promise<PriceRow | null> {
  const source = "https://www.worldremit.com/en-us/india";
  // This is the preview calculation used by the public country page.
  // No recipient, customer or payment details are sent.
  const query = `mutation createCalculation($amount: BigDecimal!, $sendCountry: CountryCode!, $sendCurrency: CurrencyCode!, $receiveCountry: CountryCode!, $receiveCurrency: CurrencyCode!) {
    createCalculation(calculationInput: {
      amount: $amount, type: SEND, send: { country: $sendCountry, currency: $sendCurrency },
      receive: { country: $receiveCountry, currency: $receiveCurrency }, payOutMethodCode: "BNK", correspondentId: ""
    }) {
      calculation {
        id send { currency amount } receive { currency amount } rounding { receiveRoundingSeed }
        exchangeRate { value crossedOutValue }
        informativeSummary {
          fee { value { currency amount } } discount { value { currency amount } }
          appliedPromotions totalToPay { amount }
        }
      }
      errors { __typename }
    }
  }`;
  const response = await fetcher("https://api.worldremit.com/graphql", {
    method: "POST", signal: AbortSignal.timeout(6000), redirect: "error",
    headers: { "Content-Type": "application/json", "x-wr-platform": "Web", "x-wr-requestid": crypto.randomUUID() },
    body: JSON.stringify({ operationName: "createCalculation", query, variables: {
      amount, sendCountry: "US", sendCurrency: "USD", receiveCountry: "IN", receiveCurrency: "INR",
    } }),
  });
  if (!response.ok) return null;
  const parsed = worldRemitCalculation.safeParse(await response.json());
  if (!parsed.success) return null;
  const quote = parsed.data.data.createCalculation.calculation;
  const { receive, send, informativeSummary, exchangeRate, rounding } = quote;
  const { fee, totalToPay } = informativeSummary;
  if (send.amount !== amount || Math.abs(totalToPay.amount - amount - fee.value.amount) > 0.011
    || Math.abs(receive.amount - amount * exchangeRate.value) > rounding.receiveRoundingSeed / 2 + 0.01) return null;
  const recipientAmount = normalizeFeeOnTopPayout(receive.amount, amount, fee.value.amount, exchangeRate.value);
  if (!recipientAmount) return null;
  return {
    ...baseRow(), providerSlug: "world-remit", providerName: "WorldRemit",
    observedMethods: { payIn: "", payOut: "Bank deposit" },
    product: { id: "world-remit:us-india-deposit", label: "WorldRemit · deposit to an Indian bank" },
    rate: exchangeRate.value, recipientAmount, feeAmount: fee.value.amount,
    feeBreakdown: "Published preview fee added to the transfer principal",
    costComplete: false, observedAt: now.toISOString(), expiresAt: new Date(now.getTime() + 5 * 60_000).toISOString(),
    missing: ["Final price for the payer’s funding method."],
    notes: ["The calculator prices bank deposit to India before the payer chooses how to fund the transfer. Indian bank accounts must be personal accounts. https://www.worldremit.com/en-us/india/banks"],
    source: { label: "WorldRemit US-to-India calculator", url: source },
  };
}

export async function usBankRemittanceRows(currency: Corridor, amount: number, fetcher: typeof fetch, now: Date, onReady?: (row: PriceRow) => void): Promise<PriceRow[]> {
  const requests = [
    currency === "INR" ? asporaBankQuote("USD", amount, fetcher, now) : Promise.resolve(null),
    Object.hasOwn(remitlyCorridors, currency) ? remitlyBankQuote(currency as keyof typeof remitlyCorridors, amount, fetcher, now) : Promise.resolve(null),
    xoomBankQuote(currency, amount, fetcher, now),
    currency === "INR" ? worldRemitIndiaPublicCalculator(amount, fetcher, now) : Promise.resolve(null),
  ];
  // Let the same validation pass see each completed calculator before the
  // slowest finishes. Preview failures never change the final set or order.
  if (onReady) for (const request of requests) {
    void request.then(row => { if (row) onReady(row); }).catch(() => undefined);
  }
  const rows = await Promise.allSettled(requests);
  return rows.flatMap(result => result.status === "fulfilled" && result.value ? [result.value] : []);
}

/* -------------------------------------------------------------------------- */
/* Multi-country live public calculators (OFX & WorldRemit, verified 2026-11-26) */
/* -------------------------------------------------------------------------- */

const OFX_ORIGINS: Record<string, { currency: string; minAmount: number; site: string; label: string }> = {
  US: { currency: "USD", minAmount: 150, site: "https://www.ofx.com/en-us/", label: "OFX · US transfer" },
  GB: { currency: "GBP", minAmount: 100, site: "https://www.ofx.com/en-gb/", label: "OFX · UK transfer" },
  AU: { currency: "AUD", minAmount: 250, site: "https://www.ofx.com/en-au/", label: "OFX · Australia transfer" },
  CA: { currency: "CAD", minAmount: 200, site: "https://www.ofx.com/en-ca/", label: "OFX · Canada transfer" },
  NZ: { currency: "NZD", minAmount: 250, site: "https://www.ofx.com/en-nz/", label: "OFX · New Zealand transfer" },
  SG: { currency: "SGD", minAmount: 250, site: "https://www.ofx.com/en-sg/", label: "OFX · Singapore transfer" },
  HK: { currency: "HKD", minAmount: 1500, site: "https://www.ofx.com/en-hk/", label: "OFX · Hong Kong transfer" },
  DE: { currency: "EUR", minAmount: 150, site: "https://www.ofx.com/en-ie/", label: "OFX · Europe transfer" },
  FR: { currency: "EUR", minAmount: 150, site: "https://www.ofx.com/en-ie/", label: "OFX · Europe transfer" },
  IE: { currency: "EUR", minAmount: 150, site: "https://www.ofx.com/en-ie/", label: "OFX · Ireland transfer" },
  NL: { currency: "EUR", minAmount: 150, site: "https://www.ofx.com/en-ie/", label: "OFX · Europe transfer" },
  ES: { currency: "EUR", minAmount: 150, site: "https://www.ofx.com/en-ie/", label: "OFX · Europe transfer" },
  IT: { currency: "EUR", minAmount: 150, site: "https://www.ofx.com/en-ie/", label: "OFX · Europe transfer" },
  AT: { currency: "EUR", minAmount: 150, site: "https://www.ofx.com/en-ie/", label: "OFX · Europe transfer" },
  BE: { currency: "EUR", minAmount: 150, site: "https://www.ofx.com/en-ie/", label: "OFX · Europe transfer" },
  PT: { currency: "EUR", minAmount: 150, site: "https://www.ofx.com/en-ie/", label: "OFX · Europe transfer" },
  FI: { currency: "EUR", minAmount: 150, site: "https://www.ofx.com/en-ie/", label: "OFX · Europe transfer" },
  // Verified live HTTP 200 on api.ofx.com/PublicSite.ApiService/OFX/spotrate (2026-11-29)
  CH: { currency: "CHF", minAmount: 150, site: "https://www.ofx.com/en-gb/", label: "OFX · Switzerland transfer" },
  AE: { currency: "AED", minAmount: 500, site: "https://www.ofx.com/en-gb/", label: "OFX · UAE transfer" },
  JP: { currency: "JPY", minAmount: 5000, site: "https://www.ofx.com/en-au/", label: "OFX · Japan transfer" },
  SE: { currency: "SEK", minAmount: 1500, site: "https://www.ofx.com/en-ie/", label: "OFX · Sweden transfer" },
  NO: { currency: "NOK", minAmount: 1500, site: "https://www.ofx.com/en-ie/", label: "OFX · Norway transfer" },
  DK: { currency: "DKK", minAmount: 1000, site: "https://www.ofx.com/en-ie/", label: "OFX · Denmark transfer" },
  PL: { currency: "PLN", minAmount: 500, site: "https://www.ofx.com/en-ie/", label: "OFX · Poland transfer" },
  CZ: { currency: "CZK", minAmount: 3000, site: "https://www.ofx.com/en-ie/", label: "OFX · Czechia transfer" },
  HU: { currency: "HUF", minAmount: 50000, site: "https://www.ofx.com/en-ie/", label: "OFX · Hungary transfer" },
  ZA: { currency: "ZAR", minAmount: 2500, site: "https://www.ofx.com/en-gb/", label: "OFX · South Africa transfer" },
  MY: { currency: "MYR", minAmount: 500, site: "https://www.ofx.com/en-sg/", label: "OFX · Malaysia transfer" },
  TH: { currency: "THB", minAmount: 5000, site: "https://www.ofx.com/en-sg/", label: "OFX · Thailand transfer" },
  MX: { currency: "MXN", minAmount: 2500, site: "https://www.ofx.com/en-us/", label: "OFX · Mexico transfer" },
  BR: { currency: "BRL", minAmount: 750, site: "https://www.ofx.com/en-us/", label: "OFX · Brazil transfer" },
  IL: { currency: "ILS", minAmount: 500, site: "https://www.ofx.com/en-gb/", label: "OFX · Israel transfer" },
  TR: { currency: "TRY", minAmount: 5000, site: "https://www.ofx.com/en-gb/", label: "OFX · Turkey transfer" },
  BH: { currency: "BHD", minAmount: 50, site: "https://www.ofx.com/en-gb/", label: "OFX · Bahrain transfer" },
  OM: { currency: "OMR", minAmount: 50, site: "https://www.ofx.com/en-gb/", label: "OFX · Oman transfer" },
  KR: { currency: "KRW", minAmount: 200000, site: "https://www.ofx.com/en-au/", label: "OFX · South Korea transfer" },
  IN: { currency: "INR", minAmount: 10000, site: "https://www.ofx.com/en-sg/", label: "OFX · India transfer" },
  CN: { currency: "CNY", minAmount: 1000, site: "https://www.ofx.com/en-hk/", label: "OFX · China transfer" },
  VN: { currency: "VND", minAmount: 3000000, site: "https://www.ofx.com/en-sg/", label: "OFX · Vietnam transfer" },
  ID: { currency: "IDR", minAmount: 2000000, site: "https://www.ofx.com/en-sg/", label: "OFX · Indonesia transfer" },
  PH: { currency: "PHP", minAmount: 10000, site: "https://www.ofx.com/en-sg/", label: "OFX · Philippines transfer" },
  EG: { currency: "EGP", minAmount: 10000, site: "https://www.ofx.com/en-gb/", label: "OFX · Egypt transfer" },
  MA: { currency: "MAD", minAmount: 2000, site: "https://www.ofx.com/en-gb/", label: "OFX · Morocco transfer" },
  PE: { currency: "PEN", minAmount: 500, site: "https://www.ofx.com/en-us/", label: "OFX · Peru transfer" },
  PK: { currency: "PKR", minAmount: 50000, site: "https://www.ofx.com/en-gb/", label: "OFX · Pakistan transfer" },
};
const OFX_TARGETS = new Set([
  "USD", "EUR", "GBP", "INR", "AUD", "CAD", "NZD", "SGD", "HKD", "JPY", "CHF",
  "PHP", "MXN", "BRL", "ZAR", "AED", "THB", "PLN", "NOK", "SEK", "DKK", "ILS",
  // Verified live HTTP 200 on api.ofx.com/PublicSite.ApiService/OFX/spotrate (2026-11-29 & 2026-12-06)
  "PKR", "LKR", "VND", "IDR", "MYR", "CNY", "KRW", "EGP", "TRY", "PEN", "BHD", "OMR", "CZK", "HUF", "MAD", "FJD", "XPF", "XOF",
]);

const regionNames = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" });
function ofxMatchesCountry(value: string, country: string) {
  if (!/^[A-Z]{2}$/.test(country)) return false;
  const label = value.trim().replace(/^the /i, "").toUpperCase();
  return label === country || label === regionNames.of(country)?.toUpperCase() ||
    (country === "GB" && (label === "UK" || label === "GREAT BRITAIN")) ||
    (country === "US" && (label === "USA" || label === "UNITED STATES OF AMERICA")) ||
    (country === "HK" && label === "HONG KONG") ||
    (country === "AE" && label === "UAE");
}

/** Multi-corridor OFX live public spotrate calculator (Individual & Corporate verified live HTTP 200 on 2026-11-29). */
export async function ofxPublicPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date): Promise<PriceRow | null> {
  const context = input.context;
  if (!context) return null;
  if (context.paymentMethod && !["local_bank", "transfer_service"].includes(context.paymentMethod)) return null;
  if (input.sourceCurrency === input.destinationCurrency || !OFX_TARGETS.has(input.destinationCurrency)) return null;
  const corporate = context.profile !== "personal" || context.purpose !== "personal";
  // Run this independently of the US bank bundle so one slow request cannot
  // hold up the other banks. Keep the stricter India-specific payout checks.
  if (usBankRemittanceCorridor(input) === "INR") return ofxIndiaPublicCalculator(input.amount, fetcher, now);
  const originEntries = Object.entries(OFX_ORIGINS).filter(([, cfg]) => cfg.currency === input.sourceCurrency);
  const matched = context.direction === "send"
    ? originEntries.find(([code]) => code === context.country)
    : originEntries.length > 0
      ? originEntries.find(([code]) => code === "DE") ?? originEntries[0]
      : undefined;
  if (!matched) return null;
  const [origin, cfg] = matched;
  if (input.amount < cfg.minAmount) return null;

  const segment = corporate ? "Corporate" : "Individual";
  const endpoint = `https://api.ofx.com/PublicSite.ApiService/OFX/spotrate/${segment}/${input.sourceCurrency}/${input.destinationCurrency}/${input.amount}`;
  const request: RequestInit = { signal: AbortSignal.timeout(5_000), redirect: "error", headers: { Accept: "application/json" } };
  const response = await fetcher(endpoint, request);
  if (!response.ok) return null;
  const raw: unknown = await response.json();
  const quote = z.object({
    CustomerRate: z.number().finite().positive(),
    CustomerAmount: z.number().finite().positive(),
    Fee: z.number().finite().nonnegative(),
    DeliveryTime: z.number().finite().nonnegative().nullish(),
    DeliveryCountry: z.string().max(120).nullish(),
  }).safeParse(raw);
  if (!quote.success) return null;
  const { CustomerRate: rate, CustomerAmount: received, Fee: fee, DeliveryTime: days } = quote.data;
  if (Math.abs(received - rate * input.amount) > Math.max(0.05, input.amount * rate * 0.001)) return null;
  // An OFX request specifies two currencies, not a receiving country. In
  // particular a EUR result can describe a UK beneficiary. Keep its FX
  // reference, but never attach the other country's terms or delivery time.
  const destination = input.destinationCountry ?? (context.direction === "receive" ? context.country : null);
  const matchedDelivery = !!destination && !!quote.data.DeliveryCountry &&
    ofxMatchesCountry(quote.data.DeliveryCountry, destination);
  const route = matchedDelivery && corporate ? ofxBusinessRoute(input) : null;
  if (route && destination && fee === route.fee) {
    // The public response carries minimum-amount copy even above the minimum.
    // Never ignore a different message or infer a fee from the FAQ alone.
    const valid = (value: unknown, principal: number) => {
      const checked = z.object({
        CustomerRate: z.number().finite().positive(), CustomerAmount: z.number().finite().positive(),
        Fee: z.number().finite(), DefaultFee: z.number().finite().nonnegative(),
        FeeFreeThreshold: z.number().finite().positive(), Message: z.string().max(140),
        DeliveryCountry: z.string().max(120), DeliveryTime: z.number().int().min(1).max(30),
      }).safeParse(value);
      if (!checked.success) return null;
      const q = checked.data;
      const min = /^Sorry, min\. transfer amount is ([A-Z]{3}) (\d+(?:\.\d+)?)$/.exec(q.Message.trim());
      if (!min || min[1] !== input.sourceCurrency || principal < Number(min[2]) ||
          !ofxMatchesCountry(q.DeliveryCountry, destination) || q.Fee !== route.fee ||
          q.Fee !== (principal >= q.FeeFreeThreshold ? 0 : q.DefaultFee) ||
          (input.destinationCurrency !== "INR" && Math.round(q.CustomerAmount * 100) / 100 !== q.CustomerAmount) ||
          Math.abs(q.CustomerRate * principal - q.CustomerAmount) > 0.010001) return null;
      return q;
    };
    const principal = Math.round((input.amount - fee) * 100) / 100;
    const initial = valid(raw, input.amount);
    let final = initial;
    if (initial && fee > 0) {
      // The first amount was principal only. Reprice the exact net principal,
      // including any change of rate band, within the original time budget.
      final = null;
      try {
        const net = await fetcher(endpoint.slice(0, endpoint.lastIndexOf("/") + 1) + principal, request);
        if (net.ok) final = valid(await net.json(), principal);
      } catch { /* Keep the original partial reference on timeout. */ }
    }
    if (final) return {
      ...baseRow(), providerSlug: "ofx", providerName: "OFX Business",
      product: { id: route.id, label: "OFX Business · Local " + input.destinationCurrency + " bank payment" },
      senderCountry: origin, requestedProfile: "business", fundingLabel: origin === "US" ? "ACH direct debit" : "Bank transfer",
      observedMethods: { payIn: "", payOut: "Bank deposit" },
      optionScope: { from: input.sourceCurrency, to: input.destinationCurrency, amount: input.amount, profile: "business" },
      rate: final.CustomerRate, feeCurrency: input.sourceCurrency, feeAmount: final.Fee,
      recipientAmount: final.CustomerAmount, costComplete: true, partial: false, missing: [],
      delivery: final.DeliveryTime === 1 ? "1 business day" : "1–" + final.DeliveryTime + " business days",
      observedAt: now.toISOString(), expiresAt: new Date(now.getTime() + 5 * 60_000).toISOString(),
      notes: ["Public corporate rate for a local bank payment. OFX confirms your account rate at booking. Other banks may charge separately."],
      source: { label: "OFX Business transfers to " + route.destination, url: route.page },
    };
  }
  const otherMarket = !!destination && !!quote.data.DeliveryCountry?.trim() && !matchedDelivery;
  const recipientAmount = otherMarket ? received : normalizeFeeOnTopPayout(received, input.amount, fee, rate);
  if (!recipientAmount) return null;
  return {
    ...baseRow(),
    senderCountry: origin,
    feeCurrency: input.sourceCurrency,
    providerSlug: "ofx",
    providerName: corporate ? "OFX Business" : "OFX",
    product: { id: `ofx:${origin.toLowerCase()}-${input.destinationCurrency.toLowerCase()}${corporate ? "-corporate" : ""}`, label: corporate ? `${cfg.label} (business)` : cfg.label },
    rate,
    recipientAmount,
    feeAmount: otherMarket ? null : fee,
    delivery: matchedDelivery && days && Number.isInteger(days) && days <= 30 ? (days === 1 ? "1 business day" : `1–${Math.round(days)} business days`) : null,
    costComplete: false,
    ...(otherMarket ? { paymentMethods: [] } : { feeBreakdown: "OFX fee added to the transfer principal" }),
    observedAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + 5 * 60_000).toISOString(),
    missing: [otherMarket ? "OFX returned a different destination. Check the local payout fee and bank delivery time."
      : "Rate and charges for your chosen funding method and account."],
    notes: otherMarket ? ["Currency conversion before charges. The calculator used a different delivery country."] : [`OFX’s ${corporate ? "corporate" : "public"} calculator returns an amount-specific customer rate and provider fee. Custom account rates and any third-party intermediary bank wire charges are confirmed separately.`],
    source: { label: corporate ? "OFX corporate public calculator" : "OFX public calculator", url: cfg.site },
  };
}

const WR_ORIGINS: Record<string, string> = {
  US: "USD", GB: "GBP", CA: "CAD", AU: "AUD", NZ: "NZD", SG: "SGD", CH: "CHF",
  DE: "EUR", FR: "EUR", ES: "EUR", IT: "EUR", NL: "EUR", IE: "EUR", BE: "EUR", PT: "EUR", AT: "EUR", FI: "EUR",
  SE: "SEK", NO: "NOK", DK: "DKK",
};
const WR_TARGETS: Record<string, string> = {
  IN: "INR", PH: "PHP", PK: "PKR", BD: "BDT", NP: "NPR", LK: "LKR",
  NG: "NGN", GH: "GHS", KE: "KES", UG: "UGX", TZ: "TZS", RW: "RWF", ZA: "ZAR", EG: "EGP", MA: "MAD",
  CM: "XAF", SN: "XOF", CI: "XOF", ET: "ETB",
  MX: "MXN", CO: "COP", BR: "BRL", PE: "PEN", CL: "CLP", DO: "DOP", GT: "GTQ", HN: "HNL", JM: "JMD",
  VN: "VND", ID: "IDR", MY: "MYR", TH: "THB", SG: "SGD",
  DE: "EUR", FR: "EUR", ES: "EUR", IT: "EUR", NL: "EUR", IE: "EUR", PT: "EUR", GB: "GBP", US: "USD", CA: "CAD", AU: "AUD", NZ: "NZD", AE: "AED",
};
const wrGenericCalc = z.object({
  data: z.object({ createCalculation: z.object({
    errors: z.tuple([]),
    calculation: z.object({
      send: z.object({ currency: z.string(), amount: z.number().finite().positive() }),
      receive: z.object({ currency: z.string(), amount: z.number().finite().positive() }),
      rounding: z.object({ receiveRoundingSeed: z.number().finite().positive().max(100) }).optional(),
      exchangeRate: z.object({ value: z.number().finite().positive() }),
      informativeSummary: z.object({
        fee: z.object({ value: z.object({ amount: z.number().finite().nonnegative(), currency: z.string() }) }),
        totalToPay: z.object({ amount: z.number().finite().positive() }),
      }),
    }),
  }) }),
});

/** Multi-corridor WorldRemit GraphQL bank-deposit calculator (21/34 corridors verified live HTTP 200 on 2026-11-26). */
export async function worldRemitPublicPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date): Promise<PriceRow | null> {
  const context = input.context;
  if (!context || context.profile !== "personal" || context.purpose !== "personal") return null;
  if (context.paymentMethod && !["local_bank", "transfer_service"].includes(context.paymentMethod)) return null;
  const originEntries = Object.entries(WR_ORIGINS).filter(([, ccy]) => ccy === input.sourceCurrency);
  const representativeEuOrigin = context.direction === "receive" && input.sourceCurrency === "EUR" && originEntries.length > 1;
  const origin = context.direction === "send"
    ? originEntries.find(([code]) => code === context.country)?.[0]
    : originEntries.length === 1
      ? originEntries[0]?.[0]
      : representativeEuOrigin
        ? (originEntries.find(([code]) => code === "DE") ?? originEntries[0])?.[0]
        : undefined;
  if (!origin) return null;
  const targetMatches = Object.entries(WR_TARGETS).filter(([, ccy]) => ccy === input.destinationCurrency);
  const destCountry = input.destinationCountry
    ?? (context.direction === "receive" ? context.country : targetMatches.length === 1 ? targetMatches[0]?.[0] : undefined);
  if (!destCountry || WR_TARGETS[destCountry] !== input.destinationCurrency) return null;
  // US->IN is already fetched by usBankRemittanceRows; skip duplicate call here.
  if (origin === "US" && destCountry === "IN") return null;

  const query = `mutation createCalculation($amount: BigDecimal!, $sendCountry: CountryCode!, $sendCurrency: CurrencyCode!, $receiveCountry: CountryCode!, $receiveCurrency: CurrencyCode!) {
    createCalculation(calculationInput: {
      amount: $amount, type: SEND, send: { country: $sendCountry, currency: $sendCurrency },
      receive: { country: $receiveCountry, currency: $receiveCurrency }, payOutMethodCode: "BNK", correspondentId: ""
    }) {
      calculation {
        send { currency amount } receive { currency amount } rounding { receiveRoundingSeed }
        exchangeRate { value }
        informativeSummary { fee { value { currency amount } } totalToPay { amount } }
      }
      errors { __typename }
    }
  }`;
  const response = await fetcher("https://api.worldremit.com/graphql", {
    method: "POST", signal: AbortSignal.timeout(5_000), redirect: "error",
    headers: { "Content-Type": "application/json", "x-wr-platform": "Web", "x-wr-requestid": crypto.randomUUID() },
    body: JSON.stringify({
      operationName: "createCalculation", query,
      variables: { amount: input.amount, sendCountry: origin, sendCurrency: input.sourceCurrency, receiveCountry: destCountry, receiveCurrency: input.destinationCurrency },
    }),
  });
  if (!response.ok) return null;
  const parsed = wrGenericCalc.safeParse(await response.json());
  if (!parsed.success) return null;
  const calc = parsed.data.data.createCalculation.calculation;
  const { send, receive, exchangeRate, informativeSummary } = calc;
  const fee = informativeSummary.fee.value;
  const seed = calc.rounding?.receiveRoundingSeed ?? 1;
  if (send.currency !== input.sourceCurrency || receive.currency !== input.destinationCurrency || fee.currency !== input.sourceCurrency || Math.abs(send.amount - input.amount) > 0.011
    || Math.abs(informativeSummary.totalToPay.amount - input.amount - fee.amount) > 0.05
    || Math.abs(receive.amount - input.amount * exchangeRate.value) > Math.max(seed / 2 + 0.05, receive.amount * 0.002)) return null;
  const recipientAmount = normalizeFeeOnTopPayout(receive.amount, input.amount, fee.amount, exchangeRate.value);
  if (!recipientAmount) return null;
  return {
    ...baseRow(),
    senderCountry: origin,
    feeCurrency: fee.currency,
    providerSlug: "world-remit",
    providerName: "WorldRemit",
    observedMethods: { payIn: "", payOut: "Bank deposit" },
    product: { id: `world-remit:${origin.toLowerCase()}-${destCountry.toLowerCase()}-deposit`, label: "WorldRemit · bank deposit" },
    rate: exchangeRate.value,
    recipientAmount,
    feeAmount: fee.amount,
    feeBreakdown: "Published preview fee added to the transfer principal",
    costComplete: false,
    observedAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + 5 * 60_000).toISOString(),
    missing: ["Final price for the payer’s funding method."],
    notes: [
      "WorldRemit’s public calculator prices bank deposit before the payer chooses how to fund the transfer. Confirm the funding method and final fee at checkout.",
      ...(representativeEuOrigin ? [`Quoted using representative Eurozone origin ${origin === "DE" ? "Germany (DE)" : origin}.`] : []),
    ],
    source: { label: "WorldRemit public calculator", url: "https://www.worldremit.com/" },
  };
}

const REMITLY_ORIGINS: Record<string, { iso3: string; currency: string; path: string }> = {
  US: { iso3: "USA", currency: "USD", path: "us" },
  GB: { iso3: "GBR", currency: "GBP", path: "gb" },
  CA: { iso3: "CAN", currency: "CAD", path: "ca" },
  AU: { iso3: "AUS", currency: "AUD", path: "au" },
  NZ: { iso3: "NZL", currency: "NZD", path: "nz" },
  AE: { iso3: "ARE", currency: "AED", path: "ae" },
  SG: { iso3: "SGP", currency: "SGD", path: "sg" },
  JP: { iso3: "JPN", currency: "JPY", path: "jp" },
  CH: { iso3: "CHE", currency: "CHF", path: "ch" },
  DE: { iso3: "DEU", currency: "EUR", path: "de" },
  FR: { iso3: "FRA", currency: "EUR", path: "fr" },
  ES: { iso3: "ESP", currency: "EUR", path: "es" },
  IT: { iso3: "ITA", currency: "EUR", path: "it" },
  NL: { iso3: "NLD", currency: "EUR", path: "nl" },
  IE: { iso3: "IRL", currency: "EUR", path: "ie" },
  BE: { iso3: "BEL", currency: "EUR", path: "be" },
  PT: { iso3: "PRT", currency: "EUR", path: "pt" },
  AT: { iso3: "AUT", currency: "EUR", path: "at" },
  FI: { iso3: "FIN", currency: "EUR", path: "fi" },
  SE: { iso3: "SWE", currency: "SEK", path: "se" },
  NO: { iso3: "NOR", currency: "NOK", path: "no" },
  DK: { iso3: "DNK", currency: "DKK", path: "dk" },
  PL: { iso3: "POL", currency: "PLN", path: "pl" },
};
const REMITLY_TARGETS: Record<string, { iso3: string; currency: string; slug: string }> = {
  IN: { iso3: "IND", currency: "INR", slug: "india" },
  PH: { iso3: "PHL", currency: "PHP", slug: "philippines" },
  MX: { iso3: "MEX", currency: "MXN", slug: "mexico" },
  PK: { iso3: "PAK", currency: "PKR", slug: "pakistan" },
  BD: { iso3: "BGD", currency: "BDT", slug: "bangladesh" },
  NP: { iso3: "NPL", currency: "NPR", slug: "nepal" },
  LK: { iso3: "LKA", currency: "LKR", slug: "sri-lanka" },
  KE: { iso3: "KEN", currency: "KES", slug: "kenya" },
  GH: { iso3: "GHA", currency: "GHS", slug: "ghana" },
  NG: { iso3: "NGA", currency: "NGN", slug: "nigeria" },
  UG: { iso3: "UGA", currency: "UGX", slug: "uganda" },
  TZ: { iso3: "TZA", currency: "TZS", slug: "tanzania" },
  SN: { iso3: "SEN", currency: "XOF", slug: "senegal" },
  CI: { iso3: "CIV", currency: "XOF", slug: "cote-divoire" },
  ZA: { iso3: "ZAF", currency: "ZAR", slug: "south-africa" },
  MA: { iso3: "MAR", currency: "MAD", slug: "morocco" },
  RW: { iso3: "RWA", currency: "RWF", slug: "rwanda" },
  CM: { iso3: "CMR", currency: "XAF", slug: "cameroon" },
  VN: { iso3: "VNM", currency: "VND", slug: "vietnam" },
  ID: { iso3: "IDN", currency: "IDR", slug: "indonesia" },
  TH: { iso3: "THA", currency: "THB", slug: "thailand" },
  MY: { iso3: "MYS", currency: "MYR", slug: "malaysia" },
  SG: { iso3: "SGP", currency: "SGD", slug: "singapore" },
  CN: { iso3: "CHN", currency: "CNY", slug: "china" },
  BR: { iso3: "BRA", currency: "BRL", slug: "brazil" },
  CO: { iso3: "COL", currency: "COP", slug: "colombia" },
  PE: { iso3: "PER", currency: "PEN", slug: "peru" },
  CL: { iso3: "CHL", currency: "CLP", slug: "chile" },
  AR: { iso3: "ARG", currency: "ARS", slug: "argentina" },
  GT: { iso3: "GTM", currency: "GTQ", slug: "guatemala" },
  HN: { iso3: "HND", currency: "HNL", slug: "honduras" },
  JM: { iso3: "JAM", currency: "JMD", slug: "jamaica" },
  DO: { iso3: "DOM", currency: "DOP", slug: "dominican-republic" },
  DE: { iso3: "DEU", currency: "EUR", slug: "germany" },
  FR: { iso3: "FRA", currency: "EUR", slug: "france" },
  ES: { iso3: "ESP", currency: "EUR", slug: "spain" },
  IT: { iso3: "ITA", currency: "EUR", slug: "italy" },
  NL: { iso3: "NLD", currency: "EUR", slug: "netherlands" },
  IE: { iso3: "IRL", currency: "EUR", slug: "ireland" },
  BE: { iso3: "BEL", currency: "EUR", slug: "belgium" },
  PT: { iso3: "PRT", currency: "EUR", slug: "portugal" },
  PL: { iso3: "POL", currency: "PLN", slug: "poland" },
  RO: { iso3: "ROU", currency: "RON", slug: "romania" },
  TR: { iso3: "TUR", currency: "TRY", slug: "turkey" },
  GB: { iso3: "GBR", currency: "GBP", slug: "united-kingdom" },
  AU: { iso3: "AUS", currency: "AUD", slug: "australia" },
  CA: { iso3: "CAN", currency: "CAD", slug: "canada" },
  US: { iso3: "USA", currency: "USD", slug: "united-states" },
  EG: { iso3: "EGY", currency: "EGP", slug: "egypt" },
  // Expanded global destinations verified live HTTP 200 on api.remitly.com/v3/calculator/estimate (2026-12-06)
  AE: { iso3: "ARE", currency: "AED", slug: "united-arab-emirates" },
  JP: { iso3: "JPN", currency: "JPY", slug: "japan" },
  KR: { iso3: "KOR", currency: "KRW", slug: "south-korea" },
  NZ: { iso3: "NZL", currency: "NZD", slug: "new-zealand" },
  SA: { iso3: "SAU", currency: "SAR", slug: "saudi-arabia" },
  QA: { iso3: "QAT", currency: "QAR", slug: "qatar" },
  BH: { iso3: "BHR", currency: "BHD", slug: "bahrain" },
  JO: { iso3: "JOR", currency: "JOD", slug: "jordan" },
  IL: { iso3: "ISR", currency: "ILS", slug: "israel" },
  SE: { iso3: "SWE", currency: "SEK", slug: "sweden" },
  DK: { iso3: "DNK", currency: "DKK", slug: "denmark" },
  CZ: { iso3: "CZE", currency: "CZK", slug: "czech-republic" },
  HU: { iso3: "HUN", currency: "HUF", slug: "hungary" },
  // Expanded global & emerging destinations verified live HTTP 200 on api.remitly.com/v3/calculator/estimate (2026-12-19)
  DZ: { iso3: "DZA", currency: "DZD", slug: "algeria" },
  BW: { iso3: "BWA", currency: "BWP", slug: "botswana" },
  ET: { iso3: "ETH", currency: "ETB", slug: "ethiopia" },
  MW: { iso3: "MWI", currency: "MWK", slug: "malawi" },
  ZM: { iso3: "ZMB", currency: "ZMW", slug: "zambia" },
  MU: { iso3: "MUS", currency: "MUR", slug: "mauritius" },
  TN: { iso3: "TUN", currency: "TND", slug: "tunisia" },
  BO: { iso3: "BOL", currency: "BOB", slug: "bolivia" },
  PY: { iso3: "PRY", currency: "PYG", slug: "paraguay" },
  UY: { iso3: "URY", currency: "UYU", slug: "uruguay" },
  CR: { iso3: "CRI", currency: "CRC", slug: "costa-rica" },
  AL: { iso3: "ALB", currency: "ALL", slug: "albania" },
  RS: { iso3: "SRB", currency: "RSD", slug: "serbia" },
  GE: { iso3: "GEO", currency: "GEL", slug: "georgia" },
  UA: { iso3: "UKR", currency: "UAH", slug: "ukraine" },
  UZ: { iso3: "UZB", currency: "UZS", slug: "uzbekistan" },
  KW: { iso3: "KWT", currency: "KWD", slug: "kuwait" },
  OM: { iso3: "OMN", currency: "OMR", slug: "oman" },
  KH: { iso3: "KHM", currency: "KHR", slug: "cambodia" },
  HK: { iso3: "HKG", currency: "HKD", slug: "hong-kong" },
  NO: { iso3: "NOR", currency: "NOK", slug: "norway" },
  AT: { iso3: "AUT", currency: "EUR", slug: "austria" },
  CY: { iso3: "CYP", currency: "EUR", slug: "cyprus" },
  EE: { iso3: "EST", currency: "EUR", slug: "estonia" },
  FI: { iso3: "FIN", currency: "EUR", slug: "finland" },
  GR: { iso3: "GRC", currency: "EUR", slug: "greece" },
  HR: { iso3: "HRV", currency: "EUR", slug: "croatia" },
  LT: { iso3: "LTU", currency: "EUR", slug: "lithuania" },
  LU: { iso3: "LUX", currency: "EUR", slug: "luxembourg" },
  LV: { iso3: "LVA", currency: "EUR", slug: "latvia" },
  MT: { iso3: "MLT", currency: "EUR", slug: "malta" },
  SI: { iso3: "SVN", currency: "EUR", slug: "slovenia" },
  SK: { iso3: "SVK", currency: "EUR", slug: "slovakia" },
  EC: { iso3: "ECU", currency: "USD", slug: "ecuador" },
  SV: { iso3: "SLV", currency: "USD", slug: "el-salvador" },
  PA: { iso3: "PAN", currency: "USD", slug: "panama" },
  ZW: { iso3: "ZWE", currency: "USD", slug: "zimbabwe" },
};
const remitlyMultiQuote = z.object({
  estimate: z.object({
    conduit: z.object({
      source_country: z.string().regex(/^[A-Z]{3}$/),
      target_country: z.string().regex(/^[A-Z]{3}$/),
      source_currency: z.object({ alpha3: z.string().regex(/^[A-Z]{3}$/) }),
      target_currency: z.object({ alpha3: z.string().regex(/^[A-Z]{3}$/) }),
    }),
    pay_in_method: z.string(),
    pay_out_method: z.string(),
    send_amount: numberString,
    receive_amount: numberString,
    total_charge_amount: numberString,
    exchange_rate: z.object({
      base_rate: numberString.nullish(),
      promotional_exchange_rate: numberString.nullish(),
      capped_promotional_exchange_rate_amount: numberString.nullish(),
    }),
    fee: z.object({ total_fee_amount: numberString }),
    discount: z.object({ fee_discount_amount: numberString.nullish(), send_discount_amount: numberString.nullish() }).nullish(),
    tax_details: z.array(z.object({ amount: numberString, type: z.string() })).nullish(),
  }),
});

/**
 * Multi-origin Remitly live calculator (UK, Canada, Australia, UAE, Singapore,
 * EU, plus extra US corridors beyond usBankRemittanceRows). Verified live HTTP
 * 200 across GBR, CAN, AUS, ARE, USA on 2026-11-29.
 */
export async function remitlyPublicPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date): Promise<PriceRow | null> {
  const context = input.context;
  if (!context || context.profile !== "personal" || context.purpose !== "personal") return null;
  if (context.paymentMethod && !["local_bank", "transfer_service"].includes(context.paymentMethod)) return null;
  if (remitlyPause.active()) return null;
  const originMatches = Object.entries(REMITLY_ORIGINS).filter(([, cfg]) => cfg.currency === input.sourceCurrency);
  const representativeEuOrigin = context.direction === "receive" && input.sourceCurrency === "EUR" && originMatches.length > 1;
  const originEntry = context.direction === "send"
    ? originMatches.find(([code]) => code === context.country)
    : originMatches.length === 1
      ? originMatches[0]
      : representativeEuOrigin
        ? originMatches.find(([code]) => code === "DE") ?? originMatches[0]
        : undefined;
  if (!originEntry) return null;
  const [originCode, originCfg] = originEntry;

  const targetMatches = Object.entries(REMITLY_TARGETS).filter(([, cfg]) => cfg.currency === input.destinationCurrency);
  const wantedDest = input.destinationCountry ?? (context.direction === "receive" ? context.country : undefined);
  const targetEntry = wantedDest
    ? targetMatches.find(([code]) => code === wantedDest)
    : targetMatches.length === 1
      ? targetMatches[0]
      : input.destinationCurrency === "USD"
        ? targetMatches.find(([code]) => code === "US")
        : undefined;
  if (!targetEntry || targetEntry[0] === originCode) return null;
  const [, targetCfg] = targetEntry;

  // US corridors already in usBankRemittanceCorridor are fetched there; avoid duplicate calls.
  if (originCode === "US" && usBankRemittanceCorridor(input) !== null) return null;

  const params = new URLSearchParams({
    conduit: `${originCfg.iso3}:${originCfg.currency}-${targetCfg.iso3}:${targetCfg.currency}`,
    anchor: "SEND",
    amount: String(input.amount),
    purpose: "OTHER",
    customer_segment: "STANDARD",
    customer_recognition: "UNRECOGNIZED",
    strict_promo: "false",
  });
  const response = await fetcher(`https://api.remitly.com/v3/calculator/estimate?${params}`, {
    headers: { Accept: "application/json", "Accept-Language": "en-US" },
    signal: AbortSignal.timeout(4_500),
    redirect: "error",
    cache: "no-store",
  });
  remitlyPause.record(response);
  if (!response.ok) return null;
  const parsed = remitlyMultiQuote.safeParse(await response.json());
  if (!parsed.success) return null;
  const quote = parsed.data.estimate;
  if (quote.conduit.source_country !== originCfg.iso3 || quote.conduit.source_currency.alpha3 !== originCfg.currency
    || quote.conduit.target_country !== targetCfg.iso3 || quote.conduit.target_currency.alpha3 !== targetCfg.currency
    || Math.abs(quote.send_amount - input.amount) > 0.011 || !(quote.receive_amount > 0)) return null;

  const { base_rate: baseRate, promotional_exchange_rate: promoRate, capped_promotional_exchange_rate_amount: cap } = quote.exchange_rate;
  const promoAmount = promoRate ? (cap ? Math.min(input.amount, cap) : input.amount) : 0;
  const remaining = input.amount - promoAmount;
  if (remaining > 0 && !(baseRate && baseRate > 0)) return null;
  const received = promoAmount * (promoRate ?? 0) + remaining * (baseRate ?? 0);
  const grossFee = quote.fee.total_fee_amount;
  const feeDiscount = quote.discount?.fee_discount_amount ?? 0;
  const sendDiscount = quote.discount?.send_discount_amount ?? 0;
  const taxes = quote.tax_details ?? [];
  const tax = taxes.reduce((total, entry) => total + entry.amount, 0);
  const netDelta = Math.round((quote.total_charge_amount - input.amount) * 100) / 100;
  const fee = Math.max(0, Math.round((grossFee + tax - feeDiscount) * 100) / 100);
  const hasPromo = promoAmount > 0 || sendDiscount > 0;
  const tol = Math.max(quote.receive_amount * 0.005, 1);
  if (feeDiscount > grossFee + 0.011 || Math.abs(received - quote.receive_amount) > tol
    || Math.abs(grossFee + tax - feeDiscount - sendDiscount - netDelta) > 0.05) return null;

  const effectiveRate = received / input.amount;
  const recipientAmount = normalizeFeeOnTopPayout(quote.receive_amount, input.amount, fee, effectiveRate);
  if (!recipientAmount) return null;
  const payout = ({ BANK_DEPOSIT: "Bank deposit", CASH_PICKUP: "Cash pickup", MOBILE_MONEY: "Mobile money", DEBIT_CARD: "Debit card deposit" } as Record<string, string>)[quote.pay_out_method]
    ?? "Confirm payout method at checkout";
  const isCardPayIn = ["DEBIT_CARD", "CREDIT_CARD", "DEBIT", "CREDIT"].includes(quote.pay_in_method.toUpperCase());
  const expiresAt = new Date(now.getTime() + 15 * 60_000).toISOString();
  return {
    ...baseRow(),
    senderCountry: originCode,
    paymentMethods: isCardPayIn ? ["card", "transfer_service"] : ["local_bank", "transfer_service"],
    feeCurrency: originCfg.currency,
    providerSlug: "remitly",
    providerName: "Remitly",
    observedMethods: { payIn: quote.pay_in_method, payOut: quote.pay_out_method },
    product: { id: `remitly:${originCode.toLowerCase()}-${targetCfg.currency.toLowerCase()}`, label: hasPromo ? `Remitly · ${originCode} welcome offer` : `Remitly · ${originCode} transfer` },
    recipientAmount,
    feeAmount: fee,
    ...(tax || feeDiscount ? { feeItems: [
      { label: "Provider fee", amount: grossFee },
      ...(feeDiscount ? [{ label: "Fee discount", amount: -feeDiscount }] : []),
      ...taxes.map(entry => ({ label: entry.type.trim() || "Tax", amount: entry.amount, tax: true })),
    ] } : {}),
    rate: effectiveRate,
    observedAt: now.toISOString(),
    expiresAt,
    source: { label: "Remitly public calculator", url: `https://www.remitly.com/${originCfg.path}/en/${targetCfg.slug}/pricing` },
    ...(hasPromo ? { publicOffer: {
      kind: "first_transfer" as const, fundingMethod: quote.pay_in_method, payoutMethod: payout, displayUntil: expiresAt,
      standardRate: baseRate, standardFee: Math.round((grossFee + tax) * 100) / 100,
      ...(sendDiscount > 0 ? { checkoutCredit: sendDiscount } : {}),
    } } : {}),
    ...(tax ? {
      taxIncluded: true,
      taxNote: `Remitly’s total includes ${taxes.map((entry) => `${originCfg.currency} ${entry.amount.toFixed(2)} ${entry.type}`).join(" + ")}.`,
    } : {}),
    notes: [
      `Read from Remitly’s public calculator for ${originCode} (${originCfg.currency}) → ${targetCfg.currency} (pay-in: ${quote.pay_in_method}, payout: ${payout}).`,
      ...(representativeEuOrigin ? [`Quoted using representative Eurozone origin ${originCode === "DE" ? "Germany (DE)" : originCode}.`] : []),
      ...(promoAmount ? ["Includes Remitly’s new-customer welcome rate."] : []),
      ...(sendDiscount > 0 ? [`Includes a first-transfer ${originCfg.currency} ${sendDiscount.toFixed(2)} send discount (total charged ${originCfg.currency} ${quote.total_charge_amount.toFixed(2)}).`] : []),
      ...(promoAmount && remaining > 0 ? [`Welcome rate applied to the first ${originCfg.currency} ${cap}; standard rate applied to the remainder.`] : []),
    ],
  };
}

// Remitly turns away repeat callers. Its last answer to the same question
// stands until that quote expires, with the time it was read.
const remitlyBusinessQuotes = new Map<string, PriceRow>();
registerCacheReset(() => remitlyBusinessQuotes.clear());

/**
 * Remitly Business price for a US company. The request matches the "Everyday
 * rate" view on Remitly's business pages: business customer, promotions off. A
 * quote that still carries an offer, a discount or a tax is not that price.
 */
export async function remitlyBusinessPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date,
  cache = false, fresh = false): Promise<PriceRow | null> {
  const context = input.context;
  const destination = input.destinationCountry;
  const page = remitlyBusinessPage(destination);
  if (!destination || !page || context?.profile !== "business" || context.direction !== "send" || context.country !== "US"
    || input.sourceCurrency !== "USD" || (context.paymentMethod && !["local_bank", "transfer_service"].includes(context.paymentMethod))) return null;
  const target = REMITLY_TARGETS[destination];
  if (target?.currency !== input.destinationCurrency) return null;
  const question = `${destination}:${input.amount}`;
  const lastQuote = () => {
    const row = remitlyBusinessQuotes.get(question);
    return row && !remitlyPause.denied() && Date.parse(row.observedAt) <= now.getTime() &&
      Date.parse(row.expiresAt!) > now.getTime() ? structuredClone(row) : null;
  };
  if (remitlyPause.active()) return lastQuote();

  // After eligibility checks the public request is identical for bank-only
  // and unfiltered searches. Share just the provider answer, never a user's
  // assessment. A temporary failure cannot restart its 15-minute clock.
  const load = () => readRemitlyBusiness(input, fetcher, now, { destination, page, target, question, lastQuote });
  const row = cache ? await shared("remitly:us-business:" + question,
    value => value ? Math.max(0, Math.min(300_000, Date.parse(value.expiresAt!) - Date.now())) : 5_000,
    load, fresh) : await load();
  if (!row || remitlyPause.denied() || Date.parse(row.expiresAt!) <= now.getTime()) return null;
  return cache ? structuredClone(row) : row;
}

async function readRemitlyBusiness(input: PriceCheckInput, fetcher: typeof fetch, now: Date,
  { destination, page, target, question, lastQuote }: {
    destination: string; page: string; target: { iso3: string; currency: string };
    question: string; lastQuote: () => PriceRow | null;
  }): Promise<PriceRow | null> {
  const params = new URLSearchParams({
    conduit: `USA:USD-${target.iso3}:${target.currency}`, anchor: "SEND", amount: String(input.amount), purpose: "OTHER",
    customer_segment: "BUSINESS", customer_recognition: "UNRECOGNIZED", strict_promo: "true",
  });
  const response = await fetcher(`https://api.remitly.com/v3/calculator/estimate?${params}`, {
    headers: { Accept: "application/json", "Accept-Language": "en-US" },
    signal: AbortSignal.timeout(4_500),
    redirect: "error",
    cache: "no-store",
  }).catch((error: unknown) => {
    if (error instanceof TypeError || (error instanceof Error && error.name === "TimeoutError")) return null;
    throw error;
  });
  if (!response) return lastQuote();
  remitlyPause.record(response);
  if ([408, 429, 500, 502, 503, 504].includes(response.status)) return lastQuote();
  // A rejection or a new, invalid response cannot be answered with the
  // previous quote during the next pause. Only discard the in-memory copy.
  remitlyBusinessQuotes.delete(question);
  if (!response.ok) return null;
  const parsed = remitlyMultiQuote.safeParse(await response.json());
  if (!parsed.success) return null;
  const quote = parsed.data.estimate;
  const { base_rate: rate, promotional_exchange_rate: promoRate } = quote.exchange_rate;
  const fee = quote.fee.total_fee_amount;
  if (quote.conduit.source_country !== "USA" || quote.conduit.source_currency.alpha3 !== "USD"
    || quote.conduit.target_country !== target.iso3 || quote.conduit.target_currency.alpha3 !== target.currency
    || quote.send_amount !== input.amount || quote.pay_in_method !== "BANK" || !["BANK_DEPOSIT", ""].includes(quote.pay_out_method)
    || !rate || promoRate || quote.discount?.fee_discount_amount || quote.discount?.send_discount_amount || quote.tax_details?.length
    || Math.abs(quote.total_charge_amount - input.amount - fee) > 0.011
    || Math.abs(quote.receive_amount - input.amount * rate) > Math.max(1, quote.receive_amount * 0.0005)) return null;
  const recipientAmount = normalizeFeeOnTopPayout(quote.receive_amount, input.amount, fee, rate);
  if (!recipientAmount) return null;
  const row: PriceRow = {
    ...baseRow(),
    providerSlug: "remitly",
    providerName: "Remitly Business",
    requestedProfile: "business",
    optionScope: { from: input.sourceCurrency, to: input.destinationCurrency, amount: input.amount, profile: "business" },
    observedMethods: { payIn: quote.pay_in_method, payOut: quote.pay_out_method },
    product: { id: `remitly:us-${destination.toLowerCase()}-business`, label: "Remitly Business · US bank-funded transfer" },
    fundingLabel: "US bank account",
    recipientAmount,
    feeAmount: fee,
    rate,
    observedAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + 15 * 60_000).toISOString(),
    source: { label: "Remitly Business calculator", url: page },
    notes: [
      "This is Remitly’s everyday business rate. New-customer offers are left out.",
      ...(quote.pay_out_method ? [] : ["Remitly publishes one price for every payout method on this route, including a bank account."]),
      ...(destination === "IN" && fee === 0 && input.amount > 1_000 ? ["Remitly says the zero fee to India above USD 1,000 is for a limited time."] : []),
    ],
  };
  // Later steps add the customer's own checks to the row, so keep a clean copy.
  remitlyBusinessQuotes.set(question, structuredClone(row));
  if (remitlyBusinessQuotes.size > 200) remitlyBusinessQuotes.delete(remitlyBusinessQuotes.keys().next().value!);
  return row;
}

/* -------------------------------------------------------------------------- */
/* Multi-origin Xoom (PayPal) public calculator (US/GB/CA/EU -> 40+ markets)  */
/* Verified live HTTP 200 across US, GB, CA, DE -> NG, PK, IN, GH, CO, PE, DE */
/* -------------------------------------------------------------------------- */

const XOOM_ORIGINS: Record<string, { currency: string; locale: string; lang: string }> = {
  US: { currency: "USD", locale: "en-us", lang: "en-US" },
  GB: { currency: "GBP", locale: "en-gb", lang: "en-GB" },
  CA: { currency: "CAD", locale: "en-ca", lang: "en-CA" },
  DE: { currency: "EUR", locale: "en-de", lang: "en-DE" },
  FR: { currency: "EUR", locale: "en-fr", lang: "en-FR" },
  ES: { currency: "EUR", locale: "en-es", lang: "en-ES" },
  IT: { currency: "EUR", locale: "en-it", lang: "en-IT" },
  NL: { currency: "EUR", locale: "en-nl", lang: "en-NL" },
  IE: { currency: "EUR", locale: "en-ie", lang: "en-IE" },
  BE: { currency: "EUR", locale: "en-be", lang: "en-BE" },
  PT: { currency: "EUR", locale: "en-pt", lang: "en-PT" },
  AT: { currency: "EUR", locale: "en-at", lang: "en-AT" },
  FI: { currency: "EUR", locale: "en-fi", lang: "en-FI" },
};
const XOOM_TARGETS: Record<string, { currency: string; path: string; inc: number }> = {
  IN: { currency: "INR", path: "india", inc: 1 },
  PK: { currency: "PKR", path: "pakistan", inc: 1 },
  NG: { currency: "NGN", path: "nigeria", inc: 1 },
  PH: { currency: "PHP", path: "philippines", inc: 0.01 },
  MX: { currency: "MXN", path: "mexico", inc: 1 },
  BD: { currency: "BDT", path: "bangladesh", inc: 0.01 },
  NP: { currency: "NPR", path: "nepal", inc: 0.01 },
  LK: { currency: "LKR", path: "sri-lanka", inc: 1 },
  KE: { currency: "KES", path: "kenya", inc: 0.01 },
  GH: { currency: "GHS", path: "ghana", inc: 0.01 },
  UG: { currency: "UGX", path: "uganda", inc: 1 },
  TZ: { currency: "TZS", path: "tanzania", inc: 1 },
  RW: { currency: "RWF", path: "rwanda", inc: 1 },
  CM: { currency: "XAF", path: "cameroon", inc: 1 },
  ZA: { currency: "ZAR", path: "south-africa", inc: 0.01 },
  EG: { currency: "EGP", path: "egypt", inc: 0.01 },
  MA: { currency: "MAD", path: "morocco", inc: 0.01 },
  BR: { currency: "BRL", path: "brazil", inc: 0.01 },
  CO: { currency: "COP", path: "colombia", inc: 1 },
  PE: { currency: "PEN", path: "peru", inc: 0.01 },
  CL: { currency: "CLP", path: "chile", inc: 1 },
  DO: { currency: "DOP", path: "dominican-republic", inc: 1 },
  GT: { currency: "GTQ", path: "guatemala", inc: 0.01 },
  HN: { currency: "HNL", path: "honduras", inc: 0.01 },
  JM: { currency: "JMD", path: "jamaica", inc: 1 },
  VN: { currency: "VND", path: "vietnam", inc: 100 },
  ID: { currency: "IDR", path: "indonesia", inc: 1 },
  TH: { currency: "THB", path: "thailand", inc: 0.01 },
  MY: { currency: "MYR", path: "malaysia", inc: 0.01 },
  SG: { currency: "SGD", path: "singapore", inc: 0.01 },
  CN: { currency: "CNY", path: "china", inc: 0.01 },
  JP: { currency: "JPY", path: "japan", inc: 1 },
  KR: { currency: "KRW", path: "south-korea", inc: 1 },
  GB: { currency: "GBP", path: "united-kingdom", inc: 0.01 },
  DE: { currency: "EUR", path: "germany", inc: 0.01 },
  FR: { currency: "EUR", path: "france", inc: 0.01 },
  ES: { currency: "EUR", path: "spain", inc: 0.01 },
  IT: { currency: "EUR", path: "italy", inc: 0.01 },
  NL: { currency: "EUR", path: "netherlands", inc: 0.01 },
  IE: { currency: "EUR", path: "ireland", inc: 0.01 },
  PL: { currency: "PLN", path: "poland", inc: 0.01 },
  AU: { currency: "AUD", path: "australia", inc: 0.01 },
  CA: { currency: "CAD", path: "canada", inc: 0.01 },
  // Expanded global destinations verified live HTTP 200 + CSRF on xoom.com (2026-12-06)
  AE: { currency: "AED", path: "united-arab-emirates", inc: 0.01 },
  NZ: { currency: "NZD", path: "new-zealand", inc: 0.01 },
  CH: { currency: "CHF", path: "switzerland", inc: 0.01 },
  HK: { currency: "HKD", path: "hong-kong", inc: 0.01 },
  SE: { currency: "SEK", path: "sweden", inc: 0.01 },
  NO: { currency: "NOK", path: "norway", inc: 0.01 },
  DK: { currency: "DKK", path: "denmark", inc: 0.01 },
  CZ: { currency: "CZK", path: "czech-republic", inc: 0.01 },
  HU: { currency: "HUF", path: "hungary", inc: 1 },
  RO: { currency: "RON", path: "romania", inc: 0.01 },
  TR: { currency: "TRY", path: "turkey", inc: 0.01 },
  QA: { currency: "QAR", path: "qatar", inc: 0.01 },
  IL: { currency: "ILS", path: "israel", inc: 0.01 },
  // Expanded global & emerging destinations verified live HTTP 200 + CSRF on xoom.com (2026-12-19)
  DZ: { currency: "DZD", path: "algeria", inc: 0.01 },
  ET: { currency: "ETB", path: "ethiopia", inc: 1 },
  MW: { currency: "MWK", path: "malawi", inc: 1 },
  MZ: { currency: "MZN", path: "mozambique", inc: 0.01 },
  MU: { currency: "MUR", path: "mauritius", inc: 0.01 },
  SN: { currency: "XOF", path: "senegal", inc: 1 },
  TN: { currency: "TND", path: "tunisia", inc: 0.01 },
  ZM: { currency: "ZMW", path: "zambia", inc: 0.01 },
  AR: { currency: "ARS", path: "argentina", inc: 1 },
  BO: { currency: "BOB", path: "bolivia", inc: 0.01 },
  CR: { currency: "CRC", path: "costa-rica", inc: 1 },
  EC: { currency: "USD", path: "ecuador", inc: 0.01 },
  PY: { currency: "PYG", path: "paraguay", inc: 1 },
  SV: { currency: "USD", path: "el-salvador", inc: 0.01 },
  UY: { currency: "UYU", path: "uruguay", inc: 0.01 },
  AM: { currency: "AMD", path: "armenia", inc: 1 },
  AZ: { currency: "AZN", path: "azerbaijan", inc: 0.01 },
  GE: { currency: "GEL", path: "georgia", inc: 0.01 },
  IS: { currency: "ISK", path: "iceland", inc: 1 },
  KZ: { currency: "KZT", path: "kazakhstan", inc: 1 },
  UA: { currency: "UAH", path: "ukraine", inc: 0.01 },
  UZ: { currency: "UZS", path: "uzbekistan", inc: 1 },
  BH: { currency: "BHD", path: "bahrain", inc: 0.01 },
  JO: { currency: "JOD", path: "jordan", inc: 0.01 },
  OM: { currency: "OMR", path: "oman", inc: 0.01 },
  KH: { currency: "KHR", path: "cambodia", inc: 1 },
  AT: { currency: "EUR", path: "austria", inc: 0.01 },
  BE: { currency: "EUR", path: "belgium", inc: 0.01 },
  CY: { currency: "EUR", path: "cyprus", inc: 0.01 },
  EE: { currency: "EUR", path: "estonia", inc: 0.01 },
  FI: { currency: "EUR", path: "finland", inc: 0.01 },
  GR: { currency: "EUR", path: "greece", inc: 0.01 },
  HR: { currency: "EUR", path: "croatia", inc: 0.01 },
  LT: { currency: "EUR", path: "lithuania", inc: 0.01 },
  LU: { currency: "EUR", path: "luxembourg", inc: 0.01 },
  LV: { currency: "EUR", path: "latvia", inc: 0.01 },
  MT: { currency: "EUR", path: "malta", inc: 0.01 },
  PT: { currency: "EUR", path: "portugal", inc: 0.01 },
  SI: { currency: "EUR", path: "slovenia", inc: 0.01 },
  SK: { currency: "EUR", path: "slovakia", inc: 0.01 },
};
const xoomMultiResponse = z.object({
  sourceCurrency: z.string().regex(/^[A-Z]{3}$/),
  destinationCurrency: z.string().regex(/^[A-Z]{3}$/),
  destinationCountry: z.string().regex(/^[A-Z]{2}$/),
  validations: z.array(z.unknown()).optional(),
  quote: z.object({ pricing: z.array(z.object({
    paymentType: z.object({ type: z.string() }),
    disbursementType: z.string(),
    validations: z.array(z.unknown()).optional(),
    sendAmount: xoomMoney,
    receiveAmount: xoomMoney,
    feeAmount: xoomMoney,
    fxRate: z.object({ rate: numberString }),
    tags: z.array(z.object({ type: z.string() })).nullish(),
  })) }),
});
const XOOM_PAYOUT_ORDER = ["DEPOSIT", "UPI_DEPOSIT", "CARD_DEPOSIT", "MOBILE_WALLET", "PICKUP"];
const XOOM_PAYOUT_LABEL: Record<string, string> = {
  DEPOSIT: "Bank deposit",
  UPI_DEPOSIT: "UPI deposit",
  CARD_DEPOSIT: "Debit card deposit",
  MOBILE_WALLET: "Mobile wallet",
  PICKUP: "Cash pickup",
};
const XOOM_PAYIN_ORDER = ["ACH", "PAYPAL_BALANCE", "DEBIT_CARD"];
const XOOM_PAYIN_LABEL: Record<string, string> = {
  ACH: "Bank account",
  PAYPAL_BALANCE: "PayPal balance",
  DEBIT_CARD: "Debit card",
};

/** Multi-origin Xoom live calculator (GB, CA, EU, plus US destinations beyond usBankRemittanceCorridor). */
export async function xoomPublicPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date): Promise<PriceRow | null> {
  const context = input.context;
  if (!context || context.profile !== "personal" || context.purpose !== "personal") return null;
  if (context.paymentMethod && !["local_bank", "transfer_service"].includes(context.paymentMethod)) return null;

  const originMatches = Object.entries(XOOM_ORIGINS).filter(([, cfg]) => cfg.currency === input.sourceCurrency);
  const representativeEuOrigin = context.direction === "receive" && input.sourceCurrency === "EUR" && originMatches.length > 1;
  const originEntry = context.direction === "send"
    ? originMatches.find(([code]) => code === context.country)
    : originMatches.length === 1
      ? originMatches[0]
      : representativeEuOrigin
        ? originMatches.find(([code]) => code === "DE") ?? originMatches[0]
        : undefined;
  if (!originEntry) return null;
  const [originCode, originCfg] = originEntry;

  // US corridors already in usBankRemittanceCorridor are fetched there; avoid duplicate calls.
  if (originCode === "US" && usBankRemittanceCorridor(input) !== null) return null;

  const targetMatches = Object.entries(XOOM_TARGETS).filter(([, cfg]) => cfg.currency === input.destinationCurrency);
  const wantedDest = input.destinationCountry ?? (context.direction === "receive" ? context.country : undefined);
  const targetEntry = wantedDest
    ? targetMatches.find(([code]) => code === wantedDest)
    : targetMatches.length === 1 ? targetMatches[0] : undefined;
  if (!targetEntry || targetEntry[0] === originCode) return null;
  const [destCountry, targetCfg] = targetEntry;

  const sourceUrl = `${xoomOrigin}/${targetCfg.path}/send-money?locale=${originCfg.locale}`;
  const page = await fetcher(sourceUrl, { signal: AbortSignal.timeout(8_000), redirect: "error", cache: "no-store", headers: { "Accept-Language": originCfg.lang } });
  if (!page.ok) return null;
  const cookies = page.headers.getSetCookie().map((header) => header.split(";", 1)[0]);
  await page.body?.cancel().catch(() => {});
  if (!cookies.some((cookie) => cookie?.startsWith("CSRF="))) return null;

  const response = await fetcher(`${xoomOrigin}/wapi/guest-app/remittance`, {
    method: "POST",
    headers: { Cookie: cookies.join("; "), Origin: xoomOrigin, Referer: sourceUrl, Accept: "application/json", "Content-Type": "application/json", "Accept-Language": originCfg.lang },
    body: JSON.stringify({ variables: { sourceCurrency: input.sourceCurrency, destinationCountry: destCountry, destinationCurrency: input.destinationCurrency, amount: String(input.amount), target: "SEND_AMOUNT" } }),
    signal: AbortSignal.timeout(6_000),
    redirect: "error",
    cache: "no-store",
  });
  if (!response.ok) return null;
  const parsed = xoomMultiResponse.safeParse(await response.json());
  if (!parsed.success || parsed.data.sourceCurrency !== input.sourceCurrency || parsed.data.destinationCountry !== destCountry
    || parsed.data.destinationCurrency !== input.destinationCurrency || parsed.data.validations?.length) return null;

  const valid = parsed.data.quote.pricing.filter((item) =>
    !item.validations?.length
    && XOOM_PAYIN_ORDER.includes(item.paymentType.type)
    && XOOM_PAYOUT_ORDER.includes(item.disbursementType)
    && Math.abs(item.sendAmount.rawValue - input.amount) <= 0.011
    && item.sendAmount.currencyCode === input.sourceCurrency
    && item.receiveAmount.currencyCode === input.destinationCurrency
    && item.feeAmount.currencyCode === input.sourceCurrency
    && item.fxRate.rate > 0
    && item.receiveAmount.rawValue > 0);
  if (!valid.length) return null;
  valid.sort((a, b) =>
    XOOM_PAYOUT_ORDER.indexOf(a.disbursementType) - XOOM_PAYOUT_ORDER.indexOf(b.disbursementType)
    || XOOM_PAYIN_ORDER.indexOf(a.paymentType.type) - XOOM_PAYIN_ORDER.indexOf(b.paymentType.type)
    || a.feeAmount.rawValue - b.feeAmount.rawValue);
  const chosen = valid[0]!;
  const tol = Math.max(targetCfg.inc / 2 + 0.05, chosen.receiveAmount.rawValue * 0.002);
  if (Math.abs(input.amount * chosen.fxRate.rate - chosen.receiveAmount.rawValue) > tol) return null;
  const recipientAmount = normalizeFeeOnTopPayout(chosen.receiveAmount.rawValue, input.amount, chosen.feeAmount.rawValue, chosen.fxRate.rate);
  if (!recipientAmount) return null;

  const firstTransfer = chosen.tags?.some((tag) => tag.type === "FIRST_TIME_RATE") ?? false;
  const payInLabel = XOOM_PAYIN_LABEL[chosen.paymentType.type] ?? "Bank account";
  const payOutLabel = XOOM_PAYOUT_LABEL[chosen.disbursementType] ?? "Bank deposit";
  const xoomPaymentMethods: PriceRow["paymentMethods"] = chosen.paymentType.type === "DEBIT_CARD"
    ? ["card", "transfer_service"]
    : chosen.paymentType.type === "PAYPAL_BALANCE"
      ? ["transfer_service"]
      : ["local_bank", "transfer_service"];
  const expiresAt = new Date(now.getTime() + 15 * 60_000).toISOString();
  return {
    ...baseRow(),
    senderCountry: originCode,
    paymentMethods: xoomPaymentMethods,
    feeCurrency: input.sourceCurrency,
    providerSlug: "xoom",
    providerName: "Xoom",
    fundingLabel: payInLabel,
    observedMethods: { payIn: XOOM_PAYIN_LABEL[chosen.paymentType.type] ?? "", payOut: XOOM_PAYOUT_LABEL[chosen.disbursementType] ?? "" },
    product: { id: `xoom:${originCode.toLowerCase()}-${input.destinationCurrency.toLowerCase()}-${chosen.disbursementType.toLowerCase()}`, label: `Xoom · ${payOutLabel}` },
    recipientAmount,
    feeAmount: chosen.feeAmount.rawValue,
    rate: chosen.fxRate.rate,
    observedAt: now.toISOString(),
    expiresAt,
    source: { label: "Xoom public calculator", url: sourceUrl },
    ...(firstTransfer ? { publicOffer: { kind: "first_transfer" as const, fundingMethod: payInLabel, payoutMethod: payOutLabel, displayUntil: expiresAt } } : {}),
    notes: [
      `${payInLabel} funding to ${payOutLabel.toLowerCase()} (${originCode} → ${destCountry}). The transfer fee is charged separately from the amount sent.`,
      ...(representativeEuOrigin ? [`Quoted using representative Eurozone origin ${originCode === "DE" ? "Germany (DE)" : originCode}.`] : []),
      firstTransfer ? "The FX rate is for an eligible first transfer." : "Confirm the applicable rate, payout option and any offer at checkout.",
    ],
  };
}
