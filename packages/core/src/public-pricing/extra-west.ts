import type { Page } from "playwright-core";
import type { PriceCheckInput, PriceRow } from "../pricing.js";

type WestTicket = {
  from: string; to: string; origin: string; destination: string;
  amount: number; slug: string; browser: boolean;
};

export const westTickets: WestTicket[] = [
  { from: "CAD", to: "CUP", origin: "CA", destination: "CU", amount: 100, slug: "duales", browser: true },
  { from: "GBP", to: "KES", origin: "GB", destination: "KE", amount: 100, slug: "dahabshiil", browser: true },
];

const calculator = "https://www.duales.com/";
const bank = "Banco Metropolitano CUP";
const cents = (value: number) => Math.round(value * 100);

async function readDuales(page: Page, payout: number) {
  const input = page.locator("input:visible").first();
  await input.fill(String(payout), { timeout: 2_000 });
  await input.press("Tab", { timeout: 2_000 });
  // A previous result can remain visible until the calculator finishes.
  await page.waitForFunction(amount => {
    const text = document.body.innerText.replace(/\s+/g, " ");
    const match = text.match(/Recipient gets ([\d,]+) CUP Amount \(USD\)/);
    return match && Number(match[1]!.replaceAll(",", "")) === amount && !text.includes("Calculating");
  }, payout, { timeout: 3_500 });
  const text = (await page.locator("body").innerText({ timeout: 1_000 })).replace(/\s+/g, " ");
  const match = text.match(/Recipient gets ([\d,]+) CUP Amount \(USD\) \$([\d,]+\.\d\d) Transfer fee \$([\d,]+\.\d\d) Total to pay USD \$([\d,]+\.\d\d) Total to pay CAD CAD ([\d,]+\.\d\d)/);
  if (!match || page.url() !== calculator) return null;
  const read = (index: number) => Number(match[index]!.replaceAll(",", ""));
  const principal = read(2), fee = read(3), usd = read(4), cad = read(5);
  if (read(1) !== payout || ![principal, fee, usd, cad].every(Number.isFinite)
    || principal <= 0 || cad <= 0 || cents(principal) + cents(fee) !== cents(usd)) return null;
  return { principal, fee, usd, cad };
}

// This form presents a first-transfer offer. Only accept the public result
// when both the regular and welcome rates, eligibility and waiver are shown.
async function kenyaOffer(page: Page, input: PriceCheckInput, now: Date): Promise<PriceRow[]> {
  const url = "https://www.dahabshiil.com/";
  const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 14_000 });
  if (!response?.ok() || page.url() !== url) return [];
  await page.waitForFunction(() => /Welcome rate:\s*£1\s*=\s*KSh\s*[1-9]/i.test(document.body.innerText),
    undefined, { timeout: 10_000 });
  const text = (await page.locator("body").innerText({ timeout: 1_000 })).replace(/\s+/g, " ");
  const details = text.match(/You will send GBP £1 = KSh ([\d.]+) Standard rate: £1 = KSh ([\d.]+) · your first transfer .{0,10}Welcome rate: £1 = KSh ([\d.]+) Delivery method Cash Collection £([\d.]+) fee £0\.00 fee They will receive KES/i);
  if (!details || !text.includes("Special rates for new customers only")) return [];
  const rate = Number(details[3]), standardRate = Number(details[2]), standardFee = Number(details[4]);
  const fields = page.locator('input[id^="money-input-"]:visible');
  if (await fields.count() !== 2) return [];
  const principal = Number((await fields.first().inputValue({ timeout: 1_000 })).replaceAll(",", ""));
  const payout = Number((await fields.last().inputValue({ timeout: 1_000 })).replaceAll(",", ""));
  if (![rate, standardRate, standardFee, payout].every(n => Number.isFinite(n) && n > 0)
    || rate !== Number(details[1]) || rate <= standardRate || principal !== input.amount
    || Math.abs(principal * rate - payout) > 0.01) return [];
  const displayUntil = new Date(now.getTime() + 2 * 3_600_000).toISOString();
  return [{
    providerSlug: "dahabshiil", providerName: "Dahabshiil", senderCountry: "GB",
    product: { id: "dahabshiil:gb-ke-first", label: "Dahabshiil · Kenya first transfer" },
    source: { label: "Dahabshiil public welcome quote", url },
    observedMethods: { payIn: "", payOut: "Cash pickup" }, paymentMethods: ["transfer_service"],
    basis: "live_public", partial: true, costComplete: false, totalCostPct: null, delivery: null,
    observedAt: now.toISOString(), expiresAt: displayUntil,
    feeAmount: 0, feeCurrency: "GBP", recipientAmount: payout, rate,
    publicOffer: { kind: "first_transfer", fundingMethod: "Unspecified", payoutMethod: "Cash pickup",
      displayUntil, standardFee, standardRate },
    notes: ["First transfer for new customers only. Confirm the welcome rate and any fee waiver code at checkout."],
    missing: ["Confirmed offer eligibility and funding method"],
  }];
}

