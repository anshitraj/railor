import type { PriceCheckInput, PriceRow } from "../pricing.js";
import { htmlToText } from "../web-check.js";
import { calculatorPause } from "./calculator-pause.js";
import { shared } from "./shared-cache.js";

export const ALAAN_BUSINESS = "https://www.alaan.com/superpay";
const destinations = new Map([
  ["INR", "IN"], ["PHP", "PH"], ["PKR", "PK"], ["EGP", "EG"],
  ["BDT", "BD"], ["GBP", "GB"], ["USD", "US"], ["EUR", "DE"],
]);
const ageLimit = 30 * 60_000;
const pause = calculatorPause();

// Only the outbound UAE pages identify the company's own price including
// its margin. Reverse rates and third-currency crosses are indicative.
export function alaanBusinessRoute(input: PriceCheckInput) {
  const { sourceCurrency, destinationCurrency: to, destinationCountry, context, amount } = input;
  if (sourceCurrency !== "AED" || !destinationCountry || destinations.get(to) !== destinationCountry ||
      context?.country !== "AE" || context.direction !== "send" || context.profile !== "business" ||
      context.purpose !== "services" || (context.paymentMethod && context.paymentMethod !== "transfer_service") ||
      !Number.isSafeInteger(amount) || amount < 1 || amount > 10_000) return null;
  return { to, id: "alaan:ae-" + destinationCountry.toLowerCase() + "-superpay",
    url: "https://www.alaan.com/fx-calculator/aed-to-" + to.toLowerCase() };
}

type Board = { observed: number; payouts: Map<number, number> };
const months = "January February March April May June July August September October November December".split(" ");

// Require matching, fully dated rate and table publications. Retrieval time
// can never rescue a cached marketing page or a missing provider timestamp.
function timestamp(text: string): number | null {
  const dated = [...text.matchAll(/\b(\d{1,2}) ([A-Za-z]+) (\d{4}) at (\d{2}):(\d{2}) UTC\b/g)];
  const first = dated[0];
  if (!first || dated.length < 2 || dated.some(entry => entry[0] !== first[0]) ||
      !text.includes("Live rate, as of " + first[0] + ".") || !text.includes("Updated " + first[0] + ".")) return null;
  const month = months.indexOf(first[2]!);
  const day = Number(first[1]), hour = Number(first[4]), minute = Number(first[5]);
  const at = Date.UTC(Number(first[3]), month, day, hour, minute);
  if (month < 0 || day < 1 || new Date(at).getUTCDate() !== day || hour > 23 || minute > 59) return null;
  return at;
}

