import Link from "next/link";
import { ArrowRight, Check, ChevronRight, Clock, Timer, UserCheck, Users } from "lucide-react";
import { loadProviderInputs } from "@railor/core";
import { requireSession } from "../../../lib/auth";
import { loadReviews, loadRuleSets, type ReviewItem } from "../../../lib/company-rules";
import { reviewStatus, span } from "../../../lib/rule-checks";
import { businessReviewContactEmail } from "../../../lib/business-verification";
import { CompanyGate } from "../../../components/app/company-gate";
import { hasCompanyAccess } from "../../../lib/workspace-profile";
import { ProductHeader } from "../../../components/app/product-ui";
import { LocalTime } from "../../../components/app/rules/local-time";
import { ReviewQueue, type QueueItem } from "../../../components/app/rules/review-queue";
import { RulesNav } from "../../../components/app/rules/rules-nav";
import styles from "../../../components/app/rules/rules.module.css";
import { isFeatureClosed } from "../../../lib/coming-soon";
import { ComingSoon } from "../../../components/app/coming-soon";

export const dynamic = "force-dynamic";
export const metadata = { title: "Needs review" };

const URGENT_MS = 60 * 60_000;

async function ApprovalsPageLive() {
  const session = await requireSession(); if (!session.organization) return null;
  if (!hasCompanyAccess(session.organization, session.user.isAdmin)) return <div className="product-page"><CompanyGate feature="Team reviews" next="/app/approvals" contactEmail={businessReviewContactEmail()} /></div>;
  const org = session.organization.id;
  const [reviews, sets, providerInputs] = await Promise.all([loadReviews(org, session.user.id), loadRuleSets(org), loadProviderInputs()]);
  const provider = (slug: string | null) => slug ? { slug, name: providerInputs.find((p) => p.slug === slug)?.name ?? slug } : null;
  const now = Date.now();
  const queued = (status: QueueItem["status"]): QueueItem[] => reviews.filter((review) => review.status === status).map((review) => ({
    id: review.id, decisionId: review.decisionId, status, amount: review.amount, to: review.to, provider: provider(review.provider),
    requestedBy: review.requestedBy, mine: review.mine, asked: span(now - review.createdAt.getTime()), left: span(review.expiresAt.getTime() - now),
    urgent: review.expiresAt.getTime() - now < URGENT_MS,
  }));
  const waiting = queued("pending");
  const ready = queued("approved");
  const earlier = reviews.filter((review) => !["pending", "approved"].includes(review.status));
  const canReview = ["owner", "admin"].includes(session.role ?? "");
  const approvalSet = sets.find((set) => set.on && typeof set.rules.humanApprovalAboveAmount === "number");
  const rulesHref = sets[0] ? `/app/policies/${(sets.find((set) => set.on) ?? sets[0]).id}` : "/app/policies";
  return (
    <div className="product-page space-y-8">
      <div>
        <RulesNav pending={waiting.length} />
        <ProductHeader eyebrow="Company" title="Needs review" description="Payments above your approval amount wait here until a teammate approves them." value={waiting.length} valueLabel={waiting.length === 1 ? "payment waiting" : "payments waiting"} />
      </div>
      <section aria-labelledby="waiting" className="space-y-4">
        <div className={styles.sectionHead}><h2 id="waiting">Waiting for review</h2></div>
        {waiting.length ? <ReviewQueue items={waiting} canReview={canReview} />
          : approvalSet ? (
            <div className={styles.empty}>
              <span className={styles.emptyIcon} data-tone="good"><Check size={22} strokeWidth={2.6} aria-hidden /></span>
              <h3>You&apos;re all caught up</h3>
              <p>Nothing is waiting. Payments above {Number(approvalSet.rules.humanApprovalAboveAmount).toLocaleString("en")} will show up here for a second person to approve.</p>
            </div>
          ) : (
            <div className={styles.empty}>
              <span className={styles.emptyIcon}><UserCheck size={22} aria-hidden /></span>
              <h3>No approval amount yet</h3>
              <p>Set an amount in your rules and larger payments will wait here for a second person, instead of going out on one person&apos;s say-so.</p>
              <Link href={rulesHref} className={styles.cta}>Set an approval amount<ArrowRight size={15} aria-hidden /></Link>
            </div>
          )}
        <ul className={styles.facts}>
          <li><Clock size={14} aria-hidden />A request stays open for up to 24 hours</li>
          <li><Timer size={14} aria-hidden />After approval, the payment has to be sent within 15 minutes</li>
          <li><Users size={14} aria-hidden />Nobody can approve their own request</li>
        </ul>
      </section>
      {ready.length ? (
        <section aria-labelledby="ready" className="space-y-4">
          <div className={styles.sectionHead}><h2 id="ready">Approved, ready to send</h2></div>
          <ReviewQueue items={ready} canReview={canReview} />
        </section>
      ) : null}
      {earlier.length ? (
        <section aria-labelledby="earlier" className="space-y-4">
          <div className={styles.sectionHead}><h2 id="earlier">Earlier reviews</h2><span>{earlier.length} shown</span></div>
          <div className={styles.table}>{earlier.map((review) => <EarlierRow key={review.id} review={review} provider={provider(review.provider)?.name} />)}</div>
        </section>
      ) : null}
    </div>
  );
}

function EarlierRow({ review, provider }: { review: ReviewItem; provider?: string }) {
  const { label, tone } = reviewStatus(review.status);
  return (
    <Link href={`/app/decisions/${review.decisionId}`} className={styles.done}>
      <span><strong>{review.amount} → {review.to}</strong><small>{[provider && `via ${provider}`, review.requestedBy && `asked by ${review.requestedBy}`].filter(Boolean).join(" · ")}</small></span>
      <span><span className="product-badge" data-tone={tone}>{label}</span>{review.reviewedBy ? <small>by {review.reviewedBy}{review.comment ? ` · “${review.comment}”` : ""}</small> : null}</span>
      <span className={styles.when}><LocalTime iso={(review.reviewedAt ?? review.expiresAt).toISOString()} /></span>
      <ChevronRight size={16} aria-hidden />
    </Link>
  );
}

/** Closed for now: see lib/coming-soon.ts. */
export default async function ApprovalsPage() {
  const session = await requireSession();
  if (isFeatureClosed("approvals", session.user.isAdmin)) return <ComingSoon feature="approvals" />;
  return <ApprovalsPageLive />;
}
