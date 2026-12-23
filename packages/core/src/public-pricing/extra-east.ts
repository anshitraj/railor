import type { Page } from "playwright-core";
import type { PriceCheckInput, PriceRow } from "../pricing.js";
import { htmlToText } from "../web-check.js";
import { shared } from "./shared-cache.js";

type Ticket = { from: string; to: string; origin: string; destination: string; amount: number; slug: string; browser: boolean };

export const eastTickets: Ticket[] = [
  { from: "EUR", to: "GHS", origin: "NL", destination: "GH", amount: 300, slug: "unity-monetary-services-bv", browser: true },
];

export const eastPublishedTickets: Ticket[] = [
  { from: "CAD", to: "PHP", origin: "CA", destination: "PH", amount: 500, slug: "reliable-peso-remit", browser: false },
  { from: "NZD", to: "WST", origin: "NZ", destination: "WS", amount: 500, slug: "samoa-money-transfer-ltd", browser: false },
  { from: "NOK", to: "PLN", origin: "NO", destination: "PL", amount: 2000, slug: "nordea-bank", browser: false },
  { from: "USD", to: "PHP", origin: "US", destination: "PH", amount: 300, slug: "m-lhuillier-financial-services", browser: false },
  { from: "USD", to: "ARS", origin: "PE", destination: "AR", amount: 300, slug: "jet-peru", browser: false },
];

const hour = 3_600_000;
const euroCalculator = "https://unitylink.com/?region=eu&lang=en";
const ratesUrl = "https://reliablegroup.ca/";
const samoaUrl = "https://samoamoneytransfer.co.nz/";
const nordeaUrl = "https://www.nordea.no/privat/vare-produkter/prices/price-list-for-international-payments.html";
const reviewed = Date.parse("2026-12-20T07:10:00Z");

// Only public page text and the published daily reference API. Keep the time
// of the original check when the same source is used by several visitors.
function read(url: string, now: Date, fetcher: typeof fetch) {
  async function load() {
    const response = await fetcher(url, { signal: AbortSignal.timeout(7_000), redirect: "error", cache: "no-store" });
    if (!response.ok) throw Error("Source unavailable");
    return { body: await response.text(), at: now.getTime() };
  }
  return fetcher === globalThis.fetch ? shared("east:" + url, hour, load) : load();
}

const text = (html: string) => htmlToText(html).replace(/\s+/g, " ");
const positive = (v: number) => Number.isFinite(v) && v > 0;
const amount = (s: string) => /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(s) ? Number(s.replaceAll(",", "")) : NaN;

function row(t: Ticket, name: string, url: string, at: number, rate: number, fee: number | null, payout: number): PriceRow {
  return {
    providerSlug: t.slug, providerName: name, basis: "published", side: "payer", senderCountry: t.origin,
    partial: true, costComplete: false, rate, feeAmount: fee, feeCurrency: fee == null ? null : t.from,
    recipientAmount: payout, totalCostPct: null, delivery: null,
    source: { label: name + " published pricing", url }, observedAt: new Date(at).toISOString(),
    expiresAt: new Date(at + 2 * hour).toISOString(), notes: [],
  };
}

async function published(t: Ticket, now: Date, fetcher: typeof fetch): Promise<PriceRow[]> {
  if (t.slug === "reliable-peso-remit") {
    const page = await read(ratesUrl, now, fetcher);
    const m = text(page.body).match(/\b(\d{1,2})([A-Z]{3})(\d{4}) - Exchange Rate 1 CAD = ([\d.]+) PHP Send Amount/i);
    if (!m) return [];
    const date = Date.parse(m[1] + " " + m[2] + " " + m[3] + " 00:00:00 GMT");
    const rate = Number(m[4]);
    if (!positive(rate) || !Number.isFinite(date) || date > page.at || page.at - date > 48 * hour) return [];
    const result = row(t, "Reliable Peso Remit", ratesUrl, page.at, rate, null, Math.round(t.amount * rate * 100) / 100);
    result.rateSource = { label: "Dated CAD to PHP rate", url: ratesUrl, observedAt: new Date(date).toISOString() };
    result.missing = ["Transfer fee"];
    result.notes = ["Gross conversion at the posted rate before any fees. Confirm the net payout with Reliable."];
    return [result];
  }
  if (t.slug === "samoa-money-transfer-ltd") {
    const page = await read(samoaUrl, now, fetcher);
    const board = text(page.body);
    const rate = Number(board.match(/RATE:\s*([\d.]+) Homepage Samoa Money Transfer/i)?.[1]);
    const fees = board.match(/Fees Transfers \/ Bank Transfers \$\s*([\d.]+) \/ ([\d.]+) Per Transfer/i);
    const fee = Number(fees?.[2]);
    if (!positive(rate) || !positive(fee) || fee >= t.amount || !board.includes("New Zealand")) return [];
    const result = row(t, "Samoa Money Transfer", samoaUrl, page.at, rate, fee, Math.round((t.amount - fee) * rate * 100) / 100);
    result.missing = ["Confirmed transfer rate and bank fee"];
    result.notes = ["Estimate for New Zealand to Samoa using the undated homepage rate and the second listed charge for bank transfers. Confirm the currency and charges with the agent."];
    return [result];
  }
  // A schedule supplies only the fee. The daily reference below is neither a
  // provider FX quote nor evidence of a particular provider's spread.
  let name: string, source: string, fee: number, checked: number;
  if (t.slug === "nordea-bank") {
    const page = await read(nordeaUrl, now, fetcher);
    fee = Number(text(page.body).match(/Outgoing international payments in an online service Specification Price International payment kr (\d+,\d{2}) /)?.[1]?.replace(",", "."));
    name = "Nordea Norway";
    source = nordeaUrl;
    checked = page.at;
  } else {
    // Public FAQs and tariffs rendered only in a browser, reviewed manually.
    // Scope the fee to the tested budget and retire it unless reviewed again.
    checked = reviewed;
    if (now.getTime() < checked || now.getTime() - checked > 30 * 24 * hour) return [];
    if (t.slug === "m-lhuillier-financial-services") {
      name = "M Lhuillier Financial Services";
      source = "https://mlhuillierusa.com/faq";
      fee = 4.99;
    } else if (t.slug === "jet-peru") {
      name = "Jet Peru";
      source = "https://jetperu.com.pe/tarifario/";
      fee = 11; // USD 200.01–500 sent from Peru for peso payout in Argentina.
    } else return [];
  }
  if (!positive(fee) || fee >= t.amount) return [];
  const url = "https://api.frankfurter.dev/v2/rates?base=" + t.from + "&quotes=" + t.to;
  const response = await read(url, now, fetcher);
  const rows = JSON.parse(response.body);
  const fx = Array.isArray(rows) && rows.find(r => r?.base === t.from && r.quote === t.to);
  if (!fx || !positive(fx.rate) || !/^\d{4}-\d{2}-\d{2}$/.test(fx.date)) return [];
  const stamp = Date.parse(fx.date + "T00:00:00Z");
  if (!Number.isFinite(stamp) || stamp > response.at || response.at - stamp > 96 * hour) return [];
  const result = row(t, name, source, checked, fx.rate, fee, Math.round((t.amount - fee) * fx.rate * 100) / 100);
  result.rateSource = { label: "Frankfurter daily reference", url, observedAt: new Date(stamp).toISOString() };
  result.expiresAt = new Date(response.at + 2 * hour).toISOString();
  result.missing = ["Provider exchange rate spread", "Additional bank or payout charges"];
  result.notes = ["Estimate at a daily reference rate after the published transfer charge. Provider exchange rates and receiving charges may change the payout."];
  return [result];
}

