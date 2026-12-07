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
    if (key === "DATABASE_URL" && process.env.EVAL_USE_PGLITE === "1") continue;
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

if (process.env.EVAL_USE_PGLITE === "1") {
  delete process.env.DATABASE_URL;
  if (!process.env.PGLITE_DATA_DIR) {
    process.env.PGLITE_DATA_DIR = path.resolve(
      "C:/Users/hiii/.gemini/antigravity/brain/c3745f40-2cb3-4a6f-b760-fefc4f65878a/scratch",
      `pglite-eval-${process.pid}`,
    );
  }
}
loadEnvFile(path.resolve("e:/Railor/.env"));
loadEnvFile(path.resolve("e:/Railor/apps/web/.env.local"));

import { runAgent, type AgentAnswer, type AgentEvent } from "./engine";
import { METABOLIC_EVAL_CASES, type EvalCase } from "./eval-prompts";
import { TRICKY_EVAL_CASES } from "./eval-tricky";
import { GLOBAL_EVAL_CASES } from "./eval-global";
import { GLOBAL_WAVE2_EVAL_CASES } from "./eval-global-wave2";

const RUN_LIVE = process.env.EVAL_LIVE === "1";

interface CaseResult {
  id: string;
  product: "metabolic" | "sunday";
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
  policyIssues: string[];
  score: number;
  headline: string;
  summary: string;
  recommendationName: string | null;
  recommendationSlug: string | null;
  briefSummary: {
    company: string | null;
    position: string | null;
    corridorsCount: number;
    competitorsCount: number;
    actionsCount: number;
  } | null;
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

function scoreCase(c: EvalCase, answer: AgentAnswer | null, plannedAgents: string[]): Pick<CaseResult, "matchedSignals" | "missedSignals" | "forbiddenHits" | "policyIssues" | "verifiedRatio" | "score"> {
  if (!answer) {
    return { matchedSignals: [], missedSignals: c.expectSignals, forbiddenHits: [], policyIssues: ["no_answer"], verifiedRatio: 0, score: 0 };
  }
  const briefText = answer.brief
    ? [
        answer.brief.company,
        answer.brief.position,
        answer.brief.positionNote,
        ...answer.brief.corridors.flatMap((row) => [row.corridor, row.leader, row.you, row.gap]),
        ...answer.brief.competitors.flatMap((comp) => [comp.name, comp.threat, comp.winsOn, comp.losesOn]),
        ...answer.brief.actions.map((a) => a.text),
      ]
    : [];
  const fullText = [
    answer.headline,
    answer.summary,
    answer.recommendation?.name,
    answer.recommendation?.text,
    ...briefText,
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

  const policyIssues: string[] = [];
  if (c.forbidRecommendation && answer.recommendation) {
    policyIssues.push(`unexpected_recommendation:${answer.recommendation.name}`);
  }
  if (c.expectSundayBrief) {
    const sb = c.expectSundayBrief;
    if (!answer.brief) {
      policyIssues.push("missing_sunday_brief");
    } else {
      if (sb.expectCompany && !new RegExp(sb.expectCompany, "i").test(answer.brief.company ?? "")) {
        policyIssues.push(`wrong_brief_company:${answer.brief.company ?? "null"}`);
      }
      if (sb.expectNoCompany && answer.brief.company) {
        policyIssues.push(`unexpected_brief_company:${answer.brief.company}`);
      }
      if (sb.expectCorridors && answer.brief.corridors.length < sb.expectCorridors) {
        policyIssues.push(`too_few_corridors:${answer.brief.corridors.length}/${sb.expectCorridors}`);
      }
      if (sb.expectCompetitors && answer.brief.competitors.length < sb.expectCompetitors) {
        policyIssues.push(`too_few_competitors:${answer.brief.competitors.length}/${sb.expectCompetitors}`);
      }
      if (sb.expectActions && answer.brief.actions.length < sb.expectActions) {
        policyIssues.push(`too_few_actions:${answer.brief.actions.length}/${sb.expectActions}`);
      }
      if (answer.options.length === 1 && sb.expectCompany) {
        policyIssues.push("options_only_has_own_company");
      }
    }
  }

  const allChecked = [
    ...(answer.recommendation ? [answer.recommendation.status] : []),
    ...answer.options.map((o) => o.status),
    ...answer.claims.map((x) => x.status),
    ...answer.warnings.map((x) => x.status),
    ...(answer.brief?.corridors.map((x) => x.status) ?? []),
    ...(answer.brief?.competitors.map((x) => x.status) ?? []),
    ...(answer.brief?.actions.map((x) => x.status) ?? []),
  ];
  const verifiedCount = allChecked.filter((s) => s === "verified").length;
  const verifiedRatio = allChecked.length ? Math.round((verifiedCount / allChecked.length) * 100) / 100 : 1;

  // Deterministic composite score out of 100:
  //   45 pts: signal coverage
  //   15 pts: figure verification ratio
  //   15 pts: structural completeness (options/warnings/evidence/summary)
  //   10 pts: planner agent alignment
  //   15 pts: policy compliance (no forbidden hits, no unexpected rec, Sunday brief contract, zero dropped claims)
  const signalScore = c.expectSignals.length ? (matchedSignals.length / c.expectSignals.length) * 45 : 45;
  const verifyScore = verifiedRatio * 15;
  let structScore = 0;
  if (answer.headline.length > 10 && answer.summary.length > 40) structScore += 5;
  if (answer.evidence.length >= 1) structScore += 4;
  if (!c.expectOptions || answer.options.length >= 2) structScore += 3;
  if (!c.expectWarnings || answer.warnings.length >= 1) structScore += 3;
  const agentScore = !c.expectAgents?.length
    ? 10
    : (c.expectAgents.filter((a) => plannedAgents.includes(a)).length / c.expectAgents.length) * 10;
  const policyPenalty = forbiddenHits.length * 5 + policyIssues.length * 4 + Math.min(5, answer.dropped * 2);
  const policyScore = Math.max(0, 15 - policyPenalty);

  return {
    matchedSignals,
    missedSignals,
    forbiddenHits,
    policyIssues,
    verifiedRatio,
    score: Math.round((signalScore + verifyScore + structScore + agentScore + policyScore) * 10) / 10,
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
      product: c.product ?? "metabolic",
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
    for (const row of answer.brief?.corridors ?? []) {
      if (row.status === "unverified") {
        unmatchedItems.push({ where: `brief:corridor:${row.corridor}`, unmatched: [], text: `${row.leader} | ${row.you ?? ""} | ${row.gap ?? ""}`.slice(0, 180) });
      }
    }
    for (const comp of answer.brief?.competitors ?? []) {
      if (comp.status === "unverified") {
        unmatchedItems.push({ where: `brief:competitor:${comp.name}`, unmatched: [], text: `${comp.winsOn ?? ""} | ${comp.losesOn ?? ""}`.slice(0, 180) });
      }
    }
    for (const act of answer.brief?.actions ?? []) {
      if (act.status === "unverified") {
        unmatchedItems.push({ where: "brief:action", unmatched: [], text: act.text.slice(0, 180) });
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
    product: c.product ?? "metabolic",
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
    summary: answer?.summary ?? "",
    recommendationName: answer?.recommendation?.name ?? null,
    recommendationSlug: answer?.recommendation?.slug ?? null,
    briefSummary: answer?.brief
      ? {
          company: answer.brief.company,
          position: answer.brief.position,
          corridorsCount: answer.brief.corridors.length,
          competitorsCount: answer.brief.competitors.length,
          actionsCount: answer.brief.actions.length,
        }
      : null,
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
    const customProduct = (process.env.EVAL_PRODUCT as EvalCase["product"]) || "metabolic";
    const suite =
      process.env.EVAL_SUITE === "tricky"
        ? TRICKY_EVAL_CASES
        : process.env.EVAL_SUITE === "global"
          ? GLOBAL_EVAL_CASES
          : process.env.EVAL_SUITE === "global2"
            ? GLOBAL_WAVE2_EVAL_CASES
            : METABOLIC_EVAL_CASES;
    const filter = process.env.EVAL_IDS?.split(",").map((s) => s.trim()).filter(Boolean);
    const cases: EvalCase[] = customQ
      ? [{ id: "CUSTOM", product: customProduct, category: "custom", question: customQ, mode: customMode, expectSignals: [] }]
      : filter?.length
        ? suite.filter((c) => filter.includes(c.id))
        : suite;
    const concurrency = Math.max(1, Math.min(4, Number(process.env.EVAL_CONCURRENCY || 3)));
    const label = process.env.EVAL_LABEL || "run";

    const results: CaseResult[] = [];
    for (let i = 0; i < cases.length; i += concurrency) {
      const batch = cases.slice(i, i + concurrency);
      const out = await Promise.all(batch.map((c) => runSingle(c)));
      results.push(...out);
      for (const r of out) {
        const flags = [
          r.missedSignals.length ? `missed=${r.missedSignals.length}` : null,
          r.forbiddenHits.length ? `FORBID=${r.forbiddenHits.length}` : null,
          r.policyIssues.length ? `POLICY=${r.policyIssues.join(",")}` : null,
          r.droppedCount ? `drop=${r.droppedCount}` : null,
        ]
          .filter(Boolean)
          .join(" ");
        console.log(
          `[${r.id}/${r.product}]${r.fastRouted ? " FAST" : ""} score=${r.score}/100 | ${r.seconds}s | $${r.costUsd.toFixed(4)} | opts=${r.optionsCount} | ev=${r.evidenceCount} | ver=${Math.round(r.verifiedRatio * 100)}%${flags ? ` | ${flags}` : ""} | ${r.headline.slice(0, 62)}`,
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
