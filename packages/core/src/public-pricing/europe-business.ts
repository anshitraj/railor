import { z } from "zod";
import type { PriceCheckInput, PriceRow } from "../pricing.js";
import type { BusinessEvidence } from "./business-send.js";
import { calculatorPause } from "./calculator-pause.js";
import { shared } from "./shared-cache.js";

const page = "https://business.taptapsend.com/signup";
const help = "https://support.taptapsend.com/en/getting-started/what-do-i-need-to-know-about-taptap-send-for-businesses";
const url = "https://business.taptapsend.com/api/v1/public/corridor-prices";
const pause = calculatorPause();
const ttl = 5 * 60_000;

// Only the business calculator's fee-free local deposits. The Bangladesh
// page also lists Pakistan among the individual-only beneficiary markets.
// https://business.taptapsend.com/signup/bd
const recipients = new Map([
  ["GBP", ["GB"]], ["EUR", ["DE", "AT", "BE", "ES", "FR", "GR", "NL", "PT"]],
  ["GHS", ["GH"]], ["NGN", ["NG"]], ["PHP", ["PH"]],
]);

function route(input: PriceCheckInput) {
  const { sourceCurrency: from, destinationCurrency: to, destinationCountry: dest, context, amount } = input;
  if (!dest || !recipients.get(to)?.includes(dest) || from === to ||
      context?.direction !== "send" || context.profile !== "business" || context.purpose !== "services" ||
      (context.paymentMethod && !["local_bank", "transfer_service"].includes(context.paymentMethod)) ||
      !(amount >= 100 && amount <= 1_000) || Math.round(amount * 100) / 100 !== amount) return null;
  const origin = context.country;
  if (from === "EUR" ? !["DE", "FR", "IT"].includes(origin) : from !== "GBP" || origin !== "GB") return null;
  return { from, to, origin, dest, amount, scale: to === "NGN" ? 1 : 100,
    id: "taptap-send:business-" + origin.toLowerCase() + "-" + dest.toLowerCase() };
}

const pair = z.object({
  fromCurrency: z.string(), toCurrency: z.string(), fromCountry: z.string(), toCountry: z.string(),
});
const feeFree = pair.extend({
  toCurrencyScale: z.number().int(),
  exchangeRate: z.string().regex(/^\d+(?:\.\d+)?$/).transform(Number).pipe(z.number().finite().positive()),
  feeSchedule: z.null(),
}).strict();

async function load(fetcher: typeof fetch, time: number) {
  if (pause.active()) return null;
  const response = await fetcher(url, { signal: AbortSignal.timeout(4_000), cache: "no-store",
    headers: { Accept: "application/json" }, redirect: "error", credentials: "omit" });
  pause.record(response);
  if (!response.ok || Number(response.headers.get("content-length")) > 300_000) return null;
  const age = Number(response.headers.get("age") ?? 0);
  const stamp = Date.parse(response.headers.get("date") ?? "");
  if (!Number.isSafeInteger(age) || age < 0 || !Number.isFinite(stamp) || stamp > time + 60_000) return null;
  const observed = Math.min(stamp, time - age * 1000);
  if (time - observed >= ttl) return null;
  const data = z.array(pair.passthrough()).min(1).max(500).safeParse(await response.json());
  return data.success ? { observed, board: data.data } : null;
}

export async function tapBusinessPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date,
  cache = false, fresh = false): Promise<PriceRow | null> {
  const r = route(input);
  if (!r || pause.active()) return null;
  const time = now.getTime();
  const read = () => load(fetcher, time).catch(() => null);
  const result = cache ? await shared("taptap:business-board", v => v ? 45_000 : 5_000, read, fresh) : await read();
  if (!result || time - result.observed >= ttl || result.observed > time + 60_000) return null;
  const rows = result.board.filter(q => q.fromCountry === r.origin && q.toCountry === r.dest &&
    q.fromCurrency === r.from && q.toCurrency === r.to);
  if (rows.length !== 1) return null;
  // A null schedule is explicit on the board and the business widget
  // displays zero fee on these routes. A missing field is not equivalent.
  const parsed = feeFree.safeParse(rows[0]);
  if (!parsed.success || 10 ** parsed.data.toCurrencyScale !== r.scale) return null;
  const rate = parsed.data.exchangeRate;
  const units = Math.round(r.amount * rate * r.scale);
  if (!Number.isSafeInteger(units) || units <= 0) return null;
  return {
    providerSlug: "taptap-send", providerName: "Taptap Send Business", senderCountry: r.origin,
    product: { id: r.id, label: "Taptap Send Business · Local payment" },
    basis: "live_public", side: "payer", partial: true, totalCostPct: null,
    rate, feeAmount: 0, feeCurrency: r.from, recipientAmount: units / r.scale,
    optionScope: { from: r.from, to: r.to, amount: r.amount, profile: "business", selection: "published_band" },
    observedMethods: { payIn: "", payOut: "Bank deposit" }, fundingLabel: "Local bank transfer",
    paymentMethods: ["local_bank", "transfer_service"], delivery: "Usually minutes after funding",
    observedAt: new Date(result.observed).toISOString(), expiresAt: new Date(result.observed + ttl).toISOString(),
    source: { label: "Taptap Send Business calculator", url: page },
    notes: ["Fund your verified business account by free domestic bank transfer. Check the recipient type, limits and final rate before paying. Funding can take an additional working day."],
  };
}

export function tapBusinessEvidence(input: PriceCheckInput, row: PriceRow): BusinessEvidence | null {
  const r = route(input);
  const scope = row.optionScope;
  if (!r || row.providerSlug !== "taptap-send" || row.product?.id !== r.id || row.source.url !== page ||
      row.side !== "payer" || row.senderCountry !== r.origin || row.basis !== "live_public" ||
      scope?.selection !== "published_band" || scope.profile !== "business" || scope.from !== r.from ||
      scope.to !== r.to || scope.amount !== r.amount || row.feeAmount !== 0 || row.feeCurrency !== r.from ||
      row.observedMethods?.payIn !== "" || row.observedMethods.payOut !== "Bank deposit" ||
      row.reportedDiscount || row.publicOffer || !row.rate || !Number.isFinite(row.rate) || row.rate <= 0 ||
      !row.recipientAmount || row.recipientAmount !== Math.round(r.amount * row.rate * r.scale) / r.scale) return null;
  return { label: "Taptap Send Business international payments", url: page, reviewedOn: "2026-12-25",
    bankFunding: { label: "Taptap Send company account funding and destinations", url: help } };
}
