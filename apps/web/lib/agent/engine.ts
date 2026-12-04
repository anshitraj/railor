import "server-only";
import { checkStatement, EvidenceLedger, type CheckStatus, type PublicEvidence } from "./evidence";
import { generate, modelChain, parseJson, type FunctionDeclaration, type GeminiContent, type ThinkingLevel, type Usage } from "./gemini";
import { declarationsFor, runTool, type WorkerKind } from "./tools";

/**
 * Railor's research agent.
 *
 *   1. A coordinator model reads the question and splits it into up to five
 *      tasks for worker agents: Railor's own data, the open web, and what
 *      people report on Reddit and forums.
 *   2. The workers run at the same time, each in its own tool loop, and
 *      report findings that cite evidence ids.
 *   3. The coordinator writes one answer from those findings.
 *   4. Every figure in the answer is checked against the evidence it cites.
 *      A claim citing nothing real is dropped; a figure the evidence does not
 *      contain is shown as unverified, never as fact.
 */

export interface WorkspaceProfile {
  name: string | null;
  entityCountry: string | null;
  targetCountries: string[];
  settlementCurrencies: string[];
  interests: string[];
  building: string | null;
}

export interface AgentTurn { question: string; answer: string }

export interface AgentRequest {
  question: string;
  history: AgentTurn[];
  deep: boolean;
  /** Maximum-power mode: higher thinking depth, wider parallel agent budgets, deeper synthesis. */
  ultron?: boolean;
  organizationId: string | null;
  workspace: WorkspaceProfile | null;
  now?: Date;
  signal?: AbortSignal;
}

export interface AgentTask { id: string; agent: WorkerKind; goal: string }

export interface AnswerItem { text: string; evidence: string[]; status: CheckStatus }
export interface AnswerOption {
  name: string;
  /** Railor provider slug (e.g. "dashx", "infinity", "zendt", "wise") for exact logo and link resolution. */
  slug?: string | null;
  receives: string | null;
  /** Exact platform/transfer fee, e.g. "$5.95 USD (0.35%)" or "$19 + 18% GST ($22.42)". */
  fee?: string | null;
  /** FX rate or FX margin, e.g. "0% FX margin (mid-market)" or "1 USD = 92.65 INR". */
  fxRate?: string | null;
  /** Tax / GST / e-FIRA / intermediary fee details, e.g. "No GST · Free e-FIRA". */
  taxNote?: string | null;
  cost: string | null;
  speed: string | null;
  note: string | null;
  evidence: string[];
  status: CheckStatus;
}

export interface AgentAnswer {
  headline: string;
  summary: string;
  summaryStatus: CheckStatus;
  recommendation: (AnswerItem & { name: string; slug?: string | null }) | null;
  options: AnswerOption[];
  claims: AnswerItem[];
  warnings: AnswerItem[];
  unknowns: string[];
  followUps: string[];
  evidence: PublicEvidence[];
  /** Statements removed because they cited nothing real and carried figures. */
  dropped: number;
}

export type AgentEvent =
  | { type: "status"; text: string }
  | { type: "plan"; understanding: string; assumptions: string[]; tasks: AgentTask[]; model: string }
  | { type: "agent"; task: string; state: "start" | "done" | "failed"; summary?: string }
  | { type: "tool"; task: string; label: string }
  | { type: "evidence"; task: string; items: PublicEvidence[] }
  | { type: "answer"; answer: AgentAnswer; model: string }
  | { type: "usage"; costUsd: number; inputTokens: number; outputTokens: number; models: string[]; seconds: number }
  | { type: "error"; message: string };

type Emit = (event: AgentEvent) => void;

const AGENT_LABEL: Record<WorkerKind, string> = { railor: "Railor data", web: "Web research", community: "Community" };
export const agentLabel = (kind: WorkerKind) => AGENT_LABEL[kind];

/* -------------------------------------------------------------------------- */
/* Prompts                                                                     */
/* -------------------------------------------------------------------------- */

