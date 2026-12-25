import { z } from "zod";
import type { PriceCheckInput, PriceRow } from "../pricing.js";
import { calculatorPause } from "./calculator-pause.js";

export const ONEPIP_BUSINESS = "https://onepip.net/business/sg/en/";
const host = "https://onepip.net";
const markets = new Map([["MYR", "MY"], ["INR", "IN"], ["PHP", "PH"], ["IDR", "ID"]]);
const pause = calculatorPause();
const cents = (v: number) => Number.isFinite(v) && Math.round(v * 100) / 100 === v;

export function onepipBusinessRoute(input: PriceCheckInput) {
  const { sourceCurrency, destinationCurrency: to, destinationCountry: country, amount, context } = input;
  if (sourceCurrency !== "SGD" || !country || markets.get(to) !== country || context?.country !== "SG" ||
      context.direction !== "send" || context.profile !== "business" || context.purpose !== "services" ||
      (context.paymentMethod && context.paymentMethod !== "transfer_service") ||
      amount < 100 || amount > 10_000 || !cents(amount)) return null;
  return { to, id: "onepip:sg-" + country.toLowerCase() + "-business" };
}

const amountSchema = z.object({
  fromCurrency: z.literal("SGD"), toCurrency: z.string(),
  fromAmount: z.number().positive().finite(), toAmount: z.number().positive().finite(),
});
const feeSchema = z.object({
  serviceStatus: z.object({ code: z.literal(200), title: z.literal("SUCCESS") }),
  output: z.array(z.object({
    chargeType: z.enum(["Incoming", "Outgoing"]), currencyCode: z.literal("SGD"),
    chargesCurrencyCode: z.literal("SGD"), finalAmount: z.number().finite().nonnegative().refine(cents),
  })).length(2),
});

/** Mirror the public Business page. Only finalAmount is displayed as the fee.
 * Do not infer a local bank method or a guaranteed payout from the calculator. */
export async function onepipPublicPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date): Promise<PriceRow | null> {
  const route = onepipBusinessRoute(input);
  if (!route || pause.active()) return null;
  const { to } = route;
  const signal = AbortSignal.timeout(5_000);
  async function read(path: string, payload?: object): Promise<unknown> {
    if (pause.active() || signal.aborted) return null;
    const response = await fetcher(host + path, {
      signal, redirect: "error", cache: "no-store",
      headers: { Accept: "application/json", ...(payload && { "Content-Type": "application/json; charset=utf-8" }) },
      ...(payload && { method: "POST", body: JSON.stringify(payload) }),
    });
    pause.record(response);
    if (!response.ok || Number(response.headers.get("age")) >= 300) return null;
    return response.json();
  }
  async function price(principal: number) {
    const args = new URLSearchParams({ country: "SG", fromCurrency: "SGD", toCurrency: to,
      fromAmount: String(principal), toAmount: "" });
    const fx = amountSchema.safeParse(await read("/FXRates/GetRateAmount?" + args));
    if (!fx.success || fx.data.fromAmount !== principal || fx.data.toCurrency !== to) return null;
    const payout = fx.data.toAmount;
    const fees = feeSchema.safeParse(await read("/api/Transaction/GetChargesInfo", {
      AmountIHave: principal, AmountIWant: payout, CurrencyIHave: "SGD", CurrencyIWant: to, SelectedCountry: "SG",
    }));
    if (!fees.success) return null;
    const incoming = fees.data.output.find(f => f.chargeType === "Incoming")?.finalAmount;
    const outgoing = fees.data.output.find(f => f.chargeType === "Outgoing")?.finalAmount;
    if (incoming == null || outgoing == null) return null;
    return { payout, incoming, outgoing, fee: Math.round((incoming + outgoing) * 100) / 100 };
  }

  try {
    const initial = await price(input.amount);
    if (!initial || initial.fee >= input.amount) return null;
    // Reserve both charges in the sender's budget. Request the net amount
    // again because crossing a fee or FX band can change either number.
    const principal = Math.round((input.amount - initial.fee) * 100) / 100;
    const net = initial.fee ? await price(principal) : initial;
    if (!net || net.incoming !== initial.incoming || net.outgoing !== initial.outgoing ||
        (initial.fee > 0 && net.payout > initial.payout)) return null;
    return {
      providerSlug: "onepip", providerName: "ONEPIP", senderCountry: "SG", side: "payer",
      product: { id: route.id, label: "ONEPIP Singapore · Business transfer" },
      optionScope: { from: "SGD", to, amount: input.amount, profile: "business" },
      basis: "live_public", partial: true, costComplete: false, paymentMethods: ["transfer_service"],
      recipientAmount: net.payout, rate: net.payout / principal, delivery: null, totalCostPct: null,
      feeCurrency: "SGD", feeAmount: net.fee, feeItems: [
        { label: "Incoming fee", amount: net.incoming }, { label: "Outgoing fee", amount: net.outgoing },
      ],
      source: { label: "ONEPIP Singapore business calculator", url: ONEPIP_BUSINESS },
      observedAt: now.toISOString(), expiresAt: new Date(now.getTime() + 300_000).toISOString(),
      missing: ["Final outgoing fee, payment method and bank charges."],
      notes: ["ONEPIP estimates its outgoing fee. This calculation reserves both fees before conversion. Confirm the account rate and charges before paying."],
    };
  } catch { return null; }
}
