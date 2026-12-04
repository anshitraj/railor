"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUp, BadgeCheck, CircleAlert, CircleHelp, Database, Globe2, Loader2, MessagesSquare, Newspaper, Sparkles, Square, TrendingUp, TriangleAlert } from "lucide-react";
import type { AgentAnswer, AgentEvent, AgentTask, AnswerItem } from "../../../lib/agent/engine";
import type { EvidenceKind, PublicEvidence } from "../../../lib/agent/evidence";
import { AGENT_NAME, AGENT_TAGLINE } from "../../../lib/agent/brand";
import styles from "./ask-agent.module.css";

type AgentState = { task: AgentTask; state: "start" | "done" | "failed"; summary?: string; tools: string[]; sources: number };
type Usage = Extract<AgentEvent, { type: "usage" }>;

interface Turn {
  id: string;
  question: string;
  deep: boolean;
  status: "running" | "done" | "error" | "stopped";
  statusText: string;
  understanding?: string;
  assumptions: string[];
  agents: AgentState[];
  answer?: AgentAnswer;
  model?: string;
  usage?: Usage;
  error?: string;
}

const EXAMPLES = [
  "I'm a freelancer in India. Cheapest way for my US client to pay me $1,700?",
  "Is Wise still a good option for receiving money in India? What are people saying?",
  "Send 2,000 GBP to India for family: who gives the most rupees, and how fast?",
  "Best way to cash out 5,000 USDT on Tron to an Indian bank account?",
  "Which providers can pay a supplier in Nigeria in NGN from a UAE company?",
  "Has the USD to INR rate been rising? Should I convert now or wait?",
];

const AGENT_ICON = { railor: Database, web: Globe2, community: MessagesSquare } as const;
const AGENT_LABEL = { railor: "Railor data", web: "Web research", community: "Reddit & forums" } as const;
const KIND_LABEL: Record<EvidenceKind, string> = { railor: "Railor verified", official: "Provider's site", market: "Market rate", news: "News", web: "Web", community: "Reddit / forum" };
const KIND_ICON: Record<EvidenceKind, typeof Database> = { railor: Database, official: BadgeCheck, market: TrendingUp, news: Newspaper, web: Globe2, community: MessagesSquare };

const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now() + Math.random()));

function historyFor(turns: Turn[]) {
  return turns.filter((turn) => turn.status === "done" && turn.answer).slice(-4).map((turn) => ({
    question: turn.question,
    answer: [turn.answer!.headline, turn.answer!.summary, ...turn.answer!.options.map((o) => `${o.name}: ${[o.receives, o.cost, o.speed].filter(Boolean).join(", ")}`)].join("\n").slice(0, 3_500),
  }));
}