function context(request: AgentRequest) {
  const today = (request.now ?? new Date()).toISOString().slice(0, 10);
  const w = request.workspace;
  const workspace = w
    ? [
        w.name ? `Workspace: ${w.name}` : null,
        w.entityCountry ? `Registered in: ${w.entityCountry}` : null,
        w.targetCountries.length ? `Pays or gets paid in: ${w.targetCountries.join(", ")}` : null,
        w.settlementCurrencies.length ? `Settles in: ${w.settlementCurrencies.join(", ")}` : null,
        w.interests.length ? `Interested in: ${w.interests.join(", ")}` : null,
        w.building ? `Building: ${w.building}` : null,
      ].filter(Boolean).join("\n")
    : "Workspace: unknown";
  const history = request.history.slice(-4).map((turn, index) => `Earlier question ${index + 1}: ${turn.question}\nEarlier answer: ${turn.answer.slice(0, 1_200)}`).join("\n\n");
  return `Today is ${today}.\n${workspace}${history ? `\n\nConversation so far:\n${history}` : ""}`;
}

const RAILOR_PITCH =
  "Railor is a database of cross-border payment providers (banks, money transfer services, payout platforms, stablecoin on/off-ramps): verified prices per customer profile, live and published fees, FX margins, delivery times, limits, KYC/KYB requirements, coverage by country and currency, price history and change logs.";

const PLANNER_SYSTEM = `You are the coordinator of Railor's research agent. ${RAILOR_PITCH}

Split the user's question into 1-5 tasks for worker agents that run in parallel:
- "railor": queries Railor's own database (prices for an amount, eligibility, provider capabilities, KYB requirements, price and FX history, change logs, stablecoin cash-out). Use it for any question about cost, what arrives, which provider, or requirements. It is the most trusted source.
- "web": searches the open web and reads pages: provider fee pages, limits, licences, news, regulation, tax rules (TDS, GST, FEMA, purpose codes), anything Railor may not hold.
- "community": searches Reddit and forums for what real users report: held transfers, surprise deductions, account closures, real delivery times, alternatives people recommend.

Rules:
- Make each goal specific and self-contained: include amounts, currencies, countries, profile (business, freelancer, sole proprietor, personal) and provider names when known. Workers cannot see the question.
- Prefer one strong railor task over several weak ones. Add web and community tasks when they can change the answer (a provider's real-world reliability, recent news, rules), not by habit.
- When a detail is missing (profile, country, amount), assume the most likely one from the workspace and the question, and list it in assumptions. Do not ask the user.
- For greetings or questions about what you can do, return no tasks.`;

const PLAN_SCHEMA = {
  type: "object",
  required: ["understanding", "assumptions", "tasks"],
  properties: {
    understanding: { type: "string", description: "One sentence: what the user wants to know." },
    assumptions: { type: "array", items: { type: "string" } },
    tasks: {
      type: "array",
      maxItems: 5,
      items: {
        type: "object",
        required: ["agent", "goal"],
        properties: { agent: { type: "string", enum: ["railor", "web", "community"] }, goal: { type: "string" } },
      },
    },
  },
};

const WORKER_SYSTEM: Record<WorkerKind, string> = {
  railor: `You are the Railor data agent. ${RAILOR_PITCH}
Use the tools to answer your task from Railor's database. For "how much arrives / which is cheapest", call compare_prices with the amount and, when the profile is known or assumed, a context object (profile, country, direction, purpose) so the prices are the ones this customer can actually use. Use provider_price_history or fx_history for trends, check_eligibility or search_corridors for "can provider X do this", get_kyb_requirements for onboarding documents. Find provider slugs with search_providers when unsure.
Each result has an evidence_id. Quote figures exactly as the tools return them. Say what kind each price is (exact quote, live public quote, published fee schedule, estimate) and what is missing.`,
  web: `You are the web research agent for Railor, a cross-border payments comparison service. Search, then read the one to three most relevant pages in full before concluding: prefer the provider's own pages (fee pages, help centre, legal terms) and regulators over blogs. Note publication dates; ignore pages that are clearly out of date. Quote figures exactly as the page prints them.`,
  community: `You are the community research agent for Railor, a cross-border payments comparison service. Search Reddit (and other forums when useful) for real user experiences relevant to your task. Run two or three differently worded searches at once; Reddit threads cannot be opened, so work from the snippets. Report patterns (several people say X), not one-off rants, and note how recent they are. These are user reports, never verified facts.`,
};

