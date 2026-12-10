"use client";

import type { ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowRightLeft,
  Banknote,
  CalendarClock,
  CheckCircle2,
  Clock3,
  CreditCard,
  FileBadge,
  FileText,
  Gauge,
  Globe2,
  IdCard,
  Info,
  Landmark,
  Percent,
  ShieldCheck,
  Target,
  Timer,
  TrendingUp,
  TriangleAlert,
  Users,
  Wallet,
} from "lucide-react";
import type { PriceRow } from "@railor/core";
import {
  DOC_LABEL,
  formatKycApprovalTime,
  kycDocumentRows,
  resolveKycVerifiers,
  type KycDocumentRow,
} from "../../lib/kyc-documents";
import {
  extractTransferLimits,
  formatCurrencyMoney,
  formatCurrencyRate,
  RichFactText,
} from "../../lib/format-provider-facts";
import { isUnquotedFxSpread } from "../../lib/fee-level";
import { benchmarkPayoutDifference } from "../../lib/price-cost";
import { localReceiveRail } from "../../lib/how-to-receive";
import { shortApproxDelivery } from "../../lib/price-display";
import { deliveryMinutes, isPartialPublishedReference } from "../../lib/price-sort";
import { isPlaceholder, providerFacts } from "../../lib/provider-facts";
import { DocumentArt, DocumentSpecimenGallery } from "./kyc-document-art";
import styles from "./price-check.module.css";

type Assessment = PriceRow["profileAssessment"];
type Tone = "green" | "orange" | "neutral";
type Topic = {
  label: string;
  icon: typeof Info;
  tone: Tone;
  details?: Array<string | null | undefined>;
  emphasis?: boolean;
  list?: boolean;
  scope?: string;
  body?: ReactNode;
};

const BOILERPLATE_NOTE = /^(?:Rate and fee as |Read from |The calculator used |Public .* funding|The website gives a standard|Includes .*?\. Confirm )/i;

function cleanLines(lines: Array<string | null | undefined>): string[] {
  return lines
    .map((line) => line?.trim())
    .filter((line): line is string => typeof line === "string" && line.length > 0 && !isPlaceholder(line) && !BOILERPLATE_NOTE.test(line));
}

export function hasKycContent(assessment: Assessment): boolean {
  const kyc = assessment?.kyc;
  const documents = kyc?.documents?.length ? kyc.documents : cleanLines(assessment?.verification ?? []);
  return Boolean(kyc?.approvalTime || documents.length);
}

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

/** Sources are listed once, on the Overview tab; the topics here carry no links of their own. */
function Topics({ topics, startDelay = 0 }: { topics: Topic[]; startDelay?: number }) {
  const reduce = useReducedMotion();
  return (
    <dl className={styles.requirements}>
      {topics.map(({ label, icon: Icon, tone, details, emphasis, list, scope, body }, idx) => {
        const cleaned = cleanLines(details ?? []);
        return (
          <motion.div
            key={label}
            className={styles.requirementTopic}
            data-emphasis={emphasis || undefined}
            initial={reduce ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduce ? 0 : 0.22, delay: reduce ? 0 : startDelay + idx * 0.04, ease: [0.22, 1, 0.36, 1] }}
          >
            <dt>
              <span className={styles.requirementSticker} data-tone={tone} aria-hidden="true">
                <Icon size={16} />
              </span>
              {label}
            </dt>
            {scope ? <dd className={styles.kycScope}><RichFactText text={scope} /></dd> : null}
            {body ? <dd>{body}</dd> : null}
            {list && cleaned.length > 0 ? (
              <dd>
                <ul className={styles.kycList}>
                  {cleaned.map((detail, index) => (
                    <li key={index}><RichFactText text={detail} /></li>
                  ))}
                </ul>
              </dd>
            ) : (
              cleaned.map((detail, index) => (
                <dd key={index}><RichFactText text={detail} /></dd>
              ))
            )}
          </motion.div>
        );
      })}
    </dl>
  );
}

const hasContent = (topic: Topic) => Boolean(topic.body || cleanLines(topic.details ?? []).length > 0);

