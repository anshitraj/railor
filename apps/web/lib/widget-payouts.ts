import { moneyScale } from "./transfer-check";

/** Compare the displayed payouts in destination minor units, including zero- and three-decimal currencies. */
export function payoutCurrency(currency: string) {
  const scale = moneyScale(currency);
  const digits = Math.log10(scale);
  const format = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  return {
    display: (value: number) => format.format(value),
    units: (value: number) => Number(format.format(value).replace(/[,.]/g, "")),
    amount: (units: number) => format.format(units / scale),
    parseBill(input: string) {
      const trimmed = input.trim();
      const value = /^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(trimmed) ? trimmed.replaceAll(",", "") : trimmed;
      if (!value) return undefined;
      if (!/^\d{1,12}(?:\.\d{0,3})?$/.test(value)) return null;
      const [whole, part = ""] = value.split(".");
      if (part.length > digits) return null;
      const units = Number(whole) * scale + Number(part.padEnd(digits, "0"));
      return units > 0 ? units : null;
    },
    digits,
  };
}

export function payoutMedian(units: number[]) {
  if (units.length < 2) return null;
  const sorted = [...units].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median = (sorted[mid]! + sorted[sorted.length - 1 - mid]!) / 2;
  return median > 0 ? median : null;
}

export type SpreadUnit = "bps" | "%";

export function payoutSpread(payout: number, median: number, unit: SpreadUnit) {
  const difference = payout - median;
  const magnitude = Math.abs(difference) * 10_000 / median;
  const tiny = magnitude > 0 && magnitude < 1;
  const value = unit === "bps"
    ? (tiny ? "<1" : Math.round(magnitude).toLocaleString("en-US")) + " bps"
    : (tiny ? "<0.01" : (magnitude / 100).toFixed(2)) + "%";
  return { direction: Math.sign(difference), value };
}