export function AskAgent({ storageKey }: { storageKey: string }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [deep, setDeep] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const bottom = useRef<HTMLDivElement | null>(null);
  const running = turns.some((turn) => turn.status === "running");

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? "[]") as Turn[];
      if (Array.isArray(saved)) setTurns(saved.filter((turn) => turn.status === "done"));
    } catch { /* a corrupt history starts fresh */ }
  }, [storageKey]);

  useEffect(() => {
    if (running) return;
    try { localStorage.setItem(storageKey, JSON.stringify(turns.filter((turn) => turn.status === "done").slice(-12))); } catch { /* storage full */ }
  }, [turns, running, storageKey]);

  const update = useCallback((id: string, change: (turn: Turn) => Turn) => setTurns((all) => all.map((turn) => (turn.id === id ? change(turn) : turn))), []);

  const ask = useCallback(async (question: string) => {
    const text = question.trim();
    if (!text || running) return;
    const id = newId();
    const history = historyFor(turns);
    setTurns((all) => [...all, { id, question: text, deep, status: "running", statusText: "Starting", assumptions: [], agents: [] }]);
    setDraft("");
    requestAnimationFrame(() => bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" }));
    const abort = new AbortController();
    controller.current = abort;

    const apply = (event: AgentEvent | { type: "ready" }) => update(id, (turn) => {
      switch (event.type) {
        case "status": return { ...turn, statusText: event.text };
        case "plan": return { ...turn, understanding: event.understanding, assumptions: event.assumptions, agents: event.tasks.map((task) => ({ task, state: "start", tools: [], sources: 0 })), statusText: event.tasks.length ? `${event.tasks.length} agent${event.tasks.length === 1 ? "" : "s"} researching` : "Answering" };
        case "agent": return { ...turn, agents: turn.agents.map((a) => (a.task.id === event.task ? { ...a, state: event.state, summary: event.summary ?? a.summary } : a)) };
        case "tool": return { ...turn, agents: turn.agents.map((a) => (a.task.id === event.task ? { ...a, tools: [...a.tools, event.label].slice(-12) } : a)) };
        case "evidence": return { ...turn, agents: turn.agents.map((a) => (a.task.id === event.task ? { ...a, sources: a.sources + event.items.length } : a)) };
        case "answer": return { ...turn, answer: event.answer, model: event.model, status: "done", statusText: "Done" };
        case "usage": return { ...turn, usage: event };
        case "error": return { ...turn, status: "error", error: event.message };
        default: return turn;
      }
    });

    try {
      const response = await fetch("/api/agent", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: text, deep, history }),
        signal: abort.signal,
      });
      if (!response.ok || !response.body) {
        const body = (await response.json().catch(() => ({}))) as { error?: string };
        update(id, (turn) => ({ ...turn, status: "error", error: body.error ?? "The agent is unavailable right now." }));
        return;
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let split: number;
        while ((split = buffer.indexOf("\n\n")) >= 0) {
          const block = buffer.slice(0, split);
          buffer = buffer.slice(split + 2);
          for (const line of block.split("\n")) {
            if (!line.startsWith("data: ")) continue;
            try { apply(JSON.parse(line.slice(6))); } catch { /* skip a malformed event */ }
          }
        }
      }
      update(id, (turn) => (turn.status === "running" ? { ...turn, status: "error", error: "The connection closed before the answer arrived. Try again." } : turn));
    } catch {
      update(id, (turn) => (turn.status === "running" ? { ...turn, status: abort.signal.aborted ? "stopped" : "error", error: abort.signal.aborted ? "Stopped." : "The connection dropped. Try again." } : turn));
    } finally {
      controller.current = null;
    }
  }, [deep, running, turns, update]);

  const empty = turns.length === 0;

  return (
    <div className={styles.page} data-empty={empty || undefined}>
      {empty ? (
        <header className={styles.hero}>
          <span className={styles.mark} aria-hidden><Sparkles size={22} /></span>
          <h1>Meet {AGENT_NAME}</h1>
          <p>{AGENT_TAGLINE}</p>
        </header>
      ) : (
        <div className={styles.thread}>
          {turns.map((turn) => <TurnView key={turn.id} turn={turn} onAsk={ask} />)}
          <div ref={bottom} />
        </div>
      )}

      <form className={styles.composer} onSubmit={(event) => { event.preventDefault(); void ask(draft); }}>
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void ask(draft); } }}
          placeholder={empty ? "Ask anything about sending or receiving money across borders…" : "Ask a follow-up…"}
          rows={empty ? 3 : 1}
          maxLength={2_000}
          aria-label={`Ask ${AGENT_NAME}`}
        />
        <div className={styles.composerBar}>
          <label className={styles.deep} title="Each agent researches longer and the answer is written with more thought. Slower; costs about three questions.">
            <input type="checkbox" checked={deep} onChange={(event) => setDeep(event.target.checked)} disabled={running} />
            <span>Deep research</span>
          </label>
          {running ? (
            <button type="button" className={styles.send} onClick={() => controller.current?.abort()} aria-label="Stop"><Square size={16} /></button>
          ) : (
            <button type="submit" className={styles.send} disabled={!draft.trim()} aria-label="Ask"><ArrowUp size={18} /></button>
          )}
        </div>
      </form>

      {empty ? (
        <div className={styles.examples}>
          {EXAMPLES.map((example) => <button key={example} type="button" onClick={() => void ask(example)}>{example}</button>)}
        </div>
      ) : null}
    </div>
  );
}

