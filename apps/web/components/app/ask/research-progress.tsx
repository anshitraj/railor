import { ChevronDown, CircleAlert, CircleCheck, Clock, Globe, MessagesSquare } from "lucide-react";
import Image from "next/image";
import { RailorMark } from "../../brand";
import { ProviderLogo } from "../provider-logo";
import type { Turn } from "./ask-agent";
import styles from "./research-progress.module.css";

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

const titles = {
  plan: "Planning your research",
  research: "Researching your transfer",
  verify: "Checking the figures",
  write: "Finalizing your answer",
};

const categories = [
  { id: "railor", name: "Railor Pricing Intelligence", icon: <RailorMark size={17} /> },
  { id: "web", name: "Web research", icon: <Globe size={16} /> },
  { id: "community", name: "Customer experiences", icon: <MessagesSquare size={16} /> },
];

function sourceCount(n: number) {
  return n + (n === 1 ? " source" : " sources");
}

function SourceSummary({ agents, sources }: { agents: Turn["agents"]; sources: number }) {
  // Keep tool calls, queries and task names out of the visible and expanded states.
  const rows = categories.flatMap(category => {
    const tasks = agents.filter(a => a.task.agent === category.id);
    if (!tasks.length) return [];
    const count = new Set(tasks.flatMap(t => t.evidenceItems.map(item => item.id))).size;
    const state = tasks.some(t => t.state === "running") ? "running"
      : tasks.some(t => t.state === "waiting") ? "waiting"
      : tasks.some(t => t.state === "failed") ? "incomplete" : "done";
    return [{ ...category, state, count }];
  });
  if (!rows.length) return null;
  const incomplete = rows.some(row => row.state === "incomplete");
  const pending = rows.some(row => row.state === "running" || row.state === "waiting");

  return (
    <details className={styles.details}>
      <summary>
        <span className={styles.stack} aria-hidden>
          {rows.map(row => <span className={styles.icon} key={row.id} data-kind={row.id}>{row.icon}</span>)}
        </span>
        {sources ? `${sourceCount(sources)} read` : pending ? "Checking sources" : "No sources found"}
        {incomplete && <CircleAlert size={15} className={styles.warning} aria-label="Some checks incomplete" />}
        <ChevronDown className={styles.chevron} size={16} aria-hidden />
      </summary>
      <ul className={styles.rows}>
        {rows.map(row => (
          <li key={row.id}>
            <span className={styles.icon} data-kind={row.id} aria-hidden>{row.icon}</span>
            <span>{row.name}</span>
            <span className={styles.status} data-state={row.state}>
              {row.state === "running" ? "Checking" : row.state === "waiting" ? "Waiting"
                : row.state === "incomplete" ? "Incomplete"
                : <>{sourceCount(row.count)}<CircleCheck size={15} aria-label="Complete" /></>}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}

function PayoutPreview({ preview }: { preview: NonNullable<Turn["preview"]> }) {
  // Preserve the comparison's order. An early quote isn't a final recommendation.
  const options = preview.options.filter(option => option.receives && option.status === "verified"
    && option.evidence.some(id => preview.evidence.some(item => item.id === id))).slice(0, 3);
  if (!options.length) return null;
  const showFees = options.some(option => option.fee);
  return (
    <table className={styles.preview} aria-label="Preliminary provider payouts">
      <thead>
        <tr>
          <th scope="col">Payout preview</th>
          {showFees && <th scope="col" className={styles.fee}>Fee</th>}
          <th scope="col">Recipient gets</th>
        </tr>
      </thead>
      <tbody>
        {options.map((option, index) => (
          <tr key={`${option.slug ?? option.name}-${index}`}>
            <th scope="row">
              <span className={styles.provider}>
                <ProviderLogo slug={option.slug || option.name.toLowerCase()} name={option.name} size={25} loading="eager" />
                <span>{option.name}{option.note?.startsWith("First-transfer promo") && <small>First transfer only</small>}</span>
              </span>
            </th>
            {showFees && <td className={styles.fee}>{option.fee?.replace(/ \([\d.]+%\)$/, "") || "—"}</td>}
            <td>{option.receives}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

interface ResearchProps {
  agents: Turn["agents"];
  preview?: Turn["preview"];
  stage: keyof typeof titles;
  sources: number;
  model: string;
  eta: string;
  ultron?: boolean;
}

export function ResearchProgress({ agents, preview, stage, sources, model, eta, ultron = false }: ResearchProps) {
  return (
    <section className={styles.research} aria-label="Metabolic research" data-ultron={ultron}>
      <div className={styles.header}>
        <MetabolicRibbon loading small />
        <div className={styles.title}>
          <h2 role="status"><span key={stage}>{titles[stage]}</span></h2>
          <div className={styles.meta}>
            <span>{model}</span>
            <span><Clock size={13} aria-hidden />{eta.replace("Est. ~", "About ")}</span>
          </div>
        </div>
      </div>
      <div className={styles.sweep} aria-hidden />
      {preview && <PayoutPreview preview={preview} />}
      <SourceSummary agents={agents} sources={sources} />
    </section>
  );
}
