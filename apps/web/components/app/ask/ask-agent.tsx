"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Flame,
  Globe,
  Layers,
  Loader2,
  MessageSquare,
  PanelRight,
  Plus,
  Search,
  Sparkles,
  Square,
  Trash2,
  Zap,
} from "lucide-react";
import type { AgentAnswer, AgentEvent, AgentTask } from "../../../lib/agent/engine";
import type { PublicEvidence } from "../../../lib/agent/evidence";
import type { WorkerKind } from "../../../lib/agent/tools";
import { AGENT_NAME, AGENT_TAGLINE, type AgentMode } from "../../../lib/agent/brand";
import { RailorMark } from "../../brand";
import { ProviderLogo } from "../provider-logo";
import {
  MetabolicLogo,
  MetabolicOrbPlayer,
  MetabolicParallelWavePlayer,
  type OrbPhase,
} from "./metabolic-visuals";
import {
  RedditMark,
  SourceAvatar,
  SourceLogoStack,
  collectSourceVisuals,
  resolveProviderSlug,
  resolveSourceVisual,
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

interface Turn {
  id: string;
  question: string;
  mode: AgentMode;
  deep: boolean;
  ultron: boolean;
  status: "running" | "done" | "error";
  statusText: string;
  understanding?: string;
  assumptions: string[];
  agents: AgentState[];
  answer?: AgentAnswer;
  model?: string;
  usage?: { costUsd: number; seconds: number; models: string[] };
  error?: string;
}

interface ChatThread {
  id: string;
  title: string;
  updatedAt: number;
  mode: AgentMode;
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

const MODE_COPY: Record<AgentMode, { label: string; powerHint: string }> = {
  standard: { label: "Standard", powerHint: "Balanced · 1 unit" },
  deep: { label: "Deep", powerHint: "Extended research · 3 units" },
  ultron: { label: "Ultron", powerHint: "Max power · 26 tools · High reasoning · 5 units" },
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

function sanitizeThreadsForStorage(threads: ChatThread[]): ChatThread[] {
  return threads
    .filter((thread) => thread.turns.some((turn) => turn.status === "done" && turn.answer))
    .slice(0, 24)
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
      if (Array.isArray(parsed)) return parsed;
    }
    // Migrate legacy single-thread Railor history if present.
    const legacy = localStorage.getItem(storageKey);
    if (legacy) {
      const turns = JSON.parse(legacy) as Array<Partial<Turn>>;
      if (Array.isArray(turns) && turns.length > 0) {
        const normalized: Turn[] = turns
          .filter((t): t is Turn => Boolean(t.question && t.answer))
          .map((t) => ({
            id: t.id ?? makeThreadId(),
            question: t.question,
            mode: t.ultron ? "ultron" : t.deep ? "deep" : "standard",
            deep: Boolean(t.deep),
            ultron: Boolean(t.ultron),
            status: "done",
            statusText: t.statusText ?? "",
            understanding: t.understanding,
            assumptions: t.assumptions ?? [],
            agents: (t.agents ?? []).map((a) => ({ ...a, evidenceItems: a.evidenceItems ?? [] })),
            answer: t.answer,
            model: t.model,
            usage: t.usage,
          }));
        if (normalized.length) {
          return [{
            id: makeThreadId(),
            title: summarizeTitle(normalized[0]!.question),
            updatedAt: Date.now(),
            mode: normalized[normalized.length - 1]!.mode,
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
          return { ...a, sources: a.sources + event.items.length, evidenceItems: merged };
        }),
      };
    case "answer":
      return { ...turn, status: "done", answer: event.answer, model: event.model };
    case "usage":
      return { ...turn, usage: { costUsd: event.costUsd, seconds: event.seconds, models: event.models } };
    case "error":
      return { ...turn, status: "error", error: event.message };
  }
}

export function AskAgent({ storageKey }: { storageKey: string }) {
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [mode, setMode] = useState<AgentMode>("standard");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);
  const [historyQuery, setHistoryQuery] = useState("");
  const [loaded, setLoaded] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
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
  const isUltron = mode === "ultron";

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

  function selectThread(thread: ChatThread) {
    abortRef.current?.abort();
    setActiveThreadId(thread.id);
    setMode(thread.mode);
    setMobileHistoryOpen(false);
  }

  async function ask(raw?: string) {
    const question = (raw ?? input).trim();
    if (question.length < 2 || busy) return;
    setInput("");

    const runMode = mode;
    const runUltron = runMode === "ultron";
    const runDeep = runMode === "deep" || runUltron;

    const history = turns
      .filter((t) => t.answer)
      .slice(-4)
      .map((t) => ({ question: t.question, answer: `${t.answer!.headline} ${t.answer!.summary}` }));

    const turnId = `turn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newTurn: Turn = {
      id: turnId,
      question,
      mode: runMode,
      deep: runDeep,
      ultron: runUltron,
      status: "running",
      statusText: runUltron
        ? "Ultron overdrive — planning deep parallel research"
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
        body: JSON.stringify({ question, deep: runDeep, ultron: runUltron, history }),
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
    return threads.filter((t) => !q || t.title.toLowerCase().includes(q));
  }, [threads, historyQuery]);

  const groupedThreads = useMemo(() => {
    const groups: Record<"TODAY" | "YESTERDAY" | "EARLIER", ChatThread[]> = {
      TODAY: [],
      YESTERDAY: [],
      EARLIER: [],
    };
    for (const thread of filteredThreads) {
      groups[bucketForTimestamp(thread.updatedAt)].push(thread);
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
            : isUltron
              ? `Ask ${AGENT_NAME} in Ultron overdrive...`
              : `Ask ${AGENT_NAME} anything about cross-border money...`
        }
        rows={turns.length ? 2 : 3}
        aria-label={`Ask ${AGENT_NAME}`}
      />
      <div className={styles.composerFooter}>
        <div className={styles.modeGroup} role="radiogroup" aria-label="Research power mode">
          <button
            type="button"
            role="radio"
            aria-checked={mode === "standard"}
            data-active={mode === "standard"}
            className={styles.modeBtn}
            onClick={() => setMode("standard")}
          >
            <Sparkles size={13} aria-hidden />
            Standard
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={mode === "deep"}
            data-active={mode === "deep"}
            className={styles.modeBtn}
            onClick={() => setMode("deep")}
          >
            <Layers size={13} aria-hidden />
            Deep
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={mode === "ultron"}
            data-active={mode === "ultron"}
            className={`${styles.modeBtn} ${styles.modeBtnUltron}`}
            onClick={() => setMode("ultron")}
          >
            <Flame size={13} aria-hidden />
            Ultron
          </button>
        </div>

        <div className={styles.composerMeta}>
          <span className={styles.powerHint}>{MODE_COPY[mode].powerHint}</span>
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
      data-mode={mode}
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
                Ultron Overdrive
              </span>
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
                {isUltron
                  ? "Ultron overdrive engaged — deploying maximum parallel depth across Railor pricing, official docs, and Reddit reports."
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
                  {threads.slice(0, 3).map((thread) => (
                    <button
                      key={thread.id}
                      type="button"
                      className={styles.recentCard}
                      onClick={() => selectThread(thread)}
                    >
                      <span className={styles.recentCardIcon}>
                        <MessageSquare size={15} aria-hidden />
                        {thread.mode === "ultron" && <span className={styles.ultronDot} title="Ultron mode" />}
                      </span>
                      <span className={styles.recentCardTitle}>{thread.title}</span>
                      <span className={styles.recentCardTime}>{formatRelativeTime(thread.updatedAt)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <>
            <div className={styles.feedWrap}>
              <div className={styles.feed} aria-live="polite">
                {turns.map((turn) => (
                  <TurnView key={turn.id} turn={turn} onFollowUp={(q) => ask(q)} />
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

      {/* Right Chat History Sidebar (Screenshot 3 style) */}
      <aside className={styles.sidebar} aria-label="Chat history">
        <div className={styles.searchWrap}>
          <Search size={14} className={styles.searchIcon} aria-hidden />
          <input
            type="search"
            className={styles.searchInput}
            placeholder="Search chats..."
            value={historyQuery}
            onChange={(e) => setHistoryQuery(e.target.value)}
            aria-label="Search chat history"
          />
        </div>

        <div className={styles.historyScroll}>
          {filteredThreads.length === 0 ? (
            <p className={styles.historyEmpty}>
              {threads.length === 0
                ? `Your ${AGENT_NAME} research sessions will appear here.`
                : "No matching chats."}
            </p>
          ) : (
            (["TODAY", "YESTERDAY", "EARLIER"] as const).map((bucket) => {
              const items = groupedThreads[bucket];
              if (!items.length) return null;
              return (
                <div key={bucket} className={styles.historyGroup}>
                  <span className={styles.historyGroupLabel}>{bucket}</span>
                  {items.map((thread) => (
                    <div
                      key={thread.id}
                      className={styles.historyRow}
                      data-active={thread.id === activeThreadId}
                    >
                      <button
                        type="button"
                        className={styles.historySelect}
                        onClick={() => selectThread(thread)}
                      >
                        <span className={styles.historyText}>
                          <span className={styles.historyTitle}>{thread.title}</span>
                          <span className={styles.historyTime}>
                            {formatRelativeTime(thread.updatedAt)}
                            {thread.mode === "ultron" ? " · Ultron" : thread.mode === "deep" ? " · Deep" : ""}
                          </span>
                        </span>
                        <MessageSquare size={13} aria-hidden style={{ color: "var(--m-ink-soft)", flexShrink: 0 }} />
                      </button>
                      <button
                        type="button"
                        className={styles.historyDelete}
                        onClick={() => deleteThread(thread.id)}
                        aria-label={`Delete chat ${thread.title}`}
                        title="Delete chat"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Individual Turn + Siri/Jarvis & 3-Agent Parallel Timeline                  */
/* -------------------------------------------------------------------------- */

function TurnView({ turn, onFollowUp }: { turn: Turn; onFollowUp: (q: string) => void }) {
  return (
    <article className={styles.turn}>
      <div className={styles.questionRow}>
        <div className={styles.questionBubble} data-ultron={turn.ultron ? "true" : "false"}>
          {turn.ultron && (
            <div className={styles.questionModeTag}>
              <Flame size={11} aria-hidden />
              Ultron Overdrive
            </div>
          )}
          <div>{turn.question}</div>
        </div>
      </div>

      <MetabolicWork turn={turn} />

      {turn.answer && <AnswerView turn={turn} answer={turn.answer} onFollowUp={onFollowUp} />}

      {turn.error && (
        <div className={styles.errorBox} role="alert">
          <AlertTriangle size={16} aria-hidden />
          <span>{turn.error}</span>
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
          background: "#16171d",
          border: "1px solid rgba(255,255,255,0.16)",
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
        background: "rgba(59,130,246,0.22)",
        border: "1px solid rgba(96,165,250,0.4)",
        color: "#93c5fd",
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

  const runningAgents = turn.agents.filter((a) => a.state === "running").length;
  const doneAgents = turn.agents.filter((a) => a.state === "done" || a.state === "failed").length;
  const allAgentsDone = turn.agents.length > 0 && doneAgents === turn.agents.length;
  const totalSources = turn.agents.reduce((sum, a) => sum + a.sources, 0) || turn.answer?.evidence.length || 0;

  const allEvidence = useMemo(() => {
    const items = turn.agents.flatMap((a) => a.evidenceItems);
    return items.length ? items : (turn.answer?.evidence ?? []);
  }, [turn.agents, turn.answer]);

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
      {/* Step 1: Context & Plan */}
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

      {/* Step 2: 3 Parallel Agents with Live Query Bars + Proper Source Logos */}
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
                ? `Completed ${turn.agents.length} parallel research agents`
                : `Running ${Math.max(runningAgents, turn.agents.length)} agents in parallel...`}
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

      {/* Step 3: Waiting / Writing Verified Answer (Screenshot 4 bottom node) */}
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
    return (
      <section className={styles.workCard} data-ultron={turn.ultron ? "true" : "false"} aria-label={`${AGENT_NAME} thinking`}>
        <div className={styles.thinkingHeader}>
          <div className={styles.thinkingLeft}>
            <MetabolicOrbPlayer size={44} ultron={turn.ultron} phase={orbPhase} />
            <div className={styles.thinkingTitleWrap}>
              <span className={styles.thinkingShimmer}>
                {turn.ultron ? "Ultron Thinking..." : "Thinking..."}
              </span>
              <span className={styles.thinkingSub}>{turn.statusText}</span>
            </div>
          </div>

          <div className={styles.thinkingRight}>
            {turn.agents.length > 0 && (
              <MetabolicParallelWavePlayer ultron={turn.ultron} activeCount={runningAgents || turn.agents.length} />
            )}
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
/* Verified Answer Card                                                       */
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
    <span>
      {ids.map((id) => {
        const item = byId.get(id);
        return item?.url ? (
          <a
            key={id}
            href={item.url}
            target={item.url.startsWith("/") ? undefined : "_blank"}
            rel={item.url.startsWith("/") ? undefined : "noopener noreferrer"}
            className={styles.citeLink}
            title={item.title}
          >
            [{id}]
          </a>
        ) : (
          <span key={id} className={styles.citeLink} title={item?.title}>
            [{id}]
          </span>
        );
      })}
    </span>
  );
}

function ProviderBadgeName({ name }: { name: string }) {
  const resolved = resolveProviderSlug(name);
  return (
    <span className={styles.providerCell}>
      {resolved && <ProviderLogo slug={resolved.slug} name={name} size={22} localOnly className="!rounded-full" />}
      <span>{name}</span>
    </span>
  );
}

function AnswerView({
  turn,
  answer,
  onFollowUp,
}: {
  turn: Turn;
  answer: AgentAnswer;
  onFollowUp: (q: string) => void;
}) {
  const sourceVisuals = useMemo(() => collectSourceVisuals(answer.evidence), [answer.evidence]);

  return (
    <div className={styles.answerCard} data-ultron={turn.ultron ? "true" : "false"}>
      <div className={styles.answerBrandRow}>
        <span className={styles.answerBrandLeft}>
          <MetabolicLogo size={20} ultron={turn.ultron} />
          <span>{AGENT_NAME}</span>
          {turn.ultron && (
            <span className={styles.ultronBannerPill} style={{ padding: "2px 8px", fontSize: 10 }}>
              Ultron
            </span>
          )}
        </span>
        <StatusBadge status={answer.summaryStatus} />
      </div>

      <div className={styles.answerHeader}>
        <h2 className={styles.headline}>{answer.headline}</h2>
      </div>

      <p className={styles.summary}>{answer.summary}</p>

      {answer.recommendation && (
        <div className={styles.recommendationBox}>
          <div className={styles.recommendationHeader}>
            <ProviderBadgeName name={answer.recommendation.name} />
            <StatusBadge status={answer.recommendation.status} />
          </div>
          <p className={styles.recommendationText}>
            {answer.recommendation.text}
            <Cites ids={answer.recommendation.evidence} evidence={answer.evidence} />
          </p>
        </div>
      )}

      {answer.options.length > 0 && (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Provider / route</th>
                <th>Arrives</th>
                <th>Cost</th>
                <th>Speed</th>
              </tr>
            </thead>
            <tbody>
              {answer.options.map((opt, idx) => (
                <tr key={idx}>
                  <td>
                    <ProviderBadgeName name={opt.name} />
                    {opt.note && (
                      <div className={styles.optionNote}>
                        {opt.note}
                        <Cites ids={opt.evidence} evidence={answer.evidence} />
                      </div>
                    )}
                    {opt.status === "unverified" && (
                      <div style={{ marginTop: 6 }}>
                        <StatusBadge status={opt.status} />
                      </div>
                    )}
                  </td>
                  <td className={styles.numCell}>{opt.receives ?? "—"}</td>
                  <td className={styles.numCell}>{opt.cost ?? "—"}</td>
                  <td>{opt.speed ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {answer.claims.length > 0 && (
        <div className={styles.sectionBlock}>
          <h3 className={styles.sectionLabel}>Key details</h3>
          <ul className={styles.factList}>
            {answer.claims.map((claim, idx) => (
              <li key={idx}>
                {claim.text}
                <Cites ids={claim.evidence} evidence={answer.evidence} />
                {claim.status === "unverified" && (
                  <span style={{ marginLeft: 6 }}>
                    <StatusBadge status={claim.status} />
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {answer.warnings.length > 0 && (
        <div className={styles.sectionBlock}>
          <h3 className={styles.sectionLabel}>Watch out for</h3>
          <div className={styles.warningList}>
            {answer.warnings.map((warning, idx) => (
              <div key={idx} className={styles.warningItem}>
                <AlertTriangle size={15} aria-hidden style={{ marginTop: 2, flexShrink: 0 }} />
                <span>
                  {warning.text}
                  <Cites ids={warning.evidence} evidence={answer.evidence} />
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {answer.unknowns.length > 0 && (
        <div className={styles.sectionBlock}>
          <h3 className={styles.sectionLabel}>Still to confirm</h3>
          <ul className={styles.factList}>
            {answer.unknowns.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>
      )}

      {answer.evidence.length > 0 && (
        <details className={styles.sourcesBox}>
          <summary className={styles.sourcesSummary}>
            <SourceLogoStack visuals={sourceVisuals} max={6} size={18} />
            <span>
              {answer.evidence.length} verified source{answer.evidence.length === 1 ? "" : "s"}
            </span>
          </summary>
          <ul className={styles.sourcesList}>
            {answer.evidence.map((item) => {
              const visual = resolveSourceVisual(item);
              return (
                <li key={item.id} className={styles.sourceItem}>
                  <span className={styles.sourceId}>{item.id}</span>
                  <SourceAvatar visual={visual} size={20} />
                  {item.url ? (
                    <a
                      href={item.url}
                      target={item.url.startsWith("/") ? undefined : "_blank"}
                      rel={item.url.startsWith("/") ? undefined : "noopener noreferrer"}
                      className={styles.sourceTitle}
                    >
                      <span>{item.title}</span>
                      {!item.url.startsWith("/") && <ExternalLink size={11} aria-hidden />}
                    </a>
                  ) : (
                    <span className={styles.sourceTitle}>{item.title}</span>
                  )}
                  <span className={styles.sourceKind}>
                    {item.kind === "railor" ? "Railor" : item.kind === "community" ? "Reddit / forum" : item.kind}
                  </span>
                </li>
              );
            })}
          </ul>
        </details>
      )}

      {answer.followUps.length > 0 && (
        <div className={styles.followUps}>
          {answer.followUps.map((question) => (
            <button key={question} type="button" className={styles.followUpBtn} onClick={() => onFollowUp(question)}>
              {question}
            </button>
          ))}
        </div>
      )}

      {(turn.usage || answer.dropped > 0) && (
        <div className={styles.metaFoot}>
          {turn.usage && (
            <span>
              {turn.usage.seconds}s · {turn.mode === "ultron" ? "Ultron mode" : turn.mode === "deep" ? "Deep mode" : "Standard mode"}
            </span>
          )}
          {answer.dropped > 0 && (
            <span>
              {answer.dropped} unbacked claim{answer.dropped === 1 ? "" : "s"} filtered out
            </span>
          )}
        </div>
      )}
    </div>
  );
}
