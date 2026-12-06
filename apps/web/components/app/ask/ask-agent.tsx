"use client";

import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  Flame,
  Globe,
  Layers,
  Loader2,
  Mail,
  MessageSquare,
  PanelRight,
  Pencil,
  Pin,
  Plus,
  RotateCcw,
  Search,
  Share2,
  Square,
  Trash2,
  Zap,
} from "lucide-react";
import type { AgentAnswer, AgentEvent, AgentTask, AnswerOption } from "../../../lib/agent/engine";
import type { PublicEvidence } from "../../../lib/agent/evidence";
import type { WorkerKind } from "../../../lib/agent/tools";
import {
  AGENT_NAME,
  AGENT_TAGLINE,
  isUltronMode,
  normalizeAgentMode,
  type AgentMode,
  type SelectableAgentMode,
  type UltronEffort,
} from "../../../lib/agent/brand";
import { providerFacts } from "../../../lib/provider-facts";
import { RailorMark } from "../../brand";
import { ProviderLogo } from "../provider-logo";
import {
  MetabolicLiveBackdrop,
  MetabolicLogo,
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
import styles from "./ask-agent.module.css";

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
  understanding?: string;
  assumptions: string[];
  agents: AgentState[];
  preview?: { headline: string; options: AnswerOption[]; evidence: PublicEvidence[] };
  answer?: AgentAnswer;
  emailed?: { to: string; sent: boolean };
  model?: string;
  usage?: { costUsd: number; seconds: number; models: string[] };
  error?: string;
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
    id: "standard",
    name: "Metabolic Fast",
    effort: "Low",
    etaRange: "~10–20s",
    badge: "Fast",
    subtitle: "Quick live corridor check · ~10–20s · 1 unit",
    powerHint: "~10–20s · 1 unit",
    emailsReport: false,
    group: "metabolic",
  },
  {
    id: "deep",
    name: "Metabolic Deep",
    effort: "Medium",
    etaRange: "~35–55s",
    badge: null,
    subtitle: "Extended multi-source research · ~35–55s · 3 units",
    powerHint: "~35–55s · 3 units",
    emailsReport: false,
    group: "metabolic",
  },
  {
    id: "ultron_plus",
    name: "Ultron Plus",
    effort: "Medium-High",
    etaRange: "~1–2 min",
    badge: "Email",
    subtitle: "3-agent cross-check · ~1–2 min · emails report · 5 units",
    powerHint: "~1–2 min · Emails report · 5 units",
    emailsReport: true,
    group: "ultron",
  },
  {
    id: "ultron_pro",
    name: "Ultron Pro",
    effort: "High Reasoning",
    etaRange: "~2–4 min",
    badge: "Pro",
    subtitle: "High-reasoning deep audit · ~2–4 min · emails report · 8 units",
    powerHint: "~2–4 min · High Reasoning · Emails report · 8 units",
    emailsReport: true,
    group: "ultron",
  },
];

