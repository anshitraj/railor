import { z } from "zod";
import type { PriceCheckInput, PriceRow } from "../pricing.js";
import type { BusinessEvidence } from "./business-send.js";
import { calculatorPause } from "./calculator-pause.js";
import { shared } from "./shared-cache.js";

const bank = "https://gmo-aozora.com/business/service/overseas-remittance/";
const simulator = "https://gmo-aozora.com/assets/business/service/overseas-remittance/index/js/index.js";
const pause = calculatorPause();
const lifetime = 300_000;
const quotes = "https://api.wise.com/v3/quotes/";

// Read the public calculator as text only. Any unrecognised change to the
// bank's yen-side handling, Wise funding option or total requires review.
async function formulaCurrent(fetcher: typeof fetch, cache: boolean, fresh: boolean) {
  async function inspect() {
    try {
      const response = await fetcher(simulator, {
        redirect: "error", cache: "no-store", signal: AbortSignal.timeout(3_500),
      });
      pause.record(response);
      if (!response.ok) return false;
      const text = await response.text();
      if (text.length > 100_000) return false;
      const code = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[\s{;])\/\/[^\n]*/g, "$1").replace(/\s+/g, "");
      const statements = [
        'server_path="' + quotes + '";',
        "if(type=='yen'){amount_fee=parseFloat(amount*0.001);sourceCurrency=\"JPY\";targetCurrency=currency;sourceAmount=parseFloat(amount)-amount_fee;targetAmount=null;}",
        '"url":postCompURL,"method":"POST"', '"sourceAmount":sourceAmount,"targetAmount":targetAmount',
        "if(response.paymentOptions[i].payIn=='BANK_TRANSFER'){",
        "targetAmount=response.paymentOptions[i].targetAmount,",
        "vartransferwise=response.paymentOptions[i].fee.transferwise;",
        "if(type=='yen'){foreign_amount=targetAmount;total_fee=parseInt(amount_fee)+parseInt(transferwise);total_amount=amount;amount_result=amount;}",
      ];
      return statements.every(part => code.includes(part) && code.indexOf(part) === code.lastIndexOf(part));
    } catch { return false; }
  }
  return cache && !fresh ? shared("gmo-aozora:formula", ok => ok ? 21_600_000 : 60_000, inspect) : inspect();
}

function routeFor(input: PriceCheckInput) {
  const { sourceCurrency, destinationCurrency: to, destinationCountry, context, amount } = input;
  const country = to === "USD" ? "US" : to === "GBP" ? "GB" : null;
  // The Japanese bank's non-US dollar routes incur additional SWIFT costs.
  // Only quote budgets with an exact whole-yen handling charge.
  if (sourceCurrency !== "JPY" || !country || country !== destinationCountry ||
      context?.country !== "JP" || context.profile !== "business" || context.direction !== "send" ||
      context.purpose !== "services" || (context.paymentMethod && !["local_bank", "transfer_service"].includes(context.paymentMethod)) ||
      !Number.isSafeInteger(amount) || amount < 1_000 || amount > 1_000_000 || amount % 1_000 !== 0) return null;
  const handling = amount / 1_000;
  return { to, handling, source: amount - handling, id: "gmo-aozora:jp-" + country.toLowerCase() + "-corporate" };
}

const positive = z.number().finite().positive();
const yen = positive.int();
const timestamp = z.string().datetime();
const responseSchema = z.object({
  sourceCurrency: z.literal("JPY"), targetCurrency: z.string(), sourceAmount: yen,
  providedAmountType: z.literal("SOURCE"), status: z.literal("PENDING"),
  rate: positive, createdTime: timestamp, rateTimestamp: timestamp, expirationTime: timestamp,
  rateExpirationTime: timestamp, notices: z.array(z.unknown()).length(0),
  paymentOptions: z.array(z.object({ payIn: z.string() }).passthrough()),
});
const bankOption = z.object({
  payOut: z.literal("BANK_TRANSFER"), disabled: z.literal(false), allowedProfileTypes: z.array(z.string()),
  sourceCurrency: z.literal("JPY"), targetCurrency: z.string(), sourceAmount: yen, targetAmount: positive,
  fee: z.object({ total: yen, transferwise: yen, partner: z.literal(0), discount: z.literal(0), payIn: z.literal(0) }),
});

