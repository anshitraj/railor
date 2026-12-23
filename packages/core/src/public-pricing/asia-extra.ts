import type { Page } from "playwright-core";
import type { PriceCheckInput, PriceRow } from "../pricing.js";
import { htmlToText } from "../web-check.js";
import { shared } from "./shared-cache.js";

const hour = 3_600_000;
const brastelRates = "https://brastelremit.jp/eng/rates";
const brastelFees = "https://brastelremit.jp/eng/fees";
const gmtCalculator = "https://gmtmoney.com.au/";
const jrfCalculator = "https://www.jpremit.com/feerate";

function eligible(input: PriceCheckInput, origin: string, destination: string) {
  const c = input.context;
  return c?.direction === "send" && c.profile === "personal" && c.purpose === "personal"
    && c.country === origin && (!input.destinationCountry || input.destinationCountry === destination)
    && (!c.paymentMethod || c.paymentMethod === "transfer_service" || c.paymentMethod === "local_bank")
    && Number.isFinite(input.amount) && input.amount > 0;
}

// Preserve observation time when several requests share the same public board.
function publicPage(url: string, now: Date, fetcher: typeof fetch) {
  async function read() {
    const res = await fetcher(url, {
      signal: AbortSignal.timeout(url === brastelFees ? 25_000 : 12_000), cache: "no-store", redirect: "error",
      headers: { Accept: "text/html" },
    });
    if (!res.ok) throw new Error("Public price page unavailable");
    return { html: await res.text(), at: now.getTime() };
  }
  return fetcher === globalThis.fetch ? shared("asia-price:" + url, hour, read) : read();
}

const compact = (html: string) => htmlToText(html).replace(/\s+/g, " ");
const number = (value: string) => Number(value.replaceAll(",", ""));
const fresh = (at: number, now: Date) => at <= now.getTime() && now.getTime() - at < 2 * hour;

// All three calculators are indicative. Processing-time FX and bank charges can
// change the actual payout even when a provider displays its own fee.
function indicative(at: number, fee: number, rate: number, recipientAmount: number, senderCountry: "JP" | "AU") {
  return {
    basis: "live_public", partial: true, costComplete: false, totalCostPct: null,
    observedAt: new Date(at).toISOString(), expiresAt: new Date(at + 2 * hour).toISOString(),
    rate, feeAmount: fee, feeCurrency: senderCountry === "JP" ? "JPY" : "AUD", recipientAmount,
    senderCountry, paymentMethods: ["local_bank", "transfer_service"], delivery: null,
  } satisfies Partial<PriceRow>;
}

const brastelRoutes = [
  { currency: "PHP", code: "PH", country: "Philippines", method: "General Cash Pick Up", limit: "Agent Collect Point" },
  { currency: "INR", code: "IN", country: "India", method: "Bank Deposit", limit: "Bank Account Deposit" },
  { currency: "IDR", code: "ID", country: "Indonesia", method: "Bank Deposit", limit: "Bank Account Deposit" },
];

function countryTable(html: string, section: string, code: string) {
  const table = html.split('class="' + section + '-container country-' + code + '"')[1]?.split("</table>")[0];
  return table ? compact(table) : "";
}

