/**
 * Turns a batch of news articles into draft provider alerts. Gemini reads the
 * headlines and snippets and says which describe a money-movement provider
 * facing regulatory action, an outage, a shutdown, a licence change or a fee
 * change. Everything it returns is checked here: unknown kinds are dropped,
 * wording that reads like a verdict is replaced with neutral wording, and
 * provider names are matched to Railor's own slugs deterministically.
 *
 * The output is a draft for a person to approve. Nothing here publishes.
 */
import { createHash } from "node:crypto";
import { GoogleGenAI, Type } from "@google/genai";
import { z } from "zod";
import { normalizeComplianceSlug } from "../public-pricing/provider-compliance.js";
import type { NewsArticle } from "./search.js";

export const ALERT_KINDS = ["regulatory_action", "outage", "shutdown", "license", "fee_change", "other"] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];

export interface KnownProvider { slug: string; name: string }

export interface DraftAlert {
  providerSlug: string;
  providerName: string;
  /** False when the name isn't a provider Railor lists: kept, but flagged for the reviewer. */
  matched: boolean;
  kind: AlertKind;
  severity: "alert" | "caution";
  label: string;
  title: string;
  regime: string;
  detail: string;
  currencies: string[];
  countries: string[];
  eventDate: string | null;
  confidence: number;
  fingerprint: string;
  expiresAt: string;
  sources: Array<{ title: string; url: string; publisher: string | null; publishedAt: string | null; quote: string | null }>;
}

const Finding = z.object({
  articles: z.array(z.number().int().nonnegative()).min(1),
  providerName: z.string().min(1).max(80),
  kind: z.string(),
  label: z.string().max(60).default(""),
  title: z.string().max(140).default(""),
  regime: z.string().max(40).default(""),
  detail: z.string().max(700).default(""),
  currencies: z.array(z.string()).default([]),
  countries: z.array(z.string()).default([]),
  eventDate: z.string().nullish(),
  confidence: z.number().min(0).max(100).default(50),
  quote: z.string().max(400).nullish(),
});
const TriageResponse = z.object({ findings: z.array(Finding).default([]) });

/** Wording that states a conclusion a news report can't support. */
const VERDICT_WORDS = /\b(not compliant|non[- ]?compliant|illegal|fraud(ulent)?|scam|guilty|criminal|banned)\b/i;

const NEUTRAL_LABEL: Record<AlertKind, string> = {
  regulatory_action: "Under regulatory review",
  outage: "Outage reported",
  shutdown: "Service closing",
  license: "Licence change reported",
  fee_change: "Fee change reported",
  other: "In the news",
};

/** Days an alert stays up unless a reviewer sets otherwise: outages pass quickly, investigations don't. */
const DEFAULT_DAYS: Record<AlertKind, number> = { regulatory_action: 90, shutdown: 90, license: 90, outage: 3, fee_change: 30, other: 30 };

const SEVERITY: Record<AlertKind, "alert" | "caution"> = { regulatory_action: "alert", shutdown: "alert", license: "alert", outage: "caution", fee_change: "caution", other: "caution" };

export function slugify(name: string): string {
  return name.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64);
}

const squash = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");

