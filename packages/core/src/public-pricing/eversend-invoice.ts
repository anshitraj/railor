import { z } from "zod";
import type { PriceCheckInput, PriceRow } from "../pricing.js";
import type { BusinessEvidence } from "./business-send.js";
import { calculatorPause } from "./calculator-pause.js";
import { shared } from "./shared-cache.js";

const calculator = "https://eversend.co/";
const accounts = "https://eversend.co/business/global-accounts";
const ttl = 30 * 60_000;
const pause = calculatorPause();

// The Business pricing tab links to the calculator for customer FX.
// Only existing, approved supplier accounts can take local invoice deposits.
// https://eversend.co/business/exchange
const payers = { USD: ["US", "ACH", .49], GBP: ["GB", "Faster Payments", .99], EUR: ["DE", "SEPA", .99] } as const;
// The Kenya business page lists different ACH terms. Exclude it until reconciled.
const payouts = { NGN: ["NG", 58], GHS: ["GH", 8] } as const;

function route(input: PriceCheckInput) {
  const { sourceCurrency, destinationCurrency, amount, context } = input;
  if (!Object.hasOwn(payers, sourceCurrency) || !Object.hasOwn(payouts, destinationCurrency) ||
      context?.direction !== "send" || context.profile !== "business" || context.purpose !== "services" ||
      (context.paymentMethod && context.paymentMethod !== "local_bank") || !(amount >= 100 && amount <= 1_000) ||
      Math.round(amount * 100) / 100 !== amount) return null;
  const from = sourceCurrency as keyof typeof payers;
  const to = destinationCurrency as keyof typeof payouts;
  const [country, bank, fixed] = payers[from];
  const [dest, withdrawal] = payouts[to];
  if (country !== context.country || dest !== input.destinationCountry) return null;
  return { from, to, amount, country, bank, dest, withdrawal,
    deposit: Math.max(2, (Math.round(amount * 0.5) + Math.round(fixed * 100)) / 100),
    url: "https://eversend.co/pricing?level=business&region=" + dest.toLowerCase(),
    id: "eversend:" + country.toLowerCase() + "-" + dest.toLowerCase() + "-supplier-invoice" };
}

const value = z.number().finite().positive();
const pair = z.object({ rate: value, mid: value }).strict();
const table = z.object({
  generatedAt: z.string().datetime(),
  source: z.string().startsWith("LIVE https://business-api.eversend.co/exchange-rates/corridors ").includes("customer (post-commission) rate"),
  rates: z.object({ USD: z.unknown(), EUR: z.unknown(), GBP: z.unknown() }),
});

async function read(fetcher: typeof fetch) {
  const response = await fetcher(calculator, { redirect: "error", cache: "no-store", credentials: "omit",
    headers: { Accept: "text/html" }, signal: AbortSignal.timeout(5_000) });
  pause.record(response);
  if (response.status !== 200 || (response.url && response.url !== calculator) ||
      !/^text\/html\b/i.test(response.headers.get("content-type") ?? "") ||
      Number(response.headers.get("content-length")) > 600_000) return null;
  const html = (await response.text()).replaceAll('\\"', '"');
  if (html.length > 600_000) return null;
  // generatedAt belongs to the FX board. Neither the HTML response date
  // nor the local fetch time can extend a stale board.
  const pieces = html.split('"rates":{"generatedAt":');
  if (pieces.length !== 2) return null;
  const fragment = pieces[1]!;
  const end = fragment.indexOf("}}}}");
  if (end === -1) return null;
  const parsed = table.safeParse(JSON.parse('{"generatedAt":' + fragment.slice(0, end + 4)));
  return parsed.success ? parsed.data : null;
}

// Bill the sender in local currency, convert the remaining balance once,
// then withdraw to the supplier's local bank. Do not apply the FX margin twice.
function amounts(r: NonNullable<ReturnType<typeof route>>, rate: number) {
  return {
    feeAmount: r.deposit + r.withdrawal / rate,
    recipientAmount: Math.round(((r.amount - r.deposit) * rate - r.withdrawal) * 100) / 100,
  };
}

