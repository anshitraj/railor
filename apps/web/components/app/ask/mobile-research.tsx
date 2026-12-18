import { Check, ChevronDown, CircleAlert, CircleCheck, Clock, Globe, MessagesSquare, Sparkle } from "lucide-react";
import Image from "next/image";
import { RailorMark } from "../../brand";
import type { Turn } from "./ask-agent";
import styles from "./mobile-research.module.css";

// The path follows the centre of the glass ribbon in its 480 × 240 artwork.
const loop = "M240 120 C304 63 377 23 415 79 C458 147 372 224 240 120 C152 51 76 47 58 124 C44 188 124 230 240 120 Z";

export function MetabolicRibbon({ loading = false, small = false }: { loading?: boolean; small?: boolean }) {
  return (
    <div className={styles.ribbon} aria-hidden="true" data-small={small} data-loading={loading}>
      {!small && <svg className={styles.waves} viewBox="0 0 500 120" preserveAspectRatio="none" fill="none" stroke="currentColor" strokeWidth=".65">
        {Array.from({ length: 9 }, (_, i) => (
          <path key={i} d={`M-5 ${12+i*7} C90 ${18+i*3},65 ${135-i*9},180 72 S356 ${139-i*11},402 77 S475 ${19+i*8},514 ${18+i*7}`} />
        ))}
      </svg>}
      <div className={styles.glass}>
        <Image src="/brand/metabolic-infinity.webp" alt="" width={480} height={240} unoptimized loading="eager" />
        {loading && (
          <svg className={styles.trace} viewBox="0 0 480 240" fill="none" stroke="white" strokeLinecap="round">
            <path d={loop} pathLength={100} strokeWidth="28" strokeDasharray="13 87" opacity=".35" />
            <path d={loop} pathLength={100} strokeWidth="7" strokeDasharray="8 92" strokeDashoffset="-5" opacity=".85" />
            <path d={loop} pathLength={100} strokeWidth="12" strokeDasharray=".1 99.9" strokeDashoffset="-13" />
          </svg>
        )}
      </div>
    </div>
  );
}

const stages = [
  { id: "plan", label: "Plan", title: "Planning your research", detail: "Identifying the currencies, payment method and requirements in your question." },
  { id: "research", label: "Research", title: "Researching your transfer", detail: "Comparing available information. Shared sources count once in the total." },
  { id: "verify", label: "Verify", title: "Checking the figures", detail: "Reviewing amounts, fees and conditions against the available sources." },
  { id: "write", label: "Write", title: "Writing your answer", detail: "Putting the findings together with supporting references." },
] as const;

const categories = [
  { id: "railor", name: "Railor Pricing Intelligence", description: "Fees and exchange rates", icon: <RailorMark size={19} /> },
  { id: "web", name: "Web research", description: "Provider terms and payout rules", icon: <Globe size={19} /> },
  { id: "community", name: "Customer experiences", description: "Reported payout issues", icon: <MessagesSquare size={19} /> },
] as const;

function sourceCount(n: number) {
  return n + (n === 1 ? " source" : " sources");
}

interface ResearchProps {
  agents: Turn["agents"];
  stage: typeof stages[number]["id"];
  sources: number;
  model: string;
  eta: string;
}

export function MobileResearch({ agents, stage, sources, model, eta }: ResearchProps) {
  const active = stages.findIndex(item => item.id === stage);
  // Several tasks can cover the same topic. Only show public categories and counts,
  // including in the expanded view. Tool labels and queries stay out of this UI.
  const rows = categories.flatMap(category => {
    const tasks = agents.filter(a => a.task.agent === category.id);
    if (!tasks.length) return [];
    const count = new Set(tasks.flatMap(t => t.evidenceItems.map(item => item.id))).size;
    const state = tasks.some(t => t.state === "running") ? "running"
      : tasks.some(t => t.state === "waiting") ? "waiting"
      : tasks.some(t => t.state === "failed") ? "incomplete" : "done";
    return [{ ...category, state, count }];
  });

  return (
    <section className={styles.research} aria-label="Metabolic research">
      <MetabolicRibbon loading />
      <h2 aria-live="polite"><span key={stage}>{stages[active]!.title}</span></h2>
      <div className={styles.meta}>
        <span><Sparkle size={16} fill="currentColor" aria-hidden />{model}</span>
        <span><Clock size={14} aria-hidden />{eta.replace("Est. ~", "About ")}</span>
      </div>
      <ol className={styles.progress} aria-label="Research stages">
        {stages.map((step, index) => (
          <li key={step.id} aria-current={step.id === stage ? "step" : undefined} data-done={index < active}>
            <i />
            {index < active && <Check size={13} aria-label="Completed" />}
            {step.label}
          </li>
        ))}
      </ol>
      <div className={styles.heading}>
        <h3>Research activity</h3>
        {sources > 0 && <span>{sourceCount(sources)} read</span>}
      </div>
      {rows.length ? (
        <ul className={styles.rows}>
          {rows.map(row => (
            <li key={row.id} data-state={row.state}>
              <span className={styles.icon} data-kind={row.id} aria-hidden>{row.icon}</span>
              <div className={styles.topic}><strong>{row.name}</strong><span>{row.description}</span></div>
              <span className={styles.status}>
                {row.state === "running" ? <><i aria-hidden />Checking</>
                  : row.state === "waiting" ? "Waiting"
                  : row.state === "incomplete" ? <><CircleAlert size={15} aria-hidden />Incomplete</>
                  : <>{sourceCount(row.count)}<CircleCheck size={16} aria-label="Complete" /></>}
              </span>
            </li>
          ))}
        </ul>
      ) : <p className={styles.planning}>Preparing the checks for your question…</p>}
      <details className={styles.details}>
        <summary><ChevronDown size={16} aria-hidden />View research details</summary>
        <p>{stages[active]!.detail}</p>
        {rows.some(row => row.state === "incomplete") && <p>Some checks could not finish. Coverage may be limited.</p>}
        {rows.some(row => row.id === "community") && <p>Customer experiences provide context. Your own payout terms may differ.</p>}
      </details>
    </section>
  );
}
