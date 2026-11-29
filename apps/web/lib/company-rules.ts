import { and, desc, eq, gt, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { decisionApprovals, decisions, getDb, policyVersions, users } from "@railor/database";
import { listPolicies } from "@railor/core";
import { intentSummary } from "./rule-checks";

/** Each rule set with the rules people should see: the ones that are on, else the latest draft. */
export async function loadRuleSets(organizationId: string) {
  const policies = await listPolicies(organizationId);
  if (!policies.length) return [];
  const db = await getDb();
  const versions = await db.select().from(policyVersions).where(eq(policyVersions.organizationId, organizationId)).orderBy(desc(policyVersions.versionNumber));
  return policies.map((policy) => {
    const own = versions.filter((version) => version.policyId === policy.id);
    const active = own.find((version) => version.id === policy.activeVersionId);
    return { id: policy.id, name: policy.name, on: policy.status === "active" && Boolean(active), rules: (active ?? own[0])?.rules ?? {} };
  });
}

export async function countPendingReviews(organizationId: string) {
  const db = await getDb();
  const [row] = await db.select({ count: sql<number>`count(*)::int` }).from(decisionApprovals).where(and(
    eq(decisionApprovals.organizationId, organizationId), eq(decisionApprovals.status, "pending"), gt(decisionApprovals.expiresAt, new Date()),
  ));
  return row?.count ?? 0;
}

export interface ReviewItem {
  id: string;
  decisionId: string;
  status: string;
  amount: string;
  to: string;
  provider: string | null;
  requestedBy: string | null;
  /** The viewer asked for this one, so somebody else has to approve it. */
  mine: boolean;
  reviewedBy: string | null;
  comment: string;
  createdAt: Date;
  expiresAt: Date;
  reviewedAt: Date | null;
}

/** The latest 100 reviews with the payment each one is about. Lapsed ones read as expired. */
export async function loadReviews(organizationId: string, viewerId: string): Promise<ReviewItem[]> {
  const db = await getDb();
  const requester = alias(users, "requester");
  const reviewer = alias(users, "reviewer");
  const rows = await db.select({
    approval: decisionApprovals, intent: decisions.intentSnapshot, proposed: decisions.proposedExecutor, recommended: decisions.recommendedProviderSlug,
    requesterName: requester.name, requesterEmail: requester.email, reviewerName: reviewer.name, reviewerEmail: reviewer.email,
  }).from(decisionApprovals)
    .innerJoin(decisions, eq(decisions.id, decisionApprovals.decisionId))
    .leftJoin(requester, eq(requester.id, decisionApprovals.requestedBy))
    .leftJoin(reviewer, eq(reviewer.id, decisionApprovals.reviewedBy))
    .where(eq(decisionApprovals.organizationId, organizationId))
    .orderBy(desc(decisionApprovals.createdAt)).limit(100);
  const now = Date.now();
  return rows.map(({ approval, intent, proposed, recommended, requesterName, requesterEmail, reviewerName, reviewerEmail }) => ({
    id: approval.id, decisionId: approval.decisionId,
    status: ["pending", "approved"].includes(approval.status) && approval.expiresAt.getTime() <= now ? "expired" : approval.status,
    ...intentSummary(intent), provider: proposed ?? recommended,
    requestedBy: requesterName || requesterEmail, mine: approval.requestedBy === viewerId,
    reviewedBy: reviewerName || reviewerEmail, comment: approval.comment,
    createdAt: approval.createdAt, expiresAt: approval.expiresAt, reviewedAt: approval.reviewedAt,
  }));
}
