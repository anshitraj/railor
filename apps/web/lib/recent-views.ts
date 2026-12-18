import type { PriceCheckResult, PriceRow } from "@railor/core";
import { pricingSourceLabel } from "./price-display";
import { priceView } from "./price-view";
import { goHref } from "./provider-go";

export const MAX_RECENT_HISTORY = 10;
export type RecentHistoryKind = "price_check" | "corridor" | "provider" | "invoice" | "payroll" | "audit" | "ask" | "sunday";

export interface RecentHistoryItem {
  id: string;
  href: string;
  kind: RecentHistoryKind;
  title: string;
  subtitle: string;
  viewedAt: string;
  providerSlug?: string;
  providerName?: string;
  source: "browser" | "workspace";
}

export type ResultSummary = Pick<RecentHistoryItem, "title" | "subtitle" | "kind" | "href" | "providerSlug" | "providerName">;

export function comparisonResult(result: PriceCheckResult, query: URLSearchParams, picked?: PriceRow): ResultSummary | null {
  const { amount, sourceCurrency: from, destinationCurrency: to } = result.input;
  const { quotes, estimates, best } = priceView(result, Date.now());
  const row = picked ?? best ?? [...quotes, ...estimates].find(r => r.recipientAmount != null && r.recipientAmount > 0);
  if (!row?.recipientAmount || row.recipientAmount <= 0) return null;
  const providerName = row.providerName.split(" · ")[0] || row.providerSlug;
  const digits = /^[A-Z]{3}$/.test(to)
    ? new Intl.NumberFormat("en-US", { style: "currency", currency: to }).resolvedOptions().maximumFractionDigits ?? 2 : 2;
  const payout = row.recipientAmount.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const source = row.basis === "live_public" && !row.publicOffer
    ? row.partial || row.costComplete === false ? "Public quote · Costs incomplete" : "Public quote"
    : pricingSourceLabel(row);
  return { kind: "price_check", title: amount.toLocaleString("en-US", { maximumFractionDigits: 6 }) + " " + from + " → " + to,
    subtitle: [providerName, payout + " " + to, source].join(" · "),
    href: "/app/prices?" + query, providerSlug: row.providerSlug, providerName };
}

export function providerResult(slug: string, name: string, from: string, to: string, amount: number): ResultSummary | null {
  if (!/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to) || !(amount > 0 && Number.isFinite(amount))) return null;
  const href = goHref(slug, { from, to, amount });
  if (!href) return null;
  return { href, kind: "provider", providerSlug: slug, providerName: name, title: name,
    subtitle: `${amount.toLocaleString("en-US", { maximumFractionDigits: 6 })} ${from} → ${to} · Go to ${name}` };
}

// Keep each report, even when several reports use the same tool URL.
export function mergeRecentHistory(browser: RecentHistoryItem[], workspace: RecentHistoryItem[], limit = MAX_RECENT_HISTORY) {
  const seen = new Set<string>();
  return [...browser, ...workspace].sort((a, b) => Date.parse(b.viewedAt) - Date.parse(a.viewedAt))
    .filter(item => {
      let key = item.kind === "provider" ? item.href : item.id;
      if (item.kind === "price_check") {
        const params = new URLSearchParams(item.href.split("?")[1]);
        // Picking a provider refines the comparison already on screen.
        params.delete("provider");
        params.sort();
        key = params.size ? "comparison:" + params : item.id;
      }
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, limit);
}

const historyKey = (scope: string) => `railor:results:v2:${scope}`;

function readArray(key: string): unknown[] {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(data) ? data : [];
  } catch { return []; }
}

// Read only completed answers still present in the user's own chat history.
// Deleting a chat therefore also removes its questions from History.
export function answerHistory(threads: unknown[], product: "ask" | "sunday"): RecentHistoryItem[] {
  const items: RecentHistoryItem[] = [];
  for (const thread of threads) {
    if (!thread || typeof thread !== "object" || !("turns" in thread) || !Array.isArray(thread.turns)) continue;
    for (const turn of thread.turns) {
      if (turn?.status !== "done" || typeof turn.id !== "string" || !turn.answer || typeof turn.question !== "string") continue;
      const at = turn.completedAt ?? turn.startedAt ?? (thread as {updatedAt?: number}).updatedAt;
      if (!Number.isFinite(at) || !Number.isFinite(new Date(at).getTime())) continue;
      items.push({
        id: product + ":" + turn.id, href: `/app/${product}?turn=${encodeURIComponent(turn.id)}`,
        kind: product, title: turn.question.slice(0, 180),
        subtitle: typeof turn.answer.headline === "string" && turn.answer.headline ? turn.answer.headline.slice(0, 200) : "Open saved answer",
        source: "browser", viewedAt: new Date(at).toISOString(),
      });
    }
  }
  return items;
}

function savedResults(scope: string) {
  return readArray(historyKey(scope)).filter((item): item is RecentHistoryItem => {
    const row = item as Partial<RecentHistoryItem> | null;
    return !!row && typeof row.title === "string" && typeof row.subtitle === "string"
      && typeof row.href === "string" && /^\/(app\/(prices|freelancer|payroll|audit)|go\/[a-z0-9-]+)(\?|$)/.test(row.href)
      && typeof row.viewedAt === "string" && Number.isFinite(Date.parse(row.viewedAt));
  });
}

/** Only restore converter inputs. Payouts always come from a new quote. */
export function recentComparisons(scope: string) {
  if (!scope) return [];
  return savedResults(scope).flatMap(item => {
    if (item.kind !== "price_check" || !item.href.startsWith("/app/prices?")) return [];
    const params = new URLSearchParams(item.href.slice("/app/prices?".length));
    const from = params.get("from");
    const to = params.get("to");
    const amount = Number(params.get("amount"));
    if (!from || !to || from === to || !/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to)
      || !(amount >= 1 && amount <= 100_000_000_000) || params.has("mode")) return [];
    return [{ from, to, amount, href: item.href }];
  }).slice(0, 4);
}

export function readBrowserResults(scope: string) {
  return mergeRecentHistory(savedResults(scope), [
    ...answerHistory(readArray(`railor-ask:${scope}:threads`), "ask"),
    ...answerHistory(readArray(`railor-sunday:${scope}:threads`), "sunday"),
  ]);
}

export function saveResult(scope: string, summary: ResultSummary) {
  if (!scope) return;
  try {
    const item: RecentHistoryItem = { ...summary, source: "browser", id: crypto.randomUUID(), viewedAt: new Date().toISOString() };
    localStorage.setItem(historyKey(scope), JSON.stringify(mergeRecentHistory([item], savedResults(scope))));
  } catch { /* A storage limit must never interrupt the underlying tool. */ }
}

export function clearedThrough(scope: string) {
  try { return Number(localStorage.getItem(historyKey(scope) + ":cleared")) || 0; } catch { return 0; }
}

export function clearResults(scope: string, through: number) {
  try {
    localStorage.removeItem(historyKey(scope));
    localStorage.setItem(historyKey(scope) + ":cleared", String(through));
  } catch { /* Private browsing may disable storage. */ }
}