/** A provider name from the news, matched to Railor's slug by slug, alias or name; null when Railor doesn't list it. */
export function matchProvider(name: string, known: KnownProvider[]): KnownProvider | null {
  // "Aspora (formerly Vance)", "Skydo Technologies Pvt Ltd": the brand is the part before the brackets and company suffixes.
  const brand = name.replace(/\(.*?\)/g, " ").replace(/\b(pvt|private|ltd|limited|inc|llc|plc|technologies|technology|payments? (?:pvt|ltd|inc))\b\.?/gi, " ").replace(/\s+/g, " ").trim() || name;
  for (const candidate of [name, brand]) {
    const slug = normalizeComplianceSlug(slugify(candidate));
    const key = squash(candidate);
    const found = known.find((provider) => provider.slug === slug)
      ?? known.find((provider) => squash(provider.name) === key || squash(provider.slug) === key)
      ?? known.find((provider) => key.length >= 5 && squash(provider.name.split(/[·(|]/)[0]!) === key);
    if (found) return found;
  }
  return null;
}

/** ISO week of a date, e.g. 2026-W48: one alert per provider, kind and week, however many articles cover it. */
export function isoWeek(date: Date): string {
  const day = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const weekday = day.getUTCDay() || 7;
  day.setUTCDate(day.getUTCDate() + 4 - weekday);
  const yearStart = Date.UTC(day.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((day.getTime() - yearStart) / 86_400_000 + 1) / 7);
  return `${day.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

export function alertFingerprint(slug: string, kind: AlertKind, when: Date): string {
  return createHash("sha256").update(`${slug}|${kind}|${isoWeek(when)}`).digest("hex").slice(0, 32);
}

function publisherOf(url: string): string | null {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return null; }
}

const codes = (values: string[], length: 2 | 3) => [...new Set(values.map((value) => value.trim().toUpperCase()).filter((value) => new RegExp(`^[A-Z]{${length}}$`).test(value)))];

/** Validates the model's JSON and turns each finding into a draft; anything malformed is dropped, never guessed. */
export function parseTriage(raw: unknown, articles: NewsArticle[], known: KnownProvider[], now = new Date()): DraftAlert[] {
  const parsed = TriageResponse.safeParse(raw);
  if (!parsed.success) return [];
  const drafts: DraftAlert[] = [];
  for (const finding of parsed.data.findings) {
    const kind = (ALERT_KINDS as readonly string[]).includes(finding.kind) ? finding.kind as AlertKind : null;
    if (!kind) continue;
    const used = [...new Set(finding.articles)].map((index) => articles[index]).filter((article): article is NewsArticle => Boolean(article));
    if (!used.length) continue;
    const match = matchProvider(finding.providerName, known);
    const providerSlug = match?.slug ?? slugify(finding.providerName);
    if (!providerSlug) continue;
    const eventDate = finding.eventDate && /^\d{4}-\d{2}-\d{2}$/.test(finding.eventDate) && Number.isFinite(Date.parse(finding.eventDate)) ? finding.eventDate : null;
    const when = eventDate ? new Date(`${eventDate}T00:00:00Z`) : now;
    const label = finding.label.trim() && !VERDICT_WORDS.test(finding.label) ? finding.label.trim() : NEUTRAL_LABEL[kind];
    const title = finding.title.trim() && !VERDICT_WORDS.test(finding.title) ? finding.title.trim() : `${match?.name ?? finding.providerName}: ${NEUTRAL_LABEL[kind].toLowerCase()}`;
    const detail = finding.detail.trim() || used[0]!.snippet.slice(0, 400);
    drafts.push({
      providerSlug,
      providerName: match?.name ?? finding.providerName.trim(),
      matched: Boolean(match),
      kind,
      severity: SEVERITY[kind],
      label,
      title,
      regime: finding.regime.trim() || "News",
      detail,
      currencies: codes(finding.currencies, 3),
      countries: codes(finding.countries, 2),
      eventDate,
      confidence: Math.round(finding.confidence),
      fingerprint: alertFingerprint(providerSlug, kind, when),
      expiresAt: new Date(now.getTime() + DEFAULT_DAYS[kind] * 86_400_000).toISOString(),
      sources: used.map((article, index) => ({ title: article.title, url: article.url, publisher: publisherOf(article.url), publishedAt: article.publishedAt, quote: index === 0 ? finding.quote?.trim() || null : null })),
    });
  }
  return drafts;
}

export function triagePrompt(articles: NewsArticle[], known: KnownProvider[]): string {
  const list = articles.map((article, index) => `[${index}] ${article.title}\n${article.publishedAt ?? "date unknown"} · ${publisherOf(article.url) ?? ""}\n${article.snippet.replace(/\s+/g, " ").slice(0, 700)}`).join("\n\n");
  const names = known.slice(0, 400).map((provider) => provider.name).join(", ");
  return [
    "You screen news for Railor, a site that compares cross-border payment, remittance, FX and stablecoin providers.",
    "Find articles that report something a customer of a specific provider must know before sending money with it:",
    "regulatory_action (raid, search, investigation, penalty, notice, freeze by a regulator or agency such as ED, RBI, SEBI, FCA, FinCEN, SEC, MAS),",
    "outage (transfers failing or delayed), shutdown (closing a product or leaving a country), license (licence granted, suspended or revoked),",
    "fee_change (new or changed fees or FX markup), or other (anything else of the same weight).",
    "Ignore: funding rounds, partnerships, product launches, opinion pieces, market commentary, and stories not about a named money-movement provider.",
    "Group articles about the same provider and event into one finding.",
    "Write neutrally and attribute claims to the reporting: say 'Under ED investigation', never 'not compliant', 'illegal' or 'fraud'. An investigation is not a finding of guilt.",
    "label: at most 4 words. title: one line. detail: 1–2 sentences, saying who reported what and when. regime: the authority and law if any, e.g. 'IN · ED / FEMA'.",
    "currencies and countries: only those the event affects (ISO codes), empty when it is global or unclear.",
    "eventDate: YYYY-MM-DD of the event if the article says, else null. confidence: 0–100 that the articles describe this event about this provider.",
    "quote: a short phrase copied exactly from the snippet that supports the finding.",
    `Providers Railor lists (use these names when they match): ${names}`,
    "",
    "Articles:",
    list,
  ].join("\n");
}

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    findings: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          articles: { type: Type.ARRAY, items: { type: Type.INTEGER } },
          providerName: { type: Type.STRING },
          kind: { type: Type.STRING, enum: [...ALERT_KINDS] },
          label: { type: Type.STRING },
          title: { type: Type.STRING },
          regime: { type: Type.STRING },
          detail: { type: Type.STRING },
          currencies: { type: Type.ARRAY, items: { type: Type.STRING } },
          countries: { type: Type.ARRAY, items: { type: Type.STRING } },
          eventDate: { type: Type.STRING, nullable: true },
          confidence: { type: Type.INTEGER },
          quote: { type: Type.STRING, nullable: true },
        },
        required: ["articles", "providerName", "kind", "label", "title", "regime", "detail", "confidence"],
      },
    },
  },
  required: ["findings"],
};

export class TriageUnavailableError extends Error {
  constructor() { super("Set GEMINI_API_KEY so the news scan can read the articles."); }
}

/** One Gemini call for a batch of articles. */
export async function triageArticles(articles: NewsArticle[], known: KnownProvider[], now = new Date()): Promise<DraftAlert[]> {
  if (!articles.length) return [];
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new TriageUnavailableError();
  const ai = new GoogleGenAI({ apiKey });
  const response = await ai.models.generateContent({
    model: process.env.RAILOR_NEWS_MODEL?.trim() || process.env.RAILOR_LLM_MODEL?.trim() || "gemini-flash-latest",
    contents: [{ role: "user", parts: [{ text: triagePrompt(articles, known) }] }],
    config: { responseMimeType: "application/json", responseSchema: RESPONSE_SCHEMA, temperature: 0 },
  });
  let raw: unknown;
  try { raw = response.text ? JSON.parse(response.text) : {}; } catch { raw = {}; }
  return parseTriage(raw, articles, known, now);
}
