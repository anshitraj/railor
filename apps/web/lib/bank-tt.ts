import type { PriceRow } from "@railor/core";

export const ttCurrencies = ["USD", "GBP", "EUR", "AED", "SGD", "SEK", "NZD", "NOK", "JPY", "HKD", "DKK", "CHF", "CAD", "AUD", "SAR"] as const;
export type TTCurrency = typeof ttCurrencies[number];
const ttBuySource = { label: "TTBuy Rates", url: "https://ttbuyrates.rakshithnettar.com/about" };
export type TTPoint = {
  date: string; rate: number; time: string | null; sellingRate?: number;
  source?: { label: string; url: string };
};
export type TTBank = {
  name: string;
  slug: string;
  history: TTPoint[];
  latest: TTPoint;
  fee: number | null;
  feeSource: string | null;
  checked: string | null;
};

/** The bank buys foreign currency on an inward wire and sells it on an
 * outward wire. Never invert the bid to fill in a missing ask. */
export function bankExchangeRates(banks: Pick<TTBank, "slug" | "name" | "latest">[], today: string, side: "buy" | "sell") {
  const current = banks.flatMap(({ slug, name, latest }) => {
    const age = Date.parse(today) - Date.parse(latest.date);
    const rate = side === "sell" ? latest.sellingRate : latest.rate;
    if (!(age >= 0 && age <= 3 * 86400000) || !rate || !Number.isFinite(rate) || rate <= 0) return [];
    return [{ slug, name, rate, date: latest.date, time: latest.time, source: latest.source ?? ttBuySource }];
  });
  const date = current.reduce((last, item) => item.date > last ? item.date : last, "");
  return current.filter(item => item.date === date)
    .sort((a, b) => side === "sell" ? a.rate - b.rate : b.rate - a.rate);
}

export function ttAmount(raw: string) {
  const value = Number(raw);
  return /^\d+(\.\d{0,2})?$/.test(raw) && value > 0 && value <= 100_000_000 ? value : null;
}

export function ttComparison(banks: TTBank[], amount: number, overrides: Record<string, string>) {
  const date = banks.reduce((d, bank) => bank.latest.date > d ? bank.latest.date : d, "");
  return banks.map(bank => {
    const input = overrides[bank.slug];
    const fee = input ? (input === "0" || /^0\.0{1,2}$/.test(input) ? 0 : ttAmount(input)) : bank.fee;
    const gross = Math.round(amount * bank.latest.rate * 100) / 100;
    const net = fee === null || fee > gross ? null : Math.round((gross - fee) * 100) / 100;
    return { ...bank, fee, gross, net, ranked: bank.latest.date === date && net !== null };
  }).sort((a, b) => Number(b.ranked) - Number(a.ranked) || (b.net ?? b.gross) - (a.net ?? a.gross));
}

export type WireQuote = PriceRow & {
  bank: ReturnType<typeof ttComparison>[number];
  older: boolean;
  recipientAmount: null;
};

export function isWireQuote(row: PriceRow): row is WireQuote {
  return "bank" in row && row.product?.id === "swift-inward";
}

// A bank can also sell an unrelated transfer product with the same logo and slug.
export const wireKey = (row: WireQuote) => "swift-" + row.bank.slug;

export function wireQuotes(banks: TTBank[], amount: number, fees: Record<string, string>, today: string): WireQuote[] {
  if (!ttAmount(String(amount))) return [];
  const latest = banks.reduce((date, b) => b.latest.date > date ? b.latest.date : date, "");
  return ttComparison(banks, amount, fees).map(bank => ({
    bank, older: bank.latest.date !== latest || Date.parse(today) - Date.parse(bank.latest.date) > 3 * 86400000,
    providerSlug: bank.slug, providerName: bank.name, product: { id: "swift-inward", label: "Incoming SWIFT wire" },
    fundingLabel: "SWIFT", paymentMethods: ["wire"], basis: "published", partial: true, costComplete: false,
    // A TT buying rate alone never establishes a delivered amount.
    recipientAmount: null, feeAmount: bank.fee, feeCurrency: "INR", rate: bank.latest.rate,
    totalCostPct: null, delivery: null, observedAt: bank.latest.date, notes: [],
    missing: bank.fee === null ? ["Sender, intermediary and inward charges"] : ["Sender and intermediary charges"],
    source: bank.latest.source ?? ttBuySource,
  }));
}
