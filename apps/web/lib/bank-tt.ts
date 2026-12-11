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
