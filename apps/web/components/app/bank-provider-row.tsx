import { ArrowLeftRight, Banknote, Check, ChevronRight, CreditCard, Landmark, Smartphone, Wallet } from "lucide-react";
import type { PaymentMethod, PriceRow } from "@railor/core";
import { isCompleteLivePublicQuote } from "@railor/core/live-completeness";
import { feeMoney, formatProviderFee, isUnquotedFxSpread } from "../../lib/fee-level";
import { isCashFirstProvider, priceCollectedLabel, pricingSourceLabel } from "../../lib/price-display";
import { deliveryWindow } from "../../lib/delivery-window";
import { hasMissingFee, isFxOnlyReference } from "../../lib/price-sort";
import { taptapIndiaPayout } from "../../lib/taptap-india-payout";
import { isWireQuote } from "../../lib/bank-tt";
import { ProviderLogo } from "./provider-logo";
import styles from "./bank-provider-list.module.css";

const fundingTags = {
  local_bank: { label: "Bank", icon: Landmark },
  upi: { label: "UPI", icon: null },
  wire: { label: "Wire", icon: ArrowLeftRight },
  swift: { label: "SWIFT", icon: null },
  card: { label: "Card", icon: CreditCard },
  transfer_service: { label: "Transfer app", icon: Smartphone },
  bankOrUpi: { label: "Bank / UPI", icon: null },
  cash: { label: "Cash", icon: Banknote },
  wallet: { label: "Wallet", icon: Wallet },
  balance: { label: "Balance", icon: Wallet },
  bankOrWire: { label: "Bank / wire", icon: ArrowLeftRight },
  bankOrCard: { label: "Bank / card", icon: CreditCard },
};

/** The quote's funding method takes precedence over the user's filter. Never infer it from the payout currency. */
function fundingTag(row: PriceRow, selected?: PaymentMethod): keyof typeof fundingTags | null {
  const funding = (row.publicOffer?.fundingMethod || row.fundingLabel || "")
    .split(/→|->/)[0]!.replace(/[_-]/g, " ").trim();
  const bank = /\b(bank|bankaccount|ach|sepa|eft|interac|fpx|faster payments?)\b/i.test(funding);
  const card = /\b(card|debitcard|creditcard)\b|^(debit|credit)$/i.test(funding);
  if (bank && /\b(local|ach|sepa)\b/i.test(funding) && /\b(swift|wire)\b/i.test(funding)) {
    if (selected === "local_bank") return selected;
    if (selected !== "wire") return "bankOrWire";
  }
  if (/\bupi\b/i.test(funding)) return "upi";
  if (/\bcash\b/i.test(funding)) return "cash";
  if (/\bswift\b/i.test(funding)) return "swift";
  if (/\bwire\b/i.test(funding)) return "wire";
  if (/\bbalance\b/i.test(funding)) return "balance";
  if (/\b(wallet|mobile money)\b/i.test(funding)) return "wallet";
  if (bank && card) return selected === "card" || selected === "local_bank" ? selected : "bankOrCard";
  if (card) return "card";
  if (bank) return "local_bank";
  if (/\b(app|transfer service)\b/i.test(funding)) return "transfer_service";

  const methods = row.paymentMethods ?? [];
  if (isCashFirstProvider(row.providerSlug, row) && !methods.length && !funding) return "cash";
  if (methods.includes("wire") && /\bswift\b/i.test(row.product?.label ?? "")) {
    if (selected === "wire" || !/\b(or|local|sepa|ach)\b/i.test(row.product!.label)) return "swift";
  }
  if (selected && methods.includes(selected)) return selected;
  if (methods.includes("local_bank") && methods.includes("card")) return "bankOrCard";
  if (methods.includes("local_bank") && methods.includes("wire")) return "bankOrWire";
  const specific = methods.filter(method => method !== "transfer_service");
  return specific.length > 1 ? null : specific[0] ?? methods[0] ?? null;
}

// The transfer service filter identifies a channel, not the actual payment method.
function appPayoutTag(row: PriceRow, to: string): keyof typeof fundingTags | null {
  const payout = (row.publicOffer?.payoutMethod || row.fundingLabel?.split(/→|->/)[1] || "").replace(/[_-]/g, " ").trim();
  if (payout) {
    if (/^UPI\b/i.test(payout)) return "upi";
    if (/^bank (deposit|transfer|account)$/i.test(payout)) return "local_bank";
    return null;
  }
  const product = row.product?.id ?? "";
  if (product === "taptap-send:public-rates" && to === "INR") return taptapIndiaPayout(row.recipientAmount);
  if (/^aspora:[a-z]+-inr-bank$|^world-remit:[a-z]+-[a-z]+-deposit$/.test(product)) return "local_bank";
  return null;
}

