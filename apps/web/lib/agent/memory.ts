import { createHash } from "node:crypto";
import type { AgentAnswer, AnswerItem } from "./engine";
import { printedFigures, type Evidence, type EvidenceKind } from "./evidence";

/**
 * Agent memory: how Metabolic and Sunday get smarter with every answer.
 *
 * After a checked answer, each verified statement that cites a public source
 * (an official page or the news) is kept as a "learning", together with the
 * source text it was checked against. When a later question touches the same
 * topic, the learning goes back in as evidence carrying that same source text,
 * so its figures are checked again exactly like fresh research. Answers people
 * mark wrong take their learnings out; answers they mark right confirm them.
 *
 * Nothing private is kept: no question text and no workspace data, only
 * statements about public sources.
 */

/** Source kinds worth remembering, and for how long (days). Prices are re-read live, never remembered. */
export const LEARNABLE_KINDS: Partial<Record<EvidenceKind, number>> = { official: 120, news: 45 };

const MAX_LEARNINGS_PER_ANSWER = 8;
const EXCERPT_CHARS = 1_400;
export const RECALL_LIMIT = 6;
const MIN_KEY_OVERLAP = 2;

export interface MemoryItem {
  id: string;
  statement: string;
  sourceKind: EvidenceKind;
  sourceTitle: string;
  sourceUrl: string | null;
  sourceObservedAt: string | null;
  excerpt: string;
}

export interface LearningDraft {
  statement: string;
  statementHash: string;
  keys: string[];
  sourceKind: EvidenceKind;
  sourceTitle: string;
  sourceUrl: string | null;
  sourceObservedAt: string | null;
  excerpt: string;
  expiresAt: Date;
}

const STOP = new Set([
  "the", "and", "for", "with", "from", "that", "this", "what", "when", "where", "which", "about", "into", "your",
  "have", "has", "had", "does", "should", "would", "could", "how", "are", "can", "you", "use", "get", "was", "were",
  "will", "its", "their", "they", "them", "than", "then", "also", "only", "more", "most", "less", "per", "via",
  "best", "way", "right", "now", "today", "there", "here", "some", "any", "all", "each", "both", "such", "not",
  "but", "may", "must", "who", "whom", "our", "ours", "his", "her", "been", "being", "over", "under", "after",
  "before", "between", "within", "without", "send", "sending", "money", "transfer", "transfers", "cheapest",
  "users", "user", "report", "reports", "says", "said", "using", "used", "one", "two", "three", "days", "day",
]);

/** Lower-case topic words: provider names, currency codes, rule names. Numbers are left out: they are facts, not topics. */
export function topicKeys(text: string, limit = 40): string[] {
  const keys = new Set<string>();
  for (const raw of text.toLowerCase().replace(/[→↔]/g, " ").split(/[^a-z0-9-]+/)) {
    const word = raw.replace(/^-+|-+$/g, "");
    if (word.length < 3 || STOP.has(word) || /^\d/.test(word)) continue;
    keys.add(word);
    if (keys.size >= limit) break;
  }
  return [...keys];
}

export function statementHash(statement: string): string {
  const normal = statement.toLowerCase().replace(/\.(?!\d)/g, " ").replace(/[^a-z0-9.%]+/g, " ").trim();
  return createHash("sha256").update(normal).digest("hex");
}

/** The part of a source that holds the statement's first figure, or its first topic word, or the start. */
export function excerptAround(content: string, statement: string, size = EXCERPT_CHARS): string {
  const text = content.replace(/\s+/g, " ").trim();
  if (text.length <= size) return text;
  let at = -1;
  const figures = printedFigures(statement);
  if (figures.length) {
    for (const match of text.matchAll(/\d[\d,]*(?:\.\d+)?/g)) {
      const value = Number(match[0].replace(/,/g, ""));
      if (figures.some((f) => Math.abs(f.value - value) < 1e-9)) {
        at = match.index ?? -1;
        break;
      }
    }
  }
  if (at < 0) {
    const lower = text.toLowerCase();
    for (const key of topicKeys(statement, 12)) {
      const found = lower.indexOf(key);
      if (found >= 0) { at = found; break; }
    }
  }
  const start = Math.max(0, Math.min(text.length - size, (at < 0 ? 0 : at) - Math.floor(size / 3)));
  return text.slice(start, start + size);
}

/**
 * The learnings a checked answer offers: verified statements that cite an
 * official page or a news story, each with the source text it was checked against.
 */
export function extractLearnings(answer: AgentAnswer, ledger: Evidence[], now = new Date()): LearningDraft[] {
  const byId = new Map(ledger.map((e) => [e.id.toUpperCase(), e]));
  const items: AnswerItem[] = [...answer.claims, ...answer.warnings];
  const seen = new Set<string>();
  const drafts: LearningDraft[] = [];
  for (const item of items) {
    if (drafts.length >= MAX_LEARNINGS_PER_ANSWER) break;
    const statement = item.text.replace(/\s+/g, " ").trim();
    if (item.status !== "verified" || statement.length < 25 || statement.length > 420) continue;
    const source = item.evidence
      .map((id) => byId.get(id.trim().toUpperCase()))
      .find((e): e is Evidence => Boolean(e && LEARNABLE_KINDS[e.kind] && e.content.trim().length > 40));
    if (!source) continue;
    const hash = statementHash(statement);
    if (seen.has(hash)) continue;
    seen.add(hash);
    const days = LEARNABLE_KINDS[source.kind]!;
    drafts.push({
      statement,
      statementHash: hash,
      keys: topicKeys(`${statement} ${source.title}`),
      sourceKind: source.kind,
      sourceTitle: source.title.slice(0, 300),
      sourceUrl: source.url,
      sourceObservedAt: source.observedAt,
      excerpt: excerptAround(source.content, statement),
      expiresAt: new Date(now.getTime() + days * 86_400_000),
    });
  }
  return drafts;
}

/** How well a learning matches a question: shared topic words. */
export function overlapScore(questionKeys: string[], learningKeys: string[]): number {
  const wanted = new Set(questionKeys);
  return learningKeys.reduce((score, key) => score + (wanted.has(key) ? 1 : 0), 0);
}

/** The best few learnings for a question, most relevant and most confirmed first. */
export function pickLearnings<T extends { keys: string[]; confirmations: number }>(question: string, candidates: T[], limit = RECALL_LIMIT): T[] {
  const keys = topicKeys(question);
  return candidates
    .map((candidate) => ({ candidate, score: overlapScore(keys, candidate.keys) }))
    .filter(({ score }) => score >= MIN_KEY_OVERLAP)
    .sort((a, b) => b.score - a.score || b.candidate.confirmations - a.candidate.confirmations)
    .slice(0, limit)
    .map(({ candidate }) => candidate);
}

/** How a vote moves the confidence of the learnings an answer used or produced. */
export function voteWeight(vote: "up" | "down" | null | undefined): number {
  return vote === "up" ? 1 : vote === "down" ? -1 : 0;
}