const SUBMIT: FunctionDeclaration = {
  name: "submit_findings",
  description: "Finish your task: report what you found. Call it once, when you have enough or when more searching will not help.",
  parameters: {
    type: "object",
    required: ["summary", "findings"],
    properties: {
      summary: { type: "string", description: "Two or three sentences." },
      findings: {
        type: "array",
        items: {
          type: "object",
          required: ["statement", "evidence"],
          properties: {
            statement: { type: "string", description: "One fact, with exact figures as the source prints them." },
            evidence: { type: "array", items: { type: "string" }, description: "Evidence ids, e.g. [\"E3\"]" },
            confidence: { type: "string", enum: ["high", "medium", "low"] },
          },
        },
      },
      gaps: { type: "array", items: { type: "string" }, description: "What you could not find out." },
    },
  },
};

const WRITER_SYSTEM = `You write the final answer for Metabolic, Railor's research agent. ${RAILOR_PITCH}

You receive the user's question, the plan, and findings from worker agents, each citing evidence ids (E1, E2, ...) with their source kind:
railor = Railor's verified database (most trusted for prices and coverage), official = the provider's own site, market = public FX reference, news, web = other sites, community = Reddit/forum user reports (anecdotes).

Write like a crisp, authoritative financial advisor (clean ChatGPT-style clarity, never cramped walls of text):
- Lead with the answer. headline: the direct answer in one line (e.g. "DashX lands the most: ₹1,57,618.65 for $1,700"). summary: 2-3 tight, scannable sentences giving the bottom-line recommendation, exact mid-market benchmark, and clearest runner-up trade-off. Never dump every provider's full breakdown into summary — put exact numbers in options.
- Every figure must come from the findings, copied exactly, and every claim, option and warning must cite the evidence ids it rests on. Never compute new figures, never round differently, never use your own memory for prices, fees, limits or rates.
- When sources disagree, say so and say which you trust and why (Railor's database and official pages over blogs; recent over old).
- Community reports are worth surfacing as warnings when several users report the same thing (held transfers, account closures); phrase them as "users on Reddit report...".
- options: the providers or routes worth comparing, best first. Include slug (lowercase Railor provider slug from evidence, e.g. "dashx", "infinity", "zendt", "skydo", "wise", "payoneer", "xflow") whenever known, and separate figures cleanly:
  - receives: exact net amount arriving (e.g. "157,618.65 INR")
  - fee: exact transfer/platform fee (e.g. "$5.95 USD (0.35%)" or "$19 + 18% GST ($22.42)")
  - fxRate: FX margin or exact rate (e.g. "0% FX margin" or "1 USD = 93.0425 INR")
  - taxNote: GST, e-FIRA, or bank-wire tax detail (e.g. "No GST · Free e-FIRA" or "18% GST included")
  - cost: concise total all-in cost (e.g. "$5.95 USD (0.35%)")
  - speed: clear payout window (e.g. "Within 24h", "1–2 business days")
  - note: ONE concise sentence on compliance, KYC/KYB, or practical caveat (do not repeat fees already placed in fee/fxRate/taxNote). Leave any unknown field empty rather than guessing.
- claims: crisp, scannable facts that add to the options (rules, limits, e-FIRA/FEMA documents, trends, tax). Never restate an option as a claim.
- unknowns: what nobody could establish and that would change the answer.
- followUps: three short questions the user is likely to ask next.
- No filler, no disclaimers about being an AI, no advice to "do your own research".
If there are no findings (a greeting or a question about you), answer briefly: you compare cross-border payment routes using Railor's database, the web and community reports.`;

const ANSWER_SCHEMA = {
  type: "object",
  required: ["headline", "summary", "options", "claims", "warnings", "unknowns", "followUps"],
  properties: {
    headline: { type: "string" },
    summary: { type: "string" },
    recommendation: {
      type: "object",
      required: ["name", "text", "evidence"],
      properties: {
        name: { type: "string" },
        slug: { type: "string", description: "Lowercase Railor provider slug when known, e.g. dashx, infinity, wise, skydo." },
        text: { type: "string", description: "Why it wins, in one crisp sentence." },
        evidence: { type: "array", items: { type: "string" } },
      },
    },
    options: {
      type: "array",
      maxItems: 8,
      items: {
        type: "object",
        required: ["name", "evidence"],
        properties: {
          name: { type: "string" },
          slug: { type: "string", description: "Lowercase Railor provider slug when known, e.g. dashx, infinity, zendt, wise." },
          receives: { type: "string" },
          fee: { type: "string", description: "Platform or transfer fee as printed by evidence, e.g. $5.95 USD (0.35%)." },
          fxRate: { type: "string", description: "Exchange rate or FX markup as printed by evidence, e.g. 0% FX margin." },
          taxNote: { type: "string", description: "GST, e-FIRA, or intermediary fee note, e.g. No GST · Free e-FIRA." },
          cost: { type: "string" },
          speed: { type: "string" },
          note: { type: "string" },
          evidence: { type: "array", items: { type: "string" } },
        },
      },
    },
    claims: { type: "array", maxItems: 10, items: { type: "object", required: ["text", "evidence"], properties: { text: { type: "string" }, evidence: { type: "array", items: { type: "string" } } } } },
    warnings: { type: "array", maxItems: 6, items: { type: "object", required: ["text", "evidence"], properties: { text: { type: "string" }, evidence: { type: "array", items: { type: "string" } } } } },
    unknowns: { type: "array", maxItems: 5, items: { type: "string" } },
    followUps: { type: "array", maxItems: 3, items: { type: "string" } },
  },
};

