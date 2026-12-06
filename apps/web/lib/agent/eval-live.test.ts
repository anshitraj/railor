/**
 * Live evaluation harness for Metabolic (`runAgent`).
 * Run from `e:\Railor\apps\web` via:
 *   node --import tsx ...  OR  via vitest (`EVAL_LIVE=1 pnpm --filter @railor/web exec vitest run lib/agent/eval-live.test.ts`)
 *
 * Writes a full JSON + Markdown scorecard to `<artifactDir>/scratch/` so we can
 * compare Baseline vs Upgraded Metabolic across all 36 prompts objectively.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

// Allow running server-only & Next.js `after()` background hooks cleanly in Vitest Node environment
vi.mock("server-only", () => ({}));
vi.mock("next/server", async (original) => {
  const mod = await original<typeof import("next/server")>();
  return { ...mod, after: () => {} };
});

// Load workspace .env + apps/web/.env.local cleanly without logging any secrets
function loadEnvFile(filePath: string) {
  if (!existsSync(filePath)) return;
  for (const raw of readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnvFile(path.resolve("e:/Railor/.env"));
loadEnvFile(path.resolve("e:/Railor/apps/web/.env.local"));

import { runAgent, type AgentAnswer, type AgentEvent } from "./engine";
import { METABOLIC_EVAL_CASES, type EvalCase } from "./eval-prompts";

const RUN_LIVE = process.env.EVAL_LIVE === "1";

interface CaseResult {
  id: string;
  category: string;
  question: string;
  ok: boolean;
  seconds: number;
  costUsd: number;
  models: string[];
  fastRouted: boolean;
  previewCount: number;
  plannedAgents: string[];
  toolsCalled: string[];
  evidenceCount: number;
  evidenceByKind: Record<string, number>;
  optionsCount: number;
  speedMissingCount: number;
  claimsCount: number;
  warningsCount: number;
  unknownsCount: number;
  jargonLeaks: string[];
  droppedCount: number;
  summaryStatus: string;
  verifiedRatio: number;
  matchedSignals: string[];
  missedSignals: string[];
  forbiddenHits: string[];
  score: number;
  headline: string;
  recommendationName: string | null;
  recommendationSlug: string | null;
  topOptions: Array<{
    name: string;
    slug?: string | null;
    receives?: string | null;
    cost?: string | null;
    fee?: string | null;
    fxRate?: string | null;
    taxNote?: string | null;
    speed?: string | null;
    funding?: string | null;
    limits?: string | null;
    kycNote?: string | null;
    status: string;
  }>;
  unknowns: string[];
  unmatchedItems: Array<{ where: string; unmatched: string[]; text: string }>;
  error?: string;
}

function scoreCase(c: EvalCase, answer: AgentAnswer | null, plannedAgents: string[]): Pick<CaseResult, "matchedSignals" | "missedSignals" | "forbiddenHits" | "verifiedRatio" | "score"> {
  if (!answer) {
    return { matchedSignals: [], missedSignals: c.expectSignals, forbiddenHits: [], verifiedRatio: 0, score: 0 };
  }
  const fullText = [
    answer.headline,
    answer.summary,
    answer.recommendation?.name,
    answer.recommendation?.text,
    ...answer.options.flatMap((o) => [o.name, o.receives, o.cost, o.fee, o.fxRate, o.taxNote, o.speed, o.note]),
    ...answer.claims.map((x) => x.text),
    ...answer.warnings.map((x) => x.text),
    ...answer.unknowns,
  ]
    .filter(Boolean)
    .join("\n");

  const matchedSignals: string[] = [];
  const missedSignals: string[] = [];
  for (const pattern of c.expectSignals) {
    if (new RegExp(pattern, "i").test(fullText)) matchedSignals.push(pattern);
    else missedSignals.push(pattern);
  }
  const forbiddenHits: string[] = [];
  for (const pattern of c.forbidSignals ?? []) {
    if (new RegExp(pattern, "i").test(fullText)) forbiddenHits.push(pattern);
  }

  const allChecked = [
    ...(answer.recommendation ? [answer.recommendation.status] : []),
    ...answer.options.map((o) => o.status),
    ...answer.claims.map((x) => x.status),
    ...answer.warnings.map((x) => x.status),
  ];
  const verifiedCount = allChecked.filter((s) => s === "verified").length;
  const verifiedRatio = allChecked.length ? Math.round((verifiedCount / allChecked.length) * 100) / 100 : 1;

  // Deterministic composite score out of 100:
  //   50 pts: signal coverage
  //   15 pts: figure verification ratio (penalize dropped & unverified)
  //   15 pts: structural completeness (options/warnings/evidence/summary)
  //   10 pts: planner agent alignment
  //   10 pts: zero forbidden hits & zero dropped claims
  const signalScore = c.expectSignals.length ? (matchedSignals.length / c.expectSignals.length) * 50 : 50;
  const verifyScore = verifiedRatio * 15;
  let structScore = 0;
  if (answer.headline.length > 10 && answer.summary.length > 40) structScore += 5;
  if (answer.evidence.length >= 1) structScore += 4;
  if (!c.expectOptions || answer.options.length >= 2) structScore += 3;
  if (!c.expectWarnings || answer.warnings.length >= 1) structScore += 3;
  const agentScore = !c.expectAgents?.length
    ? 10
    : (c.expectAgents.filter((a) => plannedAgents.includes(a)).length / c.expectAgents.length) * 10;
  const hygieneScore = (forbiddenHits.length === 0 ? 5 : 0) + (answer.dropped === 0 ? 5 : Math.max(0, 5 - answer.dropped * 2));

  return {
    matchedSignals,
    missedSignals,
    forbiddenHits,
    verifiedRatio,
    score: Math.round((signalScore + verifyScore + structScore + agentScore + hygieneScore) * 10) / 10,
  };
}

async function runSingle(c: EvalCase): Promise<CaseResult> {
  const started = Date.now();
  const plannedAgents: string[] = [];
  const toolsCalled: string[] = [];
  let costUsd = 0;
  let models: string[] = [];
  let fastRouted = false;
  let previewCount = 0;
  let errorMsg: string | undefined;

  const answer = await runAgent(
    {
      question: c.question,
      history: [],
      deep: c.mode === "deep" || c.mode === "ultron",
      ultron: c.mode === "ultron",
      organizationId: null,
      workspace: c.workspace ?? null,
    },
    (ev: AgentEvent) => {
      if (ev.type === "plan") {
        plannedAgents.push(...ev.tasks.map((t) => t.agent));
        if (ev.model === "fast-router") fastRouted = true;
      }
      if (ev.type === "preview") previewCount = ev.options.length;
      if (ev.type === "tool") toolsCalled.push(ev.label);
      if (ev.type === "usage") {
        costUsd = ev.costUsd;
        models = ev.models;
      }
      if (ev.type === "error") errorMsg = ev.message;
    },
  );

  const seconds = Math.round((Date.now() - started) / 100) / 10;
  const evidenceByKind: Record<string, number> = {};
  for (const e of answer?.evidence ?? []) evidenceByKind[e.kind] = (evidenceByKind[e.kind] ?? 0) + 1;

  const unmatchedItems: CaseResult["unmatchedItems"] = [];
  if (answer) {
    if (answer.summaryStatus === "unverified") {
      unmatchedItems.push({ where: "summary", unmatched: [], text: answer.summary.slice(0, 180) });
    }
    if (answer.recommendation?.status === "unverified") {
      unmatchedItems.push({
        where: "recommendation",
        unmatched: [],
        text: answer.recommendation.text.slice(0, 180),
      });
    }
    for (const o of answer.options) {
      if (o.status === "unverified") {
        unmatchedItems.push({
          where: `option:${o.name}`,
          unmatched: [],
          text: `${o.receives ?? ""} | ${o.cost ?? ""} | ${o.fee ?? ""} | ${o.fxRate ?? ""} | ${o.note ?? ""}`.slice(0, 180),
        });
      }
    }
    for (const cl of answer.claims) {
      if (cl.status === "unverified") {
        unmatchedItems.push({ where: "claim", unmatched: [], text: cl.text.slice(0, 180) });
      }
    }
    for (const w of answer.warnings) {
      if (w.status === "unverified") {
        unmatchedItems.push({ where: "warning", unmatched: [], text: w.text.slice(0, 180) });
      }
    }
  }

  const scored = scoreCase(c, answer, plannedAgents);
  const fullRendered = answer
    ? [
        answer.headline,
        answer.summary,
        answer.recommendation?.text,
        ...answer.options.flatMap((o) => [o.note, o.fee, o.fxRate, o.speed]),
        ...answer.claims.map((x) => x.text),
        ...answer.warnings.map((x) => x.text),
        ...answer.unknowns,
      ]
        .filter(Boolean)
        .join("\n")
    : "";
  const jargonLeaks =
    fullRendered.match(/\b(partial_or_restricted_references|complete_eligible_quotes|is_first_transfer_offer|cost_complete|sender_country_restriction|local_bank)\b/g) ?? [];
  const speedMissingCount = (answer?.options ?? []).filter((o) => !o.speed || o.speed === "—" || o.speed === "-").length;

  return {
    id: c.id,
    category: c.category,
    question: c.question,
    ok: Boolean(answer && !errorMsg),
    seconds,
    costUsd,
    models,
    fastRouted,
    previewCount,
    plannedAgents: [...new Set(plannedAgents)],
    toolsCalled,
    evidenceCount: answer?.evidence.length ?? 0,
    evidenceByKind,
    optionsCount: answer?.options.length ?? 0,
    speedMissingCount,
    claimsCount: answer?.claims.length ?? 0,
    warningsCount: answer?.warnings.length ?? 0,
    unknownsCount: answer?.unknowns.length ?? 0,
    jargonLeaks: [...new Set(jargonLeaks)],
    droppedCount: answer?.dropped ?? 0,
    summaryStatus: answer?.summaryStatus ?? "error",
    ...scored,
    headline: answer?.headline ?? "(no answer)",
    recommendationName: answer?.recommendation?.name ?? null,
    recommendationSlug: answer?.recommendation?.slug ?? null,
    topOptions: (answer?.options ?? []).slice(0, 6).map((o) => ({
      name: o.name,
      slug: o.slug ?? null,
      receives: o.receives ?? null,
      cost: o.cost ?? null,
      fee: o.fee ?? null,
      fxRate: o.fxRate ?? null,
      taxNote: o.taxNote ?? null,
      speed: o.speed ?? null,
      funding: o.funding ?? null,
      limits: o.limits ?? null,
      kycNote: o.kycNote ?? null,
      status: o.status,
    })),
    unknowns: answer?.unknowns ?? [],
    unmatchedItems,
    ...(errorMsg ? { error: errorMsg } : {}),
  };
}

describe.skipIf(!RUN_LIVE)("Metabolic live evaluation harness", () => {
  it("runs selected evaluation prompts and writes a full diagnostic scorecard", async () => {
    const customQ = process.env.EVAL_CUSTOM?.trim();
    const customMode = (process.env.EVAL_MODE as EvalCase["mode"]) || "standard";
    const filter = process.env.EVAL_IDS?.split(",").map((s) => s.trim()).filter(Boolean);
    const cases: EvalCase[] = customQ
      ? [{ id: "CUSTOM", category: "custom", question: customQ, mode: customMode, expectSignals: [] }]
      : filter?.length
        ? METABOLIC_EVAL_CASES.filter((c) => filter.includes(c.id))
        : METABOLIC_EVAL_CASES;
    const concurrency = Math.max(1, Math.min(4, Number(process.env.EVAL_CONCURRENCY || 3)));
    const label = process.env.EVAL_LABEL || "run";

    const results: CaseResult[] = [];
    for (let i = 0; i < cases.length; i += concurrency) {
      const batch = cases.slice(i, i + concurrency);
      const out = await Promise.all(batch.map((c) => runSingle(c)));
      results.push(...out);
      for (const r of out) {
        console.log(
          `[${r.id}]${r.fastRouted ? " FAST" : ""} score=${r.score}/100 | ${r.seconds}s | $${r.costUsd.toFixed(4)} | opts=${r.optionsCount} (noSpd=${r.speedMissingCount}) | claims=${r.claimsCount} | unk=${r.unknownsCount} | leaks=${r.jargonLeaks.length} | ev=${r.evidenceCount} | ver=${Math.round(r.verifiedRatio * 100)}% | ${r.headline.slice(0, 68)}`,
        );
      }
    }

    const outDir = path.resolve("C:/Users/hiii/.gemini/antigravity/brain/c3745f40-2cb3-4a6f-b760-fefc4f65878a/scratch");
    mkdirSync(outDir, { recursive: true });
    const avgScore = Math.round((results.reduce((s, r) => s + r.score, 0) / Math.max(1, results.length)) * 10) / 10;
    const avgSec = Math.round((results.reduce((s, r) => s + r.seconds, 0) / Math.max(1, results.length)) * 10) / 10;
    const totalCost = Math.round(results.reduce((s, r) => s + r.costUsd, 0) * 10_000) / 10_000;
    const avgVerified = Math.round((results.reduce((s, r) => s + r.verifiedRatio, 0) / Math.max(1, results.length)) * 1000) / 10;
    const totalDropped = results.reduce((s, r) => s + r.droppedCount, 0);
    const failures = results.filter((r) => !r.ok).length;

    const payload = {
      label,
      timestamp: new Date().toISOString(),
      totalCases: results.length,
      avgScore,
      avgSec,
      totalCost,
      avgVerifiedPct: avgVerified,
      totalDropped,
      failures,
      results,
    };
    writeFileSync(path.join(outDir, `metabolic-eval-${label}.json`), JSON.stringify(payload, null, 2));
    console.log(`\n=== SUMMARY (${label}) ===`);
    console.log(`Cases: ${results.length} | Failures: ${failures} | Avg Score: ${avgScore}/100 | Verified: ${avgVerified}% | Dropped: ${totalDropped} | Avg Latency: ${avgSec}s | Total Cost: $${totalCost}`);

    expect(results.length).toBeGreaterThan(0);
  }, 900_000);
});
