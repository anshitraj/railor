"use client";

import type { ReactNode } from "react";
import { ArrowUpRight, ChevronDown, Clock3, Crown, Database, FileText, Globe2, Layers3, ShieldCheck } from "lucide-react";
import styles from "./cost-breakdown.module.css";

export interface MethodologySourceItem {
  label: string;
  url: string;
  sublabel?: string;
}

export interface PricingMethodologyCardProps {
  sourceLabel: string;
  sourceTime: string;
  checked: ReactNode;
  expiresAt?: string | null;
  midMarketSource: string;
  primarySourceUrl?: string | null;
  primarySourceNote?: string | null;
  sources: MethodologySourceItem[];
  webEvidence?: ReactNode;
}

function cleanHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/**
 * Premium-only revamped Pricing methodology & source panel.
 * Replaces the raw link wall with structured audit tiles and clean source cards.
 */
export function PricingMethodologyCard({
  sourceLabel,
  sourceTime,
  checked,
  expiresAt,
  midMarketSource,
  primarySourceUrl,
  primarySourceNote,
  sources,
  webEvidence,
}: PricingMethodologyCardProps) {
  const seen = new Set<string>();
  const dedupedSources = sources.filter((s) => {
    if (!s.url || seen.has(s.url)) return false;
    seen.add(s.url);
    return true;
  });

  return (
    <section className={styles.methodCard} aria-label="Pricing methodology and sources">
      <details className={styles.methodDetails}>
        <summary className={styles.methodSummary}>
          <span className={styles.methodIcon} aria-hidden="true">
            <Layers3 size={16} />
          </span>
          <div className={styles.methodHeadText}>
            <div className={styles.methodTitleRow}>
              <strong>Pricing methodology &amp; source</strong>
              <span className={styles.premiumPill}>
                <Crown size={10.5} aria-hidden />
                Premium
              </span>
            </div>
            <small>{sourceTime}</small>
          </div>
          <span className={styles.methodChevron} aria-hidden="true">
            <ChevronDown size={16} />
          </span>
        </summary>

        <div className={styles.methodBody}>
          {/* 2x2 Structured Audit Metadata Grid */}
          <dl className={styles.methodMetaGrid}>
            <div className={styles.methodMetaTile}>
              <dt>
                <Database size={12} aria-hidden />
                Data status
              </dt>
              <dd>
                <span className={styles.statusChip}>{sourceLabel}</span>
              </dd>
            </div>

            <div className={styles.methodMetaTile}>
              <dt>
                <Clock3 size={12} aria-hidden />
                Schedule / source time
              </dt>
              <dd>{sourceTime}</dd>
            </div>

            <div className={styles.methodMetaTile}>
              <dt>
                <ShieldCheck size={12} aria-hidden />
                Panel checked
              </dt>
              <dd>{checked}</dd>
            </div>

            <div className={styles.methodMetaTile}>
              <dt>
                <Globe2 size={12} aria-hidden />
                Mid-market benchmark
              </dt>
              <dd>{midMarketSource}</dd>
            </div>

            {expiresAt ? (
              <div className={styles.methodMetaTile} data-wide>
                <dt>
                  <Clock3 size={12} aria-hidden />
                  Quote valid until
                </dt>
                <dd>{expiresAt}</dd>
              </div>
            ) : null}
          </dl>

          {/* Compact methodology explanation */}
          <p className={styles.methodExplainer}>
            Railor benchmarks the quoted payout against the live mid-market reference. One basis point (<strong>1 bps</strong>) equals 0.01 percentage points.
          </p>

          {!primarySourceUrl && primarySourceNote ? (
            <p className={styles.methodNote}>{primarySourceNote}</p>
          ) : null}

          {/* Clean 2-column Verified Source Cards */}
          {dedupedSources.length > 0 ? (
            <div className={styles.sourcesSection}>
              <div className={styles.sourcesHead}>
                <span>Verified first-party sources</span>
                <small>{dedupedSources.length} {dedupedSources.length === 1 ? "source" : "sources"}</small>
              </div>
              <div className={styles.sourcesGrid}>
                {dedupedSources.map((item) => {
                  const host = cleanHostname(item.url);
                  return (
                    <a
                      key={item.url}
                      href={item.url}
                      target="_blank"
                      rel="noreferrer noopener"
                      className={styles.sourceCard}
                    >
                      <span className={styles.sourceCardIcon} aria-hidden="true">
                        <FileText size={13} />
                      </span>
                      <span className={styles.sourceCardText}>
                        <strong>{item.label}</strong>
                        <small>{item.sublabel || host || "External source"}</small>
                      </span>
                      <ArrowUpRight size={13} className={styles.sourceCardArrow} aria-hidden="true" />
                    </a>
                  );
                })}
              </div>
            </div>
          ) : null}

          {webEvidence ? <div className={styles.methodEvidence}>{webEvidence}</div> : null}
        </div>
      </details>
    </section>
  );
}
