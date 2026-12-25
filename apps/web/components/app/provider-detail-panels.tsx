"use client";

import { currencyFlagCode, Flag } from "@railor/ui";
import { motion, useReducedMotion } from "motion/react";
import {
  Plane, Clock3, FileBadge, Globe2, Landmark, Percent, ArrowDownToLine,
  Target, TrendingUp, TriangleAlert, Wallet, Tag, RefreshCw, Gift,
} from "lucide-react";
import { transferMath } from "../../lib/transfer-breakdown";
import type { PriceRow, PricePromotions } from "@railor/core";
import { isCompleteLivePublicQuote } from "@railor/core/live-completeness";
import {
  extractTransferLimits,
  formatCurrencyMoney,
  formatCurrencyRate,
  RichFactText,
} from "../../lib/format-provider-facts";
import { isUnquotedFxSpread } from "../../lib/fee-level";
import { benchmarkPayoutDifference } from "../../lib/price-cost";
import { localReceiveRail } from "../../lib/how-to-receive";
import { deliverySummary, providerDelivery } from "../../lib/delivery-window";
import { isPartialPublishedReference } from "../../lib/price-sort";
import { isPlaceholder, providerFacts } from "../../lib/provider-facts";
import { VerificationGuide } from "./verification-guide";
import { BreakdownDetails, Explanation, SummaryBanner, TransferLimits } from "../price/provider-summary";
import ui from "../price/provider-summary.module.css";
import styles from "./price-check.module.css";

import { cleanLines } from "../../lib/provider-kyc-content";
export { hasKycContent } from "../../lib/provider-kyc-content";

type Assessment = PriceRow["profileAssessment"];
export function hasDeliveryContent(
  row: PriceRow,
  assessment: Assessment,
  delivery?: string | null,
  receipt?: string | null,
  from?: string,
  to?: string,
): boolean {
  const payment = assessment?.payment;
  const facts = row.providerSlug ? providerFacts(row.providerSlug, { from: from ?? "", to: to ?? "" }) : null;
  const candidates = [
    delivery ?? facts?.delivery?.detail ?? facts?.delivery?.label ?? payment?.delivery?.label ?? row.delivery,
    ...(assessment?.settlement ?? []),
    assessment?.corridors,
    assessment?.purpose,
    payment?.receipt?.detail ?? receipt ?? (facts?.paperwork ? facts.paperwork.lines.join(" ") : null),
  ];
  return cleanLines(candidates).length > 0;
}

export function KycGuide({ assessment, provider }: { assessment: Assessment; provider: string }) {
  const kyc = assessment?.kyc;
  const documents = kyc?.documents?.length ? kyc.documents : cleanLines(assessment?.verification ?? []);
  return <VerificationGuide provider={provider} kyc={kyc} documents={documents} />;
}

