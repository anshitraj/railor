import { z } from "zod";
import type { PriceCheckInput, PriceRow } from "../pricing.js";
import type { BusinessEvidence } from "./business-send.js";
import { calculatorPause } from "./calculator-pause.js";
import { shared } from "./shared-cache.js";

// Public, read-only estimates only. The account connector is unrelated.
// https://poplinmoney.com/ai-assistants/
const endpoint = "https://agents.poplinmoney.com/public";
const quotes = "https://poplinmoney.com/ai-assistants/";
const pricing = "https://poplinmoney.com/pricing/";
const funding = "https://poplinmoney.com/multi-currency-accounts/";
const pause = calculatorPause();
const lifetime = 60_000;
const local = "local bank transfer";

// Incoming funds must come from a domestic payer. Use the supplier's own
// verified receiving details and its own local bank, never a USD wire.
// https://poplinmoney.com/supported-countries/
const payers = {
  USD: ["US", "ACH", .50], GBP: ["GB", "Faster Payments", 0],
  EUR: ["DE", "SEPA", 0], AED: ["AE", "Aani", 5],
} as const;

// get_payout_options reports local limits that can be lower than a quote's
// generic "No limit" field. Enforce those separately. Nepal and Morocco only
// support USD wires. Where multiple local networks share a price, accept
// only the generic bank estimate or a network confirmed by the connector.
const markets = {
  PKR: ["PK", "pakistan", local, 1, 1_000_000],
  BDT: ["BD", "bangladesh", "BEFTN", 1, 999_999_999],
  LKR: ["LK", "sri-lanka", "SLIPS", 1, 5_000_000],
  JPY: ["JP", "japan", "Zengin", 1, 50_000_000],
  PHP: ["PH", "philippines", local, .75, 25_000_000],
  VND: ["VN", "vietnam", local, 1, 499_999_999],
  IDR: ["ID", "indonesia", local, .95, 250_000_000],
  MXN: ["MX", "mexico", "SPEI", .5, Infinity],
  COP: ["CO", "colombia", local, 1.4, 999_999_999],
  BRL: ["BR", "brazil", "Pix", .95, Infinity],
  GHS: ["GH", "ghana", local, .75, 100_000],
  KES: ["KE", "kenya", "PesaLink", .75, 999_999],
  DOP: ["DO", "dominican-republic", "ACH", 1, Infinity],
} as const;
const cent = (n: number) => Math.round(100 * n) / 100 === n;

function route(input: PriceCheckInput) {
  const { sourceCurrency, destinationCurrency, amount, context } = input;
  if (context?.direction !== "send" || context.profile !== "business" || context.purpose !== "services" ||
      (context.paymentMethod && context.paymentMethod !== "local_bank") ||
      !Object.hasOwn(payers, sourceCurrency) || !Object.hasOwn(markets, destinationCurrency) ||
      !(amount >= 100 && amount <= 10_000) || !cent(amount)) return null;
  const from = sourceCurrency as keyof typeof payers, to = destinationCurrency as keyof typeof markets;
  const [country, deposit, fixed] = payers[from];
  const [dest, path, bank, percent, max] = markets[to];
  if (context.country !== country || input.destinationCountry !== dest ||
      (from === "GBP" && to !== "PKR" && to !== "BDT") ||
      (from === "EUR" && to !== "JPY") ||
      (from === "AED" && to !== "PKR" && to !== "PHP")) return null;
  return { from, to, amount, country, deposit, fixed, dest, bank, percent, max,
    url: "https://poplinmoney.com/send/" + path + "/",
    id: "poplin:" + country.toLowerCase() + "-" + dest.toLowerCase() + "-supplier-invoice" };
}
type Route = NonNullable<ReturnType<typeof route>>;

// MCP supplies formatted strings (e.g. thousands separators) and a tier for
// each account type. Never consume generated prose, personal pricing, links
// or any non-standard account offer as a business price.
const number = z.string().max(25).regex(/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,9})?$/)
  .transform(s => Number(s.replaceAll(",", ""))).pipe(z.number().finite().positive().max(1e12));
const dollars = z.string().regex(/^\$[\d.,]+$/).transform(s => s.slice(1)).pipe(number);
const amount = z.object({ amount: number, currency: z.string() });
const tier = z.object({
  account: z.enum(["personal", "business"]), you_send: amount,
  they_receive: amount.extend({ estimate: z.literal(true) }),
  method: z.string(), rate: number,
  fees: z.object({ variable_percent: z.string(), total: z.string(), fixed: z.string() }),
  limits: z.object({ applies_to: z.enum(["received", "sent"]), min: dollars, max: z.literal("No limit") }),
});
const responseSchema = z.object({
  jsonrpc: z.literal("2.0"), id: z.literal(1), error: z.never().optional(),
  result: z.object({ isError: z.literal(false), structuredContent: z.object({
    estimate: z.literal(true), pricing: z.literal("standard"),
    as_of: z.string().datetime(), valid_until: z.string().datetime(),
    tiers: z.array(tier).min(1).max(2), under_minimum: z.array(z.unknown()).max(0),
  }) }),
});

