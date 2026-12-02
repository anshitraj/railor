"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowUpRight, Info, ShieldAlert, ShieldCheck, TriangleAlert } from "lucide-react";
import type { ComplianceBadgeInfo } from "@railor/core";
import styles from "./price-check.module.css";

function formatUpdatedDate(isoDate: string): string {
  const parsed = Date.parse(`${isoDate}T00:00:00Z`);
  if (!Number.isFinite(parsed)) return isoDate;
  return new Date(parsed).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function compactComplianceLabel(label: string): string {
  if (/^fema\s+compliant$/i.test(label.trim())) return "FEMA";
  return label;
}

function conciseComplianceText(badge: ComplianceBadgeInfo): string {
  if (badge.status === "compliant" && /fema/i.test(`${badge.label} ${badge.regime}`)) {
    return "Follows RBI Foreign Exchange Management Act (FEMA) rules for legal cross-border India transfers via authorized banking rails.";
  }
  const firstSentence = badge.detail.match(/^[^.!?]+[.!?]/)?.[0]?.trim();
  if (firstSentence && firstSentence.length <= 165) return firstSentence;
  return badge.detail.length > 165 ? `${badge.detail.slice(0, 162).trimEnd()}…` : badge.detail;
}

/** Corridor-scoped compliance badge (compact label + translucent frosted-glass hover tooltip). */
export function ComplianceBadge({ badge }: { badge: ComplianceBadgeInfo }) {
  const anchorRef = useRef<HTMLSpanElement | null>(null);
  const [coords, setCoords] = useState<{ left: number; top: number; flip: boolean } | null>(null);
  const shortLabel = compactComplianceLabel(badge.label);

  const open = () => {
    const rect = anchorRef.current?.getBoundingClientRect();
    if (!rect || typeof window === "undefined") return;
    const maxW = Math.min(badge.status === "compliant" ? 248 : 300, window.innerWidth - 24);
    const left = Math.min(Math.max(12, rect.left), window.innerWidth - maxW - 12);
    const flip = rect.bottom + (badge.status === "compliant" ? 130 : 190) > window.innerHeight && rect.top > 150;
    const top = flip ? rect.top - 8 : rect.bottom + 8;
    setCoords({ left, top, flip });
  };
  const close = () => setCoords(null);

  useEffect(() => {
    if (!coords) return;
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [coords]);

  const Icon = badge.status === "compliant" ? ShieldCheck : badge.status === "alert" ? TriangleAlert : ShieldAlert;

  return (
    <span
      ref={anchorRef}
      className={styles.complianceChip}
      data-status={badge.status}
      role="note"
      aria-label={`${badge.label} (${badge.regime}): ${badge.title}. ${badge.detail}`}
      onMouseEnter={open}
      onMouseLeave={close}
      onPointerDown={(event) => {
        if (event.pointerType !== "mouse") {
          event.stopPropagation();
          if (coords) close();
          else open();
        }
      }}
    >
      <Icon size={11} aria-hidden />
      <span>{shortLabel}</span>
      <span className={styles.complianceInfo} aria-hidden><Info size={10.5} /></span>
      {coords && typeof document !== "undefined"
        ? createPortal(
            <div
              role="tooltip"
              className={styles.complianceDialog}
              data-status={badge.status}
              data-flip={coords.flip || undefined}
              style={{ left: `${coords.left}px`, top: `${coords.top}px` }}
            >
              <div className={styles.complianceDialogHead}>
                <span className={styles.complianceDialogIcon} aria-hidden><Icon size={12.5} /></span>
                <strong>{badge.status === "compliant" ? badge.label : badge.title}</strong>
                {badge.status !== "compliant" ? <span className={styles.complianceRegime}>{badge.regime}</span> : null}
              </div>
              <p className={styles.complianceDialogBody}>{badge.status === "compliant" ? conciseComplianceText(badge) : badge.detail}</p>
              {badge.status !== "compliant" && badge.extra ? <p className={styles.complianceDialogExtra}>{badge.extra}</p> : null}
              {badge.status !== "compliant" ? (
                <small className={styles.complianceDialogFoot}>
                  {badge.sourceLabel} · Reviewed {formatUpdatedDate(badge.updatedAt)}
                </small>
              ) : null}
            </div>,
            document.body,
          )
        : null}
    </span>
  );
}

/** Detail-panel notice showing corridor compliance status or regulator warning with source link. */
export function ComplianceNotice({ badge }: { badge: ComplianceBadgeInfo }) {
  const Icon = badge.status === "compliant" ? ShieldCheck : TriangleAlert;
  return (
    <div className={styles.complianceNotice} data-status={badge.status}>
      <div className={styles.complianceNoticeHead}>
        <Icon size={14} aria-hidden />
        <strong>{badge.label} · {badge.title}</strong>
        <span className={styles.complianceRegime}>{badge.regime}</span>
      </div>
      <p>{badge.detail}</p>
      <a href={badge.sourceUrl} target="_blank" rel="noreferrer noopener">
        {badge.sourceLabel}<ArrowUpRight size={12} aria-hidden />
      </a>
    </div>
  );
}