export function FeesAndLimits({
  row,
  profile,
  assessment,
  feeTax,
  method,
  from,
  to,
  amount,
  reference,
  preview,
  promotion,
  provider,
}: {
  row: PriceRow;
  assessment: Assessment;
  profile?: string;
  feeTax?: string | null;
  method: string | null;
  from: string;
  to: string;
  amount: number;
  reference: number | null;
  provider?: string;
  promotion?: PricePromotions["offers"][number];
  preview?: { repeat: boolean; unavailable: boolean; toggle: () => void };
}) {
  const facts = row.providerSlug ? providerFacts(row.providerSlug, { from, to, profile }) : null;
  const gap = reference && row.recipientAmount != null ? benchmarkPayoutDifference(row.recipientAmount, amount, reference, to) : null;

  const feeCurrency = row.feeCurrency ?? from;
  const { items, itemized, embedded, cashFee, net, gross, discount, bonus, base } = transferMath(row, amount, from, to);
  const hasTaxItem = itemized && items.some(item => item.tax);
  const feeNote = row.feeBreakdown || row.notes?.find(line => line.startsWith("Fee: "))?.slice(5);
  const feeDetail = feeNote && !isPlaceholder(feeNote) ? feeNote : null;

  const rawLimitLines = cleanLines(
    facts?.limits?.lines?.length
      ? facts.limits.lines
      : assessment?.limits
        ? [assessment.limits]
        : [],
  );
  const limitsSummary = rawLimitLines.length ? extractTransferLimits(rawLimitLines, { from, to, amount }) : null;

  const taxLines = cleanLines([row.taxNote, assessment?.payment?.feeTax?.detail, feeTax]);
  const tax = taxLines.length ? [taxLines[0]!] : row.taxIncluded == null ? cleanLines(facts?.tax?.lines ?? []) : [];
  const inclusiveTax = row.taxIncluded === true && /\bGST (?:is )?included\b|\binclud(?:ing|es) GST\b/i.test(tax[0] ?? feeDetail ?? "");
  const gst = [...tax, feeDetail].some(line => /\bGST\b/i.test(line ?? "")) ||
    (!tax.length && (from === "INR" || to === "INR"));
  const noAddedGst = tax.length === 1 && /\b(?:adds no GST|no GST is added)\b/i.test(tax[0]!);
  const missingGst = gst && !tax.length && row.taxIncluded == null && !/\bGST\b/i.test(feeDetail ?? "");
  const bankPattern = /intermediary|correspondent|(?:sender|receiv\w*|destination|beneficiary)[- ]bank|bank(?:ing)? (?:fees?|charges?|deductions?)/i;
  const missingItems = [...new Set(row.missing?.map(line => line.trim()).filter(Boolean))];
  const bankDetails = [...new Set([...missingItems, ...(row.notes ?? [])]
    .filter(line => bankPattern.test(line) && !line.startsWith("Fee: ") && !line.includes("http")))];
  const bankRoute = bankDetails.length > 0 || /bank|swift|wire|\bach\b|\bsepa\b/i.test(method ?? "") ||
    row.paymentMethods?.some(m => m === "local_bank" || m === "wire");
  const remaining = missingItems.filter(line => !bankDetails.includes(line));

  const unquotedFx = isUnquotedFxSpread(row);
  const partialRef = isPartialPublishedReference(row);

  const reconciles = net != null && !unquotedFx && !partialRef;
  const deductAfter = gross != null && !unquotedFx && !partialRef;
  const rateBonus = reconciles && bonus > 0;
  const feeDiscount = reconciles && discount > 0;
  const feePct = row.feeAmount != null && amount > 0 && feeCurrency === from && row.feeAmount > 0
    ? (row.feeAmount / amount * 100).toFixed(2) : null;
  const flatFee = feeDetail?.match(/^(\d+(?:\.\d+)?)% flat fee on fiat collections\.?$/i);
  const repeatsFee = flatFee && feePct && Number(flatFee[1]) === Number(feePct);
  const completeLive = isCompleteLivePublicQuote(row);
  const referenceOnly = !completeLive && (unquotedFx || row.partial || row.costComplete === false || row.feeAmount == null || missingItems.length > 0);
  const funding = [
    method && !isPlaceholder(method) ? method : null,
    row.feeAmount && row.side === "payer" ? "Sender pays the fee" : reconciles && row.feeAmount && row.side === "recipient" ? "Fee deducted from payout" : null,
  ].filter(Boolean).join(" · ");
  const heading = <div className={ui.breakdownHeading}>
    <h2><span className={ui.fullTitle}>Transfer breakdown</span><span className={ui.shortTitle}>Breakdown</span></h2>
    {preview && <button type="button" role="switch" aria-checked={!preview.repeat}
      className={ui.offerSwitch} onClick={preview.toggle}>First-transfer offer<span aria-hidden /></button>}
  </div>;
  if (preview?.unavailable) return <div className={ui.wrap}>
    {heading}
    <dl className={ui.breakdown}>
      <div><dt><Wallet />You send</dt><dd>{formatCurrencyMoney(amount, from)}</dd></div>
      <div className={ui.payout}><dt><ArrowDownToLine />Repeat transfer</dt><dd data-unavailable>Price unavailable</dd></div>
    </dl>
    <p role="status">The quote covers first transfers only. Check the regular rate and fees with {provider || "the provider"}.</p>
    <TransferLimits limits={limitsSummary} />
  </div>;
  const amountLine = row.feeAmount == null ? "Not itemized" :
    feeDiscount ? formatCurrencyMoney(-row.publicOffer!.standardFee!, from) :
    (reconciles && !embedded) || deductAfter ? formatCurrencyMoney(-row.feeAmount, feeCurrency) :
    formatCurrencyMoney(row.feeAmount, feeCurrency);
  const conversion = row.rate != null && row.rate > 0 && <div>
    <dt><TrendingUp />{rateBonus ? "Standard rate" : unquotedFx || (row.basis === "published" && row.rate === reference) ? "Reference rate" : "Exchange rate"}</dt>
    <dd className={reconciles || deductAfter ? ui.multiply : undefined}>
      {formatCurrencyRate(rateBonus ? row.publicOffer!.standardRate! : row.rate, to)} per {from}
    </dd>
  </div>;
  return (
    <div className={ui.wrap}>
      {heading}
      <BreakdownDetails bank={bankRoute}>
        <dl className={ui.breakdown}>
          <div><dt><Wallet />You send</dt><dd>{formatCurrencyMoney(amount, from)}</dd></div>
          {deductAfter && <>
            {conversion}
            <div className={ui.subtotal}><dt><RefreshCw />Before fees</dt><dd>{formatCurrencyMoney(gross, to)}</dd></div>
          </>}
          <div>
            <dt><Tag />{feeDiscount ? "Standard fee" : itemized ? "Total fees" : "Transfer fee"}{!feeDiscount && feePct && Number(feePct) > 0 ? ` (${feePct}%)` : ""}
              {(itemized || inclusiveTax) && feeDetail && <Explanation label="Fee calculation">{feeDetail}</Explanation>}
            </dt>
            <dd>{amountLine}</dd>
            {itemized && <dd className={ui.feeItems}>
              <dl>{items.filter(item => !feeDiscount || item.amount >= 0).map((item, i) => <div key={i}>
                <dt>{item.label}{item.includedInRate && " · in exchange rate"}</dt>
                <dd className={item.amount < 0 ? ui.credit : undefined}>
                  {item.amount < 0 ? "+" : ""}{formatCurrencyMoney(Math.abs(item.amount), feeCurrency)}
                </dd>
              </div>)}</dl>
            </dd>}
            {!itemized && !inclusiveTax && !repeatsFee && feeDetail && <dd className={ui.feeDetail}>{feeDetail}</dd>}
          </div>
          {reconciles && embedded > 0 && cashFee != null && cashFee > 0 && <div>
            <dt><Tag />Deducted before conversion</dt><dd>{formatCurrencyMoney(-cashFee, from)}</dd>
          </div>}
          {feeDiscount && <div className={ui.credit}>
            <dt><Gift />First-transfer discount</dt><dd>+{formatCurrencyMoney(discount, from)}</dd>
          </div>}
          {!hasTaxItem && <div className={ui.supporting}>
            <dt><Percent />{gst ? "GST" : "Taxes"}
              {(inclusiveTax || noAddedGst) && tax[0] && <Explanation label="Tax details">{tax[0]}</Explanation>}
              {missingGst && <Explanation label="GST information">The provider hasn’t supplied GST details. GST may still apply.</Explanation>}
            </dt>
            {missingGst ? <dd>Nil data</dd> : noAddedGst ? <dd>Nil added</dd> : inclusiveTax || !tax.length
              ? <dd>{row.taxIncluded === true ? "Included in fee" : row.taxIncluded === false ? "Check separately" : "Not itemized"}</dd>
              : tax.map(line => <dd className={ui.feeDetail} key={line}><RichFactText text={line} /></dd>)}
          </div>}
          {bankRoute && <div className={ui.supporting}>
            <dt><Landmark />Bank charges</dt>
            {bankDetails.length ? bankDetails.map(line => <dd key={line} className={ui.feeDetail}>{line}</dd>) :
              <dd>Check with bank</dd>}
          </div>}
          {reconciles && <div className={ui.subtotal}><dt><RefreshCw />Amount converted</dt><dd>{formatCurrencyMoney(net, from)}</dd></div>}
          {!deductAfter && conversion}
          {rateBonus && base != null && <>
            <div className={ui.supporting}><dt><Wallet />At standard rate</dt><dd>{formatCurrencyMoney(base / 100, to)}</dd></div>
            <div className={ui.credit}>
              <dt><Gift />First-transfer rate bonus</dt><dd>+{formatCurrencyMoney(bonus, to)}</dd>
              <dd className={ui.feeDetail}>Offer rate · {formatCurrencyRate(row.rate!, to)} per {from}</dd>
            </div>
          </>}
          {row.publicOffer && !rateBonus && !feeDiscount && !row.publicOffer.checkoutCredit &&
            !items.some(item => item.amount < 0 && itemized) &&
            <div className={ui.credit}><dt><Gift />First-transfer offer</dt><dd>+ Included in quote</dd></div>}
          <div className={ui.payout} aria-live="polite">
            <dt><ArrowDownToLine />{preview?.repeat ? "Repeat transfer estimate" : referenceOnly ? "Reference payout" : "Estimated payout"}</dt>
            <dd data-unavailable={row.recipientAmount == null || undefined}>{row.recipientAmount == null ? "Unavailable" : formatCurrencyMoney(row.recipientAmount, to)}</dd>
          </div>
        </dl>
        {!!row.publicOffer?.checkoutCredit && <p className={ui.extraOffer}>
          <Gift size={16} />+{formatCurrencyMoney(row.publicOffer.checkoutCredit, from)} off at checkout. This reduces what you pay and leaves the payout unchanged.
        </p>}
        {promotion && !row.publicOffer && !preview?.repeat && <div className={ui.extraOffer}>
          <Gift size={16} /><div><strong>+ {promotion.headline}</strong>
            <p>{promotion.newCustomersOnly && "New customers only. "}Excluded from this payout. <a href={promotion.sourceUrl} target="_blank" rel="noreferrer noopener">Offer terms ↗</a></p>
          </div>
        </div>}
        {funding && <p className={ui.funding}><Landmark size={17} />{funding}</p>}
        {gap?.kind === "cost" && (!referenceOnly || gap.costMinor !== 0) && <dl className={ui.supporting + " " + ui.breakdown}>
          <div className={ui.benchmark}>
            <dt><TrendingUp />{referenceOnly ? "Reference gap" : gap.costMinor < 0 ? "Above mid-market" : gap.costMinor ? "Below mid-market" : "At mid-market"}
              <Explanation label="Mid-market comparison">The difference between your payout and the full amount converted at the mid-market rate. This includes fees already deducted.</Explanation>
            </dt>
            <dd>{formatCurrencyMoney(Math.abs(gap.costMinor) / 100, to)}</dd>
          </div>
        </dl>}
      </BreakdownDetails>
      {row.shortfall != null && row.shortfall > 0 && <p>{formatCurrencyMoney(row.shortfall, to)} below the top quote</p>}
      <TransferLimits limits={limitsSummary} />
      {!completeLive && remaining.length > 0 && <section className={ui.callout}>
        <TriangleAlert /><div><h3>Still to confirm</h3>{remaining.map(line => <p key={line}>{line}</p>)}</div>
      </section>}
    </div>
  );
}