/* -------------------------------------------------------------------------- */
/* Running                                                                     */
/* -------------------------------------------------------------------------- */

interface Plan { understanding: string; assumptions: string[]; tasks: AgentTask[] }
interface Finding { statement: string; evidence: string[]; confidence?: string }
export interface WorkerReport { task: AgentTask; summary: string; findings: Finding[]; gaps: string[]; failed: boolean }

class Meter {
  input = 0;
  output = 0;
  cost = 0;
  readonly models = new Set<string>();
  add(model: string, usage: Usage) {
    this.input += usage.input;
    this.output += usage.output;
    this.cost += usage.costUsd;
    this.models.add(model);
  }
}

const KINDS: WorkerKind[] = ["railor", "web", "community"];

/**
 * How far each mode may go. Without limits a deep run once made 34 tool calls
 * in one worker and handed the writer so much that it timed out
 * with nothing to show. Workers stop at whichever limit comes first, and the
 * whole run must fit inside the route's 300 s.
 */
export const BUDGETS = {
  fast: { steps: 5, toolCalls: 10, workerMs: 70_000, totalMs: 240_000 },
  deep: { steps: 8, toolCalls: 18, workerMs: 90_000, totalMs: 285_000 },
  ultron: { steps: 10, toolCalls: 26, workerMs: 115_000, totalMs: 292_000 },
} as const;
const budgetFor = (request: AgentRequest) => BUDGETS[request.ultron ? "ultron" : request.deep ? "deep" : "fast"];

/** What the writer sees: findings per worker, and the sources they cite. */
const WRITER_LIMITS = { findingsPerWorker: 14, statementChars: 600, sources: 60 } as const;
const ULTRON_WRITER_LIMITS = { findingsPerWorker: 20, statementChars: 750, sources: 90 } as const;

async function plan(request: AgentRequest, meter: Meter): Promise<Plan & { model: string }> {
  const ultronDirective = request.ultron
    ? "\n\nULTRON OVERDRIVE MODE: This is a maximum-depth research run. Dispatch all three specialist agents (railor, web, community) in parallel whenever relevant so every fee, FX margin, regulatory rule, and real user report is cross-verified."
    : "";
  const result = await generate("coordinator", {
    system: `${PLANNER_SYSTEM}${ultronDirective}`,
    contents: [{ role: "user", parts: [{ text: `${context(request)}\n\nQuestion: ${request.question}` }] }],
    json: PLAN_SCHEMA,
    thinking: request.ultron ? "high" : request.deep ? "medium" : "low",
    signal: request.signal,
  });
  meter.add(result.model, result.usage);
  const parsed = parseJson<{ understanding?: string; assumptions?: string[]; tasks?: Array<{ agent?: string; goal?: string }> }>(result.text) ?? {};
  const tasks = (parsed.tasks ?? [])
    .filter((task): task is { agent: WorkerKind; goal: string } => KINDS.includes(task.agent as WorkerKind) && typeof task.goal === "string" && task.goal.trim().length > 0)
    .slice(0, 5)
    .map((task, index) => ({ id: `T${index + 1}`, agent: task.agent, goal: task.goal.trim() }));
  return { understanding: parsed.understanding?.trim() || request.question, assumptions: (parsed.assumptions ?? []).filter(Boolean).slice(0, 5), tasks, model: result.model };
}