function readBoard(html: string, to: string): Board | null {
  const text = htmlToText(html).replace(/\s+/g, " ").replaceAll("UTC .", "UTC.");
  const observed = timestamp(text);
  if (observed === null || !/Alaan['’]s business payments product/i.test(text) ||
      !/company['’]s AED account/.test(text) || !/supplier invoices/.test(text) ||
      !/no transfer fee and no correspondent banks/.test(text) ||
      !/sending AED with Alaan today, margin included/.test(text) ||
      /indicative rate derived|introductory rate|first transfer|promotional rate/i.test(text)) return null;
  const rates = [...text.matchAll(/\b1 AED = ([\d.]+) ([A-Z]{3})\b/g)];
  // Several pages print six decimals in the headline and just four in
  // the form. All displayed prices must admit one common underlying rate.
  let low = 0, high = Infinity;
  function consistent(value: number, tolerance: number) {
    low = Math.max(low, value - tolerance);
    high = Math.min(high, value + tolerance);
    return low <= high + 1e-12;
  }
  const mentions = [...rates, ...text.matchAll(/\b1 AED is ([\d.]+) ([A-Z]{3}) as of /g)];
  if (rates.length < 3 || rates.length !== text.split("1 AED = ").length - 1 ||
      !/Rate you get: 1 AED = [\d.]+ [A-Z]{3}\b/.test(text) ||
      !/Transfer fee \$0 with SuperPay currency_exchange Exchange rate 1 AED = [\d.]+ [A-Z]{3}\b/.test(text)) return null;
  for (const [, rate, currency] of mentions) {
    if (!rate || !/^\d{1,4}\.(?:\d{4}|\d{6})$/.test(rate) || currency !== to || !(Number(rate) > 0) ||
        !consistent(Number(rate), 0.5 * 10 ** -rate.split(".")[1]!.length)) return null;
  }
  const section = text.split("AED to " + to + " conversion table AED " + to + " ");
  if (section.length !== 2) return null;
  const halves = section[1]!.split(" " + to + " to AED ");
  if (halves.length < 2) return null;
  // Require all forward deposits to agree, down to their last cent.
  // Return only an exact row, never an interpolation between amounts.
  const items = halves[0]!.trim().split(" ");
  if (items.length < 8 || items.length % 4 !== 0) return null;
  const payouts = new Map<number, number>();
  const grouped = /^(?:[1-9]\d{0,2}(?:,\d{3})*|0)$/;
  let previous = 0;
  for (let i = 0; i < items.length; i += 4) {
    const from = items[i]!, receipt = items[i + 2]!;
    if (!grouped.test(from) || items[i + 1] !== "AED" || items[i + 3] !== to ||
        !grouped.test(receipt.split(".")[0]!) || !/^[\d,]+\.\d{2}$/.test(receipt)) return null;
    const debit = Number(from.replaceAll(",", "")), deposit = Number(receipt.replaceAll(",", ""));
    if (!Number.isSafeInteger(debit) || debit <= previous || !Number.isFinite(deposit) || deposit <= 0 ||
        !consistent(deposit / debit, 0.005 / debit)) return null;
    previous = debit;
    payouts.set(debit, deposit);
  }
  return { observed, payouts };
}

export async function alaanPublicPrice(input: PriceCheckInput, fetcher: typeof fetch, now: Date, cache = false, fresh = false): Promise<PriceRow | null> {
  const route = alaanBusinessRoute(input);
  if (!route || !Number.isFinite(now.getTime()) || pause.active()) return null;
  const { to, url, id } = route;
  const read = async () => {
    try {
      const response = await fetcher(url, { headers: { Accept: "text/html" }, cache: "no-store",
        redirect: "error", signal: AbortSignal.timeout(4_500) });
      pause.record(response);
      if (response.status !== 200 || (response.url && response.url !== url) ||
          !/^text\/html\b/i.test(response.headers.get("content-type") ?? "") ||
          Number(response.headers.get("content-length")) > 600_000) return null;
      const html = await response.text();
      return html.length <= 600_000 ? readBoard(html, to) : null;
    } catch {
      return null;
    }
  };
  // A single public page contains all budgets. Only parsed amounts are
  // shared across requests. Use the published timestamp on every cache hit.
  const board = cache ? await shared("alaan:board:" + to, b => b ? 60_000 : 15_000, read, fresh) : await read();
  if (!board || board.observed > now.getTime() || now.getTime() - board.observed >= ageLimit) return null;
  const recipientAmount = board.payouts.get(input.amount);
  if (!recipientAmount) return null;
  return {
    providerSlug: "alaan", providerName: "Alaan", basis: "live_public", senderCountry: "AE",
    product: { id, label: "Alaan SuperPay · UAE supplier payment" }, requestedProfile: "business",
    optionScope: { from: "AED", to, amount: input.amount, profile: "business" },
    paymentMethods: ["transfer_service"], fundingLabel: "AED balance",
    observedMethods: { payIn: "Balance", payOut: "Bank deposit" },
    source: { label: "Alaan SuperPay business calculator", url },
    observedAt: new Date(board.observed).toISOString(), expiresAt: new Date(board.observed + ageLimit).toISOString(),
    recipientAmount, feeAmount: 0, feeCurrency: "AED", rate: recipientAmount / input.amount, totalCostPct: null,
    partial: true, delivery: "1 business day after approval",
    notes: [
      "The published deposit includes Alaan’s FX margin. The effective rate uses the displayed deposit for this amount.",
      "Pay from an existing company AED balance. Alaan locks the rate after it verifies the beneficiary and invoice. Most transfers arrive the same or next business day.",
    ],
  };
}