const FALLBACK_CURRENCY_CODES = new Set([
  "USD", "EUR", "GBP", "INR", "AUD", "CAD", "SGD", "AED", "JPY", "CHF",
  "HKD", "NZD", "CNY", "MXN", "BRL", "PHP", "THB", "MYR", "ZAR", "NGN",
  "KES", "PKR", "BDT", "NPR", "SAR", "QAR", "KWD", "SEK", "NOK", "DKK",
  "PLN", "TRY", "IDR", "KRW",
]);

function extractCurrencyCodes(text: string | null): string[] {
  if (!text) return [];
  const isoSet = typeof Intl.supportedValuesOf === "function"
    ? new Set(Intl.supportedValuesOf("currency"))
    : FALLBACK_CURRENCY_CODES;
  const matches = text.match(/\b[A-Z]{3}\b/g) ?? [];
  return Array.from(new Set(matches.filter((code) => isoSet.has(code))));
}

/** Visual delivery timing, payout rails, and post-payout settlement proof (without duplicating KYC onboarding docs or Fees & taxes). */
export function DeliveryAndPaperwork({
  row,
  assessment,
  delivery,
  receipt,
  from,
  to,
}: {
  row: PriceRow;
  assessment: Assessment;
  delivery?: string | null;
  receipt?: string | null;
  from?: string;
  to?: string;
}) {
  const reduce = useReducedMotion();
  const payment = assessment?.payment;
  const facts = row.providerSlug ? providerFacts(row.providerSlug, { from: from ?? "", to: to ?? "" }) : null;
  const upperFrom = from?.trim().toUpperCase() || "";
  const upperTo = to?.trim().toUpperCase() || "";

  const deliveryHeadline = providerDelivery(row, payment?.delivery?.label ?? facts?.delivery?.label);
  const deliveryDetail = cleanLines([delivery ?? facts?.delivery?.detail ?? payment?.delivery?.detail])[0] ?? null;
  const settlementLines = cleanLines(assessment?.settlement ?? []);
  const corridors = cleanLines([assessment?.corridors])[0] ?? null;
  const purpose = cleanLines([assessment?.purpose])[0] ?? null;
  const receiptText = cleanLines([
    payment?.receipt?.detail ?? receipt ?? (facts?.paperwork ? facts.paperwork.lines.join(" ") : null),
  ])[0] ?? null;

  if (!deliveryHeadline && !deliveryDetail && !settlementLines.length && !corridors && !purpose && !receiptText) {
    return null;
  }

  const timingLabel = deliveryHeadline ?? deliveryDetail ?? null;
  const shortSpeed = timingLabel ? deliverySummary(timingLabel) : null;
  const proofLabel = payment?.receipt?.label ?? (receiptText ? "Remittance proof" : null);
  const origin = currencyFlagCode(upperFrom);
  const destination = currencyFlagCode(upperTo);
  const codes = extractCurrencyCodes(corridors);
  const receiving = row.side === "recipient";
  const rows = [
    { icon: Clock3, label: "Delivery speed", value: shortSpeed, details: deliveryDetail && !/^by\b/i.test(deliveryDetail) && deliveryDetail !== shortSpeed ? [deliveryDetail] : [] },
    { icon: Landmark, label: "Payout rail", value: upperTo && (settlementLines.length || timingLabel) ? localReceiveRail(upperTo) : null,
      details: [...new Set([...(upperTo && (settlementLines.length || timingLabel) ? [upperTo + " bank"] : []), ...settlementLines])] },
    { icon: FileBadge, label: "Settlement proof", value: proofLabel, details: receiptText ? [receiptText] : [] },
    { icon: Globe2, label: "Supported routes", value: codes.length >= 2 ? codes.join(", ") : corridors,
      details: codes.length >= 2 && corridors ? [corridors] : [] },
    { icon: Target, label: "Eligible purpose", value: purpose, details: [] },
  ];

  return (
    <section className={styles.settlement} aria-label="Delivery & settlement">
      <header><h3>Delivery &amp; settlement</h3></header>
      {upperFrom && upperTo && (
        <div className={styles.routeMap}>
          {origin && <Flag code={origin} size={32} round />}
          <div><strong>{upperFrom}</strong><small>{receiving ? "Client pays" : "Sender pays"}</small></div>
          <div className={styles.flight} aria-hidden>
            <motion.span initial={reduce ? false : { x: -22, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ duration: .45 }}>
              <Plane size={19} fill="currentColor" />
            </motion.span>
          </div>
          <div><strong>{upperTo}</strong><small>{receiving ? "You receive" : "Recipient gets"}</small></div>
          {destination && <Flag code={destination} size={32} round />}
        </div>
      )}
      {rows.map(({ icon: Icon, label, value, details }) => {
        if (!value && !details.length) return null;
        const line = <><Icon size={17} aria-hidden /><strong>{label}</strong><span>{value ?? "View details"}</span></>;
        return details.length ? (
          <details key={label}>
            <summary className={styles.routeLine}>{line}</summary>
            {details.map(detail => <p key={detail}><RichFactText text={detail} /></p>)}
          </details>
        ) : <div key={label} className={styles.routeLine}>{line}</div>;
      })}
    </section>
  );
}