async function quote(fetcher: typeof fetch, name: "get_receive_quote" | "get_send_quote",
  args: Record<string, string>, now: number) {
  if (pause.active()) return null;
  const res = await fetcher(endpoint, {
    method: "POST", credentials: "omit", cache: "no-store", redirect: "error",
    headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
    signal: AbortSignal.timeout(3_000),
  });
  pause.record(res);
  if (res.status !== 200 || !/^application\/json\b/i.test(res.headers.get("content-type") ?? "") ||
      Number(res.headers.get("content-length")) > 16_384) return null;
  const body = await res.text();
  if (body.length > 16_384) return null;
  const parsed = responseSchema.safeParse(JSON.parse(body));
  if (!parsed.success) return null;
  const data = parsed.data.result.structuredContent;
  const observed = Date.parse(data.as_of), expires = Date.parse(data.valid_until);
  const matches = data.tiers.filter(t => t.account === "business");
  if (matches.length !== 1 || observed > now + 10_000 || expires <= now ||
      !(expires > observed && expires - observed <= lifetime)) return null;
  return { ...matches[0]!, observed, expires };
}

// Check the two public business tiers separately. Poplin rounds its displayed
// rate to four places and its fee to cents. Keep the provider's actual net
// amounts, not a payout recalculated from the rounded fee schedule.
async function receive(r: Route, fetcher: typeof fetch, now: number) {
  const q = await quote(fetcher, "get_receive_quote", { currency: r.from, amount: r.amount.toFixed(2) }, now);
  if (!q || q.method !== r.deposit || q.you_send.currency !== r.from || q.you_send.amount !== r.amount ||
      q.they_receive.currency !== "USD" || !cent(q.they_receive.amount) ||
      q.fees.variable_percent !== "0.5%" || q.fees.total !== "Included in the amounts shown" ||
      q.limits.applies_to !== "received" || q.they_receive.amount < q.limits.min ||
      (r.from === "USD" && q.rate !== 1)) return null;
  const usd = q.they_receive.amount, gross = r.amount * q.rate;
  const receiptFee = gross - usd;
  if (!(receiptFee > 0) || Math.abs(receiptFee - (gross * .005 + r.fixed)) >
      .02 + gross * (r.from === "USD" ? .000025 : .0015)) return null;
  return { usd, receiptFee, conversion: q.rate, observed: q.observed, expires: q.expires };
}

type Clock = { observed: number; expires: number };
function reusable(v: Clock | null) {
  return v ? Math.max(0, Math.min(30_000, v.expires - Date.now() - 5_000)) : 5_000;
}

