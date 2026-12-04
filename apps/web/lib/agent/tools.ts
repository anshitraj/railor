import "server-only";
import { registrableDomain } from "@railor/core";
import { getDb, providers } from "@railor/database";
import { RAILOR_TOOLS, ToolError, callRailorTool, isRailorTool } from "../railor-tools";
import { loadRateHistory, HISTORY_RANGES, type HistoryDays } from "../rate-history";
import { loadProviderHistory, PROVIDER_HISTORY_RANGES, type ProviderHistoryDays } from "../provider-history";
import type { EvidenceKind, EvidenceLedger } from "./evidence";
import type { FunctionDeclaration } from "./gemini";
import { communitySearch, exaSearch, readPage, type SearchHit } from "./web";

/**
 * The tools each kind of worker agent may call. Railor's own tools are the
 * same ones the MCP server offers; the web tools reach Exa and Firecrawl.
 * Every result is recorded in the evidence ledger before the model sees it,
 * and the model sees evidence ids it can cite.
 */

export type WorkerKind = "railor" | "web" | "community";

export interface ToolContext {
  organizationId: string | null;
  ledger: EvidenceLedger;
  signal?: AbortSignal;
}

export interface ToolOutcome {
  /** What the model reads. */
  response: Record<string, unknown>;
  /** One line for the person watching, e.g. "Searching Reddit: wise india held". */
  label: string;
  evidenceIds: string[];
}

