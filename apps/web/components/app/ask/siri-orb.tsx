import type { CSSProperties } from "react";
import type { OrbPhase } from "./metabolic-visuals";
import styles from "./siri-orb.module.css";

/**
 * A Siri-style thinking orb: a dark glass sphere with four soft colour blobs that
 * drift, stretch and blend into each other while a halo breathes around it.
 * Pure CSS and transform-only, so the browser moves pre-painted layers on the GPU;
 * reduced-motion users get the same orb standing still.
 */
export function SiriOrb({
  size = 52,
  ultron = false,
  phase = "thinking",
  className = "",
}: {
  size?: number;
  ultron?: boolean;
  phase?: OrbPhase;
  className?: string;
}) {
  return (
    <span
      className={`${styles.orb} ${className}`}
      data-siri-orb=""
      data-ultron={ultron ? "true" : "false"}
      data-phase={phase}
      style={{ "--orb": `${size}px` } as CSSProperties}
      aria-hidden="true"
    >
      <span className={styles.halo} />
      <span className={styles.sphere}>
        <i className={`${styles.blob} ${styles.blobA}`} />
        <i className={`${styles.blob} ${styles.blobB}`} />
        <i className={`${styles.blob} ${styles.blobC}`} />
        <i className={`${styles.blob} ${styles.blobD}`} />
        <i className={styles.core} />
        <i className={styles.gloss} />
      </span>
    </span>
  );
}