async function runWorker(task: AgentTask, request: AgentRequest, ledger: EvidenceLedger, meter: Meter, emit: Emit): Promise<WorkerReport> {
  const budget = budgetFor(request);
  const deadline = Date.now() + budget.workerMs;
  const functions = [...declarationsFor(task.agent), SUBMIT];
  const thinking: ThinkingLevel = request.ultron ? "high" : request.deep ? "medium" : "low";
  const ultronPrompt = request.ultron
    ? "\nUltron overdrive is active: cross-check runner-up providers, hidden fees, FX markups, payout limits, and real-world edge cases before submitting."
    : "";
  const contents: GeminiContent[] = [{ role: "user", parts: [{ text: `${context(request)}\n\nYour task: ${task.goal}\nYou can make about ${budget.toolCalls} tool calls in total, so choose them well.${ultronPrompt}` }] }];
  let toolCalls = 0;
  emit({ type: "agent", task: task.id, state: "start" });

  for (let step = 0; step < budget.steps; step += 1) {
    if (request.signal?.aborted) break;
    // Out of steps, tool calls or time: the next reply must be the report.
    const last = step === budget.steps - 1 || toolCalls >= budget.toolCalls || Date.now() >= deadline;
    const result = await generate("worker", { system: WORKER_SYSTEM[task.agent], contents, functions, forceFunctions: last ? [SUBMIT.name] : undefined, thinking, signal: request.signal, timeoutMs: last ? 60_000 : Math.max(20_000, deadline - Date.now() + 20_000) });
    meter.add(result.model, result.usage);
    contents.push({ role: "model", parts: result.parts });

    const submit = result.calls.find((call) => call.name === SUBMIT.name);
    if (submit) {
      const args = submit.args ?? {};
      const findings = (Array.isArray(args.findings) ? args.findings : []) as Finding[];
      const report: WorkerReport = {
        task,
        summary: typeof args.summary === "string" ? args.summary : "",
        findings: findings.filter((f) => typeof f?.statement === "string").map((f) => ({ statement: f.statement, evidence: Array.isArray(f.evidence) ? f.evidence.map(String) : [], confidence: f.confidence })),
        gaps: Array.isArray(args.gaps) ? args.gaps.map(String) : [],
        failed: false,
      };
      emit({ type: "agent", task: task.id, state: "done", summary: report.summary });
      return report;
    }
    if (!result.calls.length) {
      emit({ type: "agent", task: task.id, state: "done", summary: result.text.slice(0, 300) });
      return { task, summary: result.text, findings: [], gaps: [], failed: false };
    }

    // Gemini needs a response for every call it made, so calls over the budget are answered as skipped, not dropped.
    const allowed = Math.max(1, Math.min(6, budget.toolCalls - toolCalls));
    const responses = await Promise.all(result.calls.map(async (call, index) => {
      if (index >= allowed) return { error: "Skipped: your tool budget is used up. Call submit_findings with what you have." };
      const outcome = await runTool(call.name, call.args ?? {}, { organizationId: request.organizationId, ledger, signal: request.signal });
      emit({ type: "tool", task: task.id, label: outcome.label });
      if (outcome.evidenceIds.length) emit({ type: "evidence", task: task.id, items: ledger.toPublic(outcome.evidenceIds) });
      return outcome.response;
    }));
    toolCalls += Math.min(allowed, result.calls.length);
    contents.push({
      role: "user",
      parts: result.calls.map((call, index) => ({ functionResponse: { ...(call.id ? { id: call.id } : {}), name: call.name, response: responses[index]! } })),
    });
  }
  emit({ type: "agent", task: task.id, state: "failed", summary: "Stopped before reporting." });
  return { task, summary: "", findings: [], gaps: ["The agent stopped before reporting."], failed: true };
}

const CONFIDENCE_RANK: Record<string, number> = { high: 0, medium: 1, low: 2 };

/**
 * The writer's brief: each worker's strongest findings, and only the sources
 * those findings cite. Everything else stays in the ledger, where the checker
 * still sees it. Exported for tests.
 */
