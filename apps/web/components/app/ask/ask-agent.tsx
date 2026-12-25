"use client";

import { createContext, useContext, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type RefObject } from "react";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  Flag,
  Flame,
  Globe,
  History,
  Layers,
  Loader2,
  Mail,
  MessageSquare,
  MoreHorizontal,
  PanelRight,
  Pencil,
  Pin,
  Plus,
  RotateCcw,
  Search,
  Share2,
  Square,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import type {
  AgentAnswer,
  AgentEvent,
  AgentTask,
  AnswerOption,
  CompetitiveBrief,
  MarketPosition,
  ThreatLevel,
} from "../../../lib/agent/engine";
import type { PublicEvidence } from "../../../lib/agent/evidence";
import type { WorkerKind } from "../../../lib/agent/tools";
import {
  AGENT_NAME,
  AGENT_PRODUCTS,
  agentProduct,
  agentThemeFor,
  isUltronMode,
  normalizeAgentMode,
  type AgentMode,
  type AgentProduct,
  type AgentProductSpec,
  type SelectableAgentMode,
  type UltronEffort,
} from "../../../lib/agent/brand";
import { providerFacts } from "../../../lib/provider-facts";
import { historyAnswerText } from "../../../lib/agent/sunday-memory";
import { AGENT_PRICE_CENTS, agentPriceKey, agentPrice } from "../../../lib/agent-pricing";
import { WALLET_CHANGED } from "../../../lib/wallet-options";
import { RailorMark } from "../../brand";
import { ProviderLogo } from "../provider-logo";
import { AgentLogo, AgentRiver, useAgentTheme } from "./agent-identity";
import {
  MetabolicLiveBackdrop,
  MetabolicOrbPlayer,
  MetabolicParallelWavePlayer,
  ModelTierMark,
  type OrbPhase,
} from "./metabolic-visuals";
import {
  RedditMark,
  SourceAvatar,
  SourceLogoStack,
  collectSourceVisuals,
  extractHostname,
  resolveProviderSlug,
  resolveSourceVisual,
  splitOptionFees,
} from "./source-visuals";
import { SiriOrb } from "./siri-orb";
import { MetabolicRibbon, ResearchProgress } from "./research-progress";
import { SundayWatchPanel, WatchFromBrief } from "./sunday-watch-panel";
import styles from "./ask-agent.module.css";
import briefStyles from "./competitive-brief.module.css";
import { goHref } from "../../../lib/provider-go";
import { transferGuide } from "./transfer-guide";
import { TransferSteps } from "./transfer-steps";
import { providerKey, providerSummary, savedHeadlinePayout } from "./payout-display";

interface AgentState {
  task: AgentTask;
  state: "waiting" | "running" | "done" | "failed";
  tools: string[];
  sources: number;
  evidenceItems: PublicEvidence[];
  summary?: string;
}

export interface Turn {
  id: string;
  question: string;
  mode: AgentMode;
  deep: boolean;
  ultron: boolean;
  ultronEffort?: UltronEffort;
  status: "running" | "done" | "error";
  statusText: string;
  startedAt?: number;
  completedAt?: number;
  understanding?: string;
  assumptions: string[];
  agents: AgentState[];
  preview?: { headline: string; options: AnswerOption[]; evidence: PublicEvidence[] };
  answer?: AgentAnswer;
  emailed?: { to: string; sent: boolean };
  model?: string;
  usage?: { costUsd: number; seconds: number; models: string[] };
  error?: string;
  /** The wallet could not cover this question. */
  topUp?: boolean;
  /** The server's id for this answer, used to send feedback on it. */
  answerId?: string;
  /** Facts from earlier checked answers the agents were given. */
  recalled?: number;
  /** Facts this answer taught the agents. */
  learned?: number;
  vote?: "up" | "down" | null;
  flagged?: boolean;
}

export interface ModelOptionSpec {
  id: SelectableAgentMode;
  name: string;
  effort: string;
  etaRange: string;
  badge: string | null;
  subtitle: string;
  powerHint: string;
  emailsReport: boolean;
  group: "metabolic" | "ultron";
}

export const MODEL_OPTIONS: readonly ModelOptionSpec[] = [
  {
    id: "basic", name: "Metabolic Basic", effort: "Free", etaRange: "Quick", badge: "Free",
    subtitle: "Conversions, transfer comparisons and provider profiles · Free",
    powerHint: "Free · 0 credits", emailsReport: false, group: "metabolic",
  },
  {
    id: "standard",
    name: "Metabolic Fast",
    effort: "Low",
    etaRange: "~10–20s",
    badge: "Fast",
    subtitle: `Quick live corridor check · ~10–20s · ${agentPrice("metabolic")}`,
    powerHint: `~10–20s · ${agentPrice("metabolic")}`,
    emailsReport: false,
    group: "metabolic",
  },
  {
    id: "deep",
    name: "Metabolic Deep",
    effort: "Medium",
    etaRange: "~35–55s",
    badge: null,
    subtitle: `Extended multi-source research · ~35–55s · ${agentPrice("metabolic_deep")}`,
    powerHint: `~35–55s · ${agentPrice("metabolic_deep")}`,
    emailsReport: false,
    group: "metabolic",
  },
  {
    id: "ultron_plus",
    name: "Ultron Plus",
    effort: "Medium-High",
    etaRange: "~1–2 min",
    badge: "Email",
    subtitle: `3-agent cross-check · ~1–2 min · emails report · ${agentPrice("ultron_plus")}`,
    powerHint: `~1–2 min · Emails report · ${agentPrice("ultron_plus")}`,
    emailsReport: true,
    group: "ultron",
  },
  {
    id: "ultron_pro",
    name: "Ultron Pro",
    effort: "High Reasoning",
    etaRange: "~2–4 min",
    badge: "Pro",
    subtitle: `High-reasoning deep audit · ~2–4 min · emails report · ${agentPrice("ultron_pro")}`,
    powerHint: `~2–4 min · High Reasoning · Emails report · ${agentPrice("ultron_pro")}`,
    emailsReport: true,
    group: "ultron",
  },
];

const MODE_ETA_TARGETS: Record<SelectableAgentMode, { totalSec: number; fastTotalSec: number; writeSec: number; range: string }> = {
  basic: { totalSec: 5, fastTotalSec: 5, writeSec: 1, range: "Quick" },
  standard: { totalSec: 20, fastTotalSec: 12, writeSec: 6, range: "~10–20s" },
  deep: { totalSec: 45, fastTotalSec: 45, writeSec: 12, range: "~35–55s" },
  ultron_plus: { totalSec: 95, fastTotalSec: 95, writeSec: 20, range: "~1–2 min" },
  ultron_pro: { totalSec: 180, fastTotalSec: 180, writeSec: 30, range: "~2–4 min" },
};

/** Sunday always plans and runs workers (no fast path), so its runs take longer than Metabolic's. */
const SUNDAY_ETA_TARGETS: Partial<Record<SelectableAgentMode, { totalSec: number; fastTotalSec: number; writeSec: number; range: string }>> = {
  standard: { totalSec: 45, fastTotalSec: 45, writeSec: 10, range: "~30–60s" },
  deep: { totalSec: 90, fastTotalSec: 90, writeSec: 15, range: "~1–2 min" },
};

/**
 * Computes a calm, live-updating estimated time remaining for every Metabolic & Ultron model
 * across both research and finalizing phases.
 */
export function estimateDeliveryWait(params: {
  mode?: AgentMode | null;
  phase: OrbPhase;
  elapsedSec?: number;
  finalizingElapsedSec?: number;
  isFastRouter?: boolean;
  product?: AgentProduct;
}): { label: string; range: string; title: string } {
  const normalized = normalizeAgentMode(params.mode);
  const spec = (params.product === "sunday" ? SUNDAY_ETA_TARGETS[normalized] : undefined) ?? MODE_ETA_TARGETS[normalized];
  const getModelOption = (mode: SelectableAgentMode) => getModelOptionFor(mode, params.product);
  const elapsed = Math.max(0, Math.floor(params.elapsedSec ?? 0));
  const finElapsed = Math.max(0, Math.floor(params.finalizingElapsedSec ?? 0));

  if (params.phase === "writing") {
    const remaining = spec.writeSec - finElapsed;
    if (remaining <= 3) {
      return {
        label: "Almost ready…",
        range: spec.range,
        title: `Finalizing verified answer (${getModelOption(normalized).name}, typical total ${spec.range})`,
      };
    }
    const bucket = remaining <= 10 ? Math.max(5, Math.ceil(remaining / 5) * 5) : Math.ceil(remaining / 5) * 5;
    return {
      label: `Est. ~${bucket}s left`,
      range: spec.range,
      title: `Finalizing verified answer (${getModelOption(normalized).name}, typical total ${spec.range})`,
    };
  }

  const target = params.isFastRouter ? spec.fastTotalSec : spec.totalSec;
  const remaining = target - elapsed;
  if (remaining <= 0) {
    return {
      label: "Wrapping up…",
      range: spec.range,
      title: `${getModelOption(normalized).name} typical delivery ${spec.range} (${elapsed}s elapsed)`,
    };
  }
  if (remaining >= 105) {
    const mins = Math.ceil(remaining / 60);
    return {
      label: `Est. ~${mins} min left`,
      range: spec.range,
      title: `${getModelOption(normalized).name} typical delivery ${spec.range}`,
    };
  }
  if (remaining >= 60) {
    return {
      label: "Est. ~1–2 min left",
      range: spec.range,
      title: `${getModelOption(normalized).name} typical delivery ${spec.range}`,
    };
  }
  const bucket = Math.max(5, Math.ceil(remaining / 5) * 5);
  return {
    label: `Est. ~${bucket}s left`,
    range: spec.range,
    title: `${getModelOption(normalized).name} typical delivery ${spec.range}`,
  };
}

export function getModelOption(mode?: AgentMode | null): ModelOptionSpec {
  const normalized = normalizeAgentMode(mode);
  return MODEL_OPTIONS.find((item) => item.id === normalized) ?? MODEL_OPTIONS[0]!;
}

const SUNDAY_MODEL_COPY: Partial<Record<SelectableAgentMode, Pick<ModelOptionSpec, "name" | "effort" | "etaRange" | "badge" | "subtitle" | "powerHint">>> = {
  standard: { name: "Sunday Brief", effort: "Medium", etaRange: "~30–60s", badge: null, subtitle: `Prices, history & news on your corridor · ~30–60s · ${agentPrice("sunday")}`, powerHint: `~30–60s · ${agentPrice("sunday")}` },
  deep: { name: "Sunday Deep", effort: "High", etaRange: "~1–2 min", badge: "Deep", subtitle: `Adds user complaints per competitor · ~1–2 min · ${agentPrice("sunday_deep")}`, powerHint: `~1–2 min · ${agentPrice("sunday_deep")}` },
};

/** The menu entry for a mode as one product names it. */
export function getModelOptionFor(mode?: AgentMode | null, product?: AgentProduct | null): ModelOptionSpec {
  const base = getModelOption(mode);
  const copy = product === "sunday" ? SUNDAY_MODEL_COPY[base.id] : undefined;
  return copy ? { ...base, ...copy, emailsReport: false } : base;
}

