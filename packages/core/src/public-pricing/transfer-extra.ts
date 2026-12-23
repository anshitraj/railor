import type { Page } from "playwright-core";
import type { PriceCheckInput, PriceRow } from "../pricing.js";

// These calculators require client-side rendering. Only the scheduled collector
// opens them. A visitor should never pay the cost of a new browser session.
const routes = [
  {
    slug: "kangaroo-service", name: "Kangaroo Service", url: "https://www.kangaroo-service.com/au",
    origin: "AU", from: "AUD", destination: "ID", to: "IDR", payout: "account transfer",
    send: "#sourceCountry-amount", receive: "#destinationCountry-amount",
  },
  {
    slug: "unity-link", name: "UnityLink", url: "https://unitylink.com/?lang=en",
    origin: "GB", from: "GBP", destination: "GH", to: "GHS", payout: "mobile money",
    send: "input[type=number]:visible", receive: "input[type=number]:visible",
  },
  {
    slug: "cashminute", name: "CashMinute", url: "https://www.cashminute.com/",
    origin: "FR", from: "EUR", destination: "GN", to: "GNF", payout: "cash pickup",
    send: "#sendingAmount", receive: "#receivingAmount",
  },
  {
    slug: "imex-money-transfer", name: "IMEX Money Transfer", url: "https://imexpacificmoney.com/",
    origin: "NZ", from: "NZD", destination: "TO", to: "TOP", payout: "Tonga remittance",
    send: "#currency-convert-from", receive: "#currency-convert-to",
  },
] as const;
type Route = (typeof routes)[number];

function matchRoute(input: PriceCheckInput): Route | undefined {
  const { context, amount } = input;
  if (!context || context.direction !== "send" || context.purpose !== "personal" || context.profile !== "personal"
    || !Number.isSafeInteger(amount) || amount <= 0) return;
  return routes.find(r => r.origin === context.country && r.from === input.sourceCurrency && r.to === input.destinationCurrency
    && (!input.destinationCountry || input.destinationCountry === r.destination)
    && (!context.paymentMethod || context.paymentMethod === "transfer_service"
      || (context.paymentMethod === "card" && r.slug === "cashminute")));
}

type Display = { text: string; send: string; receive: string };
type Reading = { fee: number; rate: number; payout: number; total: number };

function decimal(value?: string): number {
  return value && /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(value) ? Number(value.replaceAll(",", "")) : NaN;
}

/** Check the calculator's own numbers, including recipient and debit, at the exact principal entered. */
function parse(route: Route, display: Display, principal: number): Reading | null {
  const text = display.text.replace(/\s+/g, " ");
  const payout = decimal(display.receive);
  if (decimal(display.send) !== principal || !(payout > 0) || !Number.isFinite(payout)
    || /first transfer|welcome rate|promo(?:tional)? rate|new customer|introductory rate/i.test(text)) return null;
  let fee: number, rate: number, total: number;
  switch (route.slug) {
    case "kangaroo-service": {
      if (!text.includes("Payout Method Account Transfer")) return null;
      const m = /Quote Details You Send AUD ([\d,.]+) Transfer Fee AUD ([\d,.]+) We Convert AUD ([\d,.]+) Exchange Rate 1 AUD = ([\d,.]+) IDR Recipient Gets ([\d,.]+)(?: |$)/.exec(text);
      if (!m || decimal(m[1]) !== principal || decimal(m[5]) !== payout) return null;
      fee = decimal(m[2]);
      if (decimal(m[3]) !== Math.round((principal - fee) * 100) / 100) return null;
      rate = decimal(m[4]);
      total = principal;
      break;
    }
    case "unity-link": {
      const m = /1 GBP = ([\d,.]+) GHS Amount Sent GBP Amount Received GHS Receive method Mobile Money Our fee \(Mobile Money\)\s*(Free|£[\d,.]+) Total you pay\s*£([\d,.]+)(?: |$)/.exec(text);
      if (!m) return null;
      rate = decimal(m[1]);
      fee = m[2] === "Free" ? 0 : decimal(m[2]?.slice(1));
      total = decimal(m[3]);
      break;
    }
    case "cashminute": {
      const m = /Exchange Rate 1 EUR = ([\d,.]+) GNF You send EUR Recipient gets GNF/.exec(text);
      const amounts = /Total fees ([\d,.]+) Total To Pay ([\d,.]+)(?: |$)/.exec(text);
      if (!m || !amounts) return null;
      rate = decimal(m[1]);
      fee = decimal(amounts[1]);
      total = decimal(amounts[2]);
      break;
    }
    case "imex-money-transfer": {
      const m = /YOU SEND NZD TOP WST 1 NZD = ([\d,.]+) TOP THEY RECEIVE TOP WST OUR FEE ([\d,.]+) NZD TOTAL YOU PAY ([\d,.]+) NZD/i.exec(text);
      if (!m) return null;
      rate = decimal(m[1]);
      fee = decimal(m[2]);
      total = decimal(m[3]);
      break;
    }
  }
  if (![rate, fee, total].every(Number.isFinite) || rate <= 0 || fee < 0 || fee >= total) return null;
  const expectedDebit = route.slug === "kangaroo-service" ? principal : principal + fee;
  if (Math.abs(total - expectedDebit) > 0.001) return null;
  const rounding = route.to === "IDR" || route.to === "GNF" ? 1 : 0.011;
  if (Math.abs((total - fee) * rate - payout) > rounding) return null;
  return { fee, rate, payout, total };
}

