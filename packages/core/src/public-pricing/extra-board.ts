import type { Page } from "playwright-core";
import type { PriceCheckInput, PriceRow } from "../pricing.js";
import { htmlToText } from "../web-check.js";
import { shared } from "./shared-cache.js";

const sydney = "https://www.sydneyforex.com.au/m/default.aspx";
const charges = "https://www.sydneyforex.com.au/m/ServiceandCharges.aspx";
const lotus = "https://nz.lotusfx.com/money-transfer";
const lotusFees = "https://nz.lotusfx.com/about";
const yayeh = "https://yayeh.co.uk/";
const afex = "https://www.afex.cl/enviar-dinero/peru/";
const hour = 3_600_000;
export const boardTickets = [
  { from: "AUD", to: "PKR", origin: "AU", destination: "PK", amount: 500, slug: "sydney-forex-pty-ltd", browser: false },
  { from: "NZD", to: "FJD", origin: "NZ", destination: "FJ", amount: 500, slug: "lotus-foreign-exchange-ltd", browser: true },
  { from: "NZD", to: "AUD", origin: "NZ", destination: "AU", amount: 500, slug: "lotus-foreign-exchange-ltd", browser: true },
  { from: "GBP", to: "GMD", origin: "GB", destination: "GM", amount: 200, slug: "yayeh-instant-services", browser: true },
  { from: "CLP", to: "PEN", origin: "CL", destination: "PE", amount: 101997, slug: "afex", browser: true },
];

type Ticket = typeof boardTickets[number];
type Reading = { name: string; url: string; payout: number; fee: number; method: string; note: string; at?: number; feeUrl?: string };

async function publicText(url: string, fetcher: typeof fetch) {
  async function load() {
    const r = await fetcher(url, { signal: AbortSignal.timeout(12000), redirect: "error", cache: "no-store" });
    if (!r.ok) throw new Error("Public page unavailable");
    return htmlToText(await r.text()).replace(/\s+/g, " ");
  }
  return fetcher === globalThis.fetch ? shared("fx-board:" + url, hour, load) : load();
}

