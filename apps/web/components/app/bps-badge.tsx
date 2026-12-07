"use client";

import { createPortal } from "react-dom";
import { Info } from "lucide-react";
import type { FeeLevelName } from "../../lib/fee-level";
import { useChipTooltip } from "./use-chip-tooltip";
import styles from "./price-check.module.css";

export function BpsBadge({
  bps,
  level,
  detail,
}: {
  bps: number;
  level: FeeLevelName;
  detail: string;
}) {
  const { coords, chipProps } = useChipTooltip({ width: 242, height: 125, minTop: 140 });
  const formatted = bps < 0
    ? `−${Math.abs(bps).toLocaleString("en-US")}`
    : bps.toLocaleString("en-US");

  return (
    <span
      {...chipProps}
      className={styles.feeBps}
      data-fee={level}
      role="note"
      aria-label={`BPS = ${formatted}. Basis points: 1 BPS equals 0.01% of your transfer amount. ${detail}`}
    >
      <span>BPS = {formatted}</span>
      <span className={styles.bpsInfo} aria-hidden>
        <Info size={10.5} />
      </span>
      {coords && typeof document !== "undefined"
        ? createPortal(
            <div
              role="tooltip"
              className={styles.bpsDialog}
              data-fee={level}
              data-flip={coords.flip || undefined}
              style={{ left: `${coords.left}px`, top: `${coords.top}px` }}
            >
              <div className={styles.bpsDialogHead}>
                <strong>Basis points (BPS)</strong>
              </div>
              <p className={styles.bpsDialogBody}>
                1 BPS = 0.01% of your transfer (100 BPS = 1%). {detail}
              </p>
            </div>,
            document.body,
          )
        : null}
    </span>
  );
}