function TurnView({ turn, onAsk }: { turn: Turn; onAsk: (question: string) => void }) {
  return (
    <article className={styles.turn}>
      <p className={styles.question}>{turn.question}{turn.deep ? <span className={styles.deepTag}>Deep</span> : null}</p>
      <Work turn={turn} />
      {turn.answer ? <AnswerView answer={turn.answer} turnId={turn.id} onAsk={onAsk} /> : null}
      {turn.error ? <p className={styles.error}><CircleAlert size={16} /> {turn.error}</p> : null}
      {turn.usage && turn.status === "done" ? (
        <p className={styles.meta}>
          {turn.usage.seconds}s · {turn.agents.length} agent{turn.agents.length === 1 ? "" : "s"} · {turn.agents.reduce((n, a) => n + a.sources, 0)} sources read · ~${turn.usage.costUsd.toFixed(2)} · {turn.model}
        </p>
      ) : null}
    </article>
  );
}

function Work({ turn }: { turn: Turn }) {
  const live = turn.status === "running";
  const [open, setOpen] = useState(false);
  if (!live && !turn.agents.length) return null;
  const body = (
    <>
      {turn.understanding ? <p className={styles.understanding}>{turn.understanding}</p> : null}
      {turn.assumptions.length ? (
        <ul className={styles.assumptions}>{turn.assumptions.map((a) => <li key={a}>Assumed: {a}</li>)}</ul>
      ) : null}
      {turn.agents.length ? (
        <div className={styles.lanes}>
          {turn.agents.map((agent) => {
            const Icon = AGENT_ICON[agent.task.agent];
            return (
              <section key={agent.task.id} className={styles.lane} data-state={agent.state}>
                <header>
                  <Icon size={15} />
                  <strong>{AGENT_LABEL[agent.task.agent]}</strong>
                  <span className={styles.laneState}>{agent.state === "start" ? <Loader2 size={13} className={styles.spin} /> : agent.state === "done" ? `${agent.sources} sources` : "stopped"}</span>
                </header>
                <p className={styles.goal}>{agent.task.goal}</p>
                {agent.tools.length ? <ul className={styles.tools}>{agent.tools.slice(live ? -4 : -12).map((tool, index) => <li key={`${tool}-${index}`}>{tool}</li>)}</ul> : null}
              </section>
            );
          })}
        </div>
      ) : null}
    </>
  );
  if (live) {
    return (
      <div className={styles.work}>
        <p className={styles.status}><Loader2 size={15} className={styles.spin} /> {turn.statusText}</p>
        {body}
      </div>
    );
  }
  return (
    <details className={styles.workDone} open={open} onToggle={(event) => setOpen((event.target as HTMLDetailsElement).open)}>
      <summary>How {AGENT_NAME} researched this</summary>
      {body}
    </details>
  );
}

function Cite({ ids, index, turnId }: { ids: string[]; index: Map<string, number>; turnId: string }) {
  const numbers = ids.map((id) => index.get(id)).filter((n): n is number => typeof n === "number");
  if (!numbers.length) return null;
  return <span className={styles.cites}>{numbers.map((n) => <a key={n} href={`#src-${turnId}-${n}`}>{n}</a>)}</span>;
}

function Check({ item }: { item: Pick<AnswerItem, "status"> }) {
  if (item.status === "verified") return <span className={styles.check} data-status="verified" title="Every figure matches the cited source"><BadgeCheck size={13} /> Checked</span>;
  if (item.status === "unverified") return <span className={styles.check} data-status="unverified" title="A figure here was not found in the cited source"><TriangleAlert size={13} /> Not confirmed</span>;
  return null;
}