const MODE_ETA_TARGETS: Record<SelectableAgentMode, { totalSec: number; fastTotalSec: number; writeSec: number; range: string }> = {
  standard: { totalSec: 20, fastTotalSec: 12, writeSec: 6, range: "~10–20s" },
  deep: { totalSec: 45, fastTotalSec: 45, writeSec: 12, range: "~35–55s" },
  ultron_plus: { totalSec: 95, fastTotalSec: 95, writeSec: 20, range: "~1–2 min" },
  ultron_pro: { totalSec: 180, fastTotalSec: 180, writeSec: 30, range: "~2–4 min" },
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
}): { label: string; range: string; title: string } {
  const normalized = normalizeAgentMode(params.mode);
  const spec = MODE_ETA_TARGETS[normalized];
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

export function ModelSelector({
  mode,
  open,
  placement,
  userEmail,
  onToggle,
  onSelect,
  containerRef,
}: {
  mode: SelectableAgentMode;
  open: boolean;
  placement: "up" | "down";
  userEmail?: string | null;
  onToggle: () => void;
  onSelect: (mode: SelectableAgentMode) => void;
  containerRef?: RefObject<HTMLDivElement | null>;
}) {
  const active = getModelOption(mode);
  const metabolicOptions = MODEL_OPTIONS.filter((opt) => opt.group === "metabolic");
  const ultronOptions = MODEL_OPTIONS.filter((opt) => opt.group === "ultron");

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
          aria-label="Select Metabolic model"
          data-placement={placement}
        >
          <div className={styles.modelPopoverHeader}>Model</div>
          <div className={styles.modelOptionGroup}>{metabolicOptions.map(renderOption)}</div>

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

const EXAMPLES = [
  "I'm a freelancer in India. Cheapest way for my US client to pay me $1,700 with e-FIRA?",
  "Compare Wise, Skydo, Payoneer, and Xflow for $5,000 USD to INR — fees, FX margin & Reddit issues.",
  "Best FEMA-compliant way to cash out $10,000 USDC to an Indian bank account right now?",
];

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
  if (!raw) return "—";
  const trimmed = raw.trim();
  const bareMatch = trimmed.match(/^(\d+(?:\.\d+)?)\s+([A-Z]{3})$/);
  if (!bareMatch) return trimmed;
  const value = Number(bareMatch[1]);
  if (!Number.isFinite(value)) return trimmed;
  return `${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${bareMatch[2]}`;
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
  if (answer.recommendation) {
    lines.push("", `## Best Pick — ${answer.recommendation.name}`, answer.recommendation.text);
  }
  if (answer.options.length) {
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
      return { ...turn, status: "done", answer: event.answer, model: event.model };
    case "emailed":
      return { ...turn, emailed: { to: event.to, sent: event.sent } };
    case "usage":
      return { ...turn, usage: { costUsd: event.costUsd, seconds: event.seconds, models: event.models } };
    case "error":
      return { ...turn, status: "error", error: event.message };
  }
}

export function AskAgent({
  storageKey,
  userEmail = null,
}: {
  storageKey: string;
  userEmail?: string | null;
}) {
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [mode, setMode] = useState<SelectableAgentMode>("standard");
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);
  const [historyQuery, setHistoryQuery] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [sharedThread, setSharedThread] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const modelPickerRef = useRef<HTMLDivElement | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const saved = loadThreads(storageKey);
    setThreads(saved);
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
  const busy = turns.some((t) => t.status === "running");
  const isUltron = isUltronMode(mode);
  const activeModel = getModelOption(mode);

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
    endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [turns.length, turns[turns.length - 1]?.status]);

  function startNewChat() {
    abortRef.current?.abort();
    setActiveThreadId(null);
    setMobileHistoryOpen(false);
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
    setMode(normalizeAgentMode(thread.mode));
    setModelMenuOpen(false);
    setMobileHistoryOpen(false);
  }

  async function ask(raw?: string, modeOverride?: AgentMode, replaceTurnId?: string) {
    const question = (raw ?? input).trim();
    if (question.length < 2 || busy) return;
    if (!replaceTurnId) setInput("");
    setModelMenuOpen(false);

    const runMode = normalizeAgentMode(modeOverride ?? mode);
    if (modeOverride) setMode(runMode);
    const runUltron = isUltronMode(runMode);
    const runUltronEffort: UltronEffort | undefined =
      runMode === "ultron_pro" ? "pro" : runMode === "ultron_plus" ? "plus" : undefined;
    const runDeep = runMode === "deep" || runUltron;

    const priorTurns = replaceTurnId
      ? turns.slice(0, Math.max(0, turns.findIndex((t) => t.id === replaceTurnId)))
      : turns;
    const history = priorTurns
      .filter((t) => t.answer)
      .slice(-4)
      .map((t) => ({ question: t.question, answer: `${t.answer!.headline} ${t.answer!.summary}` }));

    const turnId = replaceTurnId ?? `turn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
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
          deep: runDeep,
          ultron: runUltron,
          ultronEffort: runUltronEffort,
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
              const event = JSON.parse(rawEvent) as AgentEvent | { type: "ready" };
              if (event.type !== "ready") updateTurn((t) => applyEvent(t, event));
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

  const composerEl = (
    <form
      className={styles.composer}
      onSubmit={(e) => {
        e.preventDefault();
        ask();
      }}
    >
      <textarea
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
            ? `Ask ${AGENT_NAME} a follow-up...`
            : mode === "ultron_pro"
              ? `Ask ${AGENT_NAME} with Ultron Pro (High Reasoning)...`
              : isUltron
                ? `Ask ${AGENT_NAME} with Ultron Plus...`
                : `Ask ${AGENT_NAME} anything about cross-border money...`
        }
        rows={turns.length ? 2 : 3}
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
    <div
      className={styles.studio}
      data-mode={isUltron ? "ultron" : mode}
      data-sidebar={sidebarOpen ? "open" : "closed"}
      data-mobile-history={mobileHistoryOpen ? "open" : "closed"}
    >
      {/* Main Translucent Studio Stage */}
      <section className={styles.main} aria-label={`${AGENT_NAME} AI Research Studio`}>
        <header className={styles.topBar}>
          <div className={styles.topLeft}>
            <button
              type="button"
              className={styles.iconBtn}
              onClick={() => {
                setSidebarOpen((v) => !v);
                setMobileHistoryOpen((v) => !v);
              }}
              aria-label="Toggle chat history"
              title="Toggle history"
            >
              <PanelRight size={15} />
            </button>
            <button
              type="button"
              className={styles.iconBtn}
              onClick={startNewChat}
              title="Start a new chat"
            >
              <Plus size={15} />
              <span>New chat</span>
            </button>
            <span className={styles.brandPill}>
              <MetabolicLogo size={20} ultron={isUltron} />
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
                className={styles.iconBtn}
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
                className={`${styles.iconBtn} ${styles.iconBtnDanger}`}
                onClick={() => deleteThread(activeThread.id)}
                title="Delete this chat"
              >
                <Trash2 size={14} />
                <span>Delete</span>
              </button>
            )}
          </div>
        </header>

        {turns.length === 0 ? (
          <div className={styles.startStage}>
            <div className={styles.hero}>
              <h1 className={styles.heroTitle}>
                <span>Start talking to</span>
                <MetabolicLogo size={42} ultron={isUltron} />
                <span className={styles.heroBrandName}>{AGENT_NAME}</span>
              </h1>
              <p className={styles.heroSub}>
                {mode === "ultron_pro"
                  ? `Ultron Pro (High Reasoning) engaged — takes ~2–4 min for an exhaustive multi-agent audit and emails the report to ${userEmail || "your inbox"}.`
                  : isUltron
                    ? `Ultron Plus engaged — takes ~1–2 min for deep 3-agent cross-verification and emails the report to ${userEmail || "your inbox"}.`
                    : AGENT_TAGLINE}
              </p>
            </div>

            <div className={styles.composerStack}>
              {composerEl}
              <div className={styles.promptTray}>
                <span className={styles.promptTrayLabel}>
                  <Zap size={12} aria-hidden />
                  Quick corridors & comparisons
                </span>
                <div className={styles.promptGrid}>
                  {EXAMPLES.map((prompt) => (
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
            </div>

            {threads.length > 0 && (
              <div className={styles.recentSection}>
                <h2 className={styles.recentHeading}>Recent Chat</h2>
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
                    onFollowUp={(q) => ask(q)}
                    onRetry={(target, nextMode) => ask(target.question, nextMode ?? target.mode, target.id)}
                    onRerunUltron={(q) => ask(q, "ultron_pro")}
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
      <aside className={styles.sidebar} aria-label="Chat history">
        <div className={styles.searchWrap}>
          <Search size={14} className={styles.searchIcon} aria-hidden />
          <input
            type="search"
            className={styles.searchInput}
            placeholder="Search history..."
            value={historyQuery}
            onChange={(e) => setHistoryQuery(e.target.value)}
            aria-label="Search chat history"
          />
        </div>

        <div className={styles.historyScroll}>
          {filteredThreads.length === 0 ? (
            <p className={styles.historyEmpty}>
              {threads.length === 0
                ? `Your ${AGENT_NAME} research history will appear here.`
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
  );
}

/* -------------------------------------------------------------------------- */
/* Individual Turn + Siri/Jarvis & 3-Agent Parallel Timeline                  */
/* -------------------------------------------------------------------------- */

export function TurnView({
  turn,
  busy = false,
  userEmail = null,
  onFollowUp,
  onRetry,
  onRerunUltron,
}: {
  turn: Turn;
  busy?: boolean;
  userEmail?: string | null;
  onFollowUp: (q: string) => void;
  onRetry?: (turn: Turn, modeOverride?: AgentMode) => void;
  onRerunUltron: (q: string) => void;
}) {
  const normMode = normalizeAgentMode(turn.mode);
  const isPro = normMode === "ultron_pro";
  return (
    <article className={styles.turn}>
      <div className={styles.questionRow}>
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
          onFollowUp={onFollowUp}
          onRetry={onRetry}
          onRerunUltron={onRerunUltron}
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
              <button
                type="button"
                className={styles.retryBtn}
                disabled={busy}
                onClick={() => onRetry(turn)}
              >
                <RotateCcw size={13} aria-hidden />
                <span>Try again</span>
              </button>
              {turn.mode === "standard" && (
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

function MetabolicWork({ turn }: { turn: Turn }) {
  const [expanded, setExpanded] = useState(false);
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

  const timelineContent = (
    <div className={styles.timeline}>
      <div className={styles.timelineStep} data-state={turn.agents.length > 0 ? "done" : "active"}>
        <span className={styles.timelineMarker} aria-hidden>
          {turn.agents.length > 0 ? (
            <span className={styles.timelineDot} />
          ) : (
            <MetabolicOrbPlayer size={22} ultron={turn.ultron} phase="thinking" />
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
              <MetabolicOrbPlayer size={24} ultron={turn.ultron} phase="parallel" />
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
            <MetabolicOrbPlayer size={22} ultron={turn.ultron} phase="writing" />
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
    });

    const activeModel = getModelOption(turn.mode);
    const stageStates = {
      plan: turn.agents.length > 0 ? "done" : "active",
      research: allAgentsDone ? "done" : turn.agents.length > 0 ? "active" : "waiting",
      verify: allAgentsDone ? "active" : "waiting",
      write: allAgentsDone && /writing|compiling/i.test(turn.statusText) ? "active" : "waiting",
    } as const;

    return (
      <section className={styles.workCard} data-ultron={turn.ultron ? "true" : "false"} aria-label={`${AGENT_NAME} thinking`}>
        <MetabolicLiveBackdrop ultron={turn.ultron} phase={orbPhase} className={styles.workBackdrop} />
        <div className={styles.thinkingHeader}>
          <div className={styles.thinkingLeft}>
            <MetabolicOrbPlayer size={44} ultron={turn.ultron} phase={orbPhase} />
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
          <MetabolicLogo size={18} ultron={turn.ultron} />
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

export function AnswerView({
  turn,
  answer,
  busy = false,
  onFollowUp,
  onRetry,
  onRerunUltron,
}: {
  turn: Turn;
  answer: AgentAnswer;
  busy?: boolean;
  onFollowUp: (q: string) => void;
  onRetry?: (turn: Turn, modeOverride?: AgentMode) => void;
  onRerunUltron?: (q: string) => void;
}) {
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const sourceVisuals = useMemo(() => collectSourceVisuals(answer.evidence), [answer.evidence]);
  const summaryParagraphs = useMemo(() => splitReadableParagraphs(answer.summary), [answer.summary]);
  const inferredCorridor = useMemo(
    () => inferCorridorFromText(`${turn.question} ${answer.headline}`),
    [turn.question, answer.headline],
  );

  // Match the recommendation against the top option so Best Pick shows exact payout + fee clearly.
  const recOption = useMemo(() => {
    if (!answer.recommendation) return null;
    const recName = answer.recommendation.name.toLowerCase();
    return answer.options.find((o) => o.name.toLowerCase() === recName) ?? null;
  }, [answer.recommendation, answer.options]);

  const recResolved = answer.recommendation
    ? resolveProviderSlug(answer.recommendation.name, answer.recommendation.slug ?? recOption?.slug)
    : null;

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
    <div className={styles.replyFlow} data-ultron={turn.ultron ? "true" : "false"}>
      {/* Assistant identity row (ChatGPT style — open on canvas) */}
      <div className={styles.replyHeader}>
        <span className={styles.replyBrand}>
          <MetabolicLogo size={24} ultron={turn.ultron} />
          <span>{AGENT_NAME}</span>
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
        <StatusBadge status={answer.summaryStatus} />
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
            {answer.options.length > 0 && <span>· {answer.options.length} providers audited</span>}
            {turn.usage && <span>· {turn.usage.seconds}s</span>}
          </span>
        </div>
      )}

      {/* Clean Editorial Lead */}
      <div className={styles.replyLead}>
        <h2 className={styles.headline}>{answer.headline}</h2>
        <div className={styles.summaryStack}>
          {summaryParagraphs.map((paragraph, idx) => (
            <p key={idx} className={styles.summary}>
              {paragraph}
            </p>
          ))}
        </div>
      </div>

      {/* #1 Best Pick Spotlight */}
      {answer.recommendation && (
        <div className={styles.bestPickCard}>
          <div className={styles.bestPickTop}>
            <div className={styles.bestPickIdentity}>
              <ProviderMark
                name={answer.recommendation.name}
                slug={answer.recommendation.slug ?? recOption?.slug}
                size={42}
              />
              <div className={styles.bestPickTitleGroup}>
                <span className={styles.bestPickEyebrow}>Best pick</span>
                <span className={styles.bestPickNameRow}>
                  <span className={styles.bestPickName}>{answer.recommendation.name}</span>
                  <StatusBadge status={answer.recommendation.status} />
                </span>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              {recOption?.receives && (
                <div className={styles.bestPickNumbers}>
                  <span className={styles.bestPickPayout}>{formatReceivesDisplay(recOption.receives)}</span>
                  <span className={styles.bestPickFee}>{splitOptionFees(recOption).feeLabel}</span>
                </div>
              )}
              {recResolved?.site && (
                <a
                  href={recResolved.site}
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
        </div>
      )}

      {/* Spacious Fee & Payout Breakdown Cards (1 Provider per Row — Proper Logos & Clean Fees) */}
      {answer.options.length > 0 && (
        <section className={styles.optionsSection} aria-label="Fee and payout breakdown">
          <div className={styles.sectionHeaderRow}>
            <h3 className={styles.sectionLabel}>Fee & payout breakdown</h3>
            <span className={styles.replyBrandMeta}>
              {answer.options.length} provider{answer.options.length === 1 ? "" : "s"} compared
            </span>
          </div>

          <div className={styles.optionList}>
            {answer.options.map((opt, idx) => {
              const resolved = resolveProviderSlug(opt.name, opt.slug);
              const parsed = splitOptionFees(opt);
              const speedLabel = resolveOptionSpeed(opt, inferredCorridor);
              const receivesLabel = formatReceivesDisplay(opt.receives);

              return (
                <div key={`${opt.name}-${idx}`} className={styles.optionCard} data-rank={idx + 1}>
                  <div className={styles.optionHead}>
                    <div className={styles.optionBrand}>
                      <span className={styles.rankPill}>#{idx + 1}</span>
                      <ProviderMark name={opt.name} slug={opt.slug} size={34} />
                      <span className={styles.optionName}>{opt.name}</span>
                      <StatusBadge status={opt.status} />
                    </div>
                    {resolved?.site && (
                      <a
                        href={resolved.site}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.visitLink}
                      >
                        <span>Visit {opt.name}</span>
                        <ExternalLink size={12} aria-hidden />
                      </a>
                    )}
                  </div>

                  <div className={styles.optionMetrics}>
                    <div className={styles.metricCell}>
                      <span className={styles.metricLabel}>Recipient gets</span>
                      <span className={styles.metricValueStrong}>{receivesLabel}</span>
                    </div>

                    <div className={styles.metricCell}>
                      <span className={styles.metricLabel}>Transfer fee</span>
                      <span className={styles.metricValue}>{parsed.feeLabel}</span>
                    </div>

                    <div className={styles.metricCell}>
                      <span className={styles.metricLabel}>FX & tax</span>
                      {parsed.fxLabel || parsed.taxLabel ? (
                        <div className={styles.metricSubTags}>
                          {parsed.fxLabel && <span className={styles.metricChip}>{parsed.fxLabel}</span>}
                          {parsed.taxLabel && <span className={styles.metricChip}>{parsed.taxLabel}</span>}
                        </div>
                      ) : (
                        <span className={styles.metricValue}>—</span>
                      )}
                    </div>

                    <div className={styles.metricCell}>
                      <span className={styles.metricLabel}>Speed</span>
                      <span className={styles.metricValue}>{speedLabel}</span>
                    </div>
                  </div>

                  {(opt.funding || opt.limits || opt.kycNote) && (
                    <div className={styles.optionMetaStrip}>
                      {opt.funding && (
                        <span className={styles.optionMetaChip}>
                          <span className={styles.optionMetaChipLabel}>Funding</span>
                          <span>{opt.funding}</span>
                        </span>
                      )}
                      {opt.limits && (
                        <span className={styles.optionMetaChip}>
                          <span className={styles.optionMetaChipLabel}>Limits</span>
                          <span>{opt.limits}</span>
                        </span>
                      )}
                      {opt.kycNote && (
                        <span className={styles.optionMetaChip}>
                          <span className={styles.optionMetaChipLabel}>KYC</span>
                          <span>{opt.kycNote}</span>
                        </span>
                      )}
                    </div>
                  )}

                  {opt.note && (
                    <p className={styles.optionFootNote}>
                      {opt.note}
                      <Cites ids={opt.evidence} evidence={answer.evidence} />
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Key Details — Structured Insight Cards */}
      {answer.claims.length > 0 && (
        <section className={styles.sectionBlock}>
          <div className={styles.sectionHeaderRow}>
            <h3 className={styles.sectionLabel}>Key details</h3>
            <span className={styles.replyBrandMeta}>
              {answer.claims.length} verified insight{answer.claims.length === 1 ? "" : "s"}
            </span>
          </div>
          <div className={styles.insightGrid}>
            {answer.claims.map((claim, idx) => {
              const tag = classifyClaimTag(claim.text);
              return (
                <div key={idx} className={styles.insightCard}>
                  <span className={styles.insightTag} data-kind={tag.kind}>
                    {tag.label}
                  </span>
                  <p className={styles.insightText}>
                    {claim.text}
                    <Cites ids={claim.evidence} evidence={answer.evidence} />
                    {claim.status === "unverified" && (
                      <span style={{ marginLeft: 6 }}>
                        <StatusBadge status={claim.status} />
                      </span>
                    )}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Community & Risk Warnings */}
      {answer.warnings.length > 0 && (
        <section className={styles.sectionBlock}>
          <h3 className={styles.sectionLabel}>Watch out for</h3>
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
        <section className={styles.sectionBlock}>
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
      <div className={styles.replyActions}>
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

          {!turn.ultron && onRerunUltron && (
            <button
              type="button"
              className={`${styles.actionPill} ${styles.actionPillUltron}`}
              onClick={() => onRerunUltron(turn.question)}
            >
              <Flame size={13} aria-hidden />
              <span>Re-run in Ultron Pro</span>
            </button>
          )}
        </div>

        {(turn.usage || answer.dropped > 0) && (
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
      {answer.followUps.length > 0 && (
        <div className={styles.followUpSection}>
          <h3 className={styles.sectionLabel}>Follow-ups</h3>
          {answer.followUps.map((question) => (
            <button key={question} type="button" className={styles.followUpBtn} onClick={() => onFollowUp(question)}>
              <span>{question}</span>
              <ArrowRight size={14} aria-hidden style={{ color: "var(--m-ink-soft)", flexShrink: 0 }} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
