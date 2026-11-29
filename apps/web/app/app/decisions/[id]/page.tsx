import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { decisionApprovals, getDb, payments, productEvents } from "@railor/database";
import { loadDecision, loadDecisionEvents, decisionAuthorization } from "@railor/core";
import { ArrowLeft } from "lucide-react";
import { requireSession } from "../../../../lib/auth";
import { countPendingReviews } from "../../../../lib/company-rules";
import { checkStatus, intentSummary, reviewStatus } from "../../../../lib/rule-checks";
import { ApprovalReview, ControlButton } from "../../../../components/app/control-forms";
import { RULE_NAMES } from "../../../../components/app/policy-setup";
import { ExecutionAccess } from "../../../../components/app/execution-access";
import { LocalTime } from "../../../../components/app/rules/local-time";
import { RulesNav } from "../../../../components/app/rules/rules-nav";
import styles from "../../../../components/app/rules/rules.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Rule check" };

const RESULT_TONE: Record<string, string> = { pass: "good", fail: "bad", unknown: "warn", not_applicable: "neutral" };
const RESULT_LABEL: Record<string, string> = { pass: "Passed", fail: "Failed", unknown: "Unknown", not_applicable: "Not checked" };

/** Whether the payment may go out right now, which an approval or a newer check can change. */
const SENDABLE: Record<string, string> = {
  policy_allowed: "Yes. It passes your rules.",
  human_approved: "Yes. A teammate approved it.",
  approval_required: "Not yet. It is waiting for approval.",
  revalidation_required: "No. This check is out of date.",
  policy_changed: "No. Your rules changed since this check.",
  deny: "No. Your rules block it.",
  insufficient_data: "No. There is not enough information.",
  no_verified_route: "No. There is no verified route.",
};

