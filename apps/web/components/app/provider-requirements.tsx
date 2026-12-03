import { ArrowUpRight, Banknote, ClipboardList, Clock3, FileBadge, FileText, Gauge, Globe2, IdCard, Info, Landmark, Percent, ReceiptText, Target, Timer, TriangleAlert } from "lucide-react";
import type { PriceRow } from "@railor/core";
import { RichFactText } from "../../lib/format-provider-facts";
import { formatKycApprovalTime, kycDocumentRows, resolveKycVerifiers } from "../../lib/kyc-documents";
import { isPlaceholder, type ProviderFacts } from "../../lib/provider-facts";
import { DocumentSpecimenGallery } from "./kyc-document-art";
import styles from "./price-check.module.css";

const summaries = {
  documented: { title: "Before you transfer", icon: ClipboardList },
  unconfirmed: { title: "Transfer requirements", icon: Info },
  not_supported: { title: "Unavailable for this setup", icon: TriangleAlert },
};

function clean(values: Array<string | null | undefined>): string[] {
  return values.map((v) => v?.trim()).filter((v): v is string => Boolean(v) && !isPlaceholder(v));
}

/** How long the provider says approval takes, shown only when published. */
function KycTime({ kyc, provider }: { kyc: NonNullable<PriceRow["profileAssessment"]>["kyc"]; provider?: string }) {
  const time = kyc?.approvalTime;
  if (!time) return null;
  const approvalDigits = formatKycApprovalTime(time.label, time.detail);
  const verifier = provider ? resolveKycVerifiers(provider, kyc) : null;
  const verifierLabel = verifier
    ? verifier.partners.length
      ? `${verifier.primary} (${verifier.partners.join(", ")})`
      : verifier.primary
    : null;
  return (
    <div className={styles.requirementTopic} data-emphasis="true">
      <dt>
        <span className={styles.requirementSticker} data-tone="green" aria-hidden="true"><Timer size={16} /></span>
        KYC approval time
      </dt>
      <dd><strong className={styles.kycTime}>{approvalDigits}</strong></dd>
      {verifierLabel ? <dd className={styles.kycScope}>Verified by {verifierLabel}</dd> : null}
      <dd><RichFactText text={`${kyc.appliesTo === "sender" ? "Sender check · " : ""}${time.detail}`} /></dd>
    </div>
  );
}

export function ProviderRequirements({ assessment, feeTax, receipt, delivery, provider, facts }: {
  assessment: PriceRow["profileAssessment"]; feeTax?: string; receipt?: string | null; delivery?: string | null; provider?: string; facts?: ProviderFacts | null;
}) {
  const status = assessment?.status ?? "unconfirmed";
  const { title, icon: SummaryIcon } = summaries[status];
  const payment = assessment?.payment;
  const receiptDetail = payment?.receipt?.detail ?? receipt ?? (facts?.paperwork ? facts.paperwork.lines.join(" ") : undefined);
  const timing = payment?.delivery?.detail ?? delivery ?? facts?.delivery?.detail;
  const tax = payment?.feeTax?.detail ?? (!isPlaceholder(feeTax) ? feeTax : facts?.tax ? facts.tax.lines.join(" ") : undefined);
  const feeDetails = facts?.fees && isPlaceholder(assessment?.fees) ? facts.fees.lines : !isPlaceholder(assessment?.fees) ? [assessment?.fees] : facts?.fees?.lines;
  const limitDetails = facts?.limits && isPlaceholder(assessment?.limits) ? facts.limits.lines : !isPlaceholder(assessment?.limits) ? [assessment?.limits] : facts?.limits?.lines;
  const kyc = assessment?.kyc;
  const kycDocRows = kycDocumentRows(kyc?.documents?.length ? kyc.documents : clean(assessment?.verification ?? []), kyc?.documentsNote, { country: kyc?.country, scope: kyc?.scope });

  const topics = [
    { label: "KYC documents", icon: IdCard, tone: "green", details: clean(assessment?.verification ?? []), emphasis: true, list: true, scope: kyc ? `${kyc.appliesTo === "sender" ? "Sender’s check · " : ""}${kyc.scope}` : undefined },
    { label: "Invoice & payment documents", icon: FileText, tone: "neutral", details: clean(assessment?.documents ?? []) },
    { label: "Remittance proof", icon: FileBadge, tone: "green", details: clean([receiptDetail]) },
    { label: "Delivery & speed", icon: Clock3, tone: "orange", details: clean([timing]) },
    { label: "Taxes & charges", icon: Percent, tone: "orange", details: clean([tax]) },
    { label: "Export GST & income tax", icon: ReceiptText, tone: "green", details: clean([payment?.exportTax?.detail]) },
    { label: "Published fee schedule", icon: Banknote, tone: "orange", details: clean(feeDetails ?? []) },
    { label: "Transfer limits", icon: Gauge, tone: "neutral", details: clean(limitDetails ?? []) },
    { label: "Payout account", icon: Landmark, tone: "green", details: clean(assessment?.settlement ?? []) },
    { label: "Supported routes", icon: Globe2, tone: "neutral", details: assessment ? clean([assessment.corridors]) : [] },
    { label: "Payment purpose", icon: Target, tone: "neutral", details: assessment ? clean([assessment.purpose]) : [] },
  ].filter((topic) => topic.details.length > 0);

  const sources = Array.from(new Map(assessment?.sources.map((source) => [source.url, source]) ?? []).values());

  return (
    <div className={styles.requirementsPanel}>
      {assessment?.reasons?.length ? (
        <div className={styles.requirementsSummary} data-status={status}>
          <span className={styles.requirementSticker} aria-hidden="true"><SummaryIcon size={20} /></span>
          <div>
            <h3>{title}</h3>
            {assessment.reasons.map((reason, index) => <p key={index}><RichFactText text={reason} /></p>)}
          </div>
        </div>
      ) : null}

      <dl className={styles.requirements}>
        {status !== "not_supported" && kyc?.approvalTime && <KycTime kyc={kyc} provider={provider} />}
        {topics.map(({ label, icon: Icon, tone, details, emphasis, list, scope }) => (
          <div className={styles.requirementTopic} data-emphasis={emphasis || undefined} key={label}>
            <dt>
              <span className={styles.requirementSticker} data-tone={tone} aria-hidden="true"><Icon size={16} /></span>
              {label}
            </dt>
            {scope && <dd className={styles.kycScope}><RichFactText text={scope} /></dd>}
            {label === "KYC documents" && kycDocRows.length > 0 && <dd><DocumentSpecimenGallery rows={kycDocRows} /></dd>}
            {list
              ? <dd><ul className={styles.kycList}>{details.map((detail, index) => <li key={index}><RichFactText text={detail} /></li>)}</ul></dd>
              : details.map((detail, index) => <dd key={index}><RichFactText text={detail} /></dd>)}
          </div>
        ))}
      </dl>

      {assessment && sources.length > 0 && (
        <div className={styles.requirementsEvidence}>
          <ul aria-label="Provider sources">
            {sources.map((source) => (
              <li key={source.url}>
                <a href={source.url} target="_blank" rel="noreferrer noopener">
                  {source.label}<ArrowUpRight size={12} aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
          {assessment.reviewedAt ? (
            <p><strong>Rules reviewed <time dateTime={assessment.reviewedAt}>{assessment.reviewedAt}</time>.</strong></p>
          ) : null}
        </div>
      )}
    </div>
  );
}