/** The checklist: visual specimen cards up top, then each requirement with its matching document thumbnails. */
export function DocumentChecklist({ rows }: { rows: KycDocumentRow[] }) {
  return (
    <div className={styles.docChecklistWrap}>
      <DocumentSpecimenGallery rows={rows} />
      <ul className={styles.docList}>
        {rows.map((row) => (
          <li className={styles.docRow} key={row.text}>
            <span className={styles.docArt} data-count={Math.min(row.types.length, 3)} aria-hidden="true">
              {row.types.slice(0, 3).map((type) => (
                <DocumentArt key={type} type={type} height={row.types.length > 1 ? 40 : 48} />
              ))}
            </span>
            <div>
              <p className={styles.docTitle}>
                <strong>{row.types.map((type) => DOC_LABEL[type]).join(" · ")}</strong>
                <em data-need={row.need}>{row.need === "required" ? "Required" : "If asked"}</em>
              </p>
              <p className={styles.docText}><RichFactText text={row.text} /></p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The identity check, showing only verified approval speed, visual docs, and sender scope. Hides empty/unavailable states. */
export function KycGuide({ assessment, provider }: { assessment: Assessment; provider: string }) {
  const reduce = useReducedMotion();
  const kyc = assessment?.kyc;
  const time = kyc?.approvalTime ?? null;
  const approvalDigits = time ? formatKycApprovalTime(time.label, time.detail) : null;
  const documents = kyc?.documents?.length ? kyc.documents : cleanLines(assessment?.verification ?? []);
  const rows = kycDocumentRows(documents, kyc?.documentsNote, { country: kyc?.country, scope: kyc?.scope });
  const sender = kyc?.appliesTo === "sender";
  const verifier = kyc ? resolveKycVerifiers(provider, kyc) : null;

  if (!time && !rows.length) return null;

  const senderVerifierText = verifier?.partners.length
    ? verifier.partnerRun
      ? `${provider}’s KYC partners (${verifier.partners.join(", ")})`
      : `${provider} (via ${verifier.partners.join(", ")})`
    : provider;

  const topics: Topic[] = [
    ...(rows.length
      ? [{
          label: "Documents to prepare",
          icon: IdCard,
          tone: "green" as Tone,
          emphasis: true,
          scope: kyc ? `${sender ? "Sender verifies · " : ""}${kyc.scope}` : undefined,
          body: <DocumentChecklist rows={rows} />,
        }]
      : []),
    ...(sender
      ? [{
          label: "Who gets verified",
          icon: Users,
          tone: "neutral" as Tone,
          details: [`The sender verifies with ${senderVerifierText}. The recipient only shares bank/wallet details.`],
        }]
      : []),
  ];

  return (
    <div className={styles.requirementsPanel}>
      <div className={styles.kycGlance}>
        {time && approvalDigits ? (
          <motion.div
            data-tone="green"
            initial={reduce ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduce ? 0 : 0.18 }}
          >
            <span><Timer size={14} aria-hidden /> Approval time</span>
            <strong className={styles.kycNumeric}>{approvalDigits}</strong>
          </motion.div>
        ) : null}
        {rows.length > 0 ? (
          <motion.div
            initial={reduce ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduce ? 0 : 0.18, delay: reduce ? 0 : 0.04 }}
          >
            <span><FileText size={14} aria-hidden /> Documents</span>
            <strong className={styles.kycNumeric}>{rows.length} to prepare</strong>
          </motion.div>
        ) : null}
        {kyc && verifier ? (
          <motion.div
            initial={reduce ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduce ? 0 : 0.18, delay: reduce ? 0 : 0.08 }}
          >
            <span><ShieldCheck size={14} aria-hidden /> Verified by</span>
            <strong>{verifier.primary}</strong>
            {verifier.partners.length > 0 ? (
              <ul className={styles.kycPartnerList} aria-label="KYC verification partners">
                {verifier.partners.map((partner) => (
                  <li key={partner}>{partner}</li>
                ))}
              </ul>
            ) : null}
            {sender ? <small className={styles.kycVerifierNote}>Your sender verifies</small> : null}
          </motion.div>
        ) : null}
      </div>

      {time && approvalDigits ? (
        <motion.div
          className={styles.kycTimeCard}
          initial={reduce ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduce ? 0 : 0.22, delay: reduce ? 0 : 0.08 }}
        >
          <span className={styles.requirementSticker} data-tone="green" aria-hidden="true">
            <CalendarClock size={16} />
          </span>
          <div>
            <strong className={styles.kycNumeric}>Approval time · {approvalDigits}</strong>
            <p><RichFactText text={`${sender ? "Sender check · " : ""}${time.detail}`} /></p>
          </div>
        </motion.div>
      ) : null}

      <Topics topics={topics.filter(hasContent)} startDelay={0.1} />
    </div>
  );
}

/** Visual, scannable Fees & Limits tab — bold `$` symbols, visual Min/Max limits bar, zero unavailable filler. */
export function FeesAndLimits({
  row,
  assessment,
  feeTax,
  method,
  from,
  to,
  amount,
  reference,
}: {
  row: PriceRow;
  assessment: Assessment;
  feeTax?: string | null;
  method: string | null;
  from: string;
  to: string;
  amount: number;
  reference: number | null;
  provider?: string;
}) {
  const reduce = useReducedMotion();
  const facts = row.providerSlug ? providerFacts(row.providerSlug, { from, to }) : null;
  const gap = reference && row.recipientAmount != null ? benchmarkPayoutDifference(row.recipientAmount, amount, reference, to) : null;

  const feeCurrency = row.feeCurrency ?? from;
  const hasFeeValue = row.feeAmount != null || Boolean(row.feeBreakdown && !isPlaceholder(row.feeBreakdown));

  const rawLimitLines = cleanLines(
    facts?.limits?.lines?.length
      ? facts.limits.lines
      : assessment?.limits
        ? [assessment.limits]
        : [],
  );
  const limitsSummary = rawLimitLines.length ? extractTransferLimits(rawLimitLines, { from, to, amount }) : null;

  const taxLines = cleanLines([
    feeTax && !isPlaceholder(feeTax) && feeTax !== assessment?.fees ? feeTax : null,
    ...(facts?.tax?.lines ?? []),
  ]);
  const dedupedTax = Array.from(new Set(taxLines));

  const missingItems = cleanLines(row.missing ?? []);

  const unquotedFx = isUnquotedFxSpread(row);
  const partialRef = isPartialPublishedReference(row);

  const snapshotTiles: Array<{
    key: string;
    label: string;
    icon: typeof Banknote;
    value: ReactNode;
    sub?: ReactNode;
    positive?: boolean;
  }> = [
    ...(hasFeeValue
      ? [{
          key: "fee",
          label: "Transfer fee",
          icon: Banknote,
          positive: row.feeAmount === 0 && !unquotedFx,
          value: row.feeAmount != null
            ? (unquotedFx
                ? `${formatCurrencyMoney(0, feeCurrency)} + FX spread`
                : row.feeAmount === 0
                  ? `${formatCurrencyMoney(0, feeCurrency)} · Free`
                  : formatCurrencyMoney(row.feeAmount, feeCurrency))
            : <RichFactText text={row.feeBreakdown!} />,
          sub: row.feeAmount != null && row.feeBreakdown && !isPlaceholder(row.feeBreakdown)
            ? <RichFactText text={row.feeBreakdown} />
            : undefined,
        }]
      : []),
    ...(row.rate != null
      ? [{
          key: "rate",
          label: "Exchange rate",
          icon: ArrowRightLeft,
          value: `1 ${from} = ${formatCurrencyRate(row.rate, to)}`,
        }]
      : []),
    ...(row.recipientAmount != null
      ? [{
          key: "payout",
          label: `${formatCurrencyMoney(amount, from, { trimZeroCents: true })} sends`,
          icon: Wallet,
          value: formatCurrencyMoney(row.recipientAmount, to),
        }]
      : []),
    ...(gap?.kind === "cost"
      ? [{
          key: "mid",
          label: "vs Mid-market",
          icon: TrendingUp,
          positive: gap.costMinor <= 0 && !unquotedFx && !partialRef,
          value: unquotedFx || (partialRef && gap.costMinor === 0)
            ? "Reference rate · FX spread extra"
            : gap.costMinor === 0
              ? "0% · Mid-market"
              : `${formatCurrencyMoney(Math.abs(gap.costMinor) / 100, to)} ${gap.costMinor < 0 ? "above" : "below"}`,
          sub: gap.costMinor !== 0 && !unquotedFx ? `${(Math.abs(gap.bps) / 100).toFixed(2)}% ${gap.costMinor < 0 ? "better" : "spread"}${partialRef ? " · FX spread extra" : ""}` : undefined,
        }]
      : []),
  ];

  const metaPills: Array<{ key: string; icon: typeof CreditCard; label: string; value: string; tone?: Tone }> = [
    ...(method && !isPlaceholder(method) ? [{ key: "pay", icon: CreditCard, label: "Pay via", value: method, tone: "green" as Tone }] : []),
    ...(row.side === "payer"
      ? [{ key: "payer", icon: ShieldCheck, label: "Fee paid by", value: "Sender" }]
      : row.side === "recipient"
        ? [{ key: "payer", icon: ShieldCheck, label: "Fee paid by", value: "Deducted from payout" }]
        : []),
    ...(row.shortfall && row.shortfall > 0
      ? [{ key: "gap", icon: Target, label: "Below top quote", value: formatCurrencyMoney(row.shortfall, to) }]
      : []),
  ];

  const extraTopics: Topic[] = [
    ...(dedupedTax.length
      ? [{
          label: "Taxes & charges",
          icon: Percent,
          tone: "green" as Tone,
          details: dedupedTax,
        }]
      : []),
    ...(missingItems.length
      ? [{
          label: "Still to confirm",
          icon: TriangleAlert,
          tone: "orange" as Tone,
          list: true,
          details: missingItems,
        }]
      : []),
  ];

  return (
    <div className={styles.requirementsPanel}>
      {snapshotTiles.length > 0 ? (
        <div className={styles.feeSnapshotGrid}>
          {snapshotTiles.map((tile, idx) => (
            <motion.div
              key={tile.key}
              className={styles.feeSnapshotTile}
              data-positive={tile.positive || undefined}
              initial={reduce ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: reduce ? 0 : 0.2, delay: reduce ? 0 : idx * 0.04, ease: [0.22, 1, 0.36, 1] }}
            >
              <span className={styles.feeSnapshotHead}>
                <tile.icon size={13} aria-hidden />
                {tile.label}
              </span>
              <strong>{tile.value}</strong>
              {tile.sub ? <small>{tile.sub}</small> : null}
            </motion.div>
          ))}
        </div>
      ) : null}

      {metaPills.length > 0 ? (
        <motion.div
          className={styles.feeMetaStrip}
          initial={reduce ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: reduce ? 0 : 0.2, delay: reduce ? 0 : 0.12 }}
        >
          {metaPills.map((pill) => (
            <span key={pill.key} className={styles.feeMetaPill} data-tone={pill.tone}>
              <pill.icon size={13} aria-hidden />
              <span>{pill.label}:</span>
              <strong>{pill.value}</strong>
            </span>
          ))}
        </motion.div>
      ) : null}

      {limitsSummary ? (
        <motion.section
          className={styles.limitsCard}
          aria-label="Transfer limits"
          initial={reduce ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduce ? 0 : 0.24, delay: reduce ? 0 : 0.14, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className={styles.limitsHeader}>
            <div className={styles.limitsTitle}>
              <span className={styles.requirementSticker} data-tone="orange" aria-hidden="true">
                <Gauge size={16} />
              </span>
              <h3>Transfer limits</h3>
            </div>
            {limitsSummary.status === "within" ? (
              <span className={styles.limitStatusPill} data-status="within">
                <CheckCircle2 size={12} aria-hidden />
                Within limit
              </span>
            ) : limitsSummary.status === "below_min" ? (
              <span className={styles.limitStatusPill} data-status="warn">
                Below minimum
              </span>
            ) : limitsSummary.status === "above_max" ? (
              <span className={styles.limitStatusPill} data-status="warn">
                Above single limit
              </span>
            ) : null}
          </div>

          {limitsSummary.min || limitsSummary.max ? (
            <div className={styles.limitsRangeCard}>
              <div className={styles.limitEnd}>
                <span className={styles.limitCaption}>Min</span>
                <strong className={styles.limitValue}>
                  {limitsSummary.min ? limitsSummary.min.formatted : "No min"}
                </strong>
              </div>
              <div className={styles.limitTrackWrap} aria-hidden="true">
                <motion.span
                  className={styles.limitTrackFill}
                  initial={reduce ? false : { scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: reduce ? 0 : 0.45, delay: reduce ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
                />
              </div>
              <div className={styles.limitEnd} data-align="end">
                <span className={styles.limitCaption}>Max</span>
                <strong className={styles.limitValue}>
                  {limitsSummary.max ? limitsSummary.max.formatted : "Tiered"}
                </strong>
                {limitsSummary.max?.qualifier ? (
                  <small className={styles.limitQual}>{limitsSummary.max.qualifier}</small>
                ) : null}
              </div>
            </div>
          ) : null}

          {limitsSummary.chips.length > 0 ? (
            <div className={styles.limitChips}>
              {limitsSummary.chips.map((chip) => (
                <span key={`${chip.label}-${chip.value}`} className={styles.limitChip}>
                  <span>{chip.label}</span>
                  <strong>{chip.value}</strong>
                </span>
              ))}
            </div>
          ) : null}

          {limitsSummary.bullets.length > 0 ? (
            <ul className={styles.limitBullets}>
              {limitsSummary.bullets.map((bullet, idx) => (
                <li key={idx}><RichFactText text={bullet} /></li>
              ))}
            </ul>
          ) : null}
        </motion.section>
      ) : null}

      {extraTopics.length > 0 ? <Topics topics={extraTopics} startDelay={0.2} /> : null}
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

  const deliveryHeadline = row.delivery ?? payment?.delivery?.label ?? facts?.delivery?.label ?? null;
  const deliveryDetail = cleanLines([delivery ?? facts?.delivery?.detail])[0] ?? null;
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
  const mins = deliveryMinutes(timingLabel);
  const isFast = Number.isFinite(mins) && mins <= 1440;
  const speedStatusLabel = !Number.isFinite(mins)
    ? null
    : mins <= 15
      ? "Instant"
      : mins <= 1440
        ? "Under 24h"
        : "Standard";

  const shortSpeed = deliveryHeadline ?? (deliveryDetail ? (shortApproxDelivery(deliveryDetail) || "Varies by rail") : null);
  const proofLabel = payment?.receipt?.label ?? (receiptText ? "Remittance proof" : null);
  const proofPositive = Boolean(
    proofLabel && /free|efira|fira|firc/i.test(`${proofLabel} ${receiptText ?? ""}`),
  );

  const snapshotTiles: Array<{
    key: string;
    label: string;
    icon: typeof Clock3;
    value: string;
    sub?: string;
    positive?: boolean;
  }> = [
    ...(shortSpeed
      ? [{
          key: "speed",
          label: "Delivery speed",
          icon: Clock3,
          positive: isFast,
          value: shortSpeed,
        }]
      : []),
    ...(upperTo && (settlementLines.length > 0 || deliveryHeadline || deliveryDetail)
      ? [{
          key: "rail",
          label: "Payout rail",
          icon: Landmark,
          value: `${upperTo} bank`,
          sub: localReceiveRail(upperTo),
        }]
      : []),
    ...(proofLabel
      ? [{
          key: "proof",
          label: "Settlement proof",
          icon: FileBadge,
          positive: proofPositive,
          value: proofLabel,
        }]
      : []),
  ];

  const metaPills: Array<{ key: string; icon: typeof ArrowRightLeft; label: string; value: string; tone?: Tone }> = [
    ...(upperFrom && upperTo
      ? [{ key: "route", icon: ArrowRightLeft, label: "Route", value: `${upperFrom} → ${upperTo}` }]
      : []),
    ...(row.side === "recipient" || row.side === "payer"
      ? [{
          key: "flow",
          icon: Landmark,
          label: "Payout",
          value: row.side === "recipient" ? "Linked bank settlement" : "Direct to recipient",
          tone: "green" as Tone,
        }]
      : []),
  ];

  const journeyBullets = Array.from(new Set([
    ...(deliveryDetail ? [deliveryDetail] : []),
    ...settlementLines,
  ]));
  const showJourneyCard = Boolean(deliveryHeadline || deliveryDetail || settlementLines.length > 0);
  const corridorCodes = extractCurrencyCodes(corridors);

  const topics: Topic[] = ([
    ...(corridors
      ? [{
          label: "Supported routes",
          icon: Globe2,
          tone: "neutral" as Tone,
          ...(corridorCodes.length >= 2
            ? {
                body: (
                  <div className={styles.corridorChips} aria-label="Supported currencies">
                    {corridorCodes.map((code) => (
                      <span key={code} className={styles.corridorChip}>{code}</span>
                    ))}
                  </div>
                ),
              }
            : {}),
          details: [corridors],
        }]
      : []),
    { label: "Eligible purpose", icon: Target, tone: "neutral" as Tone, details: [purpose] },
    { label: "Settlement proof", icon: FileBadge, tone: "green" as Tone, details: [receiptText] },
  ] satisfies Topic[]).filter(hasContent);

  return (
    <div className={styles.requirementsPanel}>
      {snapshotTiles.length > 0 ? (
        <div className={styles.feeSnapshotGrid}>
          {snapshotTiles.map((tile, idx) => (
            <motion.div
              key={tile.key}
              className={styles.feeSnapshotTile}
              data-positive={tile.positive || undefined}
              initial={reduce ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: reduce ? 0 : 0.2, delay: reduce ? 0 : idx * 0.04, ease: [0.22, 1, 0.36, 1] }}
            >
              <span className={styles.feeSnapshotHead}>
                <tile.icon size={13} aria-hidden />
                {tile.label}
              </span>
              <strong>{tile.value}</strong>
              {tile.sub ? <small>{tile.sub}</small> : null}
            </motion.div>
          ))}
        </div>
      ) : null}

      {metaPills.length > 0 ? (
        <motion.div
          className={styles.feeMetaStrip}
          initial={reduce ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: reduce ? 0 : 0.2, delay: reduce ? 0 : 0.1 }}
        >
          {metaPills.map((pill) => (
            <span key={pill.key} className={styles.feeMetaPill} data-tone={pill.tone}>
              <pill.icon size={13} aria-hidden />
              <span>{pill.label}:</span>
              <strong>{pill.value}</strong>
            </span>
          ))}
        </motion.div>
      ) : null}

      {showJourneyCard ? (
        <motion.section
          className={styles.limitsCard}
          aria-label="Delivery & settlement"
          initial={reduce ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduce ? 0 : 0.24, delay: reduce ? 0 : 0.12, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className={styles.limitsHeader}>
            <div className={styles.limitsTitle}>
              <span className={styles.requirementSticker} data-tone="orange" aria-hidden="true">
                <Clock3 size={16} />
              </span>
              <h3>Delivery &amp; settlement</h3>
            </div>
            {speedStatusLabel ? (
              <span className={styles.limitStatusPill} data-status="within">
                <CheckCircle2 size={12} aria-hidden />
                {speedStatusLabel}
              </span>
            ) : null}
          </div>

          {upperFrom && upperTo ? (
            <div className={styles.deliveryTrackCard}>
              <div className={styles.deliveryNode}>
                <strong className={styles.deliveryNodeCode}>{upperFrom}</strong>
                <small className={styles.deliveryNodeSub}>
                  {row.side === "recipient" ? "Client pays" : "Sender pays"}
                </small>
              </div>
              <div className={styles.limitTrackWrap} aria-hidden="true">
                <motion.span
                  className={styles.limitTrackFill}
                  initial={reduce ? false : { scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: reduce ? 0 : 0.45, delay: reduce ? 0 : 0.18, ease: [0.22, 1, 0.36, 1] }}
                />
              </div>
              <div className={styles.deliveryNode} data-align="end">
                <strong className={styles.deliveryNodeCode}>{upperTo}</strong>
                <small className={styles.deliveryNodeSub}>{localReceiveRail(upperTo)}</small>
              </div>
            </div>
          ) : null}

          {journeyBullets.length > 0 ? (
            <ul className={styles.limitBullets}>
              {journeyBullets.map((bullet, idx) => (
                <li key={idx}><RichFactText text={bullet} /></li>
              ))}
            </ul>
          ) : null}
        </motion.section>
      ) : null}

      {topics.length > 0 ? <Topics topics={topics} startDelay={0.18} /> : null}
    </div>
  );
}