/** Every rule's verdict in plain language; the raw payload stays one click away for audits. */
function RuleTable({ evaluation }: { evaluation: Record<string, unknown> }) {
  const rules = Array.isArray(evaluation.ruleResults) ? (evaluation.ruleResults as Array<{ rule: string; result: string; message: string }>) : [];
  const count = (result: string) => rules.filter((r) => r.result === result).length;
  return <details className="mt-4 group" open={rules.some((r) => r.result === "fail")}>
    <summary className="cursor-pointer text-sm font-semibold">Rules · {count("pass")} passed · {count("fail")} failed · {count("unknown")} unknown</summary>
    {rules.length ? <ul className="mt-3 divide-y divide-[var(--color-line)] overflow-hidden rounded-xl border border-[var(--color-line)]">{rules.map((r, i) => <li key={`${r.rule}-${i}`} className="grid gap-2 bg-[var(--color-paper)] px-4 py-3 text-sm sm:grid-cols-[140px_minmax(0,220px)_1fr] sm:items-center"><span className="product-badge" data-tone={RESULT_TONE[r.result] ?? "neutral"}>{RESULT_LABEL[r.result] ?? r.result.replaceAll("_", " ")}</span><span className="font-semibold text-[var(--color-ink-soft)]" title={r.rule}>{RULE_NAMES[r.rule] ?? r.rule}</span><span className="text-[13px] leading-relaxed text-[var(--color-muted)]">{r.message}</span></li>)}</ul> : null}
    <details className="mt-3"><summary className="cursor-pointer text-xs text-[var(--color-muted)]">Show raw data</summary><pre className="mt-2 max-h-96 overflow-auto rounded-lg bg-[var(--color-paper)] p-4 text-xs">{JSON.stringify(evaluation, null, 2)}</pre></details>
  </details>;
}
export default async function DecisionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const session = await requireSession(); if (!session.organization) return null;
  const org = session.organization.id; const loaded = await loadDecision(org, id); if (!loaded) notFound();
  const { decision, candidates } = loaded; const db = await getDb();
  const [events, reviews, approvals, authorization, pending] = await Promise.all([
    loadDecisionEvents(org, id), db.select().from(productEvents).where(and(eq(productEvents.organizationId, org), eq(productEvents.targetId, id))).orderBy(productEvents.createdAt),
    db.select().from(decisionApprovals).where(and(eq(decisionApprovals.organizationId, org), eq(decisionApprovals.decisionId, id))), decisionAuthorization(org, id), countPendingReviews(org),
  ]);
  const approval = approvals[0];
  const approvalStatus = approval ? (approval.expiresAt.getTime() <= Date.now() && ["approved", "pending"].includes(approval.status) ? "expired" : approval.status) : null;
  const approvalState = approvalStatus ? reviewStatus(approvalStatus) : null;
  const result = checkStatus(decision.status).label;
  const summary = intentSummary(decision.intentSnapshot);
  const providerSlug = decision.proposedExecutor ?? decision.recommendedProviderSlug;
  const providerName = candidates.find((candidate) => candidate.providerSlug === providerSlug)?.providerName ?? providerSlug;
  const linkedPayments = await db.select({ id: payments.id, status: payments.status, mode: payments.mode }).from(payments)
    .where(and(eq(payments.organizationId, org), eq(payments.decisionId, id))).orderBy(desc(payments.createdAt)).limit(1);
  const explanation = decision.explain as { whySelected?: string[]; missingInformation?: string[]; whatWouldChange?: string[] };
  return <div className="product-page space-y-7"><div><RulesNav pending={pending} /><Link href="/app/decisions" className={styles.back}><ArrowLeft size={15} aria-hidden />Check history</Link></div>
    <section className="product-dark p-6 sm:p-9">
      <div className="relative z-10 grid gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(260px,.45fr)]">
        <div>
          <h1 className="font-display text-4xl font-semibold leading-none tracking-[-.05em] sm:text-6xl">{result}</h1>
          <p className="mt-5 font-display text-xl text-[#f5e7d9]">{summary.amount} <span className="px-2 text-[#ff9a70]">→</span> {summary.to}</p>
          <p className="mt-2 text-sm text-[#c8c0b6]">{providerName ? `via ${providerName}` : "No provider passed"}</p>
        </div>
        <div className="border-t border-white/20 pt-4 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
          <p className="text-xs font-semibold text-[#b5aaa0]">Can it be sent now?</p>
          <p className="mt-2 font-display text-xl">{SENDABLE[authorization.reason] ?? authorization.reason.replaceAll("_", " ")}</p>
          <p className="mt-2 text-xs leading-relaxed text-[#b5aaa0]">The first result stays on record. An approval or a new check can change whether it can be sent.</p>
          <div className="mt-5 flex flex-wrap gap-3">
            {session.role !== "viewer" && <ControlButton command={{ action: "revalidate", id }}>Check again</ControlButton>}
            <Link href={`/app/policies/${decision.policyId}`} className="self-center text-xs text-[#ffad8c] underline underline-offset-4">Rules, version {decision.policyVersionNumber} ↗</Link>
          </div>
        </div>
      </div>
      <div className="relative z-10 mt-7 border-t border-white/15 pt-4 text-xs text-[#b5aaa0]"><span className="product-mono break-all">Record hash {decision.decisionHash}</span>{decision.previousDecisionId && <Link className="ml-3 text-[#ffad8c] underline" href={`/app/decisions/${decision.previousDecisionId}`}>Previous check ↗</Link>}</div>
    </section>
    {approval && approvalState && <section className="product-panel p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-display text-xl font-semibold">Approval · {approvalState.label}</h2><span className="product-badge" data-tone={approvalState.tone}>{approvalState.label}</span></div>
      <p className="mt-2 text-sm text-[var(--color-muted)]">
        {approvalStatus === "pending" ? <>Open until <LocalTime iso={approval.expiresAt.toISOString()} />. </> : approvalStatus === "approved" ? <>Send before <LocalTime iso={approval.expiresAt.toISOString()} />. </> : null}
        Nobody can approve their own request, so a different owner or admin has to.
      </p>
      {["owner", "admin"].includes(session.role ?? "") && <div className="mt-5 border-t border-[var(--color-line)] pt-5"><ApprovalReview id={approval.id} status={approvalStatus ?? approval.status} /></div>}
    </section>}
    <section className="product-panel p-5 sm:p-7" aria-label="Payment status">
      <h2 className="font-display text-xl font-semibold">Payment: {linkedPayments.length ? linkedPayments[0]!.status.replaceAll("_", " ") : "not started"}</h2>
      {linkedPayments.length ? <p className="mt-2 text-sm text-[var(--color-muted)]">A payment is linked to this check. The check itself did not move any money.</p>
        : <><p className="mt-2 text-sm text-[var(--color-muted)]">This check did not move any money. Sending directly through connected providers is in private beta.</p>
          {session.role !== "viewer" && (decision.proposedExecutor ?? decision.recommendedProviderSlug) ? <ExecutionAccess provider={(decision.proposedExecutor ?? decision.recommendedProviderSlug)!} /> : null}</>}
    </section>
    <section className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(280px,.55fr)]">
      <div className="product-panel p-5 sm:p-7"><h2 className="font-display text-2xl font-semibold">Why this result</h2><div className="mt-5 space-y-3">{[...(explanation.whySelected ?? []), ...decision.warnings, ...(explanation.missingInformation ?? []), ...(explanation.whatWouldChange ?? [])].map((line, index) => <p className="flex gap-3 border-b border-[var(--color-line)] pb-3 text-sm leading-relaxed last:border-0" key={index}><span className="product-index">{String(index + 1).padStart(2, "0")}</span>{line}</p>)}</div></div>
      <div className="product-panel p-5 sm:p-7"><h2 className="font-display text-2xl font-semibold">The payment</h2><dl className="mt-5 grid grid-cols-2 gap-4 text-sm"><div><dt className="text-xs font-semibold text-[var(--color-muted)]">Amount</dt><dd className="mt-1 font-display text-2xl font-semibold tabular">{summary.amount}</dd></div><div><dt className="text-xs font-semibold text-[var(--color-muted)]">Checked</dt><dd className="mt-1">{decision.mode === "enforce" ? "One provider" : "Best provider"}</dd></div></dl><details className="mt-5 border-t border-[var(--color-line)] pt-4"><summary className="cursor-pointer text-sm font-semibold">Show all payment details</summary><pre className="mt-3 max-h-72 overflow-auto rounded-lg bg-[var(--color-paper)] p-3 text-xs">{JSON.stringify(decision.intentSnapshot, null, 2)}</pre></details></div>
    </section>
    <section className="space-y-3"><h2 className="font-display text-2xl font-semibold">Each provider, rule by rule</h2>{candidates.map((candidate) => <article className="product-panel p-5 sm:p-6" key={candidate.id}><div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-display text-lg font-semibold">{candidate.providerName}</h3><span className="product-badge" data-tone={RESULT_TONE[candidate.policyResult] ?? "neutral"}>{RESULT_LABEL[candidate.policyResult] ?? candidate.policyResult.replaceAll("_", " ")}</span></div><p className="mt-3 text-[13px] text-[var(--color-muted)]">Route: {(candidate.routeCertainty ?? "unknown").replaceAll("_", " ")} · Accepts your company: {(candidate.entityEligibility ?? "unknown").replaceAll("_", " ")}{candidate.selected ? " · Chosen" : ""}</p><RuleTable evaluation={candidate.policyEvaluation} />{candidate.evidenceIds.length > 0 && <p className="mt-3 break-all text-xs text-[var(--color-muted)]">Sources: {candidate.evidenceIds.join(", ")}</p>}</article>)}</section>
    <section className="space-y-3"><h2 className="font-display text-2xl font-semibold">What happened</h2><div className="product-panel divide-y divide-[var(--color-line)]">{events?.map((event) => <p className="grid gap-2 p-4 text-sm sm:grid-cols-[190px_1fr]" key={event.id}><span className="text-[13px] text-[var(--color-muted)]"><LocalTime iso={event.createdAt.toISOString()} /></span>{event.detail}</p>)}{reviews.map((event) => <p className="grid gap-2 p-4 text-sm sm:grid-cols-[190px_1fr]" key={event.id}><span className="text-[13px] text-[var(--color-muted)]"><LocalTime iso={event.createdAt.toISOString()} /></span>{event.kind.replaceAll("_", " ")} · {String(event.data.comment ?? "")}</p>)}</div></section>
  </div>;
}
