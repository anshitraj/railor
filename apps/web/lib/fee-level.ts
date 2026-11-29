/**
 * How heavy a provider's stated fee is, as a share of what the customer sends.
 * Only a fee quoted in the sending currency is rated: converting another
 * currency would need a rate Railor doesn't have, and a guessed share is worse
 * than none.
 *
 * Bands follow the usual remittance yardsticks: up to 1% is a low fee, up to 3%
 * (the UN target for remittance costs) is moderate, anything above is high.
 */
export type FeeLevelName = "low" | "moderate" | "high";

export interface FeeLevel {
  level: FeeLevelName;
  /** Fee as basis points of the amount sent (100 bps = 1%). */
  bps: number;
  /** The same share as a fraction, for percent formatting. */
  share: number;
  label: string;
}

export const FEE_LOW_BPS = 100;
export const FEE_MODERATE_BPS = 300;
/** The gauge runs from 0 to this many bps; anything above sits at the red end. */
export const FEE_GAUGE_MAX_BPS = 500;

const LABEL: Record<FeeLevelName, string> = { low: "Low fee", moderate: "Moderate fee", high: "High fee" };

export function feeLevel(feeAmount: number | null | undefined, feeCurrency: string | null | undefined, sendCurrency: string, amount: number): FeeLevel | null {
  if (feeAmount == null || !Number.isFinite(feeAmount) || feeAmount < 0) return null;
  if (!feeCurrency || feeCurrency.toUpperCase() !== sendCurrency.toUpperCase()) return null;
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const share = feeAmount / amount;
  const bps = Math.round(share * 10_000);
  const level: FeeLevelName = bps <= FEE_LOW_BPS ? "low" : bps <= FEE_MODERATE_BPS ? "moderate" : "high";
  return { level, bps, share, label: LABEL[level] };
}

/** "$5.00" for a known currency, "5.00 XYZ" when the currency isn't one Intl recognises. */
export function feeMoney(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(value);
  } catch {
    return `${value.toFixed(2)} ${currency}`;
  }
}

/** "0.5%", "0.99%", "10%": at most two decimals, none when whole. */
export function feePercent(share: number): string {
  return new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 2 }).format(share);
}

/** Where the pin sits on the gauge, 0 to 100. */
export function feeGaugePosition(bps: number): number {
  return Math.min(100, Math.max(0, (bps / FEE_GAUGE_MAX_BPS) * 100));
}