export async function poplinInvoicePrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date,
  cache = false, fresh = false): Promise<PriceRow | null> {
  const r = route(input);
  const time = now.getTime();
  if (!r || pause.active() || !Number.isFinite(time)) return null;
  // The two legs have different cache keys, and only share an answer where
  // the public payload is identical. Neither request contains user identity.
  const deposit = () => receive(r, fetcher, time).catch(() => null);
  const a = cache ? await shared("poplin:in:" + r.from + ":" + r.amount, reusable, deposit, fresh) : await deposit();
  if (!a || a.expires <= time || a.observed > time + 10_000 || pause.active()) return null;
  const withdraw = () => quote(fetcher, "get_send_quote", {
    currency: r.to, country: r.dest, amount: a.usd.toFixed(2), amount_is: "sent",
  }, time).catch(() => null);
  const b = cache ? await shared("poplin:out:" + r.to + ":" + a.usd, reusable, withdraw, fresh) : await withdraw();
  if (!b || pause.denied() || b.method !== r.bank || b.you_send.currency !== "USD" ||
      b.you_send.amount !== a.usd || b.they_receive.currency !== r.to ||
      b.limits.applies_to !== "sent" || a.usd < b.limits.min ||
      b.fees.variable_percent !== r.percent + "%" || b.fees.fixed !== "$1.00") return null;
  const observed = Math.min(a.observed, b.observed), expires = Math.min(a.expires, b.expires);
  if (expires <= time || expires <= Math.max(a.observed, b.observed) || b.observed > time + 10_000) return null;
  const fee = dollars.safeParse(b.fees.total);
  if (!fee.success || fee.data >= a.usd || !cent(fee.data) ||
      Math.abs(fee.data - (1 + a.usd * r.percent / 100)) > .03 + a.usd * .00004) return null;
  const recipientAmount = b.they_receive.amount, unit = r.to === "JPY" || r.to === "VND" ? 1 : .01;
  if (recipientAmount > r.max || (unit === 1 ? !Number.isInteger(recipientAmount) : !cent(recipientAmount)) ||
      Math.abs(recipientAmount - (a.usd - fee.data) * b.rate) >
      unit + b.rate * .011 + a.usd * .0001) return null;

  const rate = a.conversion * b.rate;
  const feeAmount = (a.receiptFee + fee.data) / a.conversion;
  if (!(feeAmount > 0 && feeAmount < r.amount && Number.isFinite(rate))) return null;
  const observedAt = new Date(observed).toISOString();
  return {
    providerSlug: "poplin", providerName: "Poplin · Supplier account",
    product: { id: r.id, label: "Poplin Business · " + r.deposit + " invoice payment" },
    basis: "published", side: "payer", partial: false, totalCostPct: null,
    senderCountry: r.country, paymentMethods: ["local_bank"], fundingLabel: r.deposit,
    optionScope: { from: r.from, to: r.to, amount: r.amount, profile: "business", selection: "published_band" },
    observedMethods: { payIn: r.deposit, payOut: r.bank },
    source: { url: r.url, label: "Poplin local bank payout and limits" },
    rateSource: { url: quotes, label: "Poplin Business receipt and bank payout estimates", observedAt },
    observedAt, expiresAt: new Date(expires).toISOString(),
    rate, feeAmount, feeCurrency: r.from, recipientAmount, delivery: null,
    feeItems: [{ label: "Invoice receipt", amount: a.receiptFee / a.conversion },
      { label: "Bank payout", amount: fee.data / a.conversion }],
    feeBreakdown: "USD " + a.usd.toFixed(2) + " reaches the supplier balance after receipt fees. " +
      "The payout includes a USD " + fee.data.toFixed(2) + " fee. " + r.from + " equivalents use rounded rates.",
    notes: [
      "Pay the supplier’s verified Poplin Business invoice by " + r.deposit + ". The supplier withdraws to its own bank. " +
        "A Poplin balance is a self-custodial wallet, not a bank deposit.",
      "Uses Poplin’s standard business estimates for both steps. The final rate and fees can change before withdrawal.",
      ...(r.to === "PHP" && recipientAmount > 50_000 ? ["Confirm the supplier’s bank accepts PESONet for this amount."] : []),
    ],
  };
}

export function poplinInvoiceEvidence(input: PriceCheckInput, row: PriceRow): BusinessEvidence | null {
  const r = route(input), scope = row.optionScope;
  const duration = Date.parse(row.expiresAt ?? "") - Date.parse(row.observedAt);
  if (!r || row.providerSlug !== "poplin" || row.product?.id !== r.id || row.senderCountry !== r.country ||
      row.basis !== "published" || row.side !== "payer" || row.partial || row.reportedDiscount || row.publicOffer ||
      row.source.url !== r.url || row.rateSource?.url !== quotes || row.rateSource.observedAt !== row.observedAt ||
      !(duration > 0 && duration <= lifetime) || row.fundingLabel !== r.deposit ||
      row.paymentMethods?.length !== 1 || row.paymentMethods[0] !== "local_bank" ||
      row.observedMethods?.payIn !== r.deposit || row.observedMethods.payOut !== r.bank ||
      scope?.selection !== "published_band" || scope.profile !== "business" || scope.from !== r.from ||
      scope.to !== r.to || scope.amount !== r.amount || row.feeCurrency !== r.from || !row.feeAmount ||
      !row.rate || !Number.isFinite(row.rate) || row.rate <= 0 || !row.recipientAmount ||
      !Number.isFinite(row.recipientAmount) || row.recipientAmount <= 0 || row.recipientAmount > r.max ||
      row.feeItems?.length !== 2 || row.feeItems.some(f => !(f.amount > 0) || f.includedInRate) ||
      Math.abs(row.feeItems[0]!.amount + row.feeItems[1]!.amount - row.feeAmount) > 1e-8 ||
      !(row.feeAmount > 0 && row.feeAmount < r.amount) ||
      Math.abs(row.recipientAmount - (r.amount - row.feeAmount) * row.rate) >
        1 + .05 * row.rate + row.recipientAmount * .000025) return null;
  return {
    label: "Poplin standard business receipt and payout fees", url: pricing, reviewedOn: "2026-12-26",
    bankFunding: { label: "Poplin bank details for clients paying suppliers", url: funding },
  };
}
