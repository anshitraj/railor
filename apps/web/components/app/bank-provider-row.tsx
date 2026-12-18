import { ChevronRight } from "lucide-react";
import type { PriceRow } from "@railor/core";
import { feeMoney, formatProviderFee, isUnquotedFxSpread } from "../../lib/fee-level";
import { isCashFirstProvider, priceCollectedLabel, pricingSourceLabel, shortApproxDelivery } from "../../lib/price-display";
import { hasMissingFee, isFxOnlyReference } from "../../lib/price-sort";
import { ProviderLogo } from "./provider-logo";
import styles from "./bank-provider-list.module.css";

function comparable(row: PriceRow): row is PriceRow & { recipientAmount: number } {
  return row.recipientAmount != null && Number.isFinite(row.recipientAmount)
    && !row.partial && row.costComplete !== false && !row.missing?.length
    && !hasMissingFee(row) && !isFxOnlyReference(row) && !isCashFirstProvider(row.providerSlug)
    && row.basis !== "market_estimate" && row.profileAssessment?.priceApplicable !== false;
}

/** Compare the displayed payouts, including in currencies without cents. */
export function payoutComparison(rows: PriceRow[], currency: string) {
  const digits = /^[a-z]{3}$/i.test(currency)
    ? new Intl.NumberFormat("en-US", { style: "currency", currency }).resolvedOptions().maximumFractionDigits
    : 2;
  const scale = 10 ** (digits ?? 2);
  const minor = (amount: number) => Math.round(amount * scale);
  let best: number | null = null;
  for (const row of rows) {
    if (comparable(row)) best = Math.max(best ?? -Infinity, minor(row.recipientAmount));
  }
  return (row: PriceRow) => {
    if (best == null || !comparable(row)) return null;
    return (best - minor(row.recipientAmount)) / scale;
  };
}

type RowProps = {
  row: PriceRow;
  from: string;
  to: string;
  delivery: string | null;
  gap: number | null;
  selected: boolean;
  promoted: boolean;
  flash?: "up" | "down";
  onSelect: () => void;
};

export function BankProviderRow({ row, from, to, delivery, gap, selected, promoted, flash, onSelect }: RowProps) {
  if (row.recipientAmount == null) return null;
  const missingFee = hasMissingFee(row);
  const fee = missingFee ? "Confirm fee" : isUnquotedFxSpread(row)
    ? "FX spread extra" : `${formatProviderFee(row, from)} fee`;
  const eta = delivery && shortApproxDelivery(delivery).replace(/ \(approx\)$/i, "");
  const payout = feeMoney(row.recipientAmount, to);
  const conditions = [
    promoted && "Promoted",
    row.publicOffer && "First transfer only",
    isCashFirstProvider(row.providerSlug) && "Cash required",
  ].filter(Boolean).join(" · ");
  const reference = missingFee ? "Before fees" : row.basis === "published" && row.partial && !isUnquotedFxSpread(row)
    ? "FX spread extra" : "Reference only";
  const source = pricingSourceLabel(row);
  const difference = gap != null && gap > 0 ? feeMoney(gap, to) : null;
  return (
    <button type="button" className={styles.row} aria-pressed={selected} onClick={onSelect}
      title={[row.providerName, source, priceCollectedLabel(row), row.feeBreakdown, delivery].filter(Boolean).join(" · ")}>
      <span className={styles.logo} aria-hidden>
        <ProviderLogo slug={row.providerSlug} name={row.providerName} src={row.logoUrl} size={40} />
      </span>
      <span className={styles.identity}>
        <span className={styles.name}>{row.providerName}</span>
        <span className={styles.terms}>
          <span>{fee}</span>
          {eta && <span title={delivery ?? undefined}>· {eta}</span>}
        </span>
        {conditions && <span className={styles.conditions}>{conditions}</span>}
      </span>
      <span className={styles.result}>
        <span className="sr-only">{source}, payout </span>
        <span className={styles.amount} data-move={flash}>{payout}</span>
        {difference ? (
          <span className={styles.gap}>
            <span className={styles.prefix}>You get less by </span>
            <strong>{difference}</strong><span className={styles.suffix}> less</span>
          </span>
        ) : gap === 0 ? <span className={styles.best}>Best payout</span>
          : <span>{reference}</span>}
      </span>
      <ChevronRight size={17} aria-hidden />
    </button>
  );
}