const MODEL_LIMIT = 14_000;
const EVIDENCE_LIMIT = 60_000;
const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max)}…[cut]` : text);

/* -------------------------------------------------------------------------- */
/* Declarations                                                                */
/* -------------------------------------------------------------------------- */

const railorDeclarations: FunctionDeclaration[] = RAILOR_TOOLS.map((tool) => ({
  name: tool.name,
  description: tool.description,
  parameters: JSON.parse(JSON.stringify(tool.inputSchema)) as Record<string, unknown>,
}));

const historyDeclarations: FunctionDeclaration[] = [
  {
    name: "fx_history",
    description: "Daily mid-market exchange rate for a currency pair over the last 7, 30, 90 or 365 days, from a public reference source. Use it to say whether today's rate is high or low.",
    parameters: {
      type: "object",
      required: ["from", "to"],
      properties: {
        from: { type: "string", description: "ISO 4217, e.g. USD" },
        to: { type: "string", description: "ISO 4217, e.g. INR" },
        days: { type: "number", description: `One of ${HISTORY_RANGES.bank.join(", ")}` },
      },
    },
  },
  {
    name: "provider_price_history",
    description: "What arrived through each provider on each day Railor priced this pair, beside the mid-market value. Use it for trends: who got cheaper, who raised fees.",
    parameters: {
      type: "object",
      required: ["from", "to", "amount"],
      properties: {
        from: { type: "string" },
        to: { type: "string" },
        amount: { type: "number" },
        profile: { type: "string", enum: ["business", "freelancer", "sole_proprietor", "personal"] },
        days: { type: "number", description: `One of ${PROVIDER_HISTORY_RANGES.join(", ")}` },
      },
    },
  },
];

const webDeclarations: FunctionDeclaration[] = [
  {
    name: "web_search",
    description: "Search the web (Exa). Good for provider fee pages, limits, licences, how-to pages and anything Railor's database does not hold. Returns page highlights with evidence ids.",
    parameters: {
      type: "object",
      required: ["query"],
      properties: {
        query: { type: "string", description: "A natural search query. Never include a person's name, email or account number." },
        domains: { type: "array", items: { type: "string" }, description: "Only these sites, e.g. [\"wise.com\"] for a provider's own pages." },
        num_results: { type: "number" },
      },
    },
  },
  {
    name: "news_search",
    description: "Recent news (last 120 days): provider launches, closures, licence actions, fee changes, regulation.",
    parameters: { type: "object", required: ["query"], properties: { query: { type: "string" } } },
  },
];

const readDeclaration: FunctionDeclaration = {
  name: "read_page",
  description: "Read one web page in full, as text. Use it on the most promising result to get exact figures and conditions.",
  parameters: { type: "object", required: ["url"], properties: { url: { type: "string" } } },
};

const communityDeclaration: FunctionDeclaration = {
  name: "community_search",
  description: "Search Reddit (and other forums if asked) for what real users report: transfers held for review, surprise deductions, closed accounts, how long it really took, better alternatives.",
  parameters: {
    type: "object",
    required: ["query"],
    properties: {
      query: { type: "string", description: "Short, like a Reddit search: \"wise india transfer held\". No personal details." },
      sites: { type: "array", items: { type: "string" }, description: "Default reddit.com. Others: quora.com, trustpilot.com" },
      recent: { type: "string", enum: ["month", "year", "any"] },
    },
  },
};

export function declarationsFor(kind: WorkerKind): FunctionDeclaration[] {
  if (kind === "railor") return [...railorDeclarations, ...historyDeclarations];
  if (kind === "web") return [...webDeclarations, readDeclaration];
  return [communityDeclaration, readDeclaration];
}

/* -------------------------------------------------------------------------- */
/* Running                                                                     */
/* -------------------------------------------------------------------------- */

let officialDomains: { at: number; domains: Set<string> } | null = null;

/** Registrable domains of every provider Railor maps, so a page on wise.com counts as Wise's own. */
async function providerDomains(): Promise<Set<string>> {
  if (officialDomains && Date.now() - officialDomains.at < 3_600_000) return officialDomains.domains;
  try {
    const db = await getDb();
    const rows = await db.select({ url: providers.websiteUrl }).from(providers);
    const domains = new Set(rows.flatMap((row) => (row.url ? [registrableDomain(row.url)] : [])).filter(Boolean));
    officialDomains = { at: Date.now(), domains };
    return domains;
  } catch {
    return new Set();
  }
}

const SUMMARY_TITLE: Record<string, (args: Record<string, unknown>) => string> = {
  compare_prices: (a) => `Railor price check: ${a.amount ?? ""} ${a.source_currency ?? ""} → ${a.destination_currency ?? ""}`,
  stablecoin_offramps: (a) => `Railor stablecoin cash-out: ${a.amount ?? ""} ${a.asset ?? ""} on ${a.network ?? ""}`,
  search_corridors: () => "Railor corridor coverage",
  check_eligibility: (a) => `Railor eligibility: ${a.provider ?? ""}`,
  search_providers: () => "Railor provider list",
  compare_providers: (a) => `Railor provider comparison: ${Array.isArray(a.providers) ? a.providers.join(", ") : ""}`,
  get_provider_capabilities: (a) => `Railor capabilities: ${a.provider ?? ""}`,
  get_provider_changes: (a) => `Railor change log${a.provider ? `: ${a.provider}` : ""}`,
  get_kyb_requirements: (a) => `Railor KYC/KYB requirements: ${a.provider ?? ""}`,
  get_supported_countries: () => "Railor supported countries",
  get_supported_currencies: () => "Railor supported currencies",
};

function railorLink(name: string, args: Record<string, unknown>): string | null {
  if (name === "compare_prices" && args.source_currency && args.destination_currency) {
    const params = new URLSearchParams({ from: String(args.source_currency), to: String(args.destination_currency), amount: String(args.amount ?? 1000) });
    return `/app/prices?${params}`;
  }
  if (typeof args.provider === "string" && args.provider) return `/app/providers/${encodeURIComponent(args.provider)}`;
  return null;
}

async function recordHits(hits: SearchHit[], kind: EvidenceKind, ctx: ToolContext) {
  const domains = kind === "web" ? await providerDomains() : null;
  return hits.map((hit) => {
    const official = domains?.has(registrableDomain(hit.url)) ?? false;
    const evidence = ctx.ledger.add({ kind: official ? "official" : kind, title: hit.title, url: hit.url, observedAt: hit.publishedAt, content: clip(hit.text, EVIDENCE_LIMIT) });
    return { evidence_id: evidence.id, source: official ? "provider's own site" : kind, title: hit.title, url: hit.url, published: hit.publishedAt, text: hit.text };
  });
}

const str = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const strings = (value: unknown) => (Array.isArray(value) ? value.map(str).filter(Boolean) : []);
const failure = (label: string, reason: string): ToolOutcome => ({ response: { error: reason }, label, evidenceIds: [] });

export async function runTool(name: string, args: Record<string, unknown>, ctx: ToolContext): Promise<ToolOutcome> {
  try {
    if (isRailorTool(name)) {
      const title = SUMMARY_TITLE[name]?.(args) ?? `Railor ${name}`;
      const result = await callRailorTool(name, args, { organizationId: ctx.organizationId });
      const json = JSON.stringify(result);
      const observed = (result as { generated_at?: string }).generated_at ?? new Date().toISOString();
      const evidence = ctx.ledger.add({ kind: "railor", title, url: railorLink(name, args), observedAt: observed, content: clip(json, EVIDENCE_LIMIT) });
      return { response: { evidence_id: evidence.id, result: clip(json, MODEL_LIMIT) }, label: title, evidenceIds: [evidence.id] };
    }

    switch (name) {
      case "fx_history": {
        const from = str(args.from).toUpperCase();
        const to = str(args.to).toUpperCase();
        const days = (HISTORY_RANGES.bank as readonly number[]).includes(Number(args.days)) ? (Number(args.days) as HistoryDays) : 30;
        const label = `Mid-market history: ${from}→${to}, ${days} days`;
        const history = await loadRateHistory({ mode: "bank", from, to, days });
        const json = JSON.stringify(history);
        const evidence = ctx.ledger.add({ kind: "market", title: `${history.source}: ${from}→${to} daily rate, ${history.start} to ${history.end}`, url: history.sourceUrl, observedAt: history.end, content: clip(json, EVIDENCE_LIMIT) });
        return { response: { evidence_id: evidence.id, result: clip(json, MODEL_LIMIT) }, label, evidenceIds: [evidence.id] };
      }
      case "provider_price_history": {
        const from = str(args.from).toUpperCase();
        const to = str(args.to).toUpperCase();
        const amount = Number(args.amount) > 0 ? Number(args.amount) : 1_000;
        const days = (PROVIDER_HISTORY_RANGES as readonly number[]).includes(Number(args.days)) ? (Number(args.days) as ProviderHistoryDays) : 30;
        const profile = str(args.profile) || "personal";
        const label = `Railor price history: ${amount} ${from}→${to}, ${days} days`;
        const history = await loadProviderHistory({ from, to, amount, profile, days });
        const json = JSON.stringify(history);
        const evidence = ctx.ledger.add({ kind: "railor", title: label, url: `/app/prices?${new URLSearchParams({ from, to, amount: String(amount) })}`, observedAt: new Date().toISOString(), content: clip(json, EVIDENCE_LIMIT) });
        return { response: { evidence_id: evidence.id, recorded_days: history.recordedDays, result: clip(json, MODEL_LIMIT) }, label, evidenceIds: [evidence.id] };
      }
      case "web_search": {
        const query = str(args.query);
        const domains = strings(args.domains);
        const label = `Searching the web: ${query}${domains.length ? ` (${domains.join(", ")})` : ""}`;
        if (!query) return failure(label, "query is required");
        const found = await exaSearch(query, { includeDomains: domains, numResults: Number(args.num_results) || 6, signal: ctx.signal });
        if (!found.ok) return failure(label, found.reason);
        const results = await recordHits(found.value, "web", ctx);
        return { response: { results }, label, evidenceIds: results.map((r) => r.evidence_id) };
      }
      case "news_search": {
        const query = str(args.query);
        const label = `Searching news: ${query}`;
        if (!query) return failure(label, "query is required");
        const since = new Date(Date.now() - 120 * 86_400_000).toISOString();
        const found = await exaSearch(query, { category: "news", startPublishedDate: since, numResults: 6, signal: ctx.signal });
        if (!found.ok) return failure(label, found.reason);
        const results = await recordHits(found.value, "news", ctx);
        return { response: { results }, label, evidenceIds: results.map((r) => r.evidence_id) };
      }
      case "community_search": {
        const query = str(args.query);
        const sites = strings(args.sites);
        const label = `Searching ${sites.length ? sites.join(", ") : "Reddit"}: ${query}`;
        if (!query) return failure(label, "query is required");
        const recent = args.recent === "month" || args.recent === "any" ? args.recent : "year";
        const found = await communitySearch(query, { sites, recent, signal: ctx.signal });
        if (!found.ok) return failure(label, found.reason);
        const results = await recordHits(found.value, "community", ctx);
        return { response: { results, note: "These are user reports, not verified facts." }, label, evidenceIds: results.map((r) => r.evidence_id) };
      }
      case "read_page": {
        const url = str(args.url);
        let host = url;
        try { host = new URL(url).hostname.replace(/^www\./, ""); } catch { /* shown as given */ }
        const label = `Reading ${host}`;
        const page = await readPage(url, ctx.signal);
        if (!page.ok) return failure(label, page.reason);
        const domains = await providerDomains();
        const domain = registrableDomain(url);
        const kind: EvidenceKind = domains.has(domain) ? "official" : /(^|\.)reddit\.com$/.test(domain) ? "community" : "web";
        const evidence = ctx.ledger.add({ kind, title: page.value.title, url, observedAt: new Date().toISOString(), content: clip(page.value.text, EVIDENCE_LIMIT) });
        return { response: { evidence_id: evidence.id, source: kind === "official" ? "provider's own site" : kind, title: page.value.title, text: clip(page.value.text, MODEL_LIMIT) }, label, evidenceIds: [evidence.id] };
      }
      default:
        return failure(`Unknown tool ${name}`, `There is no tool called ${name}.`);
    }
  } catch (error) {
    const reason = error instanceof ToolError ? error.message : `${name} failed. Try different arguments or another tool.`;
    if (!(error instanceof ToolError)) console.error(JSON.stringify({ event: "agent_tool_failed", tool: name, errorType: error instanceof Error ? error.name : "UnknownError", message: error instanceof Error ? error.message.slice(0, 200) : undefined }));
    return failure(name, reason);
  }
}