export async function westQuotes(
  input: PriceCheckInput, now: Date, _fetcher: typeof fetch, newPage?: () => Promise<Page>,
): Promise<PriceRow[]> {
  const ctx = input.context;
  if (!newPage || ctx?.profile !== "personal" || ctx.direction !== "send" || ctx.purpose !== "personal"
    || (ctx.paymentMethod && ctx.paymentMethod !== "transfer_service")
    || !westTickets.some(t => t.from === input.sourceCurrency && t.origin === ctx.country
      && t.to === input.destinationCurrency && t.destination === input.destinationCountry && t.amount === input.amount)) return [];

  let page: Page | undefined;
  try {
    page = await newPage();
    if (input.destinationCurrency === "KES") return await kenyaOffer(page, input, now);
    const response = await page.goto(calculator, { waitUntil: "domcontentloaded", timeout: 12_000 });
    if (!response?.ok() || page.url() !== calculator) return [];
    await page.locator("select:visible").first().selectOption({ label: bank }, { timeout: 7_000 });
    // This calculator takes the recipient's CUP amount. Probe the budget in at
    // most three attempts. The calculation below selects the next input only.
    // A result MUST display the exact requested CAD debit, including all fees.
    let payout = 50_000;
    for (let attempt = 0; attempt < 3; attempt++) {
      const result = await readDuales(page, payout);
      if (!result) return [];
      const { principal, fee, usd, cad } = result;
      if (cents(cad) === cents(input.amount)) {
        const cadFee = cents(fee * cad / usd) / 100;
        if (cadFee >= cad) return [];
        return [{
          providerSlug: "duales", providerName: "Duales", senderCountry: "CA",
          product: { id: "duales:ca-cu-metropolitano", label: "Duales · Banco Metropolitano deposit" },
          source: { label: "Duales public transfer calculator", url: calculator },
          observedMethods: { payIn: "", payOut: "Bank deposit" }, paymentMethods: ["transfer_service"],
          basis: "live_public", partial: true, costComplete: false, totalCostPct: null, delivery: null,
          observedAt: now.toISOString(), expiresAt: new Date(now.getTime() + 2 * 3_600_000).toISOString(),
          feeAmount: cadFee, feeCurrency: "CAD", recipientAmount: payout, rate: payout / (cad - cadFee),
          feeBreakdown: "USD transfer fee converted using the calculator’s USD and CAD totals.",
          notes: ["Indicative CAD rate derived from the displayed Cuban peso deposit and net Canadian dollar amount."],
          missing: ["Final checkout rate and payment method"],
        }];
      }
      const next = Math.round(payout * ((input.amount * usd / cad) - fee) / principal);
      if (!Number.isSafeInteger(next) || next <= 0 || next === payout) return [];
      payout = next;
    }
    return [];
  } catch {
    return [];
  } finally {
    await page?.close().catch(() => undefined);
  }
}