async function unity(t: Ticket, now: Date, open: () => Promise<Page>): Promise<PriceRow[]> {
  const page = await open();
  try {
    page.setDefaultTimeout(6_000);
    const response = await page.goto(euroCalculator, { waitUntil: "domcontentloaded", timeout: 16_000 });
    if (!response?.ok() || page.url() !== euroCalculator) return [];
    const fields = page.locator("input[type=number]:visible");
    const send = fields.first(), receive = fields.nth(1);
    let principal = t.amount;
    // First get the fee, then request the smaller principal with the same
    // out-of-pocket budget. Never subtract fees from a converted payout.
    for (let pass = 0; pass < 2; pass++) {
      await send.fill(String(principal));
      await send.press("Tab");
      for (let i = 0; i < 16; i++) {
        await page.waitForTimeout(400);
        const body = (await page.locator("body").innerText()).replace(/\s+/g, " ");
        if (page.url() !== euroCalculator || /first transfer|welcome rate|promo(?:tional)? rate/i.test(body)) return [];
        const m = body.match(/1 EUR = ([\d.]+) GHS Amount Sent EUR Amount Received GHS Receive method Bank Account Our fee \(Bank Account\)\s*€([\d,.]+) Total you pay\s*€([\d,.]+)(?: |$)/);
        const entered = amount(await send.inputValue());
        if (entered !== principal && i === 4) await send.fill(String(principal));
        if (!m || entered !== principal || !body.includes("European Union page")) continue;
        const rate = Number(m[1]), fee = amount(m[2]!), total = amount(m[3]!);
        const payout = amount(await receive.inputValue() || await receive.getAttribute("placeholder") || "");
        if (!positive(rate) || !positive(payout) || !positive(fee) || fee >= t.amount || !positive(total)
          || Math.abs(total - principal - fee) > 0.001 || Math.abs(principal * rate - payout) > 0.011) continue;
        if (!pass) {
          principal = Math.round((t.amount - fee) * 100) / 100;
          break;
        }
        if (total !== t.amount) return [];
        const result = row(t, "Unity Monetary Services BV", euroCalculator, now.getTime(), rate, fee, payout);
        result.basis = "live_public";
        result.source.label = "UnityLink EU calculator";
        result.observedMethods = { payIn: "Unknown", payOut: "Bank account" };
        result.notes = ["Indicative European Union bank account payout. Check fees for your funding method in the app."];
        return [result];
      }
      if (principal === t.amount) return [];
    }
    return [];
  } finally {
    await page.close().catch(() => undefined);
  }
}

export async function eastQuotes(input: PriceCheckInput, now: Date, fetcher: typeof fetch, newPage?: () => Promise<Page>): Promise<PriceRow[]> {
  const c = input.context;
  if (c?.profile !== "personal" || c.direction !== "send" || c.purpose !== "personal" ||
    (c.paymentMethod && c.paymentMethod !== "transfer_service")) return [];
  const ticket = [...eastTickets, ...eastPublishedTickets].find(t => t.origin === c.country && t.from === input.sourceCurrency
    && t.to === input.destinationCurrency && t.destination === input.destinationCountry && t.amount === input.amount);
  if (!ticket) return [];
  try {
    const rows = ticket.browser ? newPage ? await unity(ticket, now, newPage) : [] : await published(ticket, now, fetcher);
    return rows.filter(r => positive(r.recipientAmount ?? 0) && Date.parse(r.expiresAt!) > now.getTime());
  } catch {
    return [];
  }
}
