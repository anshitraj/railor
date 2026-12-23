import type { PriceCheckInput, PriceRow } from "../pricing.js";
import { htmlToText } from "../web-check.js";
import { shared } from "./shared-cache.js";

const site = "https://www.sonaliexchange.com/";
const calculator = site + "index.asp";
const tariff = site + "rates.asp";
const promotion = site + "faq.html";
const terms = site + "sonaliterms.html";
const hour = 3_600_000;

async function readSource(url: string, fetcher: typeof fetch) {
  const response = await fetcher(url, {
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8_000),
  });
  if (response.status !== 200) throw new Error("Sonali public page unavailable");
  return htmlToText(await response.text()).replace(/\s+/g, " ");
}

// The calculator labels its rate current but supplies no rate-setting timestamp.
// Record the public observation time once, including when a visitor hits the cache.
async function observe(fetcher: typeof fetch, at: number) {
  const [home, table, faq, rules] = await Promise.all([
    readSource(calculator, fetcher), readSource(tariff, fetcher),
    readSource(promotion, fetcher), readSource(terms, fetcher),
  ]);
  if (!home.includes("Bangladesh from USA") ||
      !faq.includes("At present, Sonali Exchange Co. Inc. charges a $0 fee to the senders for promotional purposes. The regular fee structure is as follows:") ||
      !rules.includes("At present, Sonali does not charge any fee from the Sender.")) return null;
  const homeRate = /You Send \$ USD Recipient Gets ৳ BDT The current exchange rate is 1 USD = (\d+(?:\.\d+)?) Taka Continue/.exec(home);
  const tariffRate = /Conversion Rate: 1 USD = (\d+(?:\.\d+)?) Taka Calculator: Dollar to Taka/.exec(table);
  const rate = Number(homeRate?.[1]);
  if (!Number.isFinite(rate) || rate <= 0 || rate !== Number(tariffRate?.[1])) return null;
  return { rate, at };
}

export async function sonaliQuotes(
  input: PriceCheckInput, now: Date, fetcher: typeof fetch,
): Promise<Array<PriceRow & { reportedDiscount: true }>> {
  const c = input.context;
  if (input.sourceCurrency !== "USD" || input.destinationCurrency !== "BDT" || input.amount !== 500 ||
      (input.destinationCountry && input.destinationCountry !== "BD") || c?.country !== "US" ||
      c.direction !== "send" || c.purpose !== "personal" || c.profile !== "personal" ||
      (c.paymentMethod && c.paymentMethod !== "transfer_service")) return [];
  const load = () => observe(fetcher, now.getTime()).catch(() => null);
  const reading = await (fetcher === globalThis.fetch
    ? shared("sonali:US-BD:promo", result => result ? hour : 300_000, load)
    : load());
  if (!reading || reading.at > now.getTime() || now.getTime() - reading.at >= hour) return [];
  const observedAt = new Date(reading.at).toISOString();
  const payout = Math.round(input.amount * reading.rate * 100) / 100;
  if (!Number.isFinite(payout) || payout <= 0) return [];
  return [{
    providerSlug: "sonali-exchange-company", providerName: "Sonali Exchange",
    product: { id: "sonali-promotional", label: "Promotional sender fee waiver" },
    basis: "live_public", reportedDiscount: true, partial: true, costComplete: false, totalCostPct: null,
    rate: reading.rate, recipientAmount: payout, feeAmount: 0, feeCurrency: "USD", delivery: null,
    observedAt, expiresAt: new Date(reading.at + hour).toISOString(), senderCountry: "US",
    paymentMethods: ["transfer_service"],
    source: { label: "Sonali promotional fee schedule", url: promotion },
    rateSource: { label: "Sonali USD to BDT calculator", url: calculator, observedAt },
    missing: ["Eligibility in a licensed US state", "Checkout rate and third-party fees"],
    notes: [
      "Promotional sender fee waiver. Limited to eligible residents of licensed US states. Card issuers may charge separately.",
      "Calculated from the public rate observed at the time shown. Confirm the promotion and final amount before sending.",
    ],
  }];
}