export function ModelSelector({
  mode,
  open,
  placement,
  userEmail,
  onToggle,
  onSelect,
  containerRef,
  product = "metabolic",
}: {
  product?: AgentProduct;
  mode: SelectableAgentMode;
  open: boolean;
  placement: "up" | "down";
  userEmail?: string | null;
  onToggle: () => void;
  onSelect: (mode: SelectableAgentMode) => void;
  containerRef?: RefObject<HTMLDivElement | null>;
}) {
  const spec = AGENT_PRODUCTS[product];
  const active = getModelOptionFor(mode, product);
  const offered = MODEL_OPTIONS.filter((opt) => spec.modes.includes(opt.id)).map((opt) => getModelOptionFor(opt.id, product));
  const metabolicOptions = offered.filter((opt) => opt.group === "metabolic");
  const ultronOptions = offered.filter((opt) => opt.group === "ultron");

  const renderOption = (opt: ModelOptionSpec) => {
    const selected = opt.id === mode;
    return (
      <button
        key={opt.id}
        type="button"
        role="option"
        aria-selected={selected}
        data-active={selected}
        data-ultron={opt.group === "ultron" ? "true" : "false"}
        className={styles.modelOption}
        onClick={() => onSelect(opt.id)}
      >
        <ModelTierMark mode={opt.id} size={18} />
        <span className={styles.modelOptionText}>
          <span className={styles.modelOptionTop}>
            <span className={styles.modelOptionName}>{opt.name}</span>
            <span className={styles.modelOptionEffort}>{opt.effort}</span>
            {opt.badge && (
              <span className={styles.modelOptionBadge} data-tier={opt.id}>
                {opt.badge}
              </span>
            )}
          </span>
          <span className={styles.modelOptionSub}>{opt.subtitle}</span>
        </span>
        <span className={styles.modelOptionRight} aria-hidden>
          {selected ? <Check size={14} /> : <ChevronRight size={13} />}
        </span>
      </button>
    );
  };

  return (
    <div className={styles.modelPickerWrap} ref={containerRef}>
      <button
        type="button"
        className={styles.modelTrigger}
        aria-haspopup="listbox"
        aria-expanded={open}
        data-ultron={isUltronMode(mode) ? "true" : "false"}
        onClick={onToggle}
      >
        <ModelTierMark mode={mode} size={17} />
        <span className={styles.modelTriggerName}>{active.name}</span>
        <span className={styles.modelTriggerEffort}>{active.effort}</span>
        <ChevronDown
          size={13}
          className={styles.modelTriggerChevron}
          data-open={open ? "true" : "false"}
          aria-hidden
        />
      </button>

      {open && (
        <div
          className={styles.modelPopover}
          role="listbox"
          aria-label={`Select ${spec.name} model`}
          data-placement={placement}
        >
          <div className={styles.modelPopoverHeader}>Model</div>
          <div className={styles.modelOptionGroup}>{metabolicOptions.map(renderOption)}</div>

          {ultronOptions.length > 0 && (
            <>
              <div className={styles.modelPopoverDivider} />
              <div className={styles.modelPopoverSectionLabel}>Ultron Effort · Emails full report</div>
              <div className={styles.modelOptionGroup}>{ultronOptions.map(renderOption)}</div>

              <div className={styles.modelPopoverFooter}>
                <Mail size={13} aria-hidden style={{ flexShrink: 0 }} />
                <span>
                  Ultron Plus &amp; Pro email finished reports to{" "}
                  <strong style={{ color: "#f5f5f7", fontWeight: 550 }}>
                    {userEmail || "your account email"}
                  </strong>
                </span>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

interface ChatThread {
  id: string;
  title: string;
  updatedAt: number;
  mode: SelectableAgentMode;
  pinned?: boolean;
  turns: Turn[];
}

/** True on phones and small tablets, where the chat shows its app-style layout. False while rendering on the server. */
const COMPACT_QUERY = "(max-width: 767px)";
function useViewportQuery(media: string): boolean {
  return useSyncExternalStore(
    (notify) => {
      const query = window.matchMedia(media);
      query.addEventListener("change", notify);
      return () => query.removeEventListener("change", notify);
    },
    () => window.matchMedia(media).matches,
    () => false,
  );
}

/** Which product the chat on screen belongs to: names, labels and colours follow it. */
const ProductContext = createContext<AgentProductSpec>(AGENT_PRODUCTS.metabolic);
const useProduct = () => useContext(ProductContext);
/** Answers that have finished typing in once; reopening the chat shows them whole. */
const typedTurns = new Set<string>();

const AGENT_META: Record<WorkerKind, { label: string; activeTitle: string }> = {
  railor: { label: "Railor data", activeTitle: "Checking verified Railor prices & KYC" },
  web: { label: "Web research", activeTitle: "Reading official fee pages & rules" },
  community: { label: "Reddit & forums", activeTitle: "Scanning Reddit & real user reports" },
};

function makeThreadId() {
  return `t-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function summarizeTitle(question: string) {
  const clean = question.replace(/\s+/g, " ").trim();
  return clean.length > 54 ? `${clean.slice(0, 51)}…` : clean;
}

function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return "Just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "Yesterday";
  return `${days}d ago`;
}

function bucketForTimestamp(timestamp: number): "TODAY" | "YESTERDAY" | "EARLIER" {
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startYesterday = startToday - 86_400_000;
  if (timestamp >= startToday) return "TODAY";
  if (timestamp >= startYesterday) return "YESTERDAY";
  return "EARLIER";
}

/**
 * Splits dense single-block summaries into crisp 2-sentence editorial paragraphs
 * without ever dropping text or breaking inside decimal numbers like `$3.42` or `93,565.61`.
 */
export function splitReadableParagraphs(text: string): string[] {
  const clean = text.trim();
  if (!clean) return [];
  if (clean.includes("\n")) return clean.split(/\n+/).map((p) => p.trim()).filter(Boolean);
  const sentences = clean
    .split(/(?<!\b(?:e\.g|i\.e|vs|Dr|Mr|Mrs|Ms|St|U\.S|U\.K|No)\.)(?<=[.!?]|[.!?]["')\]])\s+(?=[A-Z₹$£€("'])/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (sentences.length <= 2) return [clean];
  const paragraphs: string[] = [];
  for (let i = 0; i < sentences.length; i += 2) {
    paragraphs.push(sentences.slice(i, i + 2).join(" "));
  }
  return paragraphs;
}

/** Formats bare unformatted amounts like `93565.61 INR` -> `93,565.61 INR` without altering numbers. */
export function formatReceivesDisplay(raw: string | null | undefined): string {
  if (!raw || /^(?:[-–—]+|n\/?a|unknown|not (?:available|provided)|null)?$/i.test(raw.trim())) return "—";
  const trimmed = raw.trim();
  const bareMatch = trimmed.match(/^(\d+(?:\.\d+)?)\s+([A-Z]{3})$/);
  if (!bareMatch) return trimmed;
  const value = Number(bareMatch[1]);
  if (!Number.isFinite(value)) return trimmed;
  return `${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${bareMatch[2]}`;
}

/**
 * "1,440.76 INR less than #1" when both payouts are plain amounts in the same
 * currency; null for ranges, multi-amount rows or anything else it cannot
 * compare exactly. Plain subtraction of two checked figures, nothing estimated.
 */
export function payoutGapLabel(best: Pick<AnswerOption, "receives">, option: Pick<AnswerOption, "receives">): string | null {
  const parse = (raw: string | null | undefined) => {
    const match = formatReceivesDisplay(raw).match(/^([\d,]+(?:\.\d+)?)\s+([A-Z]{3})$/);
    return match ? { value: Number(match[1]!.replace(/,/g, "")), currency: match[2]! } : null;
  };
  const top = parse(best.receives);
  const mine = parse(option.receives);
  if (!top || !mine || top.currency !== mine.currency || !(top.value > mine.value)) return null;
  const diff = Math.round((top.value - mine.value) * 100) / 100;
  return `${diff.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${top.currency} less than #1`;
}

function inferCorridorFromText(text: string): { from: string; to: string } {
  const match = text.match(
    /\b(USD|EUR|GBP|CAD|AUD|AED|SGD|INR|PHP|MXN|JPY|CHF|NZD|HKD|NGN|KES)\s*(?:to|->|→|\/|-)\s*(USD|EUR|GBP|CAD|AUD|AED|SGD|INR|PHP|MXN|JPY|CHF|NZD|HKD|NGN|KES)\b/i,
  );
  if (match && match[1]!.toUpperCase() !== match[2]!.toUpperCase()) {
    return { from: match[1]!.toUpperCase(), to: match[2]!.toUpperCase() };
  }
  return { from: "USD", to: "INR" };
}

/** Returns the option's speed, falling back strictly to Railor's first-party `providerFacts` delivery label. */
export function resolveOptionSpeed(
  opt: Pick<AnswerOption, "name" | "slug" | "speed">,
  corridor: { from: string; to: string } = { from: "USD", to: "INR" },
): string {
  const explicit = opt.speed?.trim();
  if (explicit && explicit !== "—" && explicit !== "-" && explicit.toLowerCase() !== "n/a") {
    return explicit;
  }
  const resolved = resolveProviderSlug(opt.name, opt.slug);
  if (resolved?.slug) {
    const facts = providerFacts(resolved.slug, corridor);
    if (facts?.delivery?.label) return facts.delivery.label;
  }
  return "—";
}

function formatAnswerMarkdown(question: string, answer: AgentAnswer): string {
  const corridor = inferCorridorFromText(`${question} ${answer.headline}`);
  const lines: string[] = [`# ${answer.headline}`, "", `> **Question:** ${question}`, "", answer.summary];
  if (answer.known?.length) lines.push("", "## What I know about your business", ...answer.known.map((fact) => `- ${fact}`));
  for (const ask of answer.askBack ?? []) lines.push("", `## ${ask.question}`, ...(ask.reason ? [ask.reason] : []), ...ask.choices.map((choice) => `- ${choice}`));
  const brief = answer.brief;
  if (brief) {
    const you = brief.company;
    if (you && brief.position) {
      lines.push("", `## Your position — ${you}: ${POSITION_COPY[brief.position].you}`, ...(brief.positionNote ? [brief.positionNote] : []));
    }
    if (brief.corridors.length) {
      lines.push("", "## Who wins each corridor");
      if (you) {
        lines.push(`| Corridor | Leader | ${you} | Gap to leader |`, "| --- | --- | --- | --- |");
        for (const row of brief.corridors) {
          const lead = sameProvider(row.leader, you);
          lines.push(`| ${row.corridor} | ${row.leader} | ${row.you ?? "Not priced"} | ${lead ? "Leading" : row.gap ?? "—"} |`);
        }
      } else {
        lines.push("| Corridor | Leader |", "| --- | --- |", ...brief.corridors.map((row) => `| ${row.corridor} | ${row.leader} |`));
      }
    }
    if (brief.competitors.length) {
      lines.push("", you ? `## Rivals vs ${you}` : "## Rivals");
      for (const rival of brief.competitors) {
        lines.push("", `### ${rival.name} — ${THREAT_COPY[rival.threat]}`);
        if (rival.winsOn) lines.push(`- ${you ? "Beats you on" : "Strength"}: ${rival.winsOn}`);
        if (rival.losesOn) lines.push(`- ${you ? "You win on" : "Weakness"}: ${rival.losesOn}`);
      }
    }
    if (brief.actions.length) {
      lines.push("", you ? "## Your next moves" : "## Moves to consider", ...brief.actions.map((action, idx) => `${idx + 1}. ${action.text}`));
    }
  }
  if (answer.recommendation && !brief) {
    lines.push("", `## Best Pick — ${answer.recommendation.name}`, answer.recommendation.text);
  }
  if (answer.partnerList && answer.options.length) {
    lines.push("", `## ${answer.listTitle ?? "Companies"}`, ...answer.options.map((opt) => `- ${[opt.name, opt.fee, opt.speed, opt.limits, opt.note].filter(Boolean).join(" — ")}`));
  } else if (answer.options.length) {
    lines.push("", "## Fee & Payout Breakdown", "| Provider | Arrives | Fee | FX & Tax | Speed |", "| --- | --- | --- | --- | --- |");
    for (const opt of answer.options) {
      const parsed = splitOptionFees(opt);
      const fxTax = [parsed.fxLabel, parsed.taxLabel].filter(Boolean).join(" · ") || "—";
      const speed = resolveOptionSpeed(opt, corridor);
      lines.push(`| ${opt.name} | ${formatReceivesDisplay(opt.receives)} | ${parsed.feeLabel} | ${fxTax} | ${speed} |`);
    }
  }
  if (answer.claims.length) {
    lines.push("", "## Key Details", ...answer.claims.map((c) => `- ${c.text}`));
  }
  if (answer.warnings.length) {
    lines.push("", "## Watch Out For", ...answer.warnings.map((w) => `- ${w.text}`));
  }
  if (answer.evidence.length) {
    lines.push(
      "",
      "## Sources",
      ...answer.evidence.map((e) => `- [${e.id}] ${e.title}${e.url ? ` (${e.url})` : ""}`),
    );
  }
  return lines.join("\n");
}

function threadTopProvider(thread: ChatThread): { slug: string; name: string } | null {
  for (let i = thread.turns.length - 1; i >= 0; i -= 1) {
    const answer = thread.turns[i]?.answer;
    if (!answer) continue;
    const candidate = answer.recommendation?.name ?? answer.options[0]?.name;
    const hintSlug = answer.recommendation?.slug ?? answer.options[0]?.slug;
    if (!candidate) continue;
    const resolved = resolveProviderSlug(candidate, hintSlug);
    if (resolved) return { slug: resolved.slug, name: candidate };
  }
  return null;
}

function sanitizeThreadsForStorage(threads: ChatThread[]): ChatThread[] {
  return threads
    .filter((thread) => thread.turns.some((turn) => turn.status === "done" && turn.answer))
    .slice(0, 30)
    .map((thread) => ({
      ...thread,
      turns: thread.turns
        .filter((turn) => turn.status === "done" && turn.answer)
        .slice(-10)
        .map((turn) => ({
          ...turn,
          agents: turn.agents.map((agent) => ({
            ...agent,
            tools: agent.tools.slice(-8),
            evidenceItems: agent.evidenceItems.slice(0, 12),
          })),
        })),
    }));
}

function loadThreads(storageKey: string): ChatThread[] {
  try {
    const raw = localStorage.getItem(`${storageKey}:threads`);
    if (raw) {
      const parsed = JSON.parse(raw) as ChatThread[];
      if (Array.isArray(parsed)) {
        return parsed.map((thread) => ({
          ...thread,
          mode: normalizeAgentMode(thread.mode),
          turns: (thread.turns ?? []).map((turn) => ({
            ...turn,
            mode: normalizeAgentMode(turn.mode),
          })),
        }));
      }
    }
    const legacy = localStorage.getItem(storageKey);
    if (legacy) {
      const turns = JSON.parse(legacy) as Array<Partial<Turn>>;
      if (Array.isArray(turns) && turns.length > 0) {
        const normalized: Turn[] = turns
          .filter((t): t is Turn => Boolean(t.question && t.answer))
          .map((t) => {
            const normMode = normalizeAgentMode(t.mode ?? (t.ultron ? "ultron_plus" : t.deep ? "deep" : "standard"));
            return {
              id: t.id ?? makeThreadId(),
              question: t.question,
              mode: normMode,
              deep: normMode === "deep" || isUltronMode(normMode),
              ultron: isUltronMode(normMode),
              ultronEffort: normMode === "ultron_pro" ? "pro" : normMode === "ultron_plus" ? "plus" : undefined,
              status: "done",
              statusText: t.statusText ?? "",
              understanding: t.understanding,
              assumptions: t.assumptions ?? [],
              agents: (t.agents ?? []).map((a) => ({ ...a, evidenceItems: a.evidenceItems ?? [] })),
              answer: t.answer,
              emailed: t.emailed,
              model: t.model,
              usage: t.usage,
            };
          });
        if (normalized.length) {
          return [{
            id: makeThreadId(),
            title: summarizeTitle(normalized[0]!.question),
            updatedAt: Date.now(),
            mode: normalizeAgentMode(normalized[normalized.length - 1]!.mode),
            turns: normalized,
          }];
        }
      }
    }
  } catch {
    /* ignore broken storage */
  }
  return [];
}

function applyEvent(turn: Turn, event: AgentEvent): Turn {
  switch (event.type) {
    case "status":
      return { ...turn, statusText: event.text };
    case "plan":
      return {
        ...turn,
        understanding: event.understanding,
        assumptions: event.assumptions,
        agents: event.tasks.map((task) => ({
          task,
          state: "waiting",
          tools: [],
          sources: 0,
          evidenceItems: [],
        })),
      };
    case "agent":
      return {
        ...turn,
        agents: turn.agents.map((a) =>
          a.task.id === event.task
            ? { ...a, state: event.state === "start" ? "running" : event.state, summary: event.summary ?? a.summary }
            : a,
        ),
      };
    case "tool":
      return {
        ...turn,
        agents: turn.agents.map((a) =>
          a.task.id === event.task ? { ...a, tools: [...a.tools, event.label] } : a,
        ),
      };
    case "evidence":
      return {
        ...turn,
        agents: turn.agents.map((a) => {
          if (a.task.id !== event.task) return a;
          const existingIds = new Set(a.evidenceItems.map((item) => item.id));
          const merged = [...a.evidenceItems];
          for (const item of event.items) {
            if (!existingIds.has(item.id)) {
              existingIds.add(item.id);
              merged.push(item);
            }
          }
          return { ...a, sources: merged.length, evidenceItems: merged };
        }),
      };
    case "preview":
      return {
        ...turn,
        preview: { headline: event.headline, options: event.options, evidence: event.evidence },
      };
    case "answer":
      return { ...turn, status: "done", completedAt: Date.now(), answer: event.answer, model: event.model };
    case "emailed":
      return { ...turn, emailed: { to: event.to, sent: event.sent } };
    case "usage":
      return { ...turn, usage: { costUsd: event.costUsd, seconds: event.seconds, models: event.models } };
    case "memory":
      return { ...turn, recalled: event.count };
    case "learned":
      return { ...turn, learned: event.count };
    case "error":
      return { ...turn, status: "error", error: event.message };
  }
}

const desktopPrompts = [
  { title: "Get paid from abroad", hint: "USD invoices in India", question: "Which payment provider leaves me the most INR after fees on a monthly 1,700 USD client payment to my Indian bank account as a freelancer?" },
  { title: "Compare providers", hint: "Wise vs. Payoneer", question: "Compare Wise and Payoneer for a freelancer in India receiving 5,000 USD in INR. Which pays more after fees and how many business days does each take?" },
  { title: "Convert currency", hint: "GBP to EUR", question: "Can you check the currency conversion for 500 GBP to EUR and show how the payout after fees differs from the mid-market value?" },
];

export function AskAgent({
  storageKey,
  userEmail = null,
  product = "metabolic",
  company = null,
}: {
  storageKey: string;
  userEmail?: string | null;
  /** Metabolic (default) or Sunday: the same chat, named and coloured for that product. */
  product?: AgentProduct;
  /** Sunday: the company the answers are written for. */
  company?: string | null;
}) {
  const spec = agentProduct(product);
  const AGENT_NAME = spec.name;
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const compactComposer = useViewportQuery(COMPACT_QUERY);
  const narrowStudio = useViewportQuery("(max-width: 1080px)");
  const composerInput = useRef<HTMLTextAreaElement>(null);
  // Phones start with a short box that grows with what is typed, so the answer keeps the screen.
  useEffect(() => {
    const box = composerInput.current;
    if (!box) return;
    box.style.height = "";
    if (compactComposer && input) box.style.height = `${box.scrollHeight}px`;
  }, [input, compactComposer]);
  const [mode, setMode] = useState<SelectableAgentMode>(product === "sunday" ? "standard" : "basic");
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);
  const [historyQuery, setHistoryQuery] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [sharedThread, setSharedThread] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement | null>(null);
  const [loaded, setLoaded] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  /** Turns asked in this visit: only these type their answer in; history opens fully written. */
  const liveTurnIds = useRef(new Set<string>());
  const modelPickerRef = useRef<HTMLDivElement | null>(null);
  const historyTurn = useRef<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const saved = loadThreads(storageKey);
    setThreads(saved);
    const target = new URLSearchParams(window.location.search).get("turn");
    const thread = target && saved.find(t => t.turns.some(turn => turn.id === target));
    if (thread) {
      historyTurn.current = target;
      selectThread(thread);
    }
    setLoaded(true);
  }, [storageKey]);

  useEffect(() => {
    if (!loaded) return;
    try {
      const compact = sanitizeThreadsForStorage(threads);
      if (compact.length) localStorage.setItem(`${storageKey}:threads`, JSON.stringify(compact));
      else localStorage.removeItem(`${storageKey}:threads`);
    } catch {
      /* storage full or unavailable */
    }
  }, [loaded, storageKey, threads]);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) ?? null,
    [threads, activeThreadId],
  );
  const turns = activeThread?.turns ?? [];
  const desktopHome = product === "metabolic" && !compactComposer && turns.length === 0;
  const historyOverlaysChat = desktopHome || narrowStudio;
  const historyOpen = historyOverlaysChat ? mobileHistoryOpen : sidebarOpen;
  const setHistoryOpen = historyOverlaysChat ? setMobileHistoryOpen : setSidebarOpen;
  const historyId = useId();
  const historyPanel = useRef<HTMLElement>(null);
  const historyToggle = useRef<HTMLButtonElement>(null);
  const historySearch = useRef<HTMLInputElement>(null);
  const busy = turns.some((t) => t.status === "running");
  const isUltron = isUltronMode(mode);
  const activeModel = getModelOptionFor(mode, product);
  const theme = agentThemeFor(product, mode);
  useAgentTheme(theme);

  function closeHistory() {
    setHistoryOpen(false);
    setConfirmClearAll(false);
    historyToggle.current?.focus({ preventScroll: true });
  }

  useEffect(() => {
    if (!historyOverlaysChat || !historyOpen) return;
    const dismissOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (historyPanel.current?.contains(target) || historyToggle.current?.contains(target)) return;
      setMobileHistoryOpen(false);
      setConfirmClearAll(false);
    };
    document.addEventListener("pointerdown", dismissOutside);
    return () => document.removeEventListener("pointerdown", dismissOutside);
  }, [historyOverlaysChat, historyOpen]);

  useEffect(() => {
    if (!modelMenuOpen) return;
    const handleMouseDown = (event: MouseEvent) => {
      if (modelPickerRef.current && !modelPickerRef.current.contains(event.target as Node)) {
        setModelMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setModelMenuOpen(false);
    };
    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [modelMenuOpen]);

  useEffect(() => {
    if (!moreOpen) return;
    const handlePointer = (event: PointerEvent) => {
      if (moreRef.current && !moreRef.current.contains(event.target as Node)) setMoreOpen(false);
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMoreOpen(false);
    };
    document.addEventListener("pointerdown", handlePointer);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("pointerdown", handlePointer);
      document.removeEventListener("keydown", handleKey);
    };
  }, [moreOpen]);

  useEffect(() => {
    if (historyTurn.current && turns.length) {
      document.getElementById("question-" + historyTurn.current)?.scrollIntoView({ block: "start" });
      historyTurn.current = null;
      return;
    }
    endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [turns.length, turns[turns.length - 1]?.status]);

  function startNewChat() {
    abortRef.current?.abort();
    setActiveThreadId(null);
    setMobileHistoryOpen(false);
    if (desktopHome) {
      setInput("");
      composerInput.current?.focus();
    }
  }

  function deleteThread(threadId: string) {
    if (activeThreadId === threadId) {
      abortRef.current?.abort();
      setActiveThreadId(null);
    }
    setThreads((prev) => prev.filter((t) => t.id !== threadId));
  }

  function togglePin(threadId: string) {
    setThreads((prev) => prev.map((t) => (t.id === threadId ? { ...t, pinned: !t.pinned } : t)));
  }

  function commitRename(threadId: string) {
    const next = renameDraft.trim();
    if (next) {
      setThreads((prev) => prev.map((t) => (t.id === threadId ? { ...t, title: next.slice(0, 72) } : t)));
    }
    setRenamingId(null);
    setRenameDraft("");
  }

  async function shareActiveThread() {
    if (!activeThread) return;
    const md = activeThread.turns
      .filter((t) => t.answer)
      .map((t) => formatAnswerMarkdown(t.question, t.answer!))
      .join("\n\n---\n\n");
    if (!md) return;
    try {
      await navigator.clipboard.writeText(md);
      setSharedThread(true);
      setTimeout(() => setSharedThread(false), 1800);
    } catch {
      /* clipboard blocked */
    }
  }

  function clearAllHistory() {
    if (!confirmClearAll) {
      setConfirmClearAll(true);
      setTimeout(() => setConfirmClearAll(false), 3500);
      return;
    }
    abortRef.current?.abort();
    setThreads([]);
    setActiveThreadId(null);
    setConfirmClearAll(false);
  }

  function selectThread(thread: ChatThread) {
    abortRef.current?.abort();
    setActiveThreadId(thread.id);
    const threadMode = normalizeAgentMode(thread.mode);
    setMode(spec.modes.includes(threadMode) ? threadMode : "standard");
    setModelMenuOpen(false);
    setMobileHistoryOpen(false);
  }

  async function ask(raw?: string, modeOverride?: AgentMode, replaceTurnId?: string) {
    const question = (raw ?? input).trim();
    if (question.length < 2 || busy) return;
    const runMode = normalizeAgentMode(modeOverride ?? mode);
    const runUltron = isUltronMode(runMode);
    const runUltronEffort: UltronEffort | undefined =
      runMode === "ultron_pro" ? "pro" : runMode === "ultron_plus" ? "plus" : undefined;
    const runDeep = runMode === "deep" || runUltron;
    const approvedCredits = runMode === "basic" ? 0 : AGENT_PRICE_CENTS[agentPriceKey({ product, deep: runDeep, ultronEffort: runUltronEffort })];
    if (approvedCredits && !window.confirm(`Spend ${approvedCredits} wallet credits on ${getModelOptionFor(runMode, product).name}?`)) return;
    if (desktopHome) setMobileHistoryOpen(false);
    if (!replaceTurnId) setInput("");
    setModelMenuOpen(false);
    if (modeOverride) setMode(runMode);

    const priorTurns = replaceTurnId
      ? turns.slice(0, Math.max(0, turns.findIndex((t) => t.id === replaceTurnId)))
      : turns;
    const history = priorTurns
      .filter((t) => t.answer)
      .slice(-4)
      // Carries what Sunday knows about the business, and whether it asked, into the next turn.
      .map((t) => ({ question: t.question, answer: historyAnswerText(t.answer!) }));

    const turnId = replaceTurnId ?? `turn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    liveTurnIds.current.add(turnId);
    const newTurn: Turn = {
      id: turnId,
      question,
      mode: runMode,
      deep: runDeep,
      ultron: runUltron,
      ultronEffort: runUltronEffort,
      status: "running",
      startedAt: Date.now(),
      statusText:
        runMode === "ultron_pro"
          ? "Ultron Pro (High Reasoning) — deep parallel audit in progress"
          : runMode === "ultron_plus"
            ? "Ultron Plus — deep 3-agent cross-verification in progress"
            : "Thinking and planning parallel research",
      assumptions: [],
      agents: [],
    };

    const threadId = activeThreadId ?? makeThreadId();
    if (!activeThreadId) {
      setActiveThreadId(threadId);
      setThreads((prev) => [
        {
          id: threadId,
          title: summarizeTitle(question),
          updatedAt: Date.now(),
          mode: runMode,
          turns: [newTurn],
        },
        ...prev,
      ]);
    } else if (replaceTurnId) {
      setThreads((prev) =>
        prev.map((thread) =>
          thread.id === threadId
            ? {
                ...thread,
                updatedAt: Date.now(),
                mode: runMode,
                turns: thread.turns.map((t) => (t.id === replaceTurnId ? newTurn : t)),
              }
            : thread,
        ),
      );
    } else {
      setThreads((prev) =>
        prev.map((thread) =>
          thread.id === threadId
            ? { ...thread, updatedAt: Date.now(), mode: runMode, turns: [...thread.turns, newTurn] }
            : thread,
        ),
      );
    }

    const updateTurn = (fn: (t: Turn) => Turn) => {
      setThreads((prev) =>
        prev.map((thread) =>
          thread.id === threadId
            ? { ...thread, updatedAt: Date.now(), turns: thread.turns.map((t) => (t.id === turnId ? fn(t) : t)) }
            : thread,
        ),
      );
    };

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await fetch("/api/agent", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          question,
          approvedCredits,
          deep: runDeep,
          ultron: runUltron,
          ultronEffort: runUltronEffort,
          product,
          history,
        }),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        const body = (await response.json().catch(() => ({}))) as { error?: string };
        updateTurn((t) => ({
          ...t,
          status: "error",
          error: body.error ?? `${AGENT_NAME} could not start.`,
          topUp: response.status === 402,
        }));
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        for (;;) {
          const cut = buffer.indexOf("\n\n");
          if (cut < 0) break;
          const chunk = buffer.slice(0, cut);
          buffer = buffer.slice(cut + 2);
          for (const line of chunk.split("\n")) {
            if (!line.startsWith("data:")) continue;
            const rawEvent = line.slice(5).trim();
            if (!rawEvent) continue;
            try {
              const event = JSON.parse(rawEvent) as AgentEvent | { type: "ready"; requestId: string } | { type: "refunded"; amountCents: number };
              if (event.type === "ready") {
                // The price has just left the wallet: let the sidebar show it.
                window.dispatchEvent(new Event(WALLET_CHANGED));
                updateTurn((t) => ({ ...t, answerId: event.requestId }));
              } else if (event.type === "refunded") {
                window.dispatchEvent(new Event(WALLET_CHANGED));
                updateTurn((t) => (t.error ? { ...t, error: `${t.error} The $${(event.amountCents / 100).toFixed(2)} went back to your wallet.` } : t));
              } else updateTurn((t) => applyEvent(t, event));
            } catch {
              /* ignore malformed event */
            }
          }
        }
      }

      updateTurn((t) =>
        t.status === "running"
          ? { ...t, status: "error", error: "The connection closed before an answer arrived." }
          : t,
      );
    } catch (error) {
      if (controller.signal.aborted) {
        updateTurn((t) => (t.status === "running" ? { ...t, status: "error", error: "Stopped." } : t));
      } else {
        updateTurn((t) => ({
          ...t,
          status: "error",
          error: error instanceof Error ? error.message : "Could not reach the server.",
        }));
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  }

  const filteredThreads = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    return threads.filter(
      (t) =>
        !q ||
        t.title.toLowerCase().includes(q) ||
        t.turns.some((turn) => turn.question.toLowerCase().includes(q) || turn.answer?.headline.toLowerCase().includes(q)),
    );
  }, [threads, historyQuery]);

  const groupedThreads = useMemo(() => {
    const groups: Record<"PINNED" | "TODAY" | "YESTERDAY" | "EARLIER", ChatThread[]> = {
      PINNED: [],
      TODAY: [],
      YESTERDAY: [],
      EARLIER: [],
    };
    for (const thread of filteredThreads) {
      if (thread.pinned) groups.PINNED.push(thread);
      else groups[bucketForTimestamp(thread.updatedAt)].push(thread);
    }
    return groups;
  }, [filteredThreads]);

  /** Saves feedback on an answer into the thread it belongs to. */
  const patchTurn = (turnId: string, patch: Partial<Turn>) => {
    setThreads((prev) =>
      prev.map((thread) =>
        thread.turns.some((t) => t.id === turnId)
          ? { ...thread, turns: thread.turns.map((t) => (t.id === turnId ? { ...t, ...patch } : t)) }
          : thread,
      ),
    );
  };

  const composerEl = (
    <form
      className={styles.composer}
      onSubmit={(e) => {
        e.preventDefault();
        ask();
      }}
    >
      <textarea
        ref={composerInput}
        className={styles.textarea}
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            ask();
          }
        }}
        placeholder={
          turns.length
            ? spec.labels.followUpPlaceholder
            : mode === "ultron_pro"
              ? `Ask ${AGENT_NAME} with Ultron Pro (High Reasoning)...`
              : isUltron
                ? `Ask ${AGENT_NAME} with Ultron Plus...`
                : desktopHome ? "Ask about a transfer, provider or currency pair…" : spec.labels.placeholder
        }
        rows={compactComposer ? (turns.length ? 1 : 2) : turns.length ? 2 : 3}
        aria-label={`Ask ${AGENT_NAME}`}
      />
      {isUltron && (
        <div className={styles.composerEmailNotice} role="status">
          <Clock size={13} aria-hidden style={{ flexShrink: 0, marginTop: 2 }} />
          <span>
            {mode === "ultron_pro" ? (
              <>
                <strong>Ultron Pro</strong> uses High Reasoning and takes <strong>~2–4 min</strong> to generate. Your completed response will also be emailed to{" "}
                <strong>{userEmail || "your account email"}</strong>.
              </>
            ) : (
              <>
                <strong>Ultron Plus</strong> runs deep 3-agent verification and may take <strong>~1–2 min</strong> to generate. Your completed response will also be emailed to{" "}
                <strong>{userEmail || "your account email"}</strong>.
              </>
            )}
          </span>
          <Mail size={13} aria-hidden style={{ flexShrink: 0, marginTop: 2 }} />
        </div>
      )}
      <div className={styles.composerFooter}>
        <ModelSelector
          product={product}
          mode={mode}
          open={modelMenuOpen}
          placement={turns.length > 0 ? "up" : "down"}
          userEmail={userEmail}
          onToggle={() => setModelMenuOpen((v) => !v)}
          onSelect={(selectedMode) => {
            setMode(selectedMode);
            setModelMenuOpen(false);
          }}
          containerRef={modelPickerRef}
        />

        <div className={styles.composerMeta}>
          <span className={styles.powerHint}>{activeModel.powerHint}</span>
          {busy ? (
            <button
              type="button"
              className={styles.sendBtn}
              onClick={() => abortRef.current?.abort()}
              aria-label="Stop research"
              title="Stop"
            >
              <Square size={14} fill="currentColor" />
            </button>
          ) : (
            <button
              type="submit"
              className={styles.sendBtn}
              disabled={input.trim().length < 2}
              aria-label={`Send to ${AGENT_NAME}`}
              title={`Ask ${AGENT_NAME}`}
            >
              <ArrowUp size={17} />
            </button>
          )}
        </div>
      </div>
    </form>
  );

  return (
    <ProductContext.Provider value={spec}>
    {theme && <AgentRiver theme={theme} />}
    <div
      className={styles.studio}
      data-product={product}
      data-desktop-home={desktopHome || undefined}
      data-mobile-research={(compactComposer && product === "metabolic" && busy) || undefined}
      data-mode={isUltron ? "ultron" : mode}
      data-sidebar={historyOpen ? "open" : "closed"}
      data-mobile-history={historyOverlaysChat && historyOpen ? "open" : "closed"}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !historyOpen || renamingId || moreOpen || modelMenuOpen || event.defaultPrevented) return;
        event.preventDefault();
        closeHistory();
      }}
    >
      {/* Main Translucent Studio Stage */}
      <section className={styles.main} aria-label={`${AGENT_NAME} AI Research Studio`}>
        <header className={styles.topBar}>
          <div className={styles.topLeft}>
            <button
              type="button"
              className={`${styles.iconBtn} ${styles.historyBtn}`}
              ref={historyToggle}
              onClick={() => {
                if (historyOpen) return closeHistory();
                setHistoryOpen(true);
                requestAnimationFrame(() => historySearch.current?.focus({ preventScroll: true }));
              }}
              aria-label="Toggle chat history"
              aria-controls={historyId}
              aria-expanded={historyOpen}
              title="Toggle history"
            >
              {desktopHome ? <><History size={15} />All chats</> : <PanelRight size={15} />}
            </button>
            <button
              type="button"
              className={`${styles.iconBtn} ${styles.newChatBtn}`}
              onClick={startNewChat}
              aria-label="New chat"
              title="Start a new chat"
            >
              <Plus size={15} />
              <span>New chat</span>
            </button>
            <span className={styles.brandPill}>
              <AgentLogo product={product} size={20} ultron={isUltron} live={busy} />
              <span>{AGENT_NAME}</span>
            </span>
          </div>

          <div className={styles.topRight}>
            {isUltron && (
              <span className={styles.ultronBannerPill}>
                <span className={styles.ultronDot} aria-hidden />
                {mode === "ultron_pro" ? "Ultron Pro · High Reasoning" : "Ultron Plus"}
              </span>
            )}
            {activeThread && activeThread.turns.some((t) => t.answer) && (
              <button
                type="button"
                className={`${styles.iconBtn} ${styles.deskAction}`}
                onClick={shareActiveThread}
                title="Copy conversation as Markdown"
              >
                {sharedThread ? <Check size={14} /> : <Share2 size={14} />}
                <span>{sharedThread ? "Copied" : "Share"}</span>
              </button>
            )}
            {activeThread && (
              <button
                type="button"
                className={`${styles.iconBtn} ${styles.iconBtnDanger} ${styles.deskAction}`}
                onClick={() => deleteThread(activeThread.id)}
                title="Delete this chat"
              >
                <Trash2 size={14} />
                <span>Delete</span>
              </button>
            )}
            {activeThread && (
              <div className={styles.moreWrap} ref={moreRef}>
                <button
                  type="button"
                  className={styles.iconBtn}
                  onClick={() => setMoreOpen((v) => !v)}
                  aria-label="More chat actions"
                  aria-haspopup="menu"
                  aria-expanded={moreOpen}
                >
                  <MoreHorizontal size={16} />
                </button>
                {moreOpen && (
                  <div className={styles.moreMenu} role="menu">
                    {activeThread.turns.some((t) => t.answer) && (
                      <button
                        type="button"
                        role="menuitem"
                        className={styles.moreItem}
                        onClick={() => {
                          shareActiveThread();
                          setMoreOpen(false);
                        }}
                      >
                        {sharedThread ? <Check size={16} /> : <Share2 size={16} />}
                        <span>{sharedThread ? "Copied" : "Copy as Markdown"}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      role="menuitem"
                      className={`${styles.moreItem} ${styles.moreItemDanger}`}
                      onClick={() => {
                        setMoreOpen(false);
                        deleteThread(activeThread.id);
                      }}
                    >
                      <Trash2 size={16} />
                      <span>Delete chat</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </header>

        {turns.length === 0 ? (
          <div className={styles.startStage}>
            <div className={styles.hero}>
              {desktopHome ? (
                <>
                  <MetabolicRibbon />
                  <h1 className={styles.heroTitle}>Ask Metabolic</h1>
                </>
              ) : (
                <h1 className={styles.heroTitle}>
                  <span>Start talking to</span>
                  <AgentLogo product={product} size={42} ultron={isUltron} />
                  <span className={styles.heroBrandName}>{AGENT_NAME}</span>
                </h1>
              )}
              {company ? <p className={styles.heroCompany}>for <strong>{company}</strong></p> : null}
              <p className={styles.heroSub}>
                {mode === "ultron_pro"
                  ? `Ultron Pro (High Reasoning) engaged — takes ~2–4 min for an exhaustive multi-agent audit and emails the report to ${userEmail || "your inbox"}.`
                  : isUltron
                    ? `Ultron Plus engaged — takes ~1–2 min for deep 3-agent cross-verification and emails the report to ${userEmail || "your inbox"}.`
                    : desktopHome ? "Compare transfer costs, check providers and explore payment routes." : spec.tagline}
              </p>
            </div>

            <div className={styles.composerStack}>
              {composerEl}
              {desktopHome ? (
                <div className={styles.illustratedPrompts} role="group" aria-label="Try a question">
                  {desktopPrompts.map(({ title, hint, question }) => (
                    <button key={title} type="button" onClick={() => {
                      setInput(question);
                      composerInput.current?.focus();
                    }}>
                      <span className={styles.promptArt} aria-hidden />
                      <span><strong>{title}</strong>{hint}</span>
                      <ArrowUpRight size={16} aria-hidden />
                    </button>
                  ))}
                </div>
              ) : (
                <div className={styles.promptTray}>
                  <span className={styles.promptTrayLabel}>
                    <Zap size={12} aria-hidden />
                    {spec.labels.examplesTitle}
                  </span>
                  <div className={styles.promptGrid}>
                    {spec.examples.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        className={styles.promptCard}
                        onClick={() => ask(prompt)}
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {product === "sunday" && <SundayWatchPanel company={company} />}

            {threads.length > 0 && (
              <div className={styles.recentSection}>
                {desktopHome ? (
                  <div className={styles.recentToolbar}>
                    <h2>Recent chats</h2>
                    <button type="button" aria-label="Search recent chats" aria-controls={historyId} aria-expanded={historyOpen} onClick={() => {
                      setMobileHistoryOpen(true);
                      requestAnimationFrame(() => historySearch.current?.focus());
                    }}><Search size={16} /></button>
                  </div>
                ) : <h2 className={styles.recentHeading}>Recent Chat</h2>}
                <div className={styles.recentGrid}>
                  {threads.slice(0, 3).map((thread) => {
                    const topProvider = threadTopProvider(thread);
                    return (
                      <button
                        key={thread.id}
                        type="button"
                        className={styles.recentCard}
                        onClick={() => selectThread(thread)}
                      >
                        <span className={styles.recentCardIcon}>
                          {topProvider ? (
                            <ProviderLogo slug={topProvider.slug} name={topProvider.name} size={22} className="!rounded-full" />
                          ) : (
                            <MessageSquare size={15} aria-hidden />
                          )}
                          {isUltronMode(thread.mode) && <span className={styles.ultronDot} title="Ultron mode" />}
                        </span>
                        <span className={styles.recentCardTitle}>{thread.title}</span>
                        <span className={styles.recentCardTime}>
                          {formatRelativeTime(thread.updatedAt)} · {thread.turns.length} {thread.turns.length === 1 ? "reply" : "replies"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : (
          <>
            <div className={styles.feedWrap}>
              <div className={styles.feed} aria-live="polite">
                {turns.map((turn) => (
                  <TurnView
                    key={turn.id}
                    turn={turn}
                    busy={busy}
                    userEmail={userEmail}
                    reveal={liveTurnIds.current.has(turn.id) && !typedTurns.has(turn.id)}
                    onFollowUp={(q) => ask(q)}
                    onRetry={(target, nextMode) => ask(target.question, nextMode ?? target.mode, target.id)}
                    onRerunUltron={(q) => ask(q, "ultron_pro")}
                    onFeedback={patchTurn}
                  />
                ))}
                <div ref={endRef} />
              </div>
            </div>

            <div className={styles.pinnedComposer}>
              <div className={styles.pinnedInner}>{composerEl}</div>
            </div>
          </>
        )}
      </section>

      {/* Right Chat History Sidebar (Screenshot 3 style + Pin / Rename / Clear) */}
      <aside id={historyId} ref={historyPanel} className={styles.sidebar} aria-label="Chat history">
        <div className={styles.searchWrap}>
          <Search size={14} className={styles.searchIcon} aria-hidden />
          <input
            ref={historySearch}
            type="search"
            className={styles.searchInput}
            placeholder="Search history..."
            value={historyQuery}
            onChange={(e) => setHistoryQuery(e.target.value)}
            aria-label="Search chat history"
          />
          <button
            type="button"
            className={`${styles.iconBtn} ${styles.closeHistory}`}
            aria-label="Close chat history"
            title="Close chat history (Esc)"
            onClick={closeHistory}
          >
            <X size={18} aria-hidden />
          </button>
        </div>

        <div className={styles.historyScroll}>
          {filteredThreads.length === 0 ? (
            <p className={styles.historyEmpty}>
              {threads.length === 0
                ? spec.labels.historyEmpty
                : "No matching chats."}
            </p>
          ) : (
            (["PINNED", "TODAY", "YESTERDAY", "EARLIER"] as const).map((bucket) => {
              const items = groupedThreads[bucket];
              if (!items.length) return null;
              return (
                <div key={bucket} className={styles.historyGroup}>
                  <span className={styles.historyGroupLabel}>{bucket}</span>
                  {items.map((thread) => {
                    const topProvider = threadTopProvider(thread);
                    const isRenaming = renamingId === thread.id;
                    return (
                      <div
                        key={thread.id}
                        className={styles.historyRow}
                        data-active={thread.id === activeThreadId}
                      >
                        {isRenaming ? (
                          <input
                            type="text"
                            className={styles.historyRenameInput}
                            value={renameDraft}
                            autoFocus
                            onChange={(e) => setRenameDraft(e.target.value)}
                            onBlur={() => commitRename(thread.id)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") commitRename(thread.id);
                              if (e.key === "Escape") {
                                setRenamingId(null);
                                setRenameDraft("");
                              }
                            }}
                            aria-label="Rename chat"
                          />
                        ) : (
                          <>
                            <button
                              type="button"
                              className={styles.historySelect}
                              onClick={() => selectThread(thread)}
                            >
                              {topProvider ? (
                                <ProviderLogo
                                  slug={topProvider.slug}
                                  name={topProvider.name}
                                  size={20}
                                  className="!rounded-full"
                                />
                              ) : (
                                <MessageSquare size={14} aria-hidden style={{ color: "var(--m-ink-soft)", flexShrink: 0 }} />
                              )}
                              <span className={styles.historyText}>
                                <span className={styles.historyTitle}>{thread.title}</span>
                                <span className={styles.historyTime}>
                                  {formatRelativeTime(thread.updatedAt)}
                                  {thread.mode === "ultron_pro"
                                    ? " · Ultron Pro"
                                    : isUltronMode(thread.mode)
                                      ? " · Ultron Plus"
                                      : thread.mode === "deep"
                                        ? " · Deep"
                                        : ""}
                                </span>
                              </span>
                            </button>

                            <div className={styles.historyActions}>
                              <button
                                type="button"
                                className={styles.historyIconBtn}
                                data-pinned={thread.pinned ? "true" : "false"}
                                onClick={() => togglePin(thread.id)}
                                aria-label={thread.pinned ? "Unpin chat" : "Pin chat"}
                                title={thread.pinned ? "Unpin" : "Pin"}
                              >
                                <Pin size={12} />
                              </button>
                              <button
                                type="button"
                                className={styles.historyIconBtn}
                                onClick={() => {
                                  setRenamingId(thread.id);
                                  setRenameDraft(thread.title);
                                }}
                                aria-label={`Rename ${thread.title}`}
                                title="Rename"
                              >
                                <Pencil size={12} />
                              </button>
                              <button
                                type="button"
                                className={`${styles.historyIconBtn} ${styles.historyIconBtnDanger}`}
                                onClick={() => deleteThread(thread.id)}
                                aria-label={`Delete chat ${thread.title}`}
                                title="Delete"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })
          )}
        </div>

        {threads.length > 0 && (
          <div className={styles.sidebarFooter}>
            <span>
              {threads.length} saved chat{threads.length === 1 ? "" : "s"}
            </span>
            <button type="button" className={styles.clearAllBtn} onClick={clearAllHistory}>
              {confirmClearAll ? "Confirm clear all?" : "Clear all"}
            </button>
          </div>
        )}
      </aside>
    </div>
    </ProductContext.Provider>
  );
}

/* -------------------------------------------------------------------------- */
/* Individual Turn + Siri/Jarvis & 3-Agent Parallel Timeline                  */
/* -------------------------------------------------------------------------- */

export function TurnView({
  turn,
  busy = false,
  userEmail = null,
  reveal = false,
  onFollowUp,
  onRetry,
  onRerunUltron,
  onFeedback,
}: {
  turn: Turn;
  busy?: boolean;
  userEmail?: string | null;
  /** Type the answer in as it arrives (turns asked in this visit). */
  reveal?: boolean;
  onFollowUp: (q: string) => void;
  onRetry?: (turn: Turn, modeOverride?: AgentMode) => void;
  onRerunUltron: (q: string) => void;
  onFeedback?: (turnId: string, patch: Partial<Turn>) => void;
}) {
  const spec = useProduct();
  const normMode = normalizeAgentMode(turn.mode);
  const isPro = normMode === "ultron_pro";
  return (
    <article className={styles.turn} data-product={spec.id}>
      <div id={"question-" + turn.id} className={styles.questionRow}>
        <div className={styles.questionBubble} data-ultron={turn.ultron ? "true" : "false"}>
          {turn.ultron && (
            <div className={styles.questionModeTag}>
              <ModelTierMark mode={normMode} size={13} />
              <span>{isPro ? "Ultron Pro · High Reasoning" : "Ultron Plus"}</span>
            </div>
          )}
          <div>{turn.question}</div>
        </div>
      </div>

      <MetabolicWork turn={turn} />

      {turn.status === "running" && turn.ultron && (
        <div className={styles.turnEmailNotice} role="status">
          <Mail size={15} aria-hidden style={{ flexShrink: 0, marginTop: 2 }} />
          <span>
            {isPro ? (
              <>
                <strong>High Reasoning takes extra time (~2–4 min)</strong> to cross-verify every rate and rule. You can keep this tab open or step away — we&apos;ll email the complete report to{" "}
                <strong>{userEmail || "your account email"}</strong> as soon as it finishes.
              </>
            ) : (
              <>
                <strong>Ultron Plus</strong> runs deep 3-agent verification and may take <strong>~1–2 min</strong> to generate. We&apos;ll email the complete report to{" "}
                <strong>{userEmail || "your account email"}</strong> as soon as it&apos;s ready.
              </>
            )}
          </span>
        </div>
      )}

      {turn.answer && (
        <AnswerView
          turn={turn}
          answer={turn.answer}
          busy={busy}
          reveal={reveal}
          onFollowUp={onFollowUp}
          onRetry={onRetry}
          onRerunUltron={onRerunUltron}
          onFeedback={onFeedback}
        />
      )}

      {turn.error && (
        <div className={styles.errorBox} role="alert">
          <div className={styles.errorContent}>
            <AlertTriangle size={16} aria-hidden style={{ flexShrink: 0 }} />
            <span>{turn.error}</span>
          </div>
          {onRetry && (
            <div className={styles.errorActions}>
              {turn.topUp && (
                <a href="/app/wallet" className={styles.retryDeepBtn}>
                  <span>Add money</span>
                </a>
              )}
              <button
                type="button"
                className={styles.retryBtn}
                disabled={busy}
                onClick={() => onRetry(turn)}
              >
                <RotateCcw size={13} aria-hidden />
                <span>Try again</span>
              </button>
              {turn.mode === "standard" && !turn.topUp && (
                <button
                  type="button"
                  className={styles.retryDeepBtn}
                  disabled={busy}
                  onClick={() => onRetry(turn, "deep")}
                >
                  <Layers size={13} aria-hidden />
                  <span>Try in Deep</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  );
}

function AgentKindIcon({ kind }: { kind: WorkerKind }) {
  if (kind === "railor") {
    return (
      <span
        aria-hidden
        style={{
          width: 20,
          height: 20,
          borderRadius: 999,
          background: "#ffffff",
          border: "1px solid rgba(21,19,16,0.12)",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        }}
      >
        <RailorMark size={13} />
      </span>
    );
  }
  if (kind === "community") return <RedditMark size={20} />;
  return (
    <span
      aria-hidden
      style={{
        width: 20,
        height: 20,
        borderRadius: 999,
        background: "#eff6ff",
        border: "1px solid rgba(59,130,246,0.28)",
        color: "#2563eb",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      <Globe size={12} />
    </span>
  );
}

type StageKey = "plan" | "research" | "verify" | "write";
const STAGE_ORDER: readonly StageKey[] = ["plan", "research", "verify", "write"];
const STAGE_LABEL: Record<StageKey, string> = { plan: "Plan", research: "Research", verify: "Verify", write: "Write" };

/** One short line that changes with the stage, shown beside the thinking orb on phones. */
export function stageStatusCopy(stage: StageKey, agents: number, ultron: boolean): string {
  const lead = ultron ? "Ultron · " : "";
  switch (stage) {
    case "plan":
      return `${lead}Planning your corridor…`;
    case "research":
      return agents > 1 ? `${lead}Researching with ${agents} agents…` : `${lead}Researching live sources…`;
    case "verify":
      return `${lead}Verifying every figure…`;
    default:
      return `${lead}Writing your answer…`;
  }
}

/** Metabolic keeps the only moving artwork in the header. */
function LiveMarker({ compact, size, ultron, phase }: { compact: boolean; size: number; ultron: boolean; phase: OrbPhase }) {
  const product = useProduct();
  if (compact || product.id === "metabolic") return <span className={styles.liveDot} data-ultron={ultron ? "true" : "false"} />;
  return <MetabolicOrbPlayer size={size} ultron={ultron} phase={phase} />;
}

function MetabolicWork({ turn }: { turn: Turn }) {
  const spec = useProduct();
  const AGENT_NAME = spec.name;
  const [expanded, setExpanded] = useState(false);
  const [stepsOpen, setStepsOpen] = useState(false);
  const compact = useViewportQuery(COMPACT_QUERY);
  const [nowMs, setNowMs] = useState<number>(() => turn.startedAt ?? Date.now());
  const mountStartRef = useRef<number>(turn.startedAt ?? Date.now());
  const finalizingStartRef = useRef<number | null>(null);

  const runningAgents = turn.agents.filter((a) => a.state === "running").length;
  const doneAgents = turn.agents.filter((a) => a.state === "done" || a.state === "failed").length;
  const allAgentsDone = turn.agents.length > 0 && doneAgents === turn.agents.length;

  useEffect(() => {
    if (turn.status !== "running") return;
    if (allAgentsDone && finalizingStartRef.current === null) {
      finalizingStartRef.current = Date.now();
    } else if (!allAgentsDone) {
      finalizingStartRef.current = null;
    }
  }, [turn.status, allAgentsDone]);

  useEffect(() => {
    if (turn.status !== "running") return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1_000);
    return () => window.clearInterval(id);
  }, [turn.status]);

  const allEvidence = useMemo(() => {
    const seen = new Set<string>();
    const deduped: PublicEvidence[] = [];
    for (const agent of turn.agents) {
      for (const item of agent.evidenceItems) {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          deduped.push(item);
        }
      }
    }
    return deduped.length ? deduped : (turn.answer?.evidence ?? []);
  }, [turn.agents, turn.answer]);

  const totalSources = allEvidence.length;

  const allToolLabels = useMemo(() => turn.agents.flatMap((a) => a.tools), [turn.agents]);
  const aggregateVisuals = useMemo(
    () => collectSourceVisuals(allEvidence, allToolLabels),
    [allEvidence, allToolLabels],
  );

  const orbPhase: OrbPhase = !turn.agents.length
    ? "thinking"
    : allAgentsDone
      ? "writing"
      : "parallel";

  const showLivePanel = turn.status === "running" || expanded;

  const timelineContent = spec.id === "metabolic" && turn.status === "running" ? null : (
    <div className={styles.timeline}>
      <div className={styles.timelineStep} data-state={turn.agents.length > 0 ? "done" : "active"}>
        <span className={styles.timelineMarker} aria-hidden>
          {turn.agents.length > 0 ? (
            <span className={styles.timelineDot} />
          ) : (
            <LiveMarker compact={compact} size={22} ultron={turn.ultron} phase="thinking" />
          )}
        </span>
        <div className={styles.timelineHeading}>
          <span className={styles.timelineTitle}>
            {turn.understanding ? "Analyzed corridor & research plan" : "Retrieving corridor context & plan..."}
          </span>
        </div>
        {turn.understanding && <p className={styles.timelineBody}>{turn.understanding}</p>}
        {turn.assumptions.length > 0 && (
          <div className={styles.pillRow}>
            {turn.assumptions.map((assumption, idx) => (
              <span key={idx} className={styles.contextPill}>
                {assumption}
              </span>
            ))}
          </div>
        )}
      </div>

      {turn.agents.length > 0 && (
        <div className={styles.timelineStep} data-state={allAgentsDone ? "done" : "active"}>
          <span className={styles.timelineMarker} aria-hidden>
            {allAgentsDone ? (
              <span className={styles.timelineDot} />
            ) : (
              <LiveMarker compact={compact} size={24} ultron={turn.ultron} phase="parallel" />
            )}
          </span>
          <div className={styles.timelineHeading}>
            <span className={styles.timelineTitle}>
              {allAgentsDone
                ? `Completed ${turn.agents.length} ${turn.agents.length === 1 ? "research agent" : "parallel research agents"}`
                : (() => {
                    const count = Math.max(runningAgents, turn.agents.length);
                    return count === 1 ? "Running 1 research agent..." : `Running ${count} agents in parallel...`;
                  })()}
            </span>
            <span className={styles.sourceSummaryPill}>
              <SourceLogoStack visuals={aggregateVisuals} max={5} size={18} />
              <span>
                {totalSources > 0
                  ? `${totalSources} source${totalSources === 1 ? "" : "s"} read`
                  : "Scanning sources"}
              </span>
            </span>
          </div>

          <div className={styles.parallelGrid}>
            {turn.agents.map((agent) => {
              const meta = AGENT_META[agent.task.agent];
              const visuals = collectSourceVisuals(agent.evidenceItems, agent.tools);
              const latestTool = agent.tools[agent.tools.length - 1];
              const previousTools = agent.tools.slice(Math.max(0, agent.tools.length - 4), -1);

              return (
                <div key={agent.task.id} className={styles.agentCard} data-state={agent.state}>
                  <div className={styles.agentHeader}>
                    <span className={styles.agentIdentity}>
                      <AgentKindIcon kind={agent.task.agent} />
                      <span>{meta.label}</span>
                    </span>
                    <span className={styles.agentStatusBadge} data-state={agent.state}>
                      {agent.state === "running" && <Loader2 size={12} className={styles.spin} />}
                      {agent.state === "done" && <Check size={12} />}
                      {agent.state === "failed" && <AlertTriangle size={12} />}
                      <span>
                        {agent.state === "running"
                          ? "Checking"
                          : agent.state === "done"
                            ? "Done"
                            : agent.state === "failed"
                              ? "Failed"
                              : "Queued"}
                      </span>
                    </span>
                  </div>

                  <p className={styles.agentGoal}>{agent.task.goal}</p>

                  <div className={styles.liveQueryBox} title={latestTool ?? meta.activeTitle}>
                    <Search size={12} aria-hidden style={{ color: "var(--m-ink-soft)", flexShrink: 0 }} />
                    <span className={styles.liveQueryText}>
                      {latestTool ?? (agent.state === "done" ? "Findings submitted" : meta.activeTitle)}
                    </span>
                  </div>

                  {previousTools.length > 0 && (
                    <ul className={styles.toolHistory}>
                      {previousTools.map((label, index) => (
                        <li key={index} title={label}>
                          → {label}
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className={styles.agentFooter}>
                    <SourceLogoStack visuals={visuals} max={4} size={18} />
                    <span className={styles.agentSourceCount}>
                      {agent.sources > 0
                        ? `${agent.sources} source${agent.sources === 1 ? "" : "s"}`
                        : agent.state === "running"
                          ? "Querying…"
                          : "Checked"}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div
        className={styles.timelineStep}
        data-state={turn.status === "done" ? "done" : allAgentsDone ? "active" : "waiting"}
      >
        <span className={styles.timelineMarker} aria-hidden>
          {turn.status === "done" ? (
            <span className={styles.timelineDot} />
          ) : allAgentsDone ? (
            <LiveMarker compact={compact} size={22} ultron={turn.ultron} phase="writing" />
          ) : (
            <span className={styles.timelineWaitDots}>•••</span>
          )}
        </span>
        <div className={styles.timelineHeading}>
          <span className={styles.timelineTitle}>
            {turn.status === "done"
              ? `${AGENT_NAME} checked every figure and wrote the response`
              : allAgentsDone
                ? `Checking every figure across ${totalSources} sources...`
                : `Waiting for ${AGENT_NAME} to write response`}
          </span>
        </div>
      </div>
    </div>
  );

  if (turn.status === "running") {
    const startMs = turn.startedAt ?? mountStartRef.current;
    const elapsedSec = Math.max(0, Math.floor((nowMs - startMs) / 1_000));
    const finalizingElapsedSec =
      allAgentsDone && finalizingStartRef.current !== null
        ? Math.max(0, Math.floor((nowMs - finalizingStartRef.current) / 1_000))
        : 0;
    const eta = estimateDeliveryWait({
      mode: turn.mode,
      phase: orbPhase,
      elapsedSec,
      finalizingElapsedSec,
      isFastRouter: turn.model === "fast-router",
      product: spec.id,
    });

    const activeModel = getModelOptionFor(turn.mode, spec.id);
    const metabolic = spec.id === "metabolic";
    const writing = allAgentsDone && /writing|compiling/i.test(turn.statusText);
    const stageStates = {
      plan: turn.agents.length > 0 ? "done" : "active",
      research: allAgentsDone ? "done" : turn.agents.length > 0 ? "active" : "waiting",
      verify: writing ? "done" : allAgentsDone ? "active" : "waiting",
      write: writing ? "active" : "waiting",
    } as const;

    const stage: StageKey = writing ? "write" : allAgentsDone ? "verify" : turn.agents.length ? "research" : "plan";
    if (metabolic) {
      return (
        <ResearchProgress
          agents={turn.agents}
          preview={turn.preview}
          model={activeModel.name}
          eta={eta.label}
          stage={stage}
          sources={totalSources}
          ultron={turn.ultron}
        />
      );
    }

    if (compact) {
      const stageIndex = STAGE_ORDER.indexOf(stage);
      return (
        <section
          className={styles.thinkCompact}
          data-ultron={turn.ultron ? "true" : "false"}
          aria-label={`${AGENT_NAME} thinking`}
        >
          <div className={styles.thinkRow}>
            <SiriOrb size={56} ultron={turn.ultron} phase={orbPhase} />
            <div className={styles.thinkText}>
              <span key={stage} className={styles.thinkStatus} aria-live="polite">
                {stageStatusCopy(stage, turn.agents.length, turn.ultron)}
              </span>
              <span className={styles.thinkMeta} title={eta.title}>
                {activeModel.name} · {eta.label}
              </span>
            </div>
          </div>
          <button
            type="button"
            className={styles.stepsToggle}
            onClick={() => setStepsOpen((v) => !v)}
            aria-expanded={stepsOpen}
          >
            <span className={styles.stepDots} aria-hidden>
              {STAGE_ORDER.map((key, index) => (
                <span key={key} data-state={index < stageIndex ? "done" : index === stageIndex ? "active" : "waiting"} />
              ))}
            </span>
            <span className={styles.stepsLabel}>
              Step {stageIndex + 1} of {STAGE_ORDER.length} · {STAGE_LABEL[stage]}
            </span>
            <ChevronDown size={15} aria-hidden className={styles.stepsChevron} data-open={stepsOpen ? "true" : "false"} />
          </button>
          {stepsOpen && <div className={styles.stepsBody}>{timelineContent}</div>}
        </section>
      );
    }

    return (
      <section className={styles.workCard} data-ultron={turn.ultron ? "true" : "false"} aria-label={`${AGENT_NAME} thinking`}>
        <MetabolicLiveBackdrop ultron={turn.ultron} phase={orbPhase} className={styles.workBackdrop} />
        <div className={styles.thinkingHeader}>
          <div className={styles.thinkingLeft}>
            <span className={styles.thinkingAvatar}>
              <MetabolicOrbPlayer size={44} ultron={turn.ultron} phase={orbPhase} />
              <AgentLogo product={spec.id} size={20} ultron={turn.ultron} live className={styles.thinkingAvatarMark} />
            </span>
            <div className={styles.thinkingTitleWrap}>
              <div className={styles.thinkingTitleRow}>
                <span className={styles.thinkingShimmer}>
                  {allAgentsDone
                    ? turn.ultron
                      ? "Ultron Finalizing..."
                      : "Finalizing answer..."
                    : turn.ultron
                      ? "Ultron Thinking..."
                      : "Thinking..."}
                </span>
                <span className={styles.modeLiveBadge}>
                  <ModelTierMark mode={normalizeAgentMode(turn.mode)} size={12} />
                  <span>{activeModel.name}</span>
                </span>
              </div>
              <span className={styles.thinkingSub}>{turn.statusText}</span>
            </div>
          </div>

          <div className={styles.thinkingRight}>
            {turn.agents.length > 0 && !allAgentsDone && (
              <MetabolicParallelWavePlayer ultron={turn.ultron} activeCount={Math.max(1, runningAgents)} />
            )}
            <span
              className={styles.etaPill}
              data-phase={orbPhase}
              title={eta.title}
              aria-live="polite"
            >
              <Clock size={12} aria-hidden />
              <span>{eta.label}</span>
            </span>
          </div>
        </div>

        <div className={styles.stageStrip} aria-label="Research stages">
          <div className={styles.stageItem} data-state={stageStates.plan}>
            <span className={styles.stageBar} />
            <span className={styles.stageLabel}>1. Plan</span>
          </div>
          <div className={styles.stageItem} data-state={stageStates.research}>
            <span className={styles.stageBar} />
            <span className={styles.stageLabel}>2. Parallel research</span>
          </div>
          <div className={styles.stageItem} data-state={stageStates.verify}>
            <span className={styles.stageBar} />
            <span className={styles.stageLabel}>3. Verify figures</span>
          </div>
          <div className={styles.stageItem} data-state={stageStates.write}>
            <span className={styles.stageBar} />
            <span className={styles.stageLabel}>4. Write response</span>
          </div>
        </div>

        {timelineContent}
      </section>
    );
  }

  if (!turn.agents.length && !turn.understanding) return null;

  return (
    <section className={styles.workCollapsed} data-ultron={turn.ultron ? "true" : "false"}>
      <button
        type="button"
        className={styles.workToggle}
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={showLivePanel}
      >
        <span className={styles.workToggleLeft}>
          <AgentLogo product={spec.id} size={18} ultron={turn.ultron} />
          <span>
            {AGENT_NAME} researched with {turn.agents.length} parallel agent{turn.agents.length === 1 ? "" : "s"}
          </span>
          <SourceLogoStack visuals={aggregateVisuals} max={5} size={18} />
          <span>
            {totalSources} source{totalSources === 1 ? "" : "s"} read
            {turn.usage ? ` · ${turn.usage.seconds}s` : ""}
          </span>
        </span>
        {expanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
      </button>

      {expanded && <div className={styles.workExpandedBody}>{timelineContent}</div>}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* ChatGPT-Style Editorial Response View (Open, Scannable, Real Logos)        */
/* -------------------------------------------------------------------------- */

function StatusBadge({ status }: { status: "verified" | "unverified" | "uncited" }) {
  if (status === "verified") {
    return (
      <span className={styles.statusBadge} data-status="verified">
        <Check size={11} aria-hidden /> Checked
      </span>
    );
  }
  if (status === "unverified") {
    return (
      <span className={styles.statusBadge} data-status="unverified">
        <AlertTriangle size={11} aria-hidden /> Confirm figure
      </span>
    );
  }
  return null;
}

function Cites({ ids, evidence }: { ids: string[]; evidence: PublicEvidence[] }) {
  const byId = new Map(evidence.map((e) => [e.id, e]));
  if (!ids.length) return null;
  return (
    <span className={styles.citeWrap}>
      {"\u00A0"}
      {ids.map((id) => {
        const item = byId.get(id);
        const label = id.replace(/^E/i, "");
        return item?.url ? (
          <a
            key={id}
            href={item.url}
            target={item.url.startsWith("/") ? undefined : "_blank"}
            rel={item.url.startsWith("/") ? undefined : "noopener noreferrer"}
            className={styles.citeLink}
            title={item.title}
          >
            {label}
          </a>
        ) : (
          <span key={id} className={styles.citeLink} title={item?.title}>
            {label}
          </span>
        );
      })}
    </span>
  );
}

function classifyClaimTag(text: string): { kind: "fx" | "fees" | "kyc" | "compliance"; label: string } {
  if (/\b(fema|rbi|lrs|tcs|tds|ed\b|enforcement|sanction|legal|illegal|e-?fira|firc|fiu|compliance|gst|tax)\b/i.test(text)) {
    return { kind: "compliance", label: "Compliance & Tax" };
  }
  if (/\b(kyc|kyb|passport|pan|aadhaar|id\b|verif|limit|cap|maximum|minimum|approval)\b/i.test(text)) {
    return { kind: "kyc", label: "KYC & Limits" };
  }
  if (/\b(fee|bps|spread|margin|promo|returning|cost|cheaper|flat|wire|ach)\b/i.test(text)) {
    return { kind: "fees", label: "Fees & Spread" };
  }
  return { kind: "fx", label: "FX & Market" };
}

function ProviderMark({ name, slug, size = 34 }: { name: string; slug?: string | null; size?: number }) {
  const resolved = resolveProviderSlug(name, slug);
  const effectiveSlug = resolved?.slug ?? (name.toLowerCase().replace(/[^a-z0-9-]+/g, "-") || "provider");
  return <ProviderLogo slug={effectiveSlug} name={name} size={size} className="!rounded-xl" />;
}

/** Words per tick and tick length for the typed-in lead: about 1.2–2.5 s for a typical summary. */
const REVEAL_WORDS_PER_TICK = 2;
const REVEAL_TICK_MS = 28;

/**
 * Types the headline and summary in, word by word, the way a chat reply
 * streams. The answer is already checked when it arrives (figures are verified
 * before it is sent), so nothing unverified is ever shown mid-stream.
 */
function useWordReveal(texts: string[], enabled: boolean) {
  const words = useMemo(() => texts.map((text) => text.split(/(\s+)/)), [texts]);
  const total = useMemo(() => words.reduce((sum, parts) => sum + parts.length, 0), [words]);
  const [shown, setShown] = useState(enabled ? 0 : total);
  useEffect(() => {
    if (!enabled) {
      setShown(total);
      return;
    }
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setShown(total);
      return;
    }
    setShown(0);
    const id = window.setInterval(() => {
      setShown((current) => {
        const next = current + REVEAL_WORDS_PER_TICK * 2;
        if (next >= total) window.clearInterval(id);
        return Math.min(total, next);
      });
    }, REVEAL_TICK_MS);
    return () => window.clearInterval(id);
  }, [enabled, total]);
  let budget = shown;
  const visible = words.map((parts) => {
    const take = Math.max(0, Math.min(parts.length, budget));
    budget -= take;
    return parts.slice(0, take).join("");
  });
  return { visible, done: shown >= total, typingIndex: visible.findIndex((text, i) => text.length < texts[i]!.length) };
}

const POSITION_COPY: Record<MarketPosition, { you: string; field: string }> = {
  leading: { you: "You lead", field: "Clear leader" },
  contested: { you: "Contested", field: "Contested" },
  behind: { you: "You trail", field: "Fragmented" },
};

const THREAT_COPY: Record<ThreatLevel, string> = {
  high: "High threat",
  medium: "Medium threat",
  low: "Low threat",
};

/** "Wise", "wise", "Wise (Business)" all name the same provider. */
export function sameProvider(a: string | null | undefined, b: string | null | undefined): boolean {
  const key = (value: string) => value.toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z0-9]+/g, "");
  return Boolean(a && b && key(a) && key(a) === key(b));
}

/**
 * Sunday's brief, read from the asking company's seat: where you stand, who
 * wins each corridor, how each rival compares to you, and what to do next.
 */
export function CompetitiveBriefView({
  brief,
  evidence,
  rise,
}: {
  brief: CompetitiveBrief;
  evidence: PublicEvidence[];
  rise: () => CSSProperties;
}) {
  const you = brief.company;
  const corridorsLed = you ? brief.corridors.filter((row) => sameProvider(row.leader, you)).length : 0;
  const highThreats = brief.competitors.filter((rival) => rival.threat === "high").length;

  return (
    <>
      {(you || brief.position) && (
        <section
          className={`${briefStyles.briefPosition} ${styles.rise}`}
          style={rise()}
          data-position={brief.position ?? "none"}
          aria-label={you ? "Your position" : "Market position"}
        >
          <div className={briefStyles.briefPositionMain}>
            {you && <ProviderMark name={you} slug={brief.companySlug} size={44} />}
            <div className={briefStyles.briefPositionText}>
              <span className={briefStyles.briefEyebrow}>{you ? "Your position" : "Market position"}</span>
              <span className={briefStyles.briefPositionRow}>
                <strong>{you ?? "The field"}</strong>
                {brief.position && (
                  <span className={briefStyles.briefPositionPill} data-position={brief.position}>
                    {you ? POSITION_COPY[brief.position].you : POSITION_COPY[brief.position].field}
                  </span>
                )}
              </span>
              {brief.positionNote && <span className={briefStyles.briefPositionNote}>{brief.positionNote}</span>}
            </div>
          </div>
          <dl className={briefStyles.briefStats}>
            {brief.corridors.length > 0 && you && (
              <div>
                <dt>Corridors you lead</dt>
                <dd>
                  {corridorsLed}
                  <small> of {brief.corridors.length}</small>
                </dd>
              </div>
            )}
            {brief.competitors.length > 0 && (
              <div>
                <dt>Rivals tracked</dt>
                <dd>{brief.competitors.length}</dd>
              </div>
            )}
            {brief.competitors.length > 0 && (
              <div data-alert={highThreats > 0 ? "true" : "false"}>
                <dt>High threats</dt>
                <dd>{highThreats}</dd>
              </div>
            )}
          </dl>
        </section>
      )}

      {brief.corridors.length > 0 && (
        <section className={`${styles.sectionBlock} ${styles.rise}`} style={rise()} aria-label="Who wins each corridor">
          <div className={styles.sectionHeaderRow}>
            <h3 className={styles.sectionLabel}>Who wins each corridor</h3>
            <span className={styles.replyBrandMeta}>
              {brief.corridors.length} checked
            </span>
          </div>
          <div className={briefStyles.corridorTable} role="table">
            <div className={briefStyles.corridorHead} role="row">
              <span role="columnheader">Corridor</span>
              <span role="columnheader">Leader</span>
              {you && <span role="columnheader">{you}</span>}
              {you && <span role="columnheader">Gap to leader</span>}
            </div>
            {brief.corridors.map((row, idx) => {
              const youLead = sameProvider(row.leader, you);
              return (
                <div key={`${row.corridor}-${idx}`} className={briefStyles.corridorRow} role="row" data-you-lead={youLead ? "true" : "false"} data-has-you={you ? "true" : "false"}>
                  <span role="cell" className={briefStyles.corridorName}>
                    <span className={briefStyles.corridorLabel}>{row.corridor}</span>
                    <Cites ids={row.evidence} evidence={evidence} />
                  </span>
                  <span role="cell" className={briefStyles.corridorLeader}>
                    <ProviderMark name={row.leader} slug={row.leaderSlug} size={22} />
                    <span>{row.leader}</span>
                    {youLead && <span className={briefStyles.corridorYouTag}>You</span>}
                  </span>
                  {you && (
                    <span role="cell" className={briefStyles.corridorYou} data-label={you}>
                      {row.you ?? "Not priced"}
                    </span>
                  )}
                  {you && (
                    <span role="cell" className={briefStyles.corridorGap} data-label="Gap to leader" data-lead={youLead ? "true" : "false"}>
                      {youLead ? "Leading" : row.gap ?? "—"}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {brief.competitors.length > 0 && (
        <section className={`${styles.sectionBlock} ${styles.rise}`} style={rise()} aria-label={you ? "Rivals vs you" : "Rivals"}>
          <div className={styles.sectionHeaderRow}>
            <h3 className={styles.sectionLabel}>{you ? `Rivals vs ${you}` : "Rivals"}</h3>
            <span className={styles.replyBrandMeta}>Ranked by threat</span>
          </div>
          <div className={briefStyles.rivalGrid}>
            {brief.competitors.map((rival, idx) => (
              <article key={`${rival.name}-${idx}`} className={briefStyles.rivalCard} data-threat={rival.threat}>
                <div className={briefStyles.rivalTop}>
                  <ProviderMark name={rival.name} slug={rival.slug} size={32} />
                  <span className={briefStyles.rivalName}>{rival.name}</span>
                  <span className={briefStyles.threatPill} data-threat={rival.threat}>
                    {THREAT_COPY[rival.threat]}
                  </span>
                </div>
                {rival.winsOn && (
                  <div className={briefStyles.rivalLine} data-side="them">
                    <span className={briefStyles.rivalLineLabel}>{you ? "Beats you on" : "Strength"}</span>
                    <p>{rival.winsOn}</p>
                  </div>
                )}
                {rival.losesOn && (
                  <div className={briefStyles.rivalLine} data-side="you">
                    <span className={briefStyles.rivalLineLabel}>{you ? "You win on" : "Weakness"}</span>
                    <p>{rival.losesOn}</p>
                  </div>
                )}
                <div className={briefStyles.rivalFoot}>
                  <Cites ids={rival.evidence} evidence={evidence} />
                  {rival.status === "unverified" && <StatusBadge status={rival.status} />}
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {brief.actions.length > 0 && (
        <section className={`${styles.sectionBlock} ${styles.rise}`} style={rise()} aria-label="Your next moves">
          <h3 className={styles.sectionLabel}>{you ? "Your next moves" : "Moves to consider"}</h3>
          <ol className={briefStyles.actionList}>
            {brief.actions.map((action, idx) => (
              <li key={idx} className={briefStyles.actionItem}>
                <span className={briefStyles.actionNumber} aria-hidden>{idx + 1}</span>
                <p>
                  {action.text}
                  <Cites ids={action.evidence} evidence={evidence} />
                </p>
              </li>
            ))}
          </ol>
        </section>
      )}
    </>
  );
}

/**
 * Thumbs up, thumbs down, and "a figure is wrong". Every vote moves the facts the
 * answer used or taught, so the next answer on the topic is better.
 */
function AnswerFeedback({ turn, onFeedback }: { turn: Turn; onFeedback?: (turnId: string, patch: Partial<Turn>) => void }) {
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);
  const send = async (vote: "up" | "down" | null, wrong: boolean) => {
    if (!turn.answerId || sending) return;
    setSending(true);
    setFailed(false);
    try {
      const response = await fetch("/api/agent/feedback", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ answerId: turn.answerId, vote, wrong }),
      });
      if (!response.ok) throw new Error("feedback failed");
      onFeedback?.(turn.id, { vote, flagged: Boolean(turn.flagged || wrong) });
    } catch {
      setFailed(true);
    } finally {
      setSending(false);
    }
  };
  const vote = turn.vote ?? null;
  return (
    <span className={styles.feedbackGroup} role="group" aria-label="Rate this answer">
      <button
        type="button"
        className={styles.feedbackBtn}
        data-on={vote === "up" ? "true" : "false"}
        aria-pressed={vote === "up"}
        aria-label="Good answer"
        title="Good answer: the agents trust these facts more"
        disabled={sending}
        onClick={() => send(vote === "up" ? null : "up", false)}
      >
        <ThumbsUp size={14} />
      </button>
      <button
        type="button"
        className={styles.feedbackBtn}
        data-on={vote === "down" ? "true" : "false"}
        aria-pressed={vote === "down"}
        aria-label="Bad answer"
        title="Bad answer: the agents trust these facts less"
        disabled={sending}
        onClick={() => send(vote === "down" ? null : "down", false)}
      >
        <ThumbsDown size={14} />
      </button>
      <button
        type="button"
        className={`${styles.feedbackBtn} ${styles.feedbackFlag}`}
        data-on={turn.flagged ? "true" : "false"}
        aria-pressed={Boolean(turn.flagged)}
        disabled={sending || turn.flagged}
        onClick={() => send("down", true)}
        title="A figure or fact is wrong: it is taken out of the agents' memory"
      >
        <Flag size={13} />
        <span>{turn.flagged ? "Reported" : "Wrong number?"}</span>
      </button>
      {failed && <span className={styles.feedbackError}>Not sent, try again</span>}
    </span>
  );
}

export function AnswerView({
  turn,
  answer: originalAnswer,
  busy = false,
  reveal = false,
  onFollowUp,
  onRetry,
  onRerunUltron,
  onFeedback,
}: {
  turn: Turn;
  answer: AgentAnswer;
  busy?: boolean;
  /** Type the lead in and let the sections rise in after it. */
  reveal?: boolean;
  onFollowUp: (q: string) => void;
  onRetry?: (turn: Turn, modeOverride?: AgentMode) => void;
  onRerunUltron?: (q: string) => void;
  onFeedback?: (turnId: string, patch: Partial<Turn>) => void;
}) {
  const spec = useProduct();
  const legacy = spec.id === "metabolic" ? savedHeadlinePayout(originalAnswer) : null;
  const useLegacy = Boolean(legacy && formatReceivesDisplay(originalAnswer.options[0]?.receives) === "—");
  const answer = useMemo(() => useLegacy
    ? { ...originalAnswer, options: [{ ...originalAnswer.options[0]!, receives: legacy!.receives }] }
    : originalAnswer, [originalAnswer, useLegacy, legacy?.receives]);
  const sent = answer.comparison
    ? `${answer.comparison.amount.toLocaleString("en-US", { maximumFractionDigits: 6 })} ${answer.comparison.from}`
    : useLegacy ? legacy?.sent : null;
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const sourceVisuals = useMemo(() => collectSourceVisuals(answer.evidence), [answer.evidence]);
  const summaryParagraphs = useMemo(() => splitReadableParagraphs(answer.summary), [answer.summary]);
  const leadTexts = useMemo(() => [answer.headline, ...summaryParagraphs], [answer.headline, summaryParagraphs]);
  const lead = useWordReveal(leadTexts, reveal);
  useEffect(() => {
    if (lead.done) typedTurns.add(turn.id);
  }, [lead.done, turn.id]);
  // Sections after the lead rise in one after another once it has finished typing.
  let block = 0;
  const rise = (): CSSProperties => ({ ["--rise-i" as string]: block++ });
  const inferredCorridor = useMemo(
    () => inferCorridorFromText(`${turn.question} ${answer.headline}`),
    [turn.question, answer.headline],
  );

  // Match the recommendation against the top option so Best Pick shows exact payout + fee clearly.
  const recOption = useMemo(() => {
    if (!answer.recommendation) return null;
    const key = providerKey(answer.recommendation);
    return answer.options.find(o => providerKey(o) === key) ?? null;
  }, [answer.recommendation, answer.options]);

  const recResolved = answer.recommendation
    ? resolveProviderSlug(answer.recommendation.name, answer.recommendation.slug ?? recOption?.slug)
    : null;

  const primary = answer.recommendation ?? answer.options[0];
  const primaryProvider = primary && resolveProviderSlug(primary.name, primary.slug ?? recOption?.slug);
  const guide = spec.id === "metabolic" && primaryProvider?.site && primary?.status === "verified"
    && providerKey({name: primary.name}) === providerKey(primary)
    ? transferGuide(primaryProvider.slug, turn.question, answer) : null;
  const count = spec.id === "metabolic" ? providerSummary(answer) : spec.labels.optionsCount(answer.options.length);
  const [top, ...others] = answer.options;
  const highestPayout = top && others.length > 0 && top.status === "verified"
    && (!answer.comparison || answer.comparison.providerCount === new Set(answer.options.map(providerKey)).size)
    && others.every(option => option.status === "verified" && payoutGapLabel(top, option) !== null);

  async function copyAnswer() {
    try {
      await navigator.clipboard.writeText(formatAnswerMarkdown(turn.question, answer));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard blocked */
    }
  }

  return (
    <div
      className={styles.replyFlow}
      data-ultron={turn.ultron ? "true" : "false"}
      data-product={spec.id}
      data-reveal={reveal ? "true" : "false"}
    >
      {/* Assistant identity row (ChatGPT style — open on canvas) */}
      <div className={styles.replyHeader}>
        <span className={styles.replyBrand}>
          <AgentLogo product={spec.id} size={24} ultron={turn.ultron} live={!lead.done} />
          <span>{spec.name}</span>
          {turn.ultron && (
            <span className={styles.ultronBannerPill} style={{ padding: "2px 8px", fontSize: 10 }}>
              <ModelTierMark mode={normalizeAgentMode(turn.mode)} size={12} />
              <span>{normalizeAgentMode(turn.mode) === "ultron_pro" ? "Ultron Pro" : "Ultron Plus"}</span>
            </span>
          )}
          {turn.usage && <span className={styles.replyBrandMeta}>· {turn.usage.seconds}s</span>}
          {turn.emailed?.sent && (
            <span className={styles.emailedPill}>
              <Mail size={12} aria-hidden />
              <span>Sent to {turn.emailed.to}</span>
            </span>
          )}
        </span>
        {/* A question back holds no research, so there is nothing to check. */}
        {!answer.askBack?.length && <StatusBadge status={answer.summaryStatus} />}
      </div>

      {/* Ultron Executive Audit Framing */}
      {turn.ultron && (
        <div className={styles.ultronDossierBar}>
          <span className={styles.ultronDossierLeft}>
            <ModelTierMark mode={normalizeAgentMode(turn.mode)} size={15} />
            <span>
              {normalizeAgentMode(turn.mode) === "ultron_pro"
                ? "Ultron Pro · High-Reasoning Executive Audit"
                : "Ultron Plus · Deep Multi-Agent Audit"}
            </span>
          </span>
          <span className={styles.ultronDossierMeta}>
            <span>{answer.evidence.length} verified sources</span>
            {answer.options.length > 0 && <span>· {count}</span>}
            {turn.usage && <span>· {turn.usage.seconds}s</span>}
          </span>
        </div>
      )}

      {/* Clean Editorial Lead — typed in like a streamed reply */}
      <div className={styles.replyLead} aria-busy={!lead.done}>
        <h2 className={styles.headline}>
          {lead.visible[0]}
          {lead.typingIndex === 0 && <span className={styles.caret} aria-hidden />}
        </h2>
        <div className={styles.summaryStack}>
          {summaryParagraphs.map((paragraph, idx) =>
            lead.visible[idx + 1] ? (
              <p key={idx} className={styles.summary}>
                {lead.visible[idx + 1]}
                {lead.typingIndex === idx + 1 && <span className={styles.caret} aria-hidden />}
              </p>
            ) : null,
          )}
        </div>
      </div>

      {lead.done && (
      <>

      {/* Sunday: the competitive brief from the asking company's seat */}
      {answer.brief && <CompetitiveBriefView brief={answer.brief} evidence={answer.evidence} rise={rise} />}
      {answer.brief && <WatchFromBrief brief={answer.brief} />}

      {/* #1 Best Pick Spotlight (a consumer verdict, so never shown above a competitive brief) */}
      {answer.recommendation && !answer.brief && (
        <div className={`${styles.bestPickCard} ${styles.rise}`} style={rise()}>
          <div className={styles.bestPickTop}>
            <div className={styles.bestPickIdentity}>
              <ProviderMark
                name={answer.recommendation.name}
                slug={answer.recommendation.slug ?? recOption?.slug}
                size={42}
              />
              <div className={styles.bestPickTitleGroup}>
                <span className={styles.bestPickEyebrow}>{spec.labels.recommendation}</span>
                <span className={styles.bestPickNameRow}>
                  <span className={styles.bestPickName}>{answer.recommendation.name}</span>
                  <StatusBadge status={answer.recommendation.status} />
                </span>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              {recOption && formatReceivesDisplay(recOption.receives) !== "—" && (
                <div className={styles.bestPickNumbers}>
                  <span className={styles.bestPickPayout}>{formatReceivesDisplay(recOption.receives)}</span>
                  {splitOptionFees(recOption).feeLabel !== "—" && <span className={styles.bestPickFee}>{splitOptionFees(recOption).feeLabel}</span>}
                </div>
              )}
              {recResolved?.site && !guide && (
                <a
                  href={goHref(recResolved.slug) ?? recResolved.site}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.visitLink}
                >
                  <span>Visit</span>
                  <ExternalLink size={12} aria-hidden />
                </a>
              )}
            </div>
          </div>

          <p className={styles.recommendationText}>
            {answer.recommendation.text}
            <Cites ids={answer.recommendation.evidence} evidence={answer.evidence} />
          </p>
          {guide && primaryProvider && (
            <>
              <TransferSteps guide={guide} />
              <a href={goHref(primaryProvider.slug, answer.comparison) ?? primaryProvider.site!} target="_blank" rel="noopener noreferrer" className={styles.providerVisit}>
                Continue to {guide.provider} <ExternalLink size={12} aria-hidden />
              </a>
            </>
          )}
        </div>
      )}

      {/* Spacious Fee & Payout Breakdown Cards (1 Provider per Row — Proper Logos & Clean Fees) */}
      {answer.options.length > 0 && (
        <section className={`${styles.optionsSection} ${styles.rise}`} style={rise()} aria-label={answer.partnerList ? (answer.listTitle ?? "Companies that can do this") : spec.labels.options}>
          <div className={styles.sectionHeaderRow}>
            <h3 className={styles.sectionLabel}>{answer.partnerList ? (answer.listTitle ?? "Companies that can do this") : spec.labels.options}</h3>
            <span className={styles.replyBrandMeta}>
              {answer.partnerList ? `${answer.options.length} ${answer.options.length === 1 ? "company" : "companies"}` : count}
            </span>
          </div>

          <div className={styles.optionList}>
            {answer.options.map((opt, idx) => {
              const resolved = resolveProviderSlug(opt.name, opt.slug);
              const parsed = splitOptionFees(opt);
              const speedLabel = resolveOptionSpeed(opt, inferredCorridor);
              const receivesLabel = formatReceivesDisplay(opt.receives);
              const rowGuide = !answer.recommendation && idx === 0 ? guide : null;
              const gap = idx > 0 ? payoutGapLabel(answer.options[0]!, opt) : null;
              const isYou = sameProvider(opt.name, answer.brief?.company);
              const facts = [
                { label: "Transfer fee", value: parsed.feeLabel },
                { label: "Exchange rate", value: parsed.fxLabel },
                { label: "Tax & paperwork", value: parsed.taxLabel },
                { label: "Speed", value: speedLabel },
              ].filter((fact): fact is { label: string; value: string } => Boolean(fact.value && fact.value !== "—"));
              // A company list shows only what the company publishes; speed is a gateway's settlement time.
              const shownFacts = answer.partnerList
                ? [{ label: "Published fees", value: opt.fee }, { label: "Settlement", value: opt.speed }].filter((fact): fact is { label: string; value: string } => Boolean(fact.value))
                : facts;
              const details = [
                { label: "Funding", value: opt.funding },
                { label: "Limits", value: opt.limits },
                { label: "KYC", value: opt.kycNote },
              ].filter((detail): detail is { label: string; value: string } => Boolean(detail.value));

              return (
                <article key={`${opt.name}-${idx}`} className={`${styles.providerRow} ${isYou ? briefStyles.youRow : ""}`} data-rank={idx + 1}>
                  {/* Who, and what arrives: the two things people compare first. */}
                  <div className={styles.providerTop}>
                    <span className={styles.providerRank} aria-label={`Rank ${idx + 1}`}>{idx + 1}</span>
                    <ProviderMark name={opt.name} slug={opt.slug} size={36} />
                    <div className={styles.providerId}>
                      <span className={styles.providerName}>{opt.name}</span>
                      <span className={styles.providerTags}>
                        {idx === 0 && !answer.partnerList && (spec.id === "sunday" || highestPayout) && <span className={styles.providerBest}>{spec.id === "sunday" ? "Leader" : "Most arrives"}</span>}
                        {isYou && <span className={briefStyles.providerYou}>You</span>}
                        <StatusBadge status={opt.status} />
                      </span>
                    </div>
                    {!answer.partnerList && receivesLabel !== "—" && (
                      <div className={styles.providerAmount}>
                        <span className={styles.providerAmountLabel}>Recipient gets{sent && (useLegacy || opt.quotedAmount === answer.comparison?.amount) ? ` for ${sent}` : ""}</span>
                        <span className={styles.providerAmountValue}>{receivesLabel}</span>
                        {gap && <span className={styles.providerGap}>{gap}</span>}
                      </div>
                    )}
                  </div>

                  {shownFacts.length > 0 && (
                    <dl className={styles.providerFacts}>
                      {shownFacts.map((fact) => (
                        <div key={fact.label} className={styles.providerFact}>
                          <dt>{fact.label}</dt>
                          <dd>{fact.value}</dd>
                        </div>
                      ))}
                    </dl>
                  )}

                  {opt.note && (
                    <p className={styles.providerNote}>
                      {opt.note}
                      <Cites ids={opt.evidence} evidence={answer.evidence} />
                    </p>
                  )}

                  {rowGuide && <TransferSteps guide={rowGuide} />}
                  {(details.length > 0 || (resolved?.site && !(guide && opt === recOption))) && (
                    <div className={styles.providerFoot}>
                      {details.length > 0 ? (
                        <details className={styles.providerDetails}>
                          <summary>
                            <ChevronRight size={13} aria-hidden className={styles.providerDetailsChevron} />
                            {details.map((detail) => detail.label).join(", ").replace(/, ([^,]*)$/, " & $1")}
                          </summary>
                          <dl className={styles.providerDetailList}>
                            {details.map((detail) => (
                              <div key={detail.label}>
                                <dt>{detail.label}</dt>
                                <dd>{detail.value}</dd>
                              </div>
                            ))}
                          </dl>
                        </details>
                      ) : (
                        <span />
                      )}
                      {resolved?.site && !(guide && opt === recOption) && (
                        <a href={goHref(resolved.slug, rowGuide ? answer.comparison : undefined) ?? resolved.site} target="_blank" rel="noopener noreferrer" className={styles.providerVisit}>
                          <span>{rowGuide ? `Continue to ${rowGuide.provider}` : `Visit ${opt.name}`}</span>
                          <ExternalLink size={12} aria-hidden />
                        </a>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Key Details — Structured Insight Cards */}
      {answer.claims.length > 0 && (
        <section className={`${styles.sectionBlock} ${styles.rise}`} style={rise()}>
          <div className={styles.sectionHeaderRow}>
            {/* A company list has facts, not market moves. */}
            <h3 className={styles.sectionLabel}>{answer.partnerList ? "What we found" : spec.labels.claims}</h3>
            <span className={styles.replyBrandMeta}>
              {answer.claims.length} checked point{answer.claims.length === 1 ? "" : "s"}
            </span>
          </div>
          {/* A plain list reads top to bottom like prose; the tag is a quiet prefix, not a card. */}
          <ul className={styles.claimList}>
            {answer.claims.map((claim, idx) => {
              const tag = classifyClaimTag(claim.text);
              return (
                <li key={idx} className={styles.claimItem}>
                  <span className={styles.claimDot} data-kind={tag.kind} aria-hidden />
                  <p className={styles.claimText}>
                    <span className={styles.claimTag} data-kind={tag.kind}>{tag.label}</span>
                    {claim.text}
                    <Cites ids={claim.evidence} evidence={answer.evidence} />
                    {claim.status === "unverified" && (
                      <span style={{ marginLeft: 6 }}>
                        <StatusBadge status={claim.status} />
                      </span>
                    )}
                  </p>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Community & Risk Warnings */}
      {answer.warnings.length > 0 && (
        <section className={`${styles.sectionBlock} ${styles.rise}`} style={rise()}>
          <h3 className={styles.sectionLabel}>{answer.partnerList ? "Risks to check" : spec.labels.warnings}</h3>
          <div className={styles.warningList}>
            {answer.warnings.map((warning, idx) => {
              const isReddit = /reddit|trustpilot|technofino/i.test(warning.text);
              const isAlert = /\b(ed\b|fema\s+raid|enforcement\s+directorate|rbi\s+alert|seiz|illegal|sanction|frozen)\b/i.test(
                warning.text,
              );
              return (
                <div key={idx} className={styles.warningItem} data-severity={isAlert ? "alert" : "caution"}>
                  {isReddit ? (
                    <RedditMark size={18} />
                  ) : (
                    <AlertTriangle size={16} aria-hidden style={{ marginTop: 2, flexShrink: 0 }} />
                  )}
                  <span>
                    {warning.text}
                    <Cites ids={warning.evidence} evidence={answer.evidence} />
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Unknowns / Confirm — Compact Callout Only When Genuinely Needed */}
      {answer.unknowns.length > 0 && (
        <section className={`${styles.sectionBlock} ${styles.rise}`} style={rise()}>
          <h3 className={styles.sectionLabel}>Still to confirm</h3>
          <div className={styles.unknownBox}>
            <ul className={styles.factList}>
              {answer.unknowns.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* ChatGPT-Style Action Footer + Interactive Sources Pill */}
      <div className={`${styles.replyActions} ${styles.rise}`} style={rise()}>
        <div className={styles.replyActionLeft}>
          <button type="button" className={styles.actionPill} onClick={copyAnswer}>
            {copied ? <Check size={13} /> : <Copy size={13} />}
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>

          {onRetry && (
            <button
              type="button"
              className={styles.actionPill}
              disabled={busy}
              onClick={() => onRetry(turn)}
              title="Regenerate this response"
            >
              <RotateCcw size={13} aria-hidden />
              <span>Try again</span>
            </button>
          )}

          {answer.evidence.length > 0 && (
            <button
              type="button"
              className={styles.actionPill}
              onClick={() => setSourcesOpen((v) => !v)}
              aria-expanded={sourcesOpen}
            >
              <SourceLogoStack visuals={sourceVisuals} max={4} size={17} />
              <span>
                {answer.evidence.length} source{answer.evidence.length === 1 ? "" : "s"}
              </span>
              {sourcesOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            </button>
          )}

          {!turn.ultron && onRerunUltron && spec.modes.includes("ultron_pro") && (
            <button
              type="button"
              className={`${styles.actionPill} ${styles.actionPillUltron}`}
              onClick={() => onRerunUltron(turn.question)}
            >
              <Flame size={13} aria-hidden />
              <span>Run Ultron Pro · {agentPrice("ultron_pro")}</span>
            </button>
          )}

          {turn.answerId && <AnswerFeedback turn={turn} onFeedback={onFeedback} />}
        </div>

        {(turn.usage || answer.dropped > 0 || turn.recalled || turn.learned) && (
          <div className={styles.metaFoot}>
            {turn.usage && (
              <span>
                {normalizeAgentMode(turn.mode) === "ultron_pro"
                  ? "Ultron Pro (High Reasoning)"
                  : isUltronMode(turn.mode)
                    ? "Ultron Plus"
                    : turn.mode === "deep"
                      ? "Deep mode"
                      : "Standard mode"}
              </span>
            )}
            {answer.dropped > 0 && (
              <span>
                · {answer.dropped} unbacked claim{answer.dropped === 1 ? "" : "s"} filtered
              </span>
            )}
            {Boolean(turn.recalled) && (
              <span className={styles.memoryNote}>
                · Used {turn.recalled} fact{turn.recalled === 1 ? "" : "s"} from earlier checked answers
              </span>
            )}
            {Boolean(turn.learned) && (
              <span className={styles.memoryNote}>
                · Learned {turn.learned} new sourced fact{turn.learned === 1 ? "" : "s"}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Expandable 2-Column Source Cards Grid with Real Logos */}
      {sourcesOpen && answer.evidence.length > 0 && (
        <div className={styles.sourcesGrid}>
          {answer.evidence.map((item) => {
            const visual = resolveSourceVisual(item);
            const host = extractHostname(item.url) ?? (item.kind === "railor" ? "Railor verified DB" : item.kind);
            const inner = (
              <>
                <SourceAvatar visual={visual} size={24} />
                <span className={styles.sourceCardBody}>
                  <span className={styles.sourceCardTitle}>{item.title}</span>
                  <span className={styles.sourceCardMeta}>
                    <span className={styles.sourceId}>[{item.id.replace(/^E/i, "")}]</span>
                    <span>{host}</span>
                    {item.observedAt && <span>· {item.observedAt.slice(0, 10)}</span>}
                  </span>
                </span>
                {item.url && !item.url.startsWith("/") && (
                  <ExternalLink size={12} aria-hidden style={{ color: "var(--m-ink-soft)", flexShrink: 0 }} />
                )}
              </>
            );
            return item.url ? (
              <a
                key={item.id}
                href={item.url}
                target={item.url.startsWith("/") ? undefined : "_blank"}
                rel={item.url.startsWith("/") ? undefined : "noopener noreferrer"}
                className={styles.sourceCard}
              >
                {inner}
              </a>
            ) : (
              <div key={item.id} className={styles.sourceCard}>
                {inner}
              </div>
            );
          })}
        </div>
      )}

      {/* Follow-up Prompts */}
      {/* Sunday asks before researching: each answer is one click. */}
      {answer.askBack?.map((ask, askIdx) => (
        <div key={ask.question} className={`${styles.followUpSection} ${styles.rise}`} style={rise()}>
          <h3 className={styles.sectionLabel}>{askIdx === 0 ? "Your answer" : ask.question}</h3>
          {askIdx > 0 && ask.reason && <p className={styles.providerNote}>{ask.reason}</p>}
          {ask.choices.map((choice) => (
            <button key={choice} type="button" className={styles.followUpBtn} disabled={busy} onClick={() => onFollowUp(choice)}>
              <span>{choice}</span>
              <ArrowRight size={14} aria-hidden style={{ color: "var(--m-ink-soft)", flexShrink: 0 }} />
            </button>
          ))}
        </div>
      ))}

      {answer.known && answer.known.length > 0 && !answer.askBack?.length && (
        <div className={`${styles.followUpSection} ${styles.rise}`} style={rise()}>
          <h3 className={styles.sectionLabel}>What I know about your business</h3>
          <p className={styles.providerNote}>{answer.known.join(" · ")}</p>
        </div>
      )}

      {answer.followUps.length > 0 && (
        <div className={`${styles.followUpSection} ${styles.rise}`} style={rise()}>
          <h3 className={styles.sectionLabel}>Follow-ups</h3>
          {answer.followUps.map((question) => (
            <button key={question} type="button" className={styles.followUpBtn} onClick={() => onFollowUp(question)}>
              <span>{question}</span>
              <ArrowRight size={14} aria-hidden style={{ color: "var(--m-ink-soft)", flexShrink: 0 }} />
            </button>
          ))}
        </div>
      )}
      </>
      )}
    </div>
  );
}
