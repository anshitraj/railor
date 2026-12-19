"use client";

import type { ComponentPropsWithoutRef } from "react";
import type { BenchmarkCost } from "../../lib/price-cost";
import styles from "./animated-amount.module.css";

type Format = Intl.NumberFormatOptions;
const amountFormatter = new Intl.NumberFormat("en-US", { maximumFractionDigits: 20 });
const priceFormat = { minimumFractionDigits: 2, maximumFractionDigits: 2 };
const formatters = {
  "en-US": new Intl.NumberFormat("en-US", priceFormat),
  "en-IN": new Intl.NumberFormat("en-IN", priceFormat),
};
type PriceLocale = keyof typeof formatters;
// Render one text node per amount. Per-digit animation measured and laid out
// every visible quote on each edit, including the hidden input overlay.
export function RollingPrice({ value, locale = "en-US" }: { value: number; locale?: PriceLocale }) {
  return <>{formatters[locale].format(value)}</>;
}

export function QuoteAmount({ value, placeholder, locale }: {
  value: number | null;
  identity?: string;
  placeholder: string;
  locale?: PriceLocale;
}) {
  return value === null ? <>{placeholder}</> : <RollingPrice value={value} locale={locale} />;
}

type AmountInputProps = Pick<ComponentPropsWithoutRef<"input">, "id" | "aria-describedby" | "className" | "onChange"> & { value: string };

export function AmountInput({ value, className, ...props }: AmountInputProps) {
  const amount = Number(value);
  const showDigits = value !== "" && Number.isFinite(amount);
  return <span className={`${className} ${styles.field}`} data-roll={showDigits || undefined}>
    <input
      {...props}
      value={value}
      inputMode="decimal"
      enterKeyHint="done"
      pattern="[0-9]*[.,]?[0-9]*"
      autoComplete="off"
      placeholder="0"
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          event.currentTarget.blur();
        }
      }}
    />
    {showDigits && <span aria-hidden className={styles.digits}>
      {amountFormatter.format(amount)}
    </span>}
  </span>;
}

const TWO = { minimumFractionDigits: 2, maximumFractionDigits: 2 } as const;
const numberFormats = new Map<string, Intl.NumberFormat>();

export function RollingNumber({ value, format = TWO, prefix, suffix }: { value: number; format?: Format; prefix?: string; suffix?: string }) {
  const key = JSON.stringify(format);
  let formatter = numberFormats.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat("en-US", format);
    if (numberFormats.size >= 64) numberFormats.clear();
    numberFormats.set(key, formatter);
  }
  return <>{prefix}{formatter.format(value)}{suffix}</>;
}

/** "9.00 EUR · 0.99%": the cost against mid-market, using the same precision. */
export function RollingCost({ cost, unit = "percent", parentheses = false }: { cost: BenchmarkCost; parentheses?: boolean; unit?: "bps" | "percent" }) {
  const symbol = cost.currency === "INR" ? "₹" : "";
  const value = Math.abs(cost.costMinor) / 100;
  const digits = value >= 100 ? 0 : 2;
  return <>
    <RollingNumber value={value} format={{ minimumFractionDigits: digits, maximumFractionDigits: digits }} prefix={symbol || undefined} suffix={symbol ? undefined : ` ${cost.currency}`} />
    {cost.costMinor < 0 ? " better" : ""}{parentheses ? " (" : " · "}{unit === "percent"
      ? <RollingNumber value={cost.bps / 10_000} format={{ style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 2 }} />
      : <RollingNumber value={cost.bps} format={{ maximumFractionDigits: 0 }} suffix=" bps" />}{parentheses && ")"}
  </>;
}

/** "€8.99 below mid-market". */
export function RollingPayoutDifference({ difference }: { difference: BenchmarkCost }) {
  if (!difference.costMinor) return <>At mid-market</>;
  return <>
    <RollingNumber value={Math.abs(difference.costMinor) / 100} format={{ style: "currency", currency: difference.currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }} />
    {difference.costMinor < 0 ? " above" : " below"} mid-market
  </>;
}

/** "+0.99%" / "−0.12%" from basis points. */
export function RollingPercent({ bps }: { bps: number }) {
  return <RollingNumber value={Math.abs(bps) / 100} format={TWO} prefix={bps < 0 ? "−" : bps > 0 ? "+" : undefined} suffix="%" />;
}

/** An exchange rate at six significant digits. */
export function RollingRate({ value }: { value: number }) {
  return <RollingNumber value={value} format={{ maximumSignificantDigits: 6 }} />;
}
