import type { JSX } from "react";
import { ArrowDown, ArrowUpRight, Globe2, Landmark, Wallet } from "lucide-react";
import { CurrencyLogo } from "../../marketing/currency-logo";
import { NetworkLogo } from "../../marketing/network-logo";
import { ProviderLogo } from "../provider-logo";
import { safeHttpUrl, type ProviderFlowNode, type ProviderFlowSpec } from "./provider-article";
import styles from "./provider-flow-diagram.module.css";

function basisToneClass(basisLabel: string): string {
  const lower = basisLabel.trim().toLowerCase();
  if (lower.includes("live") || lower.includes("verified")) return styles.basisOk ?? "";
  if (lower.includes("partial")) return styles.basisWarn ?? "";
  return styles.basisNeutral ?? "";
}

function centerBadgeToneClass(basisLabel: string): string {
  const lower = basisLabel.trim().toLowerCase();
  if (lower.includes("live") || lower.includes("verified")) return styles.centerBadgeOk ?? "";
  if (lower.includes("partial")) return styles.centerBadgeWarn ?? "";
  return styles.centerBadgeAccent ?? "";
}

function FallbackNodeIcon({ eyebrow }: { eyebrow: string }): JSX.Element {
  const upper = eyebrow.toUpperCase();
  if (upper.includes("WALLET") || upper.includes("ON-CHAIN")) {
    return <Wallet size={13} strokeWidth={1.85} aria-hidden="true" />;
  }
  if (upper.includes("BANK")) {
    return <Landmark size={13} strokeWidth={1.85} aria-hidden="true" />;
  }
  return <Globe2 size={13} strokeWidth={1.85} aria-hidden="true" />;
}

function EndpointNode({ node }: { node: ProviderFlowNode }): JSX.Element {
  const tickers = node.currencies.slice(0, 3);
  return (
    <div className={styles.node}>
      <div className={styles.logoStack}>
        {tickers.length > 0 ? (
          tickers.map((symbol) => (
            <span key={symbol} className={styles.logoBadge}>
              <CurrencyLogo symbol={symbol} size={22} />
            </span>
          ))
        ) : (
          <span className={styles.logoFallback} aria-hidden="true">
            <FallbackNodeIcon eyebrow={node.eyebrow} />
          </span>
        )}
      </div>
      <div className={styles.nodeBody}>
        <span className={styles.nodeEyebrow}>{node.eyebrow}</span>
        <span className={styles.nodeTitle}>{node.title}</span>
        <span className={styles.nodeSubtitle} title={node.subtitle}>
          {node.subtitle}
        </span>
      </div>
    </div>
  );
}

function FlowConnector({
  label,
  networkSlug,
  dashed,
}: {
  label: string;
  networkSlug?: string | null;
  dashed?: boolean;
}): JSX.Element {
  return (
    <div className={styles.connector}>
      <span className={styles.connectorArrowMobile} aria-hidden="true">
        <ArrowDown size={14} strokeWidth={1.9} />
      </span>
      <span className={styles.connectorChip} title={label}>
        {networkSlug ? (
          <span className={styles.networkIcon}>
            <NetworkLogo slug={networkSlug} size={13} />
          </span>
        ) : null}
        <span className={styles.connectorChipText}>{label}</span>
      </span>
      <span className={styles.connectorLineDesktop} aria-hidden="true">
        <svg
          className={styles.lineSvg}
          viewBox="0 0 96 12"
          preserveAspectRatio="none"
          fill="none"
        >
          <line
            x1="0"
            y1="6"
            x2="88"
            y2="6"
            stroke="currentColor"
            strokeWidth="1.35"
            strokeOpacity="0.48"
            strokeDasharray={dashed ? "4 3.5" : undefined}
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <svg
          width="8"
          height="12"
          viewBox="0 0 8 12"
          fill="none"
          style={{ flex: "none", marginLeft: -2 }}
        >
          <path
            d="M1.25 2L6.25 6L1.25 10"
            stroke="currentColor"
            strokeWidth="1.45"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity="0.65"
          />
        </svg>
      </span>
    </div>
  );
}

/**
 * Clean 3-node editorial money-flow diagram synthesized from a provider's recorded
 * `ProviderFlowSpec`. Collapses gracefully to a vertical 3-step stack on narrow views.
 */
export function ProviderFlowDiagram({
  slug,
  name,
  hasWordmark,
  spec,
}: {
  slug: string;
  name: string;
  hasWordmark?: boolean;
  spec: ProviderFlowSpec;
}): JSX.Element {
  const safeSourceUrl = safeHttpUrl(spec.sourceRef?.url);
  const isDashedInbound =
    spec.basisLabel.toLowerCase().includes("survey") ||
    spec.basisLabel.toLowerCase().includes("directory") ||
    Boolean(spec.inboundNetwork);

  return (
    <figure className={styles.frame} aria-label={spec.caption}>
      <div className={styles.header}>
        <div className={styles.headingGroup}>
          <span className={styles.kicker}>HOW IT WORKS</span>
          <figcaption className={styles.caption}>{spec.caption}</figcaption>
        </div>
        <span className={`${styles.basisPill} ${basisToneClass(spec.basisLabel)}`}>
          <span className={styles.basisDot} aria-hidden="true" />
          {spec.basisLabel}
        </span>
      </div>

      <div className={styles.track}>
        <EndpointNode node={spec.source} />

        <FlowConnector
          label={spec.inboundLabel}
          networkSlug={spec.inboundNetwork}
          dashed={isDashedInbound}
        />

        <div
          className={styles.nodeCenter}
          data-has-wordmark={hasWordmark ? "true" : undefined}
        >
          <ProviderLogo slug={slug} name={name} size={38} loading="eager" />
          <span className={styles.centerName}>{name}</span>
          <span
            className={`${styles.centerBadge} ${centerBadgeToneClass(spec.basisLabel)}`}
            title={spec.centerBadge}
          >
            {spec.centerBadge}
          </span>
          <span className={styles.centerSublabel} title={spec.centerSublabel}>
            {spec.centerSublabel}
          </span>
        </div>

        <FlowConnector
          label={spec.outboundLabel}
          dashed={spec.basisLabel.toLowerCase().includes("survey")}
        />

        <EndpointNode node={spec.destination} />
      </div>

      <div className={styles.footer}>
        <p className={styles.disclaimer}>
          Generated from Railor&apos;s recorded data — confirm final terms directly.
        </p>
        {safeSourceUrl && spec.sourceRef ? (
          <a
            href={safeSourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.sourceLink}
          >
            <span>{spec.sourceRef.domain}</span>
            {spec.sourceRef.refNum ? (
              <span className={styles.sourceRefNum}>[{spec.sourceRef.refNum}]</span>
            ) : null}
            <ArrowUpRight size={12} strokeWidth={1.9} aria-hidden="true" />
          </a>
        ) : null}
      </div>
    </figure>
  );
}