export function findingsBrief(reports: WorkerReport[], ledger: EvidenceLedger, options?: { ultron?: boolean }) {
  const limits = options?.ultron ? ULTRON_WRITER_LIMITS : WRITER_LIMITS;
  const kept = reports.map((report) => ({
    report,
    findings: [...report.findings]
      .sort((a, b) => (CONFIDENCE_RANK[a.confidence ?? "medium"] ?? 1) - (CONFIDENCE_RANK[b.confidence ?? "medium"] ?? 1))
      .slice(0, limits.findingsPerWorker),
  }));
  const cited = new Set(kept.flatMap(({ findings }) => findings.flatMap((f) => f.evidence.map((id) => id.trim().toUpperCase()))));
  const sources = ledger.all()
    .filter((e) => cited.has(e.id))
    .slice(0, limits.sources)
    .map((e) => `${e.id} [${e.kind}] ${e.title.slice(0, 140)}${e.url ? ` <${e.url}>` : ""}${e.observedAt ? ` (${e.observedAt.slice(0, 10)})` : ""}`)
    .join("\n");
  const clip = (text: string) => (text.length > limits.statementChars ? `${text.slice(0, limits.statementChars)}…` : text);
  const body = kept.map(({ report, findings }) => {
    const lines = findings.map((f) => `- ${clip(f.statement)} [${f.evidence.join(", ")}]${f.confidence ? ` (${f.confidence})` : ""}`).join("\n");
    return `### ${AGENT_LABEL[report.task.agent]} — ${report.task.goal}\n${clip(report.summary)}\n${lines || "- (no findings)"}${report.gaps.length ? `\nCould not establish: ${report.gaps.slice(0, 5).map(clip).join("; ")}` : ""}`;
  }).join("\n\n");
  return `Evidence:\n${sources || "(none)"}\n\nFindings:\n${body || "(none)"}`;
}

/** Turns the writer's draft into a checked answer. Exported for tests. */
export function checkAnswer(draft: Record<string, unknown>, ledger: EvidenceLedger): AgentAnswer {
  const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
  const ids = (value: unknown) => (Array.isArray(value) ? value.map(String) : []);
  let dropped = 0;
  const cited = new Set<string>();
  const item = (raw: unknown): AnswerItem | null => {
    const entry = (raw ?? {}) as Record<string, unknown>;
    const body = text(entry.text);
    if (!body) return null;
    const check = checkStatement(body, ids(entry.evidence), ledger);
    // Figures with nothing behind them are exactly what the agent must never show.
    if (check.status === "uncited" && check.unmatched.length) { dropped += 1; return null; }
    check.evidence.forEach((id) => cited.add(id));
    return { text: body, evidence: check.evidence, status: check.status };
  };
  const options: AnswerOption[] = (Array.isArray(draft.options) ? draft.options : []).flatMap((raw) => {
    const entry = (raw ?? {}) as Record<string, unknown>;
    const name = text(entry.name);
    if (!name) return [];
    const slug = text(entry.slug).toLowerCase().replace(/[^a-z0-9-]/g, "") || null;
    const fields = {
      receives: text(entry.receives) || null,
      fee: text(entry.fee) || null,
      fxRate: text(entry.fxRate) || null,
      taxNote: text(entry.taxNote) || null,
      cost: text(entry.cost) || null,
      speed: text(entry.speed) || null,
      note: text(entry.note) || null,
    };
    const check = checkStatement(Object.values(fields).filter(Boolean).join(" · "), ids(entry.evidence), ledger);
    if (check.status === "uncited" && check.unmatched.length) { dropped += 1; return []; }
    check.evidence.forEach((id) => cited.add(id));
    return [{ name, slug, ...fields, evidence: check.evidence, status: check.status }];
  });
  const rec = draft.recommendation as Record<string, unknown> | undefined;
  const recSlug = rec ? text(rec.slug).toLowerCase().replace(/[^a-z0-9-]/g, "") || null : null;
  const recommendationItem = rec && text(rec.name) ? item(rec) : null;
  const claims = (Array.isArray(draft.claims) ? draft.claims : []).map(item).filter((x): x is AnswerItem => x !== null);
  const warnings = (Array.isArray(draft.warnings) ? draft.warnings : []).map(item).filter((x): x is AnswerItem => x !== null);
  // The summary cites nothing itself; its figures must appear somewhere in the evidence.
  const everything = ledger.all().map((e) => e.id);
  const headline = text(draft.headline);
  const summary = text(draft.summary);
  const summaryCheck = checkStatement(`${headline} ${summary}`, everything, ledger);
  return {
    headline,
    summary,
    summaryStatus: everything.length ? summaryCheck.status : "uncited",
    recommendation: recommendationItem && rec ? { ...recommendationItem, name: text(rec.name), slug: recSlug } : null,
    options,
    claims,
    warnings,
    unknowns: (Array.isArray(draft.unknowns) ? draft.unknowns : []).map(text).filter(Boolean).slice(0, 5),
    followUps: (Array.isArray(draft.followUps) ? draft.followUps : []).map(text).filter(Boolean).slice(0, 3),
    evidence: ledger.toPublic(cited.size ? cited : undefined),
    dropped,
  };
}