export function isComparablePayout(row: PriceRow): row is PriceRow & { recipientAmount: number } {
  if (row.recipientAmount == null || !Number.isFinite(row.recipientAmount)) return false;
  if (hasMissingFee(row) || isFxOnlyReference(row) || isCashFirstProvider(row.providerSlug, row)) return false;
  if (row.basis === "market_estimate" || row.profileAssessment?.status === "not_supported") return false;
  if (row.basis === "live_public" && isCompleteLivePublicQuote(row)) return !row.publicOffer;
  return !row.partial && row.costComplete !== false && !row.missing?.length
    && row.profileAssessment?.priceApplicable !== false;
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
    if (isComparablePayout(row)) best = Math.max(best ?? -Infinity, minor(row.recipientAmount));
  }
  return (row: PriceRow) => {
    if (best == null || !isComparablePayout(row)) return null;
    return (best - minor(row.recipientAmount)) / scale;
  };
}

type RowProps = {
  row: PriceRow;
  paymentMethod?: PaymentMethod;
  from: string;
  to: string;
  delivery: string | null;
  gap: number | null;
  selected: boolean;
  promoted: boolean;
  flash?: "up" | "down";
  onSelect: () => void;
};

export function BankProviderRow({ row, paymentMethod, from, to, delivery, gap, selected, promoted, flash, onSelect }: RowProps) {
  if (row.recipientAmount == null) return null;
  const funding = fundingTag(row, paymentMethod);
  const payoutTag = funding === "transfer_service" ? appPayoutTag(row, to) : null;
  const method = payoutTag ?? funding;
  const Icon = method && fundingTags[method].icon;
  const missingFee = hasMissingFee(row);
  const wire = isWireQuote(row) ? row : null;
  const fee = wire ? (wire.bank.fee === null ? "Confirm inward fee" : `${feeMoney(wire.bank.fee, "INR")} inward fee`)
    : missingFee ? "Confirm fee" : isUnquotedFxSpread(row)
    ? "FX spread extra" : `${formatProviderFee(row, from)} fee`;
  const eta = wire ? null : deliveryWindow(delivery)?.label ?? "Check timing";
  const payout = feeMoney(row.recipientAmount, to);
  const conditions = [
    wire?.older && "Older rate",
    promoted && "Promoted",
    row.publicOffer && "First transfer only",
    /\bcash\b/i.test(row.publicOffer?.payoutMethod ?? row.fundingLabel?.split(/→|->/)[1] ?? "") && "Cash pickup",
  ].filter(Boolean).join(" · ");
  const reference = wire ? (wire.bank.net === null ? "Before fees" : "Wire charges extra")
    : row.publicOffer ? "Intro offer"
    : missingFee ? "Before fees" : row.basis === "published" && row.partial && !isUnquotedFxSpread(row)
    ? "FX spread extra" : "Reference only";
  const source = wire ? "Direct bank estimate" : pricingSourceLabel(row);
  const difference = gap != null && gap > 0 ? feeMoney(gap, to) : null;
  return (
    <button type="button" className={styles.row} aria-pressed={selected} onClick={onSelect}
      title={[row.providerName, source, wire?.bank.latest.date ?? priceCollectedLabel(row), row.feeBreakdown, delivery].filter(Boolean).join(" · ")}>
      <span className={styles.logo} aria-hidden>
        <ProviderLogo slug={row.providerSlug} name={row.providerName} src={row.logoUrl} size={48} />
      </span>
      <span className={styles.identity}>
        <span className={styles.heading}>
          <span className={styles.name}>{row.providerName}</span>
          {method && <span className={styles.method} data-method={method} title={payoutTag ? "Payout options" : undefined}>
            {Icon && <Icon size={13} aria-hidden />}
            <span>{fundingTags[method].label}{method === "local_bank" && <span className={styles.transfer}> transfer</span>}</span>
          </span>}
        </span>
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
        ) : gap === 0 ? <span className={styles.best}><Check size={16} strokeWidth={2.75} aria-hidden />Best payout</span>
          : <span>{reference}</span>}
      </span>
      <ChevronRight size={17} aria-hidden />
    </button>
  );
}
