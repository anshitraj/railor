import type { PriceRow } from "@railor/core";

export const ttCurrencies = ["USD", "GBP", "EUR", "AED"] as const;
export type TTCurrency = typeof ttCurrencies[number];
export type TTPoint = { date: string; rate: number; time: string | null };
export type TTBank = {
  name: string;
  slug: string;
  history: TTPoint[];
  latest: TTPoint;
  fee: number | null;
  feeSource: string | null;
  checked: string | null;
};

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
  recipientAmount: number;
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
    recipientAmount: bank.net ?? bank.gross, feeAmount: bank.fee, feeCurrency: "INR", rate: bank.latest.rate,
    totalCostPct: null, delivery: null, observedAt: bank.latest.date, notes: [],
    missing: ["Sender and intermediary charges"],
    source: { label: "TTBuy Rates", url: "https://ttbuyrates.rakshithnettar.com/about" },
  }));
}

/** Interleave fresh credits by amount without putting incomplete wires in the provider benchmark. */
export function mergeWirePrices(providers: PriceRow[], wires: WireQuote[], byPayout: boolean, comparable?: (row: PriceRow) => boolean): PriceRow[] {
  if (!byPayout || !wires.length) return [...providers, ...wires];
  const current = wires.filter(row => !row.older && row.bank.ranked);
  const merged: PriceRow[] = [];
  let i = 0;
  for (const provider of providers) {
    while (i < current.length && (comparable?.(provider) === false || current[i]!.recipientAmount > (provider.recipientAmount ?? 0))) {
      merged.push(current[i++]!);
    }
    merged.push(provider);
  }
  return [...merged, ...current.slice(i), ...wires.filter(row => row.older || !row.bank.ranked)];
}
