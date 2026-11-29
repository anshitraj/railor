import { FREQUENCY_LABEL } from "./plans";

interface AlertLike { frequency: keyof typeof FREQUENCY_LABEL; digest: boolean; targetRate: number | null }

/** "94.5" or "0.9131": enough decimals to tell two nearby rates apart. */
export function formatTargetRate(rate: number): string {
  return rate.toLocaleString("en-US", { maximumFractionDigits: rate >= 10 ? 2 : 4 });
}

/** What an alert does, in words: "Daily updates", "Alert at 94.5", or both. */
export function describeAlert(alert: AlertLike): string {
  const digest = alert.digest ? `${FREQUENCY_LABEL[alert.frequency]} updates` : null;
  const target = alert.targetRate !== null ? `alert at ${formatTargetRate(alert.targetRate)}` : null;
  const text = [digest, target].filter(Boolean).join(" + ");
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : "Updates on";
}