async function brastel(input: PriceCheckInput, now: Date, fetcher: typeof fetch): Promise<PriceRow[]> {
  const route = brastelRoutes.find(r => r.currency === input.destinationCurrency);
  if (!route || !eligible(input, "JP", route.code) || !Number.isSafeInteger(input.amount)
    || input.amount < 1_000 || input.amount > 1_000_000) return [];
  const [rates, fees] = await Promise.all([publicPage(brastelRates, now, fetcher), publicPage(brastelFees, now, fetcher)]);
  if (!fresh(fees.at, now) || !fresh(rates.at, now)) return [];
  const board = compact(rates.html);
  const date = board.match(/Last update\s*:\s*(\d{4}\/\d\d\/\d\d) (\d\d:\d\d)/);
  if (!date || !board.includes(route.country + " - Rates for " + route.method)) return [];
  const at = Date.parse(date[1]!.replaceAll("/", "-") + "T" + date[2] + ":00+09:00");
  if (!fresh(at, now)) return [];
  const price = board.match(new RegExp(route.country + "(?: I[\\d-]+)? (1|10,000) JPY = ([\\d,]+(?:\\.\\d+)?) " + route.currency + "\\b"));
  if (!price) return [];
  const rate = number(price[2]!) / number(price[1]!);
  const limits = countryTable(fees.html, "limits", route.code);
  const cap = limits.match(new RegExp(route.limit + " (?:All banks )?" + route.currency + " ([\\d,]+)"));
  if (!cap || !Number.isFinite(rate) || !(rate > 0)) return [];

  // Select the tier on the principal after deducting the fee. Some exact
  // budgets fall into a gap between tiers and cannot be quoted.
  const table = countryTable(fees.html, "transfer-fees", route.code);
  const matches = [...table.matchAll(/From ¥([\d,]+) to ¥([\d,]+) ¥\s*([\d,]+)/g)]
    .filter(tier => {
      const principal = input.amount - number(tier[3]!);
      return principal >= number(tier[1]!) && principal <= number(tier[2]!);
    });
  if (matches.length !== 1) return [];
  const fee = number(matches[0]![3]!);
  const payout = Math.round((input.amount - fee) * rate * 100) / 100;
  if (!(payout > 0 && payout <= number(cap[1]!))) return [];
  return [{
    ...indicative(at, fee, rate, payout, "JP"),
    providerSlug: "brastel-remit", providerName: "Brastel Remit",
    observedMethods: { payIn: "", payOut: route.code === "PH" ? "Cash pickup" : "Bank deposit" },
    product: { id: "brastel-remit:classic-" + route.code, label: "Brastel Remit Classic · " + route.method },
    source: { label: "Brastel Classic transfer fees and limits", url: brastelFees },
    rateSource: { label: "Brastel exchange rates", url: brastelRates, observedAt: new Date(at).toISOString() },
    missing: ["Final agent and processing-time exchange rate"],
    notes: ["Estimated from the standard fee tier and public " + route.method + " rate. The final rate can vary by agent and processing time."],
  }];
}

