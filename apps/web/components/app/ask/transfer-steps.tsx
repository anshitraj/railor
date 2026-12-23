import { ChevronDown, ExternalLink } from "lucide-react";
import type { TransferGuide } from "./transfer-guide";
import styles from "./transfer-steps.module.css";

export function TransferSteps({ guide }: { guide: TransferGuide }) {
  return (
    <details className={styles.guide} onToggle={event => {
      const panel = event.currentTarget;
      if (panel.open) panel.scrollIntoView({ block: "nearest", inline: "nearest" });
    }}>
      <summary>
        <span>How to send with {guide.provider}</span>
        <ChevronDown size={16} aria-hidden />
      </summary>
      <ol>
        {guide.steps.map((step, index) => (
          <li key={step}><span aria-hidden>{index + 1}</span>{step}</li>
        ))}
      </ol>
      <div className={styles.sources}>
        <span>Official {guide.provider} help</span>
        {guide.sources.map(([label, href]) => (
          <a key={href} href={href} target="_blank" rel="noopener noreferrer">
            {label}<ExternalLink size={12} aria-hidden />
          </a>
        ))}
      </div>
    </details>
  );
}