function validDeposit(principal: number, rate: number, amount: number) {
  return principal > 0 && rate > 0 && amount > 0 && Math.round(amount * 100) / 100 === amount &&
    Math.abs(principal * rate - amount) <= .005001;
}

// Follow the bank's own yen-budget simulator (see simulator above). This is a
// separate corporate bank product. Its quoted Wise principal excludes the bank
// charge, and its local payout already accounts for the Wise transfer fee.
export async function japanSupplierPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date, cache = false, fresh = false): Promise<PriceRow | null> {
  const route = routeFor(input);
  if (!route || pause.active() || !await formulaCurrent(fetcher, cache, fresh) || pause.active()) return null;
  const { to, handling, source, id } = route;
  try {
    const response = await fetcher(quotes, {
      method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5_000),
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ sourceCurrency: "JPY", targetCurrency: to, sourceAmount: source, targetAmount: null }),
    });
    pause.record(response);
    if (!response.ok) return null;
    const q = responseSchema.parse(await response.json());
    const choices = q.paymentOptions.filter(p => p.payIn === "BANK_TRANSFER");
    if (q.targetCurrency !== to || q.sourceAmount !== source || choices.length !== 1) return null;
    const option = bankOption.parse(choices[0]);
    if (option.targetCurrency !== to || option.sourceAmount !== source || !option.allowedProfileTypes.includes("BUSINESS") ||
        option.fee.total !== option.fee.transferwise || !validDeposit(source - option.fee.total, q.rate, option.targetAmount)) return null;
    const at = now.getTime();
    const times = [Date.parse(q.createdTime), Date.parse(q.rateTimestamp)];
    const expires = Math.min(at + lifetime, Math.min(...times) + lifetime, Date.parse(q.expirationTime), Date.parse(q.rateExpirationTime));
    if (!(expires > at) || Math.max(...times) > at + 30_000) return null;
    return {
      providerSlug: "gmo-aozora", providerName: "GMO Aozora Net Bank",
      product: { id, label: "GMO Aozora corporate transfers via Wise" },
      senderCountry: "JP", side: "payer", basis: "live_public", partial: true,
      optionScope: { from: "JPY", to, amount: input.amount, profile: "business" },
      observedMethods: { payIn: "Bank transfer", payOut: "Bank deposit" }, fundingLabel: "Bank transfer",
      paymentMethods: ["local_bank", "transfer_service"], feeCurrency: "JPY", feeAmount: handling + option.fee.total,
      rate: q.rate, recipientAmount: option.targetAmount, totalCostPct: null,
      source: { url: bank, label: "GMO Aozora corporate transfer calculator" },
      observedAt: now.toISOString(), expiresAt: new Date(expires).toISOString(),
      delivery: "0–2 business days",
      notes: ["Requires an approved GMO Aozora corporate yen account. Individuals and sole traders are excluded.",
        "Includes the bank’s 0.1% handling charge and the Wise transfer fee. Wise processes the payout. Confirm the rate when booking."],
    };
  } catch { return null; }
}

export function japanSupplierEvidence(input: PriceCheckInput, row: PriceRow): BusinessEvidence | null {
  const route = routeFor(input);
  const scope = row.optionScope;
  if (!route || row.providerSlug !== "gmo-aozora" || row.basis !== "live_public" || row.side !== "payer" ||
      row.product?.id !== route.id || row.senderCountry !== "JP" || row.source.url !== bank ||
      scope?.profile !== "business" || scope.amount !== input.amount || scope.from !== "JPY" || scope.to !== route.to ||
      row.feeCurrency !== "JPY" || !row.feeAmount || !Number.isSafeInteger(row.feeAmount) || row.feeAmount <= route.handling ||
      !row.rate || !row.recipientAmount || !validDeposit(input.amount - row.feeAmount, row.rate, row.recipientAmount) ||
      row.observedMethods?.payIn !== "Bank transfer" || row.observedMethods.payOut !== "Bank deposit" ||
      row.fundingLabel !== "Bank transfer" || !row.paymentMethods?.includes("local_bank") ||
      !row.expiresAt || row.publicOffer || row.reportedDiscount) return null;
  return { label: "GMO Aozora corporate bank calculator formula", url: simulator, reviewedOn: "2026-12-25",
    bankFunding: { label: "GMO Aozora corporate yen funding and local payouts", url: bank } };
}
