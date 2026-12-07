import "server-only";
import { and, arrayOverlaps, desc, eq, gt, inArray, lte, or, sql } from "drizzle-orm";
import { agentAnswers, agentLearnings, ensureMigrated, getDb, type AgentLearning } from "@railor/database";
import type { AgentAnswer } from "./engine";
import type { Evidence, EvidenceKind } from "./evidence";
import { extractLearnings, pickLearnings, topicKeys, voteWeight, type MemoryItem } from "./memory";

/** Learnings that bear on a question. A failed lookup returns none: memory helps, it never blocks. */
export async function recallLearnings(question: string): Promise<MemoryItem[]> {
  const keys = topicKeys(question);
  if (keys.length < 2) return [];
  try {
    await ensureMigrated();
    const db = await getDb();
    const candidates = await db
      .select()
      .from(agentLearnings)
      .where(and(eq(agentLearnings.status, "active"), gt(agentLearnings.expiresAt, new Date()), gt(agentLearnings.confirmations, 0), arrayOverlaps(agentLearnings.keys, keys)))
      .orderBy(desc(agentLearnings.confirmations), desc(agentLearnings.lastConfirmedAt))
      .limit(200);
    const picked = pickLearnings(question, candidates);
    if (picked.length) {
      await db
        .update(agentLearnings)
        .set({ timesUsed: sql`${agentLearnings.timesUsed} + 1` })
        .where(inArray(agentLearnings.id, picked.map((p) => p.id)));
    }
    return picked.map(toMemoryItem);
  } catch (error) {
    console.error(JSON.stringify({ event: "agent_memory_recall_failed", message: error instanceof Error ? error.message.slice(0, 200) : "unknown" }));
    return [];
  }
}

function toMemoryItem(row: AgentLearning): MemoryItem {
  return {
    id: row.id,
    statement: row.statement,
    sourceKind: row.sourceKind as EvidenceKind,
    sourceTitle: row.sourceTitle,
    sourceUrl: row.sourceUrl,
    sourceObservedAt: row.sourceObservedAt,
    excerpt: row.excerpt,
  };
}

export interface RecordAnswerInput {
  id: string;
  organizationId: string;
  userId: string | null;
  product: "metabolic" | "sunday";
  mode: string;
  question: string;
  answer: AgentAnswer;
  ledger: Evidence[];
  usedLearningIds: string[];
  costUsd?: number | null;
  seconds?: number | null;
}

/** Keeps a finished answer and learns what it established. Returns how many facts it learned or confirmed. */
export async function recordAnswer(input: RecordAnswerInput): Promise<number> {
  try {
    await ensureMigrated();
    const db = await getDb();
    await db.insert(agentAnswers).values({
      id: input.id,
      organizationId: input.organizationId,
      userId: input.userId,
      product: input.product,
      mode: input.mode,
      question: input.question.slice(0, 2_000),
      headline: input.answer.headline.slice(0, 500),
      answer: input.answer,
      usedLearningIds: input.usedLearningIds,
      costUsd: input.costUsd == null ? null : String(input.costUsd),
      seconds: input.seconds == null ? null : String(input.seconds),
    }).onConflictDoNothing();

    const drafts = extractLearnings(input.answer, input.ledger);
    for (const draft of drafts) {
      await db
        .insert(agentLearnings)
        .values({ ...draft, originAnswerId: input.id })
        .onConflictDoUpdate({
          target: agentLearnings.statementHash,
          set: {
            confirmations: sql`case when ${agentLearnings.status} = 'active' then ${agentLearnings.confirmations} + 1 else ${agentLearnings.confirmations} end`,
            lastConfirmedAt: new Date(),
            expiresAt: draft.expiresAt,
            excerpt: draft.excerpt,
            sourceObservedAt: draft.sourceObservedAt,
          },
        });
    }
    return drafts.length;
  } catch (error) {
    console.error(JSON.stringify({ event: "agent_memory_record_failed", message: error instanceof Error ? error.message.slice(0, 200) : "unknown" }));
    return 0;
  }
}

export interface FeedbackInput {
  answerId: string;
  organizationId: string;
  vote: "up" | "down" | null;
  wrong: boolean;
  note?: string | null;
}

/**
 * A person's verdict on an answer. Right confirms every learning it used or
 * produced; wrong (a thumbs down or a flagged figure) weakens them, and a
 * flagged answer's own learnings are taken out at once.
 */
export async function recordFeedback(input: FeedbackInput): Promise<{ ok: boolean }> {
  await ensureMigrated();
  const db = await getDb();
  const [row] = await db
    .select({ vote: agentAnswers.vote, used: agentAnswers.usedLearningIds, flagged: agentAnswers.flaggedWrong })
    .from(agentAnswers)
    .where(and(eq(agentAnswers.id, input.answerId), eq(agentAnswers.organizationId, input.organizationId)))
    .limit(1);
  if (!row) return { ok: false };

  const wrong = input.wrong || row.flagged;
  await db
    .update(agentAnswers)
    .set({ vote: input.vote, flaggedWrong: wrong, feedbackNote: input.note?.slice(0, 1_000) ?? null, feedbackAt: new Date() })
    .where(eq(agentAnswers.id, input.answerId));

  const delta = voteWeight(input.vote) - voteWeight(row.vote);
  const touched = or(eq(agentLearnings.originAnswerId, input.answerId), row.used.length ? inArray(agentLearnings.id, row.used) : sql`false`);
  if (delta !== 0) {
    await db.update(agentLearnings).set({ confirmations: sql`${agentLearnings.confirmations} + ${delta}` }).where(touched);
  }
  if (input.wrong && !row.flagged) {
    await db.update(agentLearnings).set({ status: "rejected" }).where(eq(agentLearnings.originAnswerId, input.answerId));
    if (row.used.length) {
      await db.update(agentLearnings).set({ confirmations: sql`${agentLearnings.confirmations} - 1` }).where(inArray(agentLearnings.id, row.used));
    }
  }
  await db.update(agentLearnings).set({ status: "rejected" }).where(and(touched, lte(agentLearnings.confirmations, 0)));
  return { ok: true };
}

/** What the memory holds, for the operator page and the agent's own status line. */
export async function memoryStats(): Promise<{ active: number; rejected: number; answers: number; flagged: number }> {
  await ensureMigrated();
  const db = await getDb();
  const [learn] = await db
    .select({
      active: sql<number>`count(*) filter (where ${agentLearnings.status} = 'active' and ${agentLearnings.expiresAt} > now())::int`,
      rejected: sql<number>`count(*) filter (where ${agentLearnings.status} = 'rejected')::int`,
    })
    .from(agentLearnings);
  const [ans] = await db
    .select({
      answers: sql<number>`count(*)::int`,
      flagged: sql<number>`count(*) filter (where ${agentAnswers.flaggedWrong})::int`,
    })
    .from(agentAnswers);
  return { active: learn?.active ?? 0, rejected: learn?.rejected ?? 0, answers: ans?.answers ?? 0, flagged: ans?.flagged ?? 0 };
}
