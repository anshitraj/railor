"use client";

import Link from "next/link";
import { ArrowRight, BadgeCheck, Banknote, Building2, Check, ChevronDown, Clock3, FileCheck2, Info, Loader2, RefreshCw, ShieldCheck } from "lucide-react";
import type { InvoiceDraft } from "@railor/core";
import type { FreelancerInvoice, InvoiceRouting } from "../../lib/freelancer";
import { providerConnectionPath, priceSourceTime } from "../../lib/connection-navigation";
import { formatProviderFee } from "../../lib/fee-level";
import { ProviderWordmark } from "./provider-wordmark";
import styles from "./freelancer-workspace.module.css";

type Candidate = InvoiceRouting["candidates"][number];
const money = (amount: number, currency: string) => `${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;
const basis = (row: Candidate) => ({ exact: "Account quote", live_public: "Public pricing", published: "Published estimate", market_estimate: "Market estimate" })[row.basis];

export function FreelancerReceivingRoutes({ routing, invoice, draft, busy, locked, provider, onSelect }: {
  routing: InvoiceRouting | null; invoice: FreelancerInvoice | null; draft: InvoiceDraft;
  busy: boolean; locked: boolean; provider: string; onSelect: (name: string) => void;
}) {
  const picked = routing?.candidates.find((row) => row.providerName === provider) ?? routing?.candidates.find((row) => row.providerSlug === routing.recommendedSlug) ?? null;
  const lowest = routing?.candidates.find((row) => row.providerSlug === routing.lowestEstimateSlug);
  const checked = routing ? new Date(routing.generatedAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) : null;
  // Nothing to show until there is a comparison to read: an empty "see what reaches your bank" card says nothing new.
  if (!routing && !busy) return null;
  return <>
    <section id="freelancer-receiving-routes" className={styles.panel} aria-label="Receiving routes" aria-busy={busy}>
      <div className={styles.panelHeading}><div><h2>Recommended receiving routes</h2><p>{invoice ? `For ${invoice.invoiceNumber} · ${routing?.amount ?? invoice.outstanding} ${invoice.currency}` : "Checking what reaches your bank."}</p></div><span className={styles.checked}><RefreshCw size={12} />{checked ? `Checked ${checked} UTC` : "Checking…"}</span></div>
      {!routing ? <div className={styles.routeEmpty} aria-live="polite">
        <h3>Finding your receiving options…</h3>
        <p>Checking provider eligibility, available prices and the requirements for this invoice.</p>
        <Loader2 className={styles.spin} size={20} />
      </div> : <>
        <div role="status" className={styles.routeNotice} data-confirmed={!!routing.recommendedSlug}><ShieldCheck size={17} /><p><strong>{routing.recommendedSlug ? "Best documented priced option identified" : "Provider confirmation is still needed"}</strong><span>{routing.recommendedSlug ? "Eligibility and route evidence support this estimate. Complete any listed onboarding checks." : "These prices are for planning. Confirm your payer country, account approval and missing costs before requesting payment."}</span></p></div>
        <div className={styles.routeList}>{routing.candidates.map((row) => <details key={row.providerSlug} className={styles.routeCard} data-recommended={row.providerSlug === routing.recommendedSlug} data-selected={row.providerName === provider}>
          <summary className={styles.routeSummary}>
            <div className={styles.routeProvider}><div><div className={styles.providerTitle}><h3><ProviderWordmark slug={row.providerSlug} name={row.providerName} /></h3>{row.providerSlug === routing.recommendedSlug && <span className={styles.bestBadge}>Best documented</span>}</div><p>{routing.currency} <ArrowRight size={9} /> {routing.settlementCurrency} · Bank receipt estimate</p><div className={styles.tags}><span>{basis(row)}</span><span data-warning={row.partial || !row.canRecommend}>{row.partial ? "Missing costs" : row.canRecommend ? "Route documented" : "Confirm eligibility"}</span></div></div></div>
            <div className={styles.routeAmount}><span>You receive {row.partial ? "(before missing costs)" : "(est.)"}</span><strong>{row.recipientAmount === null ? "Not priced" : money(row.recipientAmount, routing.settlementCurrency)}</strong><small>{row.rate === null ? "Rate not supplied" : `1 ${routing.currency} ≈ ${row.rate.toLocaleString("en-US", { maximumFractionDigits: 4 })} ${routing.settlementCurrency}`}</small></div>
            <div className={styles.routeFee}><span>Known provider fee</span><strong>{formatProviderFee(row, routing.currency) ?? "Confirm fee"}</strong><small>{row.totalCostPct === null ? "Total cost unconfirmed" : `~${row.totalCostPct}% total cost`}</small></div>
            <div className={styles.routeEta}><span>Delivery estimate</span><strong>{row.delivery ?? "Ask provider"}</strong></div><ChevronDown className={styles.expandArrow} size={16} />
          </summary>
          <div className={styles.routeDetail}><h4>Before you use this route</h4><p>{row.profileAssessment?.fees ?? row.notes.join(" ")}</p><p>{row.profileAssessment?.reasons.join(" ")}</p><p>{row.route ? `Route: ${row.route.eligibility.replaceAll("_", " ")}. ${row.route.reasons.join(" ")}` : "The payer-country route has not been confirmed."}</p><p>{row.profileAssessment?.verification.join(" ")}</p><p>{row.profileAssessment?.documents.join(" ")}</p><p>{row.profileAssessment?.limits}</p>{!!row.route?.outstandingRequirements.length && <p><strong>Still required:</strong> {row.route.outstandingRequirements.join(", ")}</p>}<div className={styles.sources}><span>{priceSourceTime(row.observedAt, row.basis)}</span>{row.source.url && <a href={row.source.url} target="_blank" rel="noreferrer">{row.source.label} ↗</a>}{row.profileAssessment?.sources.map((source) => <a key={source.url} href={source.url} target="_blank" rel="noreferrer">{source.label} ↗</a>)}</div><div className={styles.routeActions}><Link prefetch={false} href={providerConnectionPath(row.providerSlug)}>Connection options <ArrowRight size={12} /></Link>{row.profileAssessment?.status === "documented" && row.route?.eligibility !== "unavailable" && <button type="button" disabled={locked} onClick={() => onSelect(row.providerName)}>{provider === row.providerName ? <Check size={13} /> : <ArrowRight size={13} />}{provider === row.providerName ? "Selected for request" : "Use for request"}</button>}</div></div>
        </details>)}</div>
        {!routing.candidates.length && <div className={styles.notice}><Info size={18} /><p>No comparable prices are available for this setup yet. Check the provider requirements below or change the receiving setup.</p></div>}
        <div className={styles.routeHighlights}><div><BadgeCheck size={19} /><p><span>Best documented option</span><strong>{routing.candidates.find((row) => row.providerSlug === routing.recommendedSlug)?.providerName ?? "Needs confirmation"}</strong></p></div><div><Banknote size={19} /><p><span>Lowest complete estimate</span><strong>{lowest?.providerName ?? "Not available"}</strong></p></div><div><FileCheck2 size={19} /><p><span>Keep the evidence</span><strong>Review sources & documents</strong></p></div></div>
        <details className={styles.otherProviders}><summary>Other providers checked by routing <ChevronDown size={13} /></summary><div>{routing.routeOptions.map((row) => <article key={row.providerSlug}><strong>{row.providerName}</strong><p>{row.eligibility.replaceAll("_", " ")} · {row.settlement ?? "Delivery time unconfirmed"} · {row.reasons.join(" ")}</p>{!!row.outstandingRequirements.length && <p>Required: {row.outstandingRequirements.join(", ")}</p>}<Link prefetch={false} href={providerConnectionPath(row.providerSlug)}>Connection options</Link></article>)}{!routing.routeOptions.length && <p>No confirmed collection routes. Ask the provider to verify this setup.</p>}</div></details>
        <p className={styles.disclaimer}>These estimates are not locked quotes or a guarantee of bank credit. Receiving instructions must come from your approved provider account.</p>
      </>}
    </section>
    {picked && routing ? <section className={styles.panel} aria-label="Estimated bank credit"><div className={styles.panelHeading}><div><h2>What reaches your bank</h2><p>{picked && routing ? `Based on ${picked.providerName} · outstanding invoice balance` : "Understand the amount you’ll actually receive."}</p></div><Info size={15} className={styles.muted} /></div>
      {picked && routing ? <><div className={styles.breakdown}><div><span>Invoice balance</span><strong>{money(Number(routing.amount), routing.currency)}</strong></div><div><span>Known provider fee</span><strong>{formatProviderFee(picked, routing.currency) ?? "Confirm fee at provider"}</strong></div><div><span>Exchange rate</span><strong>{picked.rate === null ? "Not supplied" : picked.rate.toLocaleString("en-US", { maximumFractionDigits: 4 })}</strong><small>{routing.currency} → {routing.settlementCurrency}</small></div><div className={styles.netAmount} data-complete={!picked.partial}><span>{picked.partial ? "Before missing costs" : "Estimated bank credit"}</span><strong>{picked.recipientAmount === null ? "Not priced" : money(picked.recipientAmount, routing.settlementCurrency)}</strong></div></div><div className={styles.bankMeta}><span><Clock3 size={15} />{picked.delivery ?? "Confirm delivery with provider"}</span><span><Building2 size={15} />Bank credit in {routing.settlementCurrency}</span></div><p className={styles.disclaimer}>{picked.partial ? "Some costs are missing. This amount is not a complete net receiving quote." : "The source’s fee and FX assumptions are reflected in its estimate; additional bank or intermediary charges may apply."}</p></> : <div className={styles.bankEmpty}><div><FileTextMark /><strong>Invoice amount</strong><span>What your client owes</span></div><ArrowRight size={16} /><div><Banknote size={19} /><strong>Provider fees & FX</strong><span>Shown when supplied</span></div><ArrowRight size={16} /><div><Building2 size={19} /><strong>Bank credit</strong><span>{draft.settlementCurrency || "Your bank currency"}</span></div></div>}
    </section> : null}
  </>;
}

function FileTextMark() { return <FileCheck2 size={22} />; }