async function sydneyDeposit(amount: number, now: Date, fetcher: typeof fetch): Promise<Reading | null> {
  if (amount <= 400) return null; // Smaller transfers use conditional promotional pricing.
  const [board, fees] = await Promise.all([publicText(sydney, fetcher), publicText(charges, fetcher)]);
  if (!fees.includes("P A K I S T A N Bank Deposit") || !fees.includes("Other Banks Accounts with IBAN - $300 or Above NIL")
    || !fees.includes("5th and subsequent transactions to the same beneficiary")) return null;
  const price = /Account Deposit in any Bank ([\d.]+) PAKISTAN PKR/.exec(board);
  const time = /Cash Pickup \(UBL Bank\) (\d\d)-(\d\d)-(\d{4}) (\d\d:\d\d) PAKISTAN RUPEE PKR ([\d.]+)/.exec(board);
  if (!time || !price || Number(time[5]) !== Number(price[1])) return null;
  // Sydney alternates between AEST and AEDT. Require an exact local date match.
  const local = new Intl.DateTimeFormat("en-GB", { timeZone: "Australia/Sydney", day: "2-digit", month: "2-digit",
    year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const at = [10, 11].map(offset => Date.parse(`${time[3]}-${time[2]}-${time[1]}T${time[4]}:00+${offset}:00`))
    .filter(t => Number.isFinite(t) && local.format(t) === `${time[1]}/${time[2]}/${time[3]}, ${time[4]}`);
  if (at.length !== 1 || at[0]! > now.getTime() || now.getTime() - at[0]! >= 2 * hour) return null;
  return { name: "Sydney Forex", url: sydney, feeUrl: charges, method: "IBAN bank deposit", fee: 0,
    payout: Math.round(amount * Number(price[1]) * 100) / 100, at: at[0],
    note: "Standard indicative online EFT rate. Only for the first four transfers to this beneficiary this month. Staff-assisted transactions excluded." };
}

async function eWire(page: Page, ticket: Ticket, fetcher: typeof fetch): Promise<Reading | null> {
  if (ticket.amount !== 500) return null;
  const terms = await publicText(lotusFees, fetcher);
  if (!terms.includes("eWire between Australia, New Zealand and Fiji is instant with zero fees")) return null;
  const country = page.locator("select:visible").first();
  const amounts = page.locator('input[placeholder="Enter amount"]:visible');
  await page.waitForFunction(() => /1 NZD = [\d.]+ [A-Z]{3}/.test(document.body.innerText.replace(/\s+/g, " ")), undefined, { timeout: 6000 });
  const original = Number((await amounts.nth(1).inputValue()).replaceAll(",", ""));
  if (!(original > 0)) return null;
  await country.selectOption(ticket.destination.toLowerCase());
  const match = new RegExp(`NZD amount NZD Receive amount ${ticket.to} 1 NZD = ([0-9.]+) ${ticket.to} Transfer Mode eWire`);
  for (let n = 0; n < 22; n++) {
    const text = (await page.locator("body").innerText()).replace(/\s+/g, " ");
    const rate = Number(match.exec(text)?.[1]);
    const payout = Number((await amounts.nth(1).inputValue()).replaceAll(",", ""));
    if (payout !== original && Number(await amounts.first().inputValue()) === ticket.amount && Number.isFinite(rate)
      && Math.abs(rate * ticket.amount - payout) <= ticket.amount * 0.00005 + 0.005
      && await country.inputValue() === ticket.destination.toLowerCase()
      && await page.locator("input[name=transferMode]:checked").inputValue() === "eWire") {
      return { name: "Lotus FX", url: lotus, feeUrl: lotusFees, method: "eWire", fee: 0, payout,
        note: "Indicative eWire payout from the New Zealand calculator. Confirm delivery and recipient charges." };
    }
    await page.waitForTimeout(240);
  }
  return null;
}


async function cashPickup(page: Page, budget: number): Promise<Reading | null> {
  const send = page.locator("#amount");
  let principal = budget;
  for (let n = 0; n < 3; n++) {
    await send.fill(String(principal));
    await page.waitForTimeout(800);
    const text = (await page.locator("body").innerText()).replace(/\s+/g, " ");
    const rate = Number(/United Kingdom - GBP They will receive Gambia - GMD GBP 1 = GMD ([\d.]+)/.exec(text)?.[1]);
    const fee = Number(/Delivery Fee = ([\d.]+) GBP/.exec(text)?.[1]);
    const payout = Number(await page.locator("#receiveAmount").inputValue());
    if (!Number.isFinite(fee) || fee >= budget || !Number.isFinite(rate)) return null;
    if (principal + fee === budget && Number(await send.inputValue()) === principal &&
      Math.abs(principal * rate - payout) < 0.01 && await page.locator("button[data-type=cash].active").isVisible()) {
      return { name: "Yayeh Instant Services", url: yayeh, method: "Cash pickup", fee, payout,
        note: "Indicative guest payout including delivery fee in the budget. Customer rates require login." };
    }
    principal = budget - fee;
  }
  return null;
}

async function peru(page: Page, budget: number): Promise<Reading | null> {
  const principal = 100000;
  const fields = page.locator("input[inputmode=numeric]:visible");
  const send = page.locator('input[inputmode=numeric][maxlength="9"]:visible').first();
  // The asynchronous initial quote can otherwise overwrite the requested amount.
  await page.waitForTimeout(2200);
  await send.fill(String(principal));
  await page.waitForTimeout(2000);
  const text = (await page.locator("body").innerText()).replace(/\s+/g, " ");
  const match = /Monto a enviar CLP Monto a recibir PEN Total a pagar: ([\d.]+) ([\d.]+) CLP Primer env[ií]o/.exec(text);
  // The second total requires an app welcome code. Only accept the standard debit.
  if (!match || Number(match[1]!.replaceAll(".", "")) !== budget ||
    Number(match[2]!.replaceAll(".", "")) !== principal || Number((await send.inputValue()).replaceAll(".", "")) !== principal) return null;
  const payout = Number((await fields.nth(1).inputValue()).replaceAll(".", "").replace(",", "."));
  return { name: "AFEX", url: afex, method: "Transfer to Peru", fee: budget - principal, payout,
    note: "Approximate payout. Charge inferred from the standard total minus principal. App welcome discount excluded." };
}

async function readTicket(ticket: Ticket, now: Date, fetcher: typeof fetch, newPage?: () => Promise<Page>) {
  if (!ticket.browser) return sydneyDeposit(ticket.amount, now, fetcher);
  if (!newPage) return null;
  const page = await newPage();
  try {
    page.setDefaultTimeout(3500);
    const url = ticket.from === "NZD" ? lotus : ticket.from === "GBP" ? yayeh : afex;
    const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 14000 });
    if (!response?.ok() || page.url() !== url) return null;
    if (url === lotus) return await eWire(page, ticket, fetcher);
    if (url === yayeh) return await cashPickup(page, ticket.amount);
    return await peru(page, ticket.amount);
  } finally {
    await page.close().catch(() => undefined);
  }
}

export async function boardQuotes(input: PriceCheckInput, now: Date, fetcher: typeof fetch, newPage?: () => Promise<Page>): Promise<PriceRow[]> {
  const c = input.context;
  if (!c || c.direction !== "send" || c.profile !== "personal" || c.purpose !== "personal") return [];
  const tickets = boardTickets.filter(t => input.sourceCurrency === t.from && input.destinationCurrency === t.to &&
    c.country === t.origin && (!input.destinationCountry || input.destinationCountry === t.destination) && input.amount === t.amount &&
    (!c.paymentMethod || c.paymentMethod === "transfer_service" || (!t.browser && c.paymentMethod === "local_bank")));
  const rows: PriceRow[] = [];
  for (const t of tickets) {
    const r = await readTicket(t, now, fetcher, newPage).catch(() => null);
    if (!r || !Number.isFinite(r.payout) || r.payout <= 0 || r.fee < 0 || r.fee >= t.amount) continue;
    const at = r.at ?? now.getTime();
    const observedAt = new Date(at).toISOString();
    rows.push({
      providerSlug: t.slug, providerName: r.name, basis: "live_public", partial: true, costComplete: false,
      recipientAmount: r.payout, rate: r.payout / (t.amount - r.fee), feeAmount: r.fee, feeCurrency: t.from,
      totalCostPct: null, delivery: null, observedAt, expiresAt: new Date(at + 2 * hour).toISOString(),
      source: { label: r.feeUrl ? "Published fees" : "Indicative public calculator", url: r.feeUrl ?? r.url },
      rateSource: { label: "Indicative public rate", url: r.url, observedAt },
      product: { id: t.slug + "-indicative", label: r.method }, paymentMethods: t.browser ? ["transfer_service"] : ["local_bank", "transfer_service"],
      missing: ["Final customer pricing and recipient charges"], notes: [r.note],
    });
  }
  return rows;
}