function AnswerView({ answer, turnId, onAsk }: { answer: AgentAnswer; turnId: string; onAsk: (question: string) => void }) {
  const index = new Map(answer.evidence.map((e, i) => [e.id, i + 1]));
  return (
    <div className={styles.answer}>
      <h2 className={styles.headline}>{answer.headline}</h2>
      <p className={styles.summary}>{answer.summary}</p>
      {answer.summaryStatus === "unverified" ? <p className={styles.note}><TriangleAlert size={13} /> A figure in this summary was not found in any source. Rely on the checked rows below.</p> : null}

      {answer.recommendation ? (
        <div className={styles.recommendation}>
          <span>Best fit</span>
          <strong>{answer.recommendation.name}</strong>
          <p>{answer.recommendation.text} <Cite ids={answer.recommendation.evidence} index={index} turnId={turnId} /></p>
        </div>
      ) : null}

      {answer.options.length ? (
        <div className={styles.options}>
          {answer.options.map((option, i) => (
            <div key={`${option.name}-${i}`} className={styles.option} data-first={i === 0 || undefined}>
              <div className={styles.optionHead}>
                <strong>{option.name}</strong>
                <Check item={option} />
              </div>
              <dl>
                {option.receives ? <div><dt>Arrives</dt><dd>{option.receives}</dd></div> : null}
                {option.cost ? <div><dt>Cost</dt><dd>{option.cost}</dd></div> : null}
                {option.speed ? <div><dt>Speed</dt><dd>{option.speed}</dd></div> : null}
              </dl>
              {option.note ? <p>{option.note}</p> : null}
              <Cite ids={option.evidence} index={index} turnId={turnId} />
            </div>
          ))}
        </div>
      ) : null}

      {answer.warnings.length ? (
        <ul className={styles.warnings}>
          {answer.warnings.map((w, i) => <li key={i}><TriangleAlert size={15} /><span>{w.text} <Cite ids={w.evidence} index={index} turnId={turnId} /></span></li>)}
        </ul>
      ) : null}

      {answer.claims.length ? (
        <ul className={styles.claims}>
          {answer.claims.map((c, i) => <li key={i}><span>{c.text} <Cite ids={c.evidence} index={index} turnId={turnId} /></span><Check item={c} /></li>)}
        </ul>
      ) : null}

      {answer.unknowns.length ? (
        <div className={styles.unknowns}>
          <strong><CircleHelp size={14} /> Still unknown</strong>
          <ul>{answer.unknowns.map((u) => <li key={u}>{u}</li>)}</ul>
        </div>
      ) : null}

      {answer.evidence.length ? <Sources evidence={answer.evidence} turnId={turnId} /> : null}

      {answer.followUps.length ? (
        <div className={styles.followUps}>
          {answer.followUps.map((q) => <button key={q} type="button" onClick={() => onAsk(q)}>{q}</button>)}
        </div>
      ) : null}
    </div>
  );
}

function Sources({ evidence, turnId }: { evidence: PublicEvidence[]; turnId: string }) {
  return (
    <details className={styles.sources}>
      <summary>{evidence.length} source{evidence.length === 1 ? "" : "s"}</summary>
      <ol>
        {evidence.map((e, i) => {
          const Icon = KIND_ICON[e.kind];
          const title = e.url ? (e.url.startsWith("/") ? <Link href={e.url}>{e.title}</Link> : <a href={e.url} target="_blank" rel="noreferrer noopener">{e.title}</a>) : <span>{e.title}</span>;
          return (
            <li key={e.id} id={`src-${turnId}-${i + 1}`}>
              <span className={styles.sourceKind} data-kind={e.kind}><Icon size={12} /> {KIND_LABEL[e.kind]}</span>
              {title}
              {e.observedAt ? <time>{e.observedAt.slice(0, 10)}</time> : null}
            </li>
          );
        })}
      </ol>
    </details>
  );
}