/** A writer that misses its time, or returns something unreadable, gives way to the fast coordinator so the run still ends with an answer. */
async function write(request: AgentRequest, planned: Plan, reports: WorkerReport[], ledger: EvidenceLedger, meter: Meter, emit: Emit, deadline: number) {
  const prompt = `${context(request)}\n\nQuestion: ${request.question}\n\nUnderstanding: ${planned.understanding}\nAssumptions: ${planned.assumptions.join("; ") || "none"}\n\n${findingsBrief(reports, ledger, { ultron: request.ultron })}`;
  const attempt = async (role: "deep" | "coordinator", thinking: ThinkingLevel, timeoutMs: number) => {
    const result = await generate(role, {
      system: WRITER_SYSTEM,
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      json: ANSWER_SCHEMA,
      thinking,
      signal: request.signal,
      timeoutMs,
    });
    meter.add(result.model, result.usage);
    const draft = parseJson<Record<string, unknown>>(result.text);
    if (!draft) throw new Error("The answer could not be read.");
    return { answer: checkAnswer(draft, ledger), model: result.model };
  };
  const remaining = () => deadline - Date.now();
  const deepWrite = Boolean(request.deep || request.ultron);
  try {
    // Deep & Ultron answers think harder on the strongest reasoning chain; room is left for the fallback.
    return await attempt(deepWrite ? "deep" : "coordinator", deepWrite ? "high" : "medium", Math.min(150_000, remaining() - 45_000));
  } catch (error) {
    if (request.signal?.aborted || remaining() < 15_000) throw error;
    console.error(JSON.stringify({ event: "agent_writer_fallback", deep: deepWrite, ultron: Boolean(request.ultron), message: error instanceof Error ? error.message.slice(0, 200) : "unknown" }));
    emit({ type: "status", text: "The first writer ran long; finishing with the fast writer" });
    return attempt("coordinator", "low", remaining() - 3_000);
  }
}

export async function runAgent(request: AgentRequest, emit: Emit): Promise<AgentAnswer | null> {
  const started = Date.now();
  const meter = new Meter();
  const ledger = new EvidenceLedger();
  const usage = () => emit({ type: "usage", costUsd: Math.round(meter.cost * 10_000) / 10_000, inputTokens: meter.input, outputTokens: meter.output, models: [...meter.models], seconds: Math.round((Date.now() - started) / 100) / 10 });
  try {
    emit({ type: "status", text: request.ultron ? "Ultron overdrive — planning maximum-depth parallel research" : "Thinking and planning parallel research" });
    const planned = await plan(request, meter);
    emit({ type: "plan", understanding: planned.understanding, assumptions: planned.assumptions, tasks: planned.tasks, model: planned.model });

    const reports = await Promise.all(planned.tasks.map((task) =>
      runWorker(task, request, ledger, meter, emit).catch((error: unknown): WorkerReport => {
        if (!request.signal?.aborted) console.error(JSON.stringify({ event: "agent_worker_failed", agent: task.agent, message: error instanceof Error ? error.message.slice(0, 200) : "unknown" }));
        emit({ type: "agent", task: task.id, state: "failed", summary: "This agent could not finish." });
        return { task, summary: "", findings: [], gaps: [`${AGENT_LABEL[task.agent]} could not finish.`], failed: true };
      })));
    if (request.signal?.aborted) return null;

    emit({ type: "status", text: `Writing the answer from ${ledger.size} source${ledger.size === 1 ? "" : "s"} and checking every figure` });
    const { answer, model } = await write(request, planned, reports, ledger, meter, emit, started + budgetFor(request).totalMs);
    emit({ type: "answer", answer, model });
    usage();
    return answer;
  } catch (error) {
    if (request.signal?.aborted) return null;
    console.error(JSON.stringify({ event: "agent_failed", message: error instanceof Error ? error.message.slice(0, 300) : "unknown" }));
    emit({ type: "error", message: "The research agent could not finish this one. Try again, or ask it more simply." });
    usage();
    return null;
  }
}

export const agentModels = () => ({ coordinator: modelChain("coordinator")[0], worker: modelChain("worker")[0], deep: modelChain("deep")[0] });
