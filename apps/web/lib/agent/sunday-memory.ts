/**
 * What Sunday carries from one turn of a conversation to the next: the facts the
 * user has given about their business, and whether Sunday's last turn was a
 * question back to them. Plain text, because the browser sends earlier turns as
 * text; no imports, so the browser can use it too.
 */

/** Marks an earlier turn in which Sunday asked for a detail instead of answering. */
export const ASKED_FOR_DETAILS = "[Sunday asked for details before researching]";

const KNOWN_LABEL = "Known about the user's business:";

export interface SundayQuestion {
  question: string;
  /** What the answer changes, in one sentence. */
  reason: string;
  /** Complete answers the user can click. */
  choices: string[];
}

interface Remembered {
  headline: string;
  summary: string;
  known?: string[];
  askBack?: SundayQuestion[];
}

/**
 * The text an earlier answer is sent back as. The facts and the marker come
 * first, because the server keeps only the start of each earlier answer.
 */
export function historyAnswerText(answer: Remembered): string {
  return [
    answer.askBack?.length ? ASKED_FOR_DETAILS : null,
    answer.known?.length ? `${KNOWN_LABEL} ${answer.known.join("; ")}.` : null,
    `${answer.headline} ${answer.summary}`.trim(),
  ]
    .filter(Boolean)
    .join("\n");
}

/** Whether the last turn was Sunday asking, so this message answers it. */
export function answersSundayQuestion(history: Array<{ answer: string }>): boolean {
  return Boolean(history.at(-1)?.answer.startsWith(ASKED_FOR_DETAILS));
}

/**
 * A reply such as "Customers pay from India" means nothing on its own. When it
 * answers Sunday's question, the request is the question Sunday asked about,
 * with the reply added.
 */
export function questionToResearch(question: string, history: Array<{ question: string; answer: string }>): string {
  if (!answersSundayQuestion(history)) return question;
  const asked = history.at(-1)!;
  return `${asked.question}\nThe user's answer to Sunday's question: ${question}`;
}

const MAX_QUESTIONS = 2;
const MAX_QUESTIONS_DETAILED = 3;
const MAX_CHOICES = 4;
const DETAILED = /\b(detailed|full|complete|thorough|in-depth)\s+(assessment|review|analysis|evaluation)\b/i;

/** Cleans what the planner proposed: facts it knows and questions it wants to ask. */
export function readPlanMemory(
  raw: { known?: unknown; questions?: unknown },
  question: string,
): { known: string[]; askBack: SundayQuestion[] } {
  const text = (value: unknown) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "");
  const known = [...new Set((Array.isArray(raw.known) ? raw.known : []).map(text).filter(Boolean))].slice(0, 12);
  const limit = DETAILED.test(question) ? MAX_QUESTIONS_DETAILED : MAX_QUESTIONS;
  const askBack = (Array.isArray(raw.questions) ? raw.questions : [])
    .map((entry) => {
      const item = (entry ?? {}) as Record<string, unknown>;
      const choices = [...new Set((Array.isArray(item.choices) ? item.choices : []).map(text).filter(Boolean))].slice(0, MAX_CHOICES);
      return { question: text(item.question), reason: text(item.reason), choices };
    })
    .filter((item) => item.question.length > 3)
    .slice(0, limit);
  return { known, askBack };
}
