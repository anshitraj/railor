"use client";

import { Suspense, use } from "react";
import type { PriceCheckResult } from "@railor/core";
import { priceResponseMatches } from "../../lib/price-response";
import { comparisonView } from "../../lib/price-view";
import { needsEligibilityCheck, pricingSourceLabel } from "../../lib/price-display";
import { QuoteAmount } from "./animated-amount";
import type { InitialQuote } from "./use-quote-state";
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
  const { best: row } = comparisonView(result, Date.now());
  if (!row || row.recipientAmount == null || !Number.isFinite(row.recipientAmount)) return <>…</>;
  return <>
    <QuoteAmount value={row.recipientAmount} placeholder="…" />
    <small className="ml-2 text-xs font-medium text-[var(--color-muted)]">{pricingSourceLabel(row)} · {row.providerName}
      {needsEligibilityCheck(row) && " · Check account eligibility"}
    </small>
  </>;
}