function onCalculator(page: Page, route: Route) {
  return page.url() === route.url || (route.slug === "unity-link" && page.url() === "https://unitylink.com/");
}

async function readDisplay(page: Page, route: Route): Promise<Display | null> {
  if (!onCalculator(page, route)) return null;
  if (route.slug === "cashminute") {
    // The same EUR label appears for several origins. Check the selected
    // flags and methods, not the available countries or dropdown choices.
    const icons = page.locator("button#navbarDropdownMenuLink:visible img");
    const methods = page.locator("select:visible");
    if (!(await icons.nth(0).getAttribute("src"))?.endsWith("/FR.png")
      || !(await icons.nth(1).getAttribute("src"))?.endsWith("/GN.png")
      || await methods.nth(1).inputValue() !== "Cash Pickup" || await methods.nth(2).inputValue() !== "DebitCard") return null;
  }
  const received = page.locator(route.receive).nth(route.slug === "unity-link" ? 1 : 0);
  // UnityLink displays the calculated amount in its read-only field's placeholder.
  const receive = (await received.inputValue()) || (route.slug === "unity-link" && await received.getAttribute("placeholder")) || "";
  return { send: await page.locator(route.send).first().inputValue(), receive, text: await page.locator("body").innerText() };
}

async function quote(page: Page, route: Route, principal: number): Promise<Reading | null> {
  const field = page.locator(route.send).first();
  if (decimal(await field.inputValue()) !== principal) {
    if (route.slug === "cashminute") {
      await field.fill("");
      await field.pressSequentially(String(principal), { delay: 90 });
    } else {
      await field.fill(String(principal));
    }
    await field.press("Tab");
  }
  // Wait for the provider's calculation, never accept a stale default amount.
  for (let attempt = 0; attempt < 12; attempt++) {
    await page.waitForTimeout(400);
    const display = await readDisplay(page, route);
    if (!display) return null;
    // The server-rendered UK calculator can reset to its default during hydration.
    if (route.slug === "unity-link" && attempt === 3 && decimal(display.send) !== principal) {
      await field.fill(String(principal));
      await field.press("Tab");
      continue;
    }
    const reading = parse(route, display, principal);
    if (reading) return reading;
  }
  return null;
}

/**
 * Only interact with the guest amount fields and a country selector. No
 * account, credentials, transfer submission, paid extraction or private API.
 */
export async function transferExtraBrowserQuotes(
  input: PriceCheckInput, now: Date, newPage: () => Promise<Page>,
): Promise<PriceRow[]> {
  const route = matchRoute(input);
  if (!route) return [];
  let page: Page | undefined;
  try {
    page = await newPage();
    page.setDefaultTimeout(6_000);
    const response = await page.goto(route.url, { waitUntil: "domcontentloaded", timeout: 20_000 });
    if (!response?.ok() || !onCalculator(page, route)) return [];
    const cash = route.slug === "cashminute";
    if (cash) {
      await page.locator("button.sendingcountrybutton:visible").click();
      await page.getByRole("button", { name: /^France\s+EUR$/i }).click();
    }
    let reading = await quote(page, route, input.amount);
    // Where the fee is charged on top, obtain a second real quote for the
    // smaller principal. Reject changed fee tiers instead of extrapolating.
    if (reading && reading.total > input.amount) {
      const principal = input.amount - reading.fee;
      if (!Number.isSafeInteger(principal) || principal <= 0) return [];
      reading = await quote(page, route, principal);
    }
    if (!reading || reading.total !== input.amount || !onCalculator(page, route)) return [];
    const { rate, fee, payout } = reading;
    const notes = ["Indicative public calculator result. Confirm the rate and charges before sending."];
    if (route.slug === "imex-money-transfer") notes.push("Delivery method is not specified. Check the selected outlet’s fees.");
    return [{
      providerSlug: route.slug, providerName: route.name, basis: "live_public", side: "payer",
      senderCountry: route.origin, product: { id: route.slug + ":" + route.to, label: route.name + " · " + route.payout },
      paymentMethods: cash ? ["card", "transfer_service"] : ["transfer_service"],
      ...(cash ? { fundingLabel: "Debit card" } : {}),
      observedMethods: {
        payIn: cash ? "Debit card" : "Unknown",
        payOut: route.slug === "kangaroo-service" ? "Bank deposit"
          : route.slug === "imex-money-transfer" ? "Unknown" : route.payout,
      },
      rate, feeAmount: fee, feeCurrency: route.from, recipientAmount: payout, totalCostPct: null,
      partial: true, costComplete: false, delivery: null,
      observedAt: now.toISOString(), expiresAt: new Date(now.getTime() + 2 * 3_600_000).toISOString(),
      source: { label: route.name + " public calculator", url: page.url() }, notes,
    }];
  } catch {
    return [];
  } finally {
    await page?.close().catch(() => undefined);
  }
}