async function gmt(input: PriceCheckInput, now: Date, fetcher: typeof fetch): Promise<PriceRow[]> {
  if (input.destinationCurrency !== "INR" || !eligible(input, "AU", "IN")
    || Math.round(input.amount * 100) / 100 !== input.amount) return [];
  const { html, at } = await publicPage(gmtCalculator, now, fetcher);
  const calculator = compact(html);
  const rate = Number(calculator.match(/INR Indian Rupee.{0,60}?Rate: ([\d.]+) Fees: AUD Payout: Bank Account/)?.[1]);
  // Read the published calculator's fee rule as data. Never execute remote scripts.
  const rule = html.match(/function updateAmount\(\)\s*\{[^{}]*?fees\s*=\s*(\d+);\s*if\s*\(pay > (\d+)\)\s*\{\s*fees\s*=\s*0;\s*\}\s*trans\s*=\s*\(parseFloat\(pay\)\)\s*\*\s*parseFloat\(rate\);/);
  if (!fresh(at, now) || !rule || !calculator.includes("AUD Australian Dollar")
    || !Number.isFinite(rate) || !(rate > 0)) return [];
  // The threshold is tested on principal. Immediately above it two principals
  // can fit the same budget. Sending the entire budget is fee-free and pays more.
  const fee = input.amount > Number(rule[2]) ? 0 : Number(rule[1]);
  const payout = Math.floor((input.amount - fee) * rate);
  if (!Number.isSafeInteger(payout) || payout <= 0) return [];
  return [{
    ...indicative(at, fee, rate, payout, "AU"),
    providerSlug: "gmt-money", providerName: "GMT Money",
    observedMethods: { payIn: "", payOut: "Bank deposit" },
    source: { label: "GMT Money AUD to INR calculator", url: gmtCalculator },
    product: { id: "gmt-money:au-in", label: "GMT Money · INR bank deposit" },
    missing: ["Correspondent bank charges"],
    notes: ["Estimated bank deposit with the calculator fee included in your budget. Correspondent banks may charge extra."],
  }];
}

export async function asiaExtraQuotes(input: PriceCheckInput, now: Date, fetcher: typeof fetch): Promise<PriceRow[]> {
  try {
    if (input.sourceCurrency === "JPY") return await brastel(input, now, fetcher);
    if (input.sourceCurrency === "AUD") return await gmt(input, now, fetcher);
  } catch {
    // An unavailable public page must not interrupt other providers.
  }
  return [];
}

export async function asiaExtraBrowserQuotes(input: PriceCheckInput, now: Date, newPage: () => Promise<Page>): Promise<PriceRow[]> {
  if (input.sourceCurrency !== "JPY" || input.destinationCurrency !== "AUD" || !eligible(input, "JP", "AU")
    || !Number.isSafeInteger(input.amount) || input.amount > 1_000_000) return [];
  let page: Page | undefined;
  try {
    page = await newPage();
    const response = await page.goto(jrfCalculator, { waitUntil: "domcontentloaded", timeout: 12_000 });
    if (!response?.ok() || page.url() !== jrfCalculator) return [];
    // The page shows an empty calculator before the initial currency and fee load.
    await page.waitForFunction(() => /¥[\d,]+ JRF Service fee AUD/i.test(document.body.innerText.replace(/\s+/g, " ")),
      undefined, { timeout: 9_000 });
    const fields = page.locator(".input-box input:visible");
    if (await fields.count() !== 2) return [];
    await fields.first().fill(String(input.amount), { timeout: 1_500 });
    await fields.first().press("Tab", { timeout: 1_500 });
    const text = (await page.locator("body").innerText({ timeout: 1_000 })).replace(/\s+/g, " ");
    const price = text.match(/Account Deposit 1 JPY = ([\d.]+) AUD Sending amount JPY ¥([\d,]+) JRF Service fee AUD ([\d.]+) Exchange Rate \*JPY Amount including Service Charge Receiving amount AUD/i);
    if (!price) return [];
    const rate = Number(price[1]);
    const fee = number(price[2]!);
    if (!(fee >= 0 && fee < input.amount) || !(rate > 0 && rate === Number(price[3]))) return [];
    // The previous amount may stay visible during the calculator's debounce.
    await page.waitForFunction(expected => {
      const inputs = Array.from(document.querySelectorAll<HTMLInputElement>(".input-box input")).filter(e => e.offsetWidth);
      return Math.abs(Number(inputs[1]?.value.replaceAll(",", "")) - expected) <= 0.01;
    }, (input.amount - fee) * rate, { timeout: 3_000 });
    const sent = number(await fields.first().inputValue({ timeout: 1_000 }));
    const payout = number(await fields.last().inputValue({ timeout: 1_000 }));
    if (sent !== input.amount || !Number.isFinite(payout) || payout <= 0 || Math.abs(payout - (sent - fee) * rate) > 0.01) return [];
    return [{
      ...indicative(now.getTime(), fee, rate, payout, "JP"),
      providerSlug: "jrf", providerName: "Japan Remit Finance",
      observedMethods: { payIn: "", payOut: "Bank deposit" },
      product: { id: "jrf:jp-au", label: "JRF · AUD account deposit" },
      source: { label: "JRF fee and exchange rate calculator", url: jrfCalculator },
      missing: ["Processing-time exchange rate"],
      notes: ["JRF includes its service fee in the sending amount. The displayed exchange rate is indicative until processing."],
    }];
  } catch {
    return [];
  } finally {
    await page?.close().catch(() => undefined);
  }
}
