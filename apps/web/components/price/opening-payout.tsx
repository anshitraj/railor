"use client";

import { Suspense, use } from "react";
import type { PriceCheckResult, PriceRow } from "@railor/core";
import { priceResponseMatches } from "../../lib/price-response";
import { priceView } from "../../lib/price-view";
import { isCashFirstProvider } from "../../lib/price-display";
import { QuoteAmount } from "./animated-amount";
import type { InitialQuote } from "./use-quote-state";
import { deliveryMinutes, hasMissingFee, isFxOnlyReference } from "../../lib/price-sort";
import { providerFacts } from "../../lib/provider-facts";

export function leadingPayout(quotes: PriceRow[], estimates: PriceRow[], from: string, to: string) {
  const liveOrCompleteQuotes = quotes.filter((row) => !(row.basis === "published" && row.partial));
  const transferFeeQuotes = liveOrCompleteQuotes.filter((row) => !hasMissingFee(row) && !isFxOnlyReference(row));
  const feeIncludedLiveQuotes = liveOrCompleteQuotes.filter((row) => !hasMissingFee(row));
  // The headline is never a cash-paid provider while any easier one has a price, even a dated estimate.
  const easy = (rows: PriceRow[]) => rows.filter((row) => row.recipientAmount != null && !isCashFirstProvider(row.providerSlug));
  const payoutPool = [easy(transferFeeQuotes), easy(feeIncludedLiveQuotes), easy(liveOrCompleteQuotes), liveOrCompleteQuotes, easy(estimates), easy(quotes)].find((rows) => rows.length) ?? quotes;
  let winnerRow: PriceRow | null = null;
  let winnerFee = Number.POSITIVE_INFINITY;
  let winnerMins = Number.POSITIVE_INFINITY;
  for (const row of payoutPool) {
    if (row.recipientAmount == null) continue;
    const fee = row.feeAmount != null && Number.isFinite(row.feeAmount) ? row.feeAmount : Number.POSITIVE_INFINITY;
    const mins = deliveryMinutes(row.delivery ?? providerFacts(row.providerSlug, { from, to })?.delivery?.label ?? null);
    const wins = !winnerRow
      || row.recipientAmount > (winnerRow.recipientAmount ?? -Infinity)
      || (row.recipientAmount === winnerRow.recipientAmount && (
        fee < winnerFee
        || (fee === winnerFee && (
          mins < winnerMins
          || (mins === winnerMins && row.providerName.localeCompare(winnerRow.providerName) < 0)
        ))
      ));
    if (wins) {
      winnerRow = row;
      winnerFee = fee;
      winnerMins = mins;
    }
  }
  return winnerRow;
}

// Stream only the amount into the existing output. The editable fields and
// provider actions stay outside this boundary, so a slow quote cannot reset
// the form. Both the server preview and the interactive view use the same
// input checks, expiry rules and payout ordering.
export function OpeningPayout({ first, complete, initial }: {
  first: Promise<PriceCheckResult | null>;
  complete: InitialQuote;
  initial: Parameters<typeof priceResponseMatches>[1];
}) {
  const early = use(first);
  return <Suspense fallback={<Payout result={early} initial={initial} />}>
    <FinalPayout complete={complete} initial={initial} />
  </Suspense>;
}

function FinalPayout({ complete, initial }: { complete: InitialQuote; initial: Parameters<typeof priceResponseMatches>[1] }) {
  return <Payout result={use(complete).result} initial={initial} />;
}

function Payout({ result, initial }: { result: PriceCheckResult | null; initial: Parameters<typeof priceResponseMatches>[1] }) {
  if (!result || !priceResponseMatches(result, initial)) return <>…</>;
  const { quotes, estimates, best } = priceView(result, Date.now());
  const row = leadingPayout(quotes, estimates, initial.from, initial.to) ?? best ?? quotes[0] ?? estimates[0];
  if (!row || row.recipientAmount == null || !Number.isFinite(row.recipientAmount)) return <>…</>;
  const label = row.basis === "exact" ? "Account quote" : row.basis === "live_public" ? "Reference" : "Estimate";
  return <>
    <QuoteAmount value={row.recipientAmount} placeholder="…" />
    <small className="ml-2 text-xs font-medium text-[var(--color-muted)]">{label} · {row.providerName}</small>
  </>;
}