export async function eversendInvoicePrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date,
  cache = false, fresh = false): Promise<PriceRow | null> {
  const r = route(input);
  if (!r || pause.active()) return null;
  const load = () => read(fetcher).catch(() => null);
  const board = cache ? await shared("eversend:invoice-board", v => v ? 60_000 : 5_000, load, fresh) : await load();
  if (!board) return null;
  const stamp = Date.parse(board.generatedAt);
  const age = now.getTime() - stamp;
  if (!Number.isFinite(age) || age < 0 || age >= ttl) return null;
  const market = board.rates[r.from];
  if (!market || typeof market !== "object" || !(r.to in market)) return null;
  const match = pair.safeParse((market as Record<string, unknown>)[r.to]);
  if (!match.success) return null;
  const { rate, mid } = match.data;
  if (rate >= mid || rate < mid * .95) return null;
  const totals = amounts(r, rate);
  if (!Number.isFinite(totals.recipientAmount) || totals.recipientAmount <= 0 || totals.feeAmount >= r.amount) return null;
  return {
    providerSlug: "eversend", providerName: "Eversend · Supplier account",
    product: { id: r.id, label: "Eversend Business · " + r.bank + " invoice payment" },
    senderCountry: r.country, side: "payer", basis: "published", partial: false,
    source: { url: r.url, label: "Eversend Business receipt and bank withdrawal fees" },
    rateSource: { url: calculator, label: "Eversend customer FX calculator", observedAt: board.generatedAt },
    observedAt: board.generatedAt, expiresAt: new Date(stamp + ttl).toISOString(),
    rate, ...totals, feeCurrency: r.from, totalCostPct: null, delivery: null,
    optionScope: { from: r.from, to: r.to, amount: r.amount, profile: "business", selection: "published_band" },
    fundingLabel: r.bank, paymentMethods: ["local_bank"],
    feeBreakdown: r.from + " " + r.deposit.toFixed(2) + " to receive the invoice and " +
      r.to + " " + r.withdrawal + " to withdraw to a local bank. FX margin included in the rate.",
    notes: [
      "Only for suppliers with approved Eversend Business Global Account details. Pay the invoice by " + r.bank + ".",
      "Calculated from published fees and the current customer rate. The supplier converts after receipt, so the final payout may change.",
    ],
  };
}

export function eversendInvoiceEvidence(input: PriceCheckInput, row: PriceRow): BusinessEvidence | null {
  const r = route(input), scope = row.optionScope;
  if (!r || row.providerSlug !== "eversend" || row.product?.id !== r.id || row.senderCountry !== r.country ||
      row.source.url !== r.url || row.basis !== "published" || row.side !== "payer" ||
      row.rateSource?.url !== calculator || row.rateSource.observedAt !== row.observedAt ||
      Date.parse(row.expiresAt ?? "") - Date.parse(row.observedAt) !== ttl ||
      row.fundingLabel !== r.bank || row.paymentMethods?.length !== 1 || row.paymentMethods[0] !== "local_bank" ||
      scope?.selection !== "published_band" || scope.profile !== "business" || scope.amount !== r.amount ||
      scope.from !== r.from || scope.to !== r.to || row.feeCurrency !== r.from || row.reportedDiscount || row.publicOffer ||
      !row.rate || !Number.isFinite(row.rate) || row.rate <= 0 || !row.recipientAmount || row.recipientAmount <= 0) return null;
  const totals = amounts(r, row.rate);
  if (row.feeAmount !== totals.feeAmount || row.recipientAmount !== totals.recipientAmount) return null;
  return {
    label: "Eversend Business receipt and withdrawal fees", url: r.url, reviewedOn: "2026-12-25",
    bankFunding: { label: "Eversend Business Global Accounts", url: r.from === "USD"
      ? "https://eversend.co/business/receive-usd/" + (r.to === "GHS" ? "ghana" : "nigeria") : accounts },
  };
}
