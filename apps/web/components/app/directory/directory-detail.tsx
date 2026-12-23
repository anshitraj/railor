"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState, type JSX, type ReactNode } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  ExternalLink,
  Scale,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import type {
  DirectoryCryptoVenue,
  DirectoryDbFee,
  DirectoryDbLimit,
  DirectoryDetailRecord,
  DirectoryRouteRecord,
} from "../../../lib/provider-directory-types";
import { CurrencyLogo } from "../../marketing/currency-logo";
import { NetworkLogo } from "../../marketing/network-logo";
import { ProviderLogo } from "../provider-logo";
import { ProviderWordmark } from "../provider-wordmark";
import {
  buildProviderArticle,
  formatUtcDate,
  hostLabel,
  safeHttpUrl,
  type ArticleCitation,
  type PartialScheduleNotice,
} from "./provider-article";
import { ProviderFlowDiagram } from "./provider-flow-diagram";
import { RailorSwapCard, buildConverterHref } from "./railor-swap-card";
import { TransferLimits } from "../../price/provider-summary";
import summaryUi from "../../price/provider-summary.module.css";
import { extractTransferLimits } from "../../../lib/format-provider-facts";
import { providerFacts } from "../../../lib/provider-facts";
import { providerActionHref } from "../../../lib/provider-go";
import styles from "./directory-detail.module.css";

const KNOWN_NETWORK_SLUGS = new Set([
  "base",
  "ethereum",
  "polygon",
  "arbitrum",
  "solana",
  "tron",
  "avalanche",
  "optimism",
  "bnb-chain",
  "celo",
  "stellar",
  "ton",
  "arc",
  "plasma",
  "tempo",
]);

const KNOWN_ASSET_SYMBOLS = new Set([
  "USDC",
  "USDT",
  "EURC",
  "PYUSD",
  "GUSD",
  "RLUSD",
  "FDUSD",
  "AED",
]);

const CRYPTO_VENUE_KIND_LABELS: Readonly<Record<DirectoryCryptoVenue["kind"], string>> = {
  global_cashout: "Global cash-out exchange",
  india_exchange: "India exchange",
  partner_ramp: "Partner ramp",
};

const INITIAL_ROUTES = 6;
const INITIAL_WB_SAMPLES = 6;
const INITIAL_SOURCES = 6;
const ROUTE_SEARCH_THRESHOLD = 10;
const MAX_RELATED_PROVIDERS = 6;

function toNetworkLogoSlug(label: string): string {
  const key = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  if (
    key === "bnb" ||
    key === "bsc" ||
    key === "binance-smart-chain" ||
    key === "bnb-smart-chain"
  ) {
    return "bnb-chain";
  }
  if (key.startsWith("arbitrum")) return "arbitrum";
  if (key.startsWith("optimism") || key === "op-mainnet") return "optimism";
  if (key.startsWith("polygon") || key === "matic") return "polygon";
  if (key.startsWith("avalanche") || key === "avax") return "avalanche";
  if (key.startsWith("ethereum") || key === "eth") return "ethereum";
  if (key.startsWith("solana")) return "solana";
  if (key.startsWith("stellar")) return "stellar";
  if (key.startsWith("tron") || key === "trx") return "tron";
  if (key.startsWith("ton")) return "ton";
  if (key.startsWith("base")) return "base";
  if (key.startsWith("celo")) return "celo";
  if (key.startsWith("arc")) return "arc";
  if (key.startsWith("plasma")) return "plasma";
  if (key.startsWith("tempo")) return "tempo";
  return key;
}

function safeInternalHref(href: string | null | undefined, fallback: string): string {
  if (!href) return fallback;
  const trimmed = href.trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;
  return fallback;
}

function formatBps(bps: number | null): string | null {
  if (bps === null || !Number.isFinite(bps)) return null;
  const pct = bps / 100;
  const label = pct % 1 === 0 ? pct.toFixed(0) : pct.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
  return `${label}%`;
}

function formatPct(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return `${value.toFixed(2)}%`;
}

function formatFixedFee(fee: DirectoryDbFee): string {
  if (!fee.fixedAmount) return "—";
  return fee.fixedCurrency ? `${fee.fixedAmount} ${fee.fixedCurrency}` : fee.fixedAmount;
}

function formatLimitRange(limit: DirectoryDbLimit): string {
  const cur = limit.currency ? ` ${limit.currency}` : "";
  if (limit.minAmount && limit.maxAmount) {
    return `${limit.minAmount}–${limit.maxAmount}${cur}`;
  }
  if (limit.minAmount) return `Min ${limit.minAmount}${cur}`;
  if (limit.maxAmount) return `Up to ${limit.maxAmount}${cur}`;
  return "—";
}

function formatPeriodicLimit(limit: DirectoryDbLimit): string {
  const cur = limit.currency ? ` ${limit.currency}` : "";
  const parts: string[] = [];
  if (limit.dailyMax) parts.push(`${limit.dailyMax}${cur} / day`);
  if (limit.monthlyMax) parts.push(`${limit.monthlyMax}${cur} / mo`);
  return parts.length > 0 ? parts.join(" · ") : "—";
}

function buildRouteCompareHref(
  route: DirectoryRouteRecord,
  record: DirectoryDetailRecord,
): string | null {
  const from = route.fromCurrency?.trim().toUpperCase();
  const to = route.toCurrency?.trim().toUpperCase();
  const asset = route.asset?.trim().toUpperCase();

  if ((asset === "USDC" || asset === "USDT") && to && to !== asset) {
    return buildConverterHref({
      mode: "stablecoin",
      from: asset,
      to,
      dest: to,
      asset,
      network: route.network ?? record.converterDefaults.network ?? "base",
      amount: record.converterDefaults.amount,
      profile: record.converterDefaults.profile,
      direction: "send",
    });
  }

  if (
    from &&
    to &&
    from !== to &&
    from !== "USDC" &&
    from !== "USDT" &&
    /^[A-Z]{3}$/.test(from) &&
    /^[A-Z]{3}$/.test(to)
  ) {
    return buildConverterHref({
      mode: "fiat",
      from,
      to,
      amount: record.converterDefaults.amount,
      profile: record.converterDefaults.profile,
      direction: record.converterDefaults.direction,
      providerSlug: record.slug,
    });
  }

  return null;
}

function splitCorridorTokens(corridor: string): [string, string] | null {
  const match = /^(.+?)\s*(?:->|\u2192)\s*(.+)$/.exec(corridor.trim());
  if (!match) return null;
  return [(match[1] ?? "").trim(), (match[2] ?? "").trim()];
}

function stripTrailingColon(label: string): string {
  return label.trim().replace(/:$/, "");
}

function InlineCitations({
  nums,
  citationMap,
  onJump,
}: {
  nums: ReadonlyArray<number>;
  citationMap: ReadonlyMap<number, ArticleCitation>;
  onJump: (refNum: number) => void;
}): JSX.Element | null {
  const unique = Array.from(new Set(nums)).filter((n) => Number.isFinite(n) && n > 0);
  if (unique.length === 0) return null;

  return (
    <span className={styles.citeGroup}>
      {unique.map((num) => {
        const cite = citationMap.get(num);
        const title = cite
          ? cite.domain
            ? `${cite.label} (${cite.domain})`
            : cite.label
          : `Reference ${num}`;
        return (
          <sup key={num} className={styles.citeSup}>
            <a
              href={`#ref-${num}`}
              title={title}
              className={styles.citeLink}
              onClick={() => onJump(num)}
            >
              {`[${num}]`}
            </a>
          </sup>
        );
      })}
    </span>
  );
}

interface SpecItem {
  key: string;
  label: string;
  code?: string;
  icon?: ReactNode;
}

function SpecListGroup({
  title,
  items,
  initialVisible = 8,
  showCount = false,
  emptyLabel,
}: {
  title: string;
  items: ReadonlyArray<SpecItem>;
  initialVisible?: number;
  showCount?: boolean;
  emptyLabel?: string;
}): JSX.Element | null {
  const [expanded, setExpanded] = useState(false);

  if (items.length === 0) {
    if (!emptyLabel) return null;
    return (
      <div className={styles.specGroup}>
        <h3 className={styles.specTitle}>{title}</h3>
        <p className={styles.specEmpty}>{emptyLabel}</p>
      </div>
    );
  }

  const canExpand = items.length > initialVisible;
  const visible = canExpand && !expanded ? items.slice(0, initialVisible) : items;
  const hiddenCount = items.length - initialVisible;

  return (
    <div className={styles.specGroup}>
      <h3 className={styles.specTitle}>
        <span>{title}</span>
        {showCount ? <span className={styles.specCount}>{items.length}</span> : null}
      </h3>
      <ul className={styles.specList}>
        {visible.map((item) => (
          <li key={item.key} className={styles.specItem}>
            {item.icon ? (
              <span className={styles.specIcon} aria-hidden="true">
                {item.icon}
              </span>
            ) : (
              <CheckCircle2 size={13.5} className={styles.specCheck} aria-hidden="true" />
            )}
            <span className={styles.specLabel}>
              {item.label}
              {item.code ? <span className={styles.specCode}>{item.code}</span> : null}
            </span>
          </li>
        ))}
      </ul>
      {canExpand ? (
        <button
          type="button"
          className={styles.showMoreBtn}
          aria-expanded={expanded}
          onClick={() => setExpanded((prev) => !prev)}
        >
          <span>{expanded ? "Show less" : `Show more (+${hiddenCount})`}</span>
          {expanded ? (
            <ChevronUp size={12.5} aria-hidden="true" />
          ) : (
            <ChevronDown size={12.5} aria-hidden="true" />
          )}
        </button>
      ) : null}
    </div>
  );
}

function renderRouteCorridor(route: DirectoryRouteRecord): JSX.Element {
  const from = (route.fromCurrency ?? route.asset)?.trim().toUpperCase() || null;
  const to = route.toCurrency?.trim().toUpperCase() || null;
  const origin = route.originCountry?.trim().toUpperCase() || null;
  const dest = route.destinationCountry?.trim().toUpperCase() || null;

  if (from && to) {
    return (
      <span className={styles.corridorCell}>
        <span className={styles.corridorPair}>
          <span>{from}</span>
          <ArrowRight size={11} className={styles.corridorArrow} aria-hidden="true" />
          <span>{to}</span>
        </span>
        {origin && dest ? (
          <span className={styles.tableSub}>{`${origin} to ${dest}`}</span>
        ) : null}
      </span>
    );
  }
  if (to) {
    return (
      <span className={styles.corridorCell}>
        <span className={styles.corridorPair}>{`Receive ${to}`}</span>
        {dest ? <span className={styles.tableSub}>{dest}</span> : null}
      </span>
    );
  }
  if (origin && dest) {
    return (
      <span className={styles.corridorPair}>
        <span>{origin}</span>
        <ArrowRight size={11} className={styles.corridorArrow} aria-hidden="true" />
        <span>{dest}</span>
      </span>
    );
  }
  return <span className={styles.tableMuted}>{route.product ?? "Recorded route"}</span>;
}

export function DirectoryDetailView({
  record,
  canUseAsk = false,
}: {
  record: DirectoryDetailRecord;
  canUseAsk?: boolean;
}): JSX.Element {
  const railContentId = useId();
  const [mobileRailOpen, setMobileRailOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [routeQuery, setRouteQuery] = useState("");
  const [showAllRoutes, setShowAllRoutes] = useState(false);
  const [showAllWb, setShowAllWb] = useState(false);
  const [showAllSources, setShowAllSources] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const article = useMemo(() => buildProviderArticle(record), [record]);

  const citations = useMemo<ArticleCitation[]>(() => {
    if (article.citations.length > 0) return article.citations;
    const fallback: ArticleCitation[] = [];
    for (const src of record.sourceLinks) {
      const clean = safeHttpUrl(src.url);
      if (!clean) continue;
      fallback.push({
        refNum: fallback.length + 1,
        label: src.label,
        domain: hostLabel(clean),
        url: clean,
        kind: src.kind,
        observedAt: src.observedAt,
      });
    }
    return fallback;
  }, [article.citations, record.sourceLinks]);

  const citationMap = useMemo(() => {
    const map = new Map<number, ArticleCitation>();
    for (const cite of citations) {
      map.set(cite.refNum, cite);
    }
    return map;
  }, [citations]);

  const partialNotices = useMemo<PartialScheduleNotice[]>(() => {
    if (article.partialNotices.length > 0) return article.partialNotices;
    return record.publishedSchedules
      .filter((sched) => sched.partial)
      .map((sched) => ({
        product: sched.product,
        missing: sched.missing,
        citationNum: null,
      }));
  }, [article.partialNotices, record.publishedSchedules]);

  const websiteUrl = safeHttpUrl(record.websiteUrl);
  const lastUpdated = formatUtcDate(record.lastVerifiedAt);

  const topResources = useMemo(() => {
    const valid = article.topResources
      .map((res) => {
        const clean = safeHttpUrl(res.url);
        return clean ? { ...res, url: clean } : null;
      })
      .filter((item): item is ArticleCitation => item !== null);

    if (valid.length > 0) return valid;
    if (websiteUrl) {
      return [
        {
          refNum: 1,
          label: `${record.name} Official Website`,
          domain: hostLabel(websiteUrl),
          url: websiteUrl,
          kind: "website" as const,
          observedAt: record.lastVerifiedAt,
        },
      ];
    }
    return [];
  }, [article.topResources, record.lastVerifiedAt, record.name, websiteUrl]);

  const defaultConverterHref = useMemo(
    () =>
      buildConverterHref({
        mode: record.converterDefaults.mode,
        from: record.converterDefaults.from,
        to: record.converterDefaults.to,
        amount: record.converterDefaults.amount,
        profile: record.converterDefaults.profile,
        direction: record.converterDefaults.direction,
        asset: record.converterDefaults.asset,
        network: record.converterDefaults.network,
        dest: record.converterDefaults.dest,
        providerSlug: record.slug,
      }),
    [record.converterDefaults, record.slug],
  );

  const compareSideHref = `/app/compare?providers=${encodeURIComponent(record.slug)}`;

  const platformItems = useMemo<SpecItem[]>(() => {
    const items: SpecItem[] = [];
    if (record.hasApi) items.push({ key: "api", label: "Developer API" });
    if (record.hasSandbox) items.push({ key: "sandbox", label: "Sandbox" });
    if (record.hasWebhooks) items.push({ key: "webhooks", label: "Webhooks" });
    if (record.sdkLanguages.length > 0) {
      items.push({ key: "sdks", label: `SDKs: ${record.sdkLanguages.join(", ")}` });
    }
    return items;
  }, [record.hasApi, record.hasSandbox, record.hasWebhooks, record.sdkLanguages]);

  const hqLabel = [record.headquartersCity, record.headquartersCountry]
    .filter((part): part is string => Boolean(part && part.trim()))
    .join(", ");

  const kycTurnaroundItems = useMemo<SpecItem[]>(() => {
    const items: SpecItem[] = [];
    const approval = record.kycRecords[0]?.approvalTime?.trim();
    if (approval) {
      items.push({ key: "approval", label: approval });
    }
    const verifiers = Array.from(
      new Set(
        record.kycRecords
          .flatMap((k) => k.verifiedBy)
          .map((v) => v.trim())
          .filter(Boolean),
      ),
    );
    if (verifiers.length > 0) {
      items.push({ key: "verifiers", label: `Verified via ${verifiers.join(", ")}` });
    }
    return items;
  }, [record.kycRecords]);

  const countrySpecItems = useMemo<SpecItem[]>(() => {
    if (record.countryNames.length > 0) {
      return record.countryNames.map((c) => ({
        key: c.code,
        label: c.name,
        code: c.code,
      }));
    }
    if (record.scopeLabel?.trim()) {
      return [{ key: "scope", label: record.scopeLabel.trim() }];
    }
    return [];
  }, [record.countryNames, record.scopeLabel]);

  const nonAlertCompliance = useMemo(
    () => record.complianceRecords.filter((c) => c.severity !== "alert"),
    [record.complianceRecords],
  );

  const routeNotes = record.pricingReview?.routeNotes ?? [];
  const publishedLimits = useMemo(() => {
    const fromCcy = record.currencies[0] ?? "USD";
    const toCcy = record.currencies[1] ?? (fromCcy === "INR" ? "USD" : "INR");
    const lines = providerFacts(record.slug, { from: fromCcy, to: toCcy })?.limits?.lines ?? [];
    return lines.length ? extractTransferLimits(lines, { from: fromCcy, to: toCcy }) : null;
  }, [record.slug, record.currencies]);

  const hasPricingDetails =
    article.extraPricingNotes.length > 0 ||
    record.dbFees.length > 0 ||
    record.dbLimits.length > 0 ||
    publishedLimits !== null ||
    record.cryptoVenue !== null ||
    routeNotes.length > 0;

  const hasVerificationSection =
    record.kycRecords.length > 0 ||
    record.dbRequirements.length > 0 ||
    nonAlertCompliance.length > 0 ||
    Boolean(record.licensingSummary?.trim());

  const filteredRoutes = useMemo(() => {
    const q = routeQuery.trim().toLowerCase();
    if (!q) return record.routes;
    return record.routes.filter((r) => {
      const hay = [
        r.fromCurrency,
        r.toCurrency,
        r.originCountry,
        r.destinationCountry,
        r.product,
        r.rail,
        r.network,
        r.asset,
        r.settlement,
        r.limits,
        r.availability,
        r.note,
        ...r.profiles,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [record.routes, routeQuery]);

  const visibleRoutes = showAllRoutes ? filteredRoutes : filteredRoutes.slice(0, INITIAL_ROUTES);
  const wbSamples = record.worldBank?.samples ?? [];
  const visibleWbSamples = showAllWb ? wbSamples : wbSamples.slice(0, INITIAL_WB_SAMPLES);
  const visibleCitations = showAllSources ? citations : citations.slice(0, INITIAL_SOURCES);
  const relatedProviders = record.relatedProviders.slice(0, MAX_RELATED_PROVIDERS);

  const mobileRailPreview = [
    record.currencies.length > 0 ? `${record.currencies.length} currencies` : null,
    record.countryNames.length > 0
      ? `${record.countryNames.length} countries`
      : record.scopeLabel,
    record.blockchains.length > 0 ? `${record.blockchains.length} chains` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const alertCount = record.alerts.length;
  const showAlertPill = record.hasActiveAlert || alertCount > 0;
  const alertPillText =
    alertCount > 1 ? `${alertCount} active notices` : "1 active notice";

  const handleCopyLink = async () => {
    const target =
      typeof window !== "undefined" && window.location?.href
        ? window.location.href
        : websiteUrl ?? `/app/directory/${encodeURIComponent(record.slug)}`;
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(target);
        setCopiedLink(true);
        if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
        copyTimerRef.current = setTimeout(() => setCopiedLink(false), 2000);
      }
    } catch {
      setCopiedLink(false);
    }
  };

  const handleCitationJump = (refNum: number) => {
    const idx = citations.findIndex((c) => c.refNum === refNum);
    if (idx >= INITIAL_SOURCES && !showAllSources) {
      setShowAllSources(true);
      if (typeof window !== "undefined") {
        window.requestAnimationFrame(() => {
          document.getElementById(`ref-${refNum}`)?.scrollIntoView({
            behavior: "smooth",
            block: "center",
          });
        });
      }
    }
  };

  const cryptoSourceUrl = safeHttpUrl(record.cryptoVenue?.sourceUrl);
  const wbSourceUrl = safeHttpUrl(record.worldBank?.sourceUrl);

  return (
    <article className={styles.page}>
      {/* ── 1. Clean Top Header Strip ──────────────────────────────────── */}
      <header className={styles.headerStrip}>
        <nav className={styles.breadcrumb} aria-label="Breadcrumb">
          <Link href="/app/directory" className={styles.breadcrumbLink}>
            <ArrowLeft size={13} aria-hidden="true" />
            <span>Directory</span>
          </Link>
          <span className={styles.breadcrumbSep} aria-hidden="true">
            /
          </span>
          <span className={styles.breadcrumbCurrent} aria-current="page">
            {record.name}
          </span>
        </nav>

        <div className={styles.headerRow}>
          <div className={styles.headerIdentity}>
            <div className={styles.logoTile}>
              {record.hasWordmark ? (
                <ProviderWordmark
                  slug={record.slug}
                  name={record.name}
                  size="large"
                  decorative
                />
              ) : (
                <ProviderLogo
                  slug={record.slug}
                  name={record.name}
                  size={46}
                  loading="eager"
                />
              )}
            </div>

            <div className={styles.headerText}>
              <h1 className={styles.title}>{record.name}</h1>
              <div className={styles.metaRow}>
                {article.metaLine ? (
                  <p className={styles.metaLine}>{article.metaLine}</p>
                ) : null}
                {showAlertPill ? (
                  <a href="#active-notice" className={styles.alertPill}>
                    <AlertTriangle size={11} aria-hidden="true" />
                    <span>{alertPillText}</span>
                  </a>
                ) : null}
              </div>
            </div>
          </div>

          <div className={styles.headerActions}>
            <Link href={defaultConverterHref} className={styles.primaryBtn}>
              <span>Compare prices</span>
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
            {websiteUrl ? (
              <a
                href={providerActionHref(record.slug, websiteUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.ghostBtn}
              >
                <span>Visit website</span>
                <ArrowUpRight size={14} aria-hidden="true" />
              </a>
            ) : null}
          </div>
        </div>
      </header>

      {/* ── 2. Two-Column Editorial Layout ─────────────────────────────── */}
      <div className={styles.bodyGrid}>
        {/* Left Unboxed Rail (Resources FIRST, then checkmarked specs) */}
        <aside className={styles.rail} aria-label="Resources and specifications">
          <button
            type="button"
            className={styles.mobileRailToggle}
            aria-expanded={mobileRailOpen}
            aria-controls={railContentId}
            onClick={() => setMobileRailOpen((prev) => !prev)}
          >
            <span className={styles.mobileRailLabel}>
              <strong>Resources &amp; specifications</strong>
              {mobileRailPreview ? (
                <span className={styles.mobileRailPreview}>{mobileRailPreview}</span>
              ) : null}
            </span>
            <ChevronDown
              size={16}
              className={styles.mobileRailChevron}
              data-open={mobileRailOpen ? "true" : "false"}
              aria-hidden="true"
            />
          </button>

          <div
            id={railContentId}
            className={styles.railContent}
            data-open={mobileRailOpen ? "true" : "false"}
          >
            {/* Resources first — Circle Alliance ArcPay reference */}
            <div className={styles.resourcesBlock}>
              <h3 className={styles.specTitle}>Resources</h3>
              {topResources.length > 0 ? (
                <ul className={styles.resourceList}>
                  {topResources.map((res) => (
                    <li key={`${res.refNum}-${res.url}`}>
                      <a
                        href={res.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.resourceLink}
                      >
                        <ExternalLink
                          size={13}
                          className={styles.resourceIcon}
                          aria-hidden="true"
                        />
                        <span>{res.label}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              ) : null}

              <div className={styles.railUtilities}>
                <Link href={compareSideHref} className={styles.railUtilityLink}>
                  <Scale size={13} aria-hidden="true" />
                  <span>Compare side-by-side</span>
                </Link>
                <button
                  type="button"
                  className={styles.railUtilityBtn}
                  onClick={handleCopyLink}
                >
                  {copiedLink ? (
                    <Check size={13} className={styles.copiedIcon} aria-hidden="true" />
                  ) : (
                    <Copy size={13} aria-hidden="true" />
                  )}
                  <span>{copiedLink ? "Copied" : "Copy link"}</span>
                </button>
              </div>
            </div>

            {/* Unboxed Checkmarked Specifications */}
            <div className={styles.specStack}>
              <SpecListGroup
                title="Category"
                items={record.categories.map((c) => ({ key: c, label: c }))}
              />

              <SpecListGroup
                title="Use Cases"
                items={record.useCases.map((u) => ({ key: u, label: u }))}
              />

              <SpecListGroup
                title="Blockchains Supported"
                initialVisible={5}
                showCount={record.blockchains.length > 5}
                items={record.blockchains.map((chain) => {
                  const slug = toNetworkLogoSlug(chain);
                  return {
                    key: chain,
                    label: chain,
                    icon: KNOWN_NETWORK_SLUGS.has(slug) ? (
                      <NetworkLogo slug={slug} size={15} />
                    ) : undefined,
                  };
                })}
              />

              <SpecListGroup
                title="Payment Rails"
                initialVisible={5}
                showCount={record.paymentRails.length > 5}
                items={record.paymentRails.map((rail) => ({ key: rail, label: rail }))}
              />

              <SpecListGroup
                title="On/Off-Ramps"
                items={record.rampSupport.map((r) => ({ key: r, label: r }))}
                emptyLabel="Not recorded"
              />

              <SpecListGroup
                title="Assets"
                initialVisible={6}
                showCount={record.assets.length > 6}
                items={record.assets.map((asset) => {
                  const sym = asset.trim().toUpperCase();
                  return {
                    key: asset,
                    label: asset,
                    icon: KNOWN_ASSET_SYMBOLS.has(sym) ? (
                      <CurrencyLogo symbol={sym} size={14} />
                    ) : undefined,
                  };
                })}
              />

              <SpecListGroup
                title="Currencies"
                initialVisible={6}
                showCount={record.currencies.length > 6}
                items={record.currencies.map((cur) => ({
                  key: cur,
                  label: cur,
                }))}
              />

              <SpecListGroup title="Platform" items={platformItems} />

              <SpecListGroup
                title="Audience"
                items={record.audiences.map((a) => ({ key: a, label: a }))}
              />

              <SpecListGroup
                title="Region"
                items={record.regions.map((r) => ({ key: r, label: r }))}
              />

              <SpecListGroup
                title="Country"
                initialVisible={6}
                showCount={record.countryNames.length > 6}
                items={countrySpecItems}
              />

              <SpecListGroup
                title="Headquarters"
                items={hqLabel ? [{ key: "hq", label: hqLabel }] : []}
              />

              <SpecListGroup title="KYC Turnaround" items={kycTurnaroundItems} />
            </div>
          </div>
        </aside>

        {/* Right Editorial Article Column */}
        <div className={styles.articleCol}>
          {/* 1. Active Regulatory Notice */}
          {record.alerts.length > 0 ? (
            <section
              id="active-notice"
              className={styles.alertStack}
              aria-label="Active regulatory notices"
            >
              {record.alerts.map((alert, idx) => {
                const noticeUrl = safeHttpUrl(alert.sourceUrl);
                const reviewed = formatUtcDate(alert.reviewedAt);
                const metaParts = [
                  alert.regime,
                  alert.status,
                  reviewed ? `Reviewed ${reviewed}` : null,
                ].filter(Boolean);
                return (
                  <div key={`${alert.regime}-${alert.title}-${idx}`} className={styles.alertCallout}>
                    <div className={styles.alertMeta}>
                      <AlertTriangle size={13} aria-hidden="true" />
                      <span>{metaParts.join(" · ")}</span>
                    </div>
                    <h3 className={styles.alertTitle}>{alert.title}</h3>
                    <p className={styles.alertBody}>{alert.summary}</p>
                    {noticeUrl ? (
                      <a
                        href={noticeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={styles.alertLink}
                      >
                        <span>Read official notice</span>
                        <ArrowUpRight size={13} aria-hidden="true" />
                      </a>
                    ) : null}
                  </div>
                );
              })}
            </section>
          ) : null}

          {/* 2. Article Headline */}
          <h2 className={styles.articleHeadline}>{article.headline}</h2>

          {/* 3. Flowing Editorial Paragraphs */}
          {article.paragraphs.length > 0 ? (
            <div className={styles.proseFlow}>
              {article.paragraphs.map((para, idx) => (
                <p key={idx} className={styles.prose}>
                  {para.leadBold ? (
                    <>
                      <strong className={styles.leadBold}>{para.leadBold.trim()}</strong>{" "}
                    </>
                  ) : null}
                  {para.text}
                  <InlineCitations
                    nums={para.citationNums}
                    citationMap={citationMap}
                    onJump={handleCitationJump}
                  />
                </p>
              ))}
            </div>
          ) : null}

          {/* 4. Auto-Generated Provider Money-Flow Diagram */}
          <div className={styles.diagramBlock}>
            <ProviderFlowDiagram
              slug={record.slug}
              name={record.name}
              hasWordmark={record.hasWordmark}
              spec={article.diagram}
            />
          </div>

          {/* 5. What to know about {record.name} + Partial reference note */}
          {article.keyBullets.length > 0 || partialNotices.length > 0 ? (
            <section className={styles.keySection} aria-labelledby="what-to-know-heading">
              {article.keyBullets.length > 0 ? (
                <>
                  <h3 id="what-to-know-heading" className={styles.subHeading}>
                    {`What to know about ${record.name}`}
                  </h3>
                  <ul className={styles.keyList}>
                    {article.keyBullets.map((bullet, idx) => (
                      <li
                        key={`${bullet.label}-${idx}`}
                        className={styles.keyItem}
                        data-tone={bullet.tone ?? "default"}
                      >
                        <strong className={styles.keyTerm}>
                          {`${stripTrailingColon(bullet.label)}:`}
                        </strong>{" "}
                        <span>{bullet.text}</span>
                        <InlineCitations
                          nums={bullet.citationNums}
                          citationMap={citationMap}
                          onJump={handleCitationJump}
                        />
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}

              {partialNotices.length > 0 ? (
                <aside className={styles.partialNote} aria-label="Partial fee schedule disclosure">
                  <div className={styles.partialHead}>
                    <strong>Partial reference</strong>
                    <span className={styles.partialSub}>
                      Some published schedule components are omitted until sign-in or quote request.
                    </span>
                  </div>
                  <div className={styles.partialList}>
                    {partialNotices.map((notice, idx) => (
                      <div key={`${notice.product}-${idx}`} className={styles.partialEntry}>
                        <p className={styles.partialProduct}>
                          <strong>{notice.product}</strong>
                          {notice.citationNum !== null ? (
                            <InlineCitations
                              nums={[notice.citationNum]}
                              citationMap={citationMap}
                              onJump={handleCitationJump}
                            />
                          ) : null}
                        </p>
                        {notice.missing.length > 0 ? (
                          <ul className={styles.partialMissing}>
                            {notice.missing.map((item, mIdx) => (
                              <li key={mIdx}>{item}</li>
                            ))}
                          </ul>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </aside>
              ) : null}
            </section>
          ) : null}

          {/* 6. Interactive RailorSwapCard */}
          <section
            className={styles.swapSection}
            aria-label={`Compare ${record.name} in the converter`}
          >
            <RailorSwapCard
              variant="detail"
              defaults={record.converterDefaults}
              providerSlug={record.slug}
              providerName={record.name}
            />
          </section>

          {/* 7. Pricing details & limits */}
          {hasPricingDetails ? (
            <section className={styles.editorialSection} aria-labelledby="pricing-details-heading">
              <h3 id="pricing-details-heading" className={styles.subHeading}>
                Pricing details &amp; limits
              </h3>

              {article.extraPricingNotes.length > 0 ? (
                <ul className={styles.notesList}>
                  {article.extraPricingNotes.map((note, idx) => (
                    <li key={idx} className={styles.noteItem}>
                      {note.leadBold ? (
                        <>
                          <strong className={styles.leadBold}>{note.leadBold.trim()}</strong>{" "}
                        </>
                      ) : null}
                      <span>{note.text}</span>
                      <InlineCitations
                        nums={note.citationNums}
                        citationMap={citationMap}
                        onJump={handleCitationJump}
                      />
                    </li>
                  ))}
                </ul>
              ) : null}

              {routeNotes.length > 0 ? (
                <div className={styles.tableBlock}>
                  <h4 className={styles.microHeading}>Reviewed route notes</h4>
                  <div className={styles.tableWrap}>
                    <table className={styles.wikiTable}>
                      <thead>
                        <tr>
                          <th>Corridor</th>
                          <th>Highlight</th>
                          <th>Notes</th>
                        </tr>
                      </thead>
                      <tbody>
                        {routeNotes.map((rn, idx) => {
                          const pair = splitCorridorTokens(rn.corridor);
                          return (
                            <tr key={`${rn.corridor}-${idx}`}>
                              <td className={styles.monoCell}>
                                {pair ? (
                                  <span className={styles.corridorPair}>
                                    <span>{pair[0]}</span>
                                    <ArrowRight
                                      size={11}
                                      className={styles.corridorArrow}
                                      aria-hidden="true"
                                    />
                                    <span>{pair[1]}</span>
                                  </span>
                                ) : (
                                  rn.corridor
                                )}
                                {rn.label ? <span className={styles.tableSub}>{rn.label}</span> : null}
                              </td>
                              <td className={styles.monoCell}>{rn.feeHighlight ?? "—"}</td>
                              <td>{rn.reason}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}

              {record.dbFees.length > 0 ? (
                <div className={styles.tableBlock}>
                  <h4 className={styles.microHeading}>Recorded fee table</h4>
                  <div className={styles.tableWrap}>
                    <table className={styles.wikiTable}>
                      <thead>
                        <tr>
                          <th>Product</th>
                          <th>Currency</th>
                          <th className={styles.numCol}>Percent</th>
                          <th className={styles.numCol}>Fixed</th>
                          <th className={styles.numCol}>FX spread</th>
                        </tr>
                      </thead>
                      <tbody>
                        {record.dbFees.map((fee, idx) => {
                          const pct = formatBps(fee.percentBps);
                          const spread = formatBps(fee.fxSpreadBps);
                          const verified = formatUtcDate(fee.lastVerifiedAt);
                          return (
                            <tr key={`${fee.product ?? "fee"}-${idx}`}>
                              <td>
                                <span className={styles.tablePrimary}>
                                  {fee.product ?? "Standard transfer"}
                                </span>
                                {fee.summary ? (
                                  <span className={styles.tableSub}>{fee.summary}</span>
                                ) : null}
                                {verified ? (
                                  <span className={styles.tableTiny}>{`Verified ${verified}`}</span>
                                ) : null}
                              </td>
                              <td className={styles.monoCell}>{fee.destinationCurrency ?? "—"}</td>
                              <td
                                className={styles.numCol}
                                title={fee.percentBps !== null ? `${fee.percentBps} bps` : undefined}
                              >
                                {pct ?? "—"}
                              </td>
                              <td className={styles.numCol}>{formatFixedFee(fee)}</td>
                              <td
                                className={styles.numCol}
                                title={
                                  fee.fxSpreadBps !== null ? `${fee.fxSpreadBps} bps` : undefined
                                }
                              >
                                {spread ?? "—"}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}

              {record.dbLimits.length > 0 ? (
                <div className={styles.tableBlock}>
                  <h4 className={styles.microHeading}>Transfer limits</h4>
                  <div className={styles.tableWrap}>
                    <table className={styles.wikiTable}>
                      <thead>
                        <tr>
                          <th>Product</th>
                          <th>Audience</th>
                          <th className={styles.numCol}>Per transfer</th>
                          <th className={styles.numCol}>Periodic cap</th>
                        </tr>
                      </thead>
                      <tbody>
                        {record.dbLimits.map((lim, idx) => (
                          <tr key={`${lim.product ?? "limit"}-${idx}`}>
                            <td>
                              <span className={styles.tablePrimary}>
                                {lim.product ?? "Standard limit"}
                              </span>
                              {lim.summary ? (
                                <span className={styles.tableSub}>{lim.summary}</span>
                              ) : null}
                            </td>
                            <td>{lim.customerType ?? "—"}</td>
                            <td className={styles.numCol}>{formatLimitRange(lim)}</td>
                            <td className={styles.numCol}>{formatPeriodicLimit(lim)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : publishedLimits ? (
                <div className={`${styles.tableBlock} ${summaryUi.wrap}`}>
                  <TransferLimits limits={publishedLimits} />
                </div>
              ) : null}

              {record.cryptoVenue ? (
                <dl className={styles.venueSummary}>
                  <div className={styles.venueRow}>
                    <dt>Venue</dt>
                    <dd>
                      <strong>{record.cryptoVenue.displayName}</strong>
                      {` · ${CRYPTO_VENUE_KIND_LABELS[record.cryptoVenue.kind]}`}
                      {record.cryptoVenue.personalOnly ? " · Personal accounts only" : ""}
                    </dd>
                  </div>
                  <div className={styles.venueRow}>
                    <dt>Assets &amp; networks</dt>
                    <dd>
                      {[
                        record.cryptoVenue.assets.length > 0
                          ? record.cryptoVenue.assets.join(", ")
                          : null,
                        record.cryptoVenue.networks.length > 0
                          ? `on ${record.cryptoVenue.networks.join(", ")}`
                          : null,
                        record.cryptoVenue.currencies.length > 0
                          ? `(${record.cryptoVenue.currencies.join(", ")})`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" ") || "Not recorded"}
                    </dd>
                  </div>
                  <div className={styles.venueRow}>
                    <dt>Fees &amp; withdrawal</dt>
                    <dd>
                      <span>{record.cryptoVenue.feeSummary}</span>
                      {record.cryptoVenue.withdrawalNote
                        ? ` · ${record.cryptoVenue.withdrawalNote}`
                        : ""}
                      {cryptoSourceUrl ? (
                        <>
                          {" "}
                          <a
                            href={cryptoSourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={styles.inlineExtLink}
                          >
                            <span>{hostLabel(cryptoSourceUrl)}</span>
                            <ArrowUpRight size={12} aria-hidden="true" />
                          </a>
                        </>
                      ) : null}
                    </dd>
                  </div>
                </dl>
              ) : null}
            </section>
          ) : null}

          {/* 8. Verification (KYC) & Compliance */}
          {hasVerificationSection ? (
            <section className={styles.editorialSection} aria-labelledby="verification-heading">
              <h3 id="verification-heading" className={styles.subHeading}>
                Verification &amp; regulatory record
              </h3>

              {record.kycRecords.length > 0 ? (
                <div className={styles.kycStack}>
                  {record.kycRecords.map((kyc, idx) => {
                    const guideUrl = safeHttpUrl(kyc.documentsUrl);
                    const verifiers = kyc.verifiedBy.map((v) => v.trim()).filter(Boolean);
                    return (
                      <div key={`${kyc.forLabel}-${idx}`} className={styles.kycBlock}>
                        <div className={styles.kycHead}>
                          <h4 className={styles.kycTitle}>
                            {kyc.approvalTime
                              ? `${kyc.forLabel} · ${kyc.approvalTime}`
                              : kyc.forLabel}
                          </h4>
                          {verifiers.length > 0 ? (
                            <span className={styles.kycVerifier}>
                              {`Verified via ${verifiers.join(", ")}`}
                            </span>
                          ) : null}
                        </div>
                        {kyc.scope ? <p className={styles.kycScope}>{kyc.scope}</p> : null}
                        {kyc.documents.length > 0 ? (
                          <ul className={styles.docList}>
                            {kyc.documents.map((doc, dIdx) => (
                              <li key={dIdx}>{doc}</li>
                            ))}
                          </ul>
                        ) : null}
                        {kyc.documentsNote ? (
                          <p className={styles.kycNote}>{kyc.documentsNote}</p>
                        ) : null}
                        {guideUrl ? (
                          <a
                            href={guideUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={styles.inlineExtLink}
                          >
                            <span>Official KYC guide</span>
                            <ArrowUpRight size={12.5} aria-hidden="true" />
                          </a>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : null}

              {record.dbRequirements.length > 0 ? (
                <div className={styles.subBlock}>
                  <h4 className={styles.microHeading}>Onboarding requirements</h4>
                  <ul className={styles.notesList}>
                    {record.dbRequirements.map((req, idx) => {
                      const qualifiers = [
                        req.mandatory ? "Required" : "Optional",
                        req.customerType,
                        req.entityCountry,
                      ].filter(Boolean);
                      return (
                        <li key={`${req.label}-${idx}`} className={styles.noteItem}>
                          <strong>{req.label}</strong>
                          <span className={styles.mutedInline}>
                            {` — ${qualifiers.join(" · ")}`}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : null}

              {record.licensingSummary?.trim() ? (
                <p className={styles.licensingText}>{record.licensingSummary.trim()}</p>
              ) : null}

              {nonAlertCompliance.length > 0 ? (
                <ul className={styles.complianceList}>
                  {nonAlertCompliance.map((item, idx) => {
                    const srcUrl = safeHttpUrl(item.sourceUrl);
                    const reviewed = formatUtcDate(item.reviewedAt);
                    return (
                      <li key={`${item.regime}-${item.title}-${idx}`} className={styles.complianceItem}>
                        <strong>{item.regime}</strong>
                        {" — "}
                        <span
                          className={styles.complianceStatus}
                          data-severity={item.severity}
                        >
                          {item.status}
                        </span>
                        {item.summary ? ` · ${item.summary}` : ""}
                        {reviewed ? (
                          <span className={styles.mutedInline}>{` (${reviewed})`}</span>
                        ) : null}
                        {srcUrl ? (
                          <>
                            {" "}
                            <a
                              href={srcUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={styles.inlineExtLink}
                            >
                              <span>Source</span>
                              <ArrowUpRight size={12} aria-hidden="true" />
                            </a>
                          </>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </section>
          ) : null}

          {/* 9. Corridors & Historical Benchmarks */}
          {record.routes.length > 0 || record.worldBank !== null ? (
            <section className={styles.editorialSection} aria-labelledby="corridors-heading">
              {record.routes.length > 0 ? (
                <div>
                  <div className={styles.tableHeadRow}>
                    <h3 id="corridors-heading" className={styles.subHeading}>
                      <span>Recorded corridors</span>
                      <span className={styles.headingCount}>{record.routes.length}</span>
                    </h3>

                    {record.routes.length > ROUTE_SEARCH_THRESHOLD ? (
                      <label className={styles.routeSearch}>
                        <Search size={13.5} className={styles.routeSearchIcon} aria-hidden="true" />
                        <input
                          type="search"
                          value={routeQuery}
                          onChange={(e) => {
                            setRouteQuery(e.target.value);
                            setShowAllRoutes(false);
                          }}
                          placeholder="Filter corridors"
                          aria-label="Filter recorded corridors"
                          className={styles.routeSearchInput}
                        />
                        {routeQuery ? (
                          <button
                            type="button"
                            className={styles.routeSearchClear}
                            onClick={() => setRouteQuery("")}
                            aria-label="Clear corridor filter"
                          >
                            <X size={12} aria-hidden="true" />
                          </button>
                        ) : null}
                      </label>
                    ) : null}
                  </div>

                  {filteredRoutes.length === 0 ? (
                    <p className={styles.emptyFilter}>
                      {`No corridors match "${routeQuery.trim()}".`}
                    </p>
                  ) : (
                    <>
                      <div className={styles.tableWrap}>
                        <table className={styles.wikiTable}>
                          <thead>
                            <tr>
                              <th>Corridor</th>
                              <th>Rail / product</th>
                              <th>Settlement</th>
                              <th>Limits</th>
                              <th className={styles.actionCol}>
                                <span className="sr-only">Compare</span>
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {visibleRoutes.map((route, idx) => {
                              const compareHref = buildRouteCompareHref(route, record);
                              const railLabel = [route.rail, route.product, route.network]
                                .filter((p): p is string => Boolean(p && p.trim()))
                                .join(" · ");
                              return (
                                <tr
                                  key={`${route.fromCurrency ?? ""}-${route.toCurrency ?? ""}-${route.rail ?? ""}-${idx}`}
                                >
                                  <td>{renderRouteCorridor(route)}</td>
                                  <td>
                                    <span>{railLabel || "—"}</span>
                                    {route.note ? (
                                      <span className={styles.tableSub}>{route.note}</span>
                                    ) : null}
                                  </td>
                                  <td>{route.settlement ?? "—"}</td>
                                  <td className={styles.monoCell}>{route.limits ?? "—"}</td>
                                  <td className={styles.actionCol}>
                                    {compareHref ? (
                                      <Link href={compareHref} className={styles.tableCompareLink}>
                                        <span>Compare</span>
                                        <ArrowRight size={12} aria-hidden="true" />
                                      </Link>
                                    ) : null}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {filteredRoutes.length > INITIAL_ROUTES ? (
                        <button
                          type="button"
                          className={styles.expandTextBtn}
                          aria-expanded={showAllRoutes}
                          onClick={() => setShowAllRoutes((prev) => !prev)}
                        >
                          <span>
                            {showAllRoutes
                              ? "Show fewer routes"
                              : `Show all ${filteredRoutes.length} routes`}
                          </span>
                          {showAllRoutes ? (
                            <ChevronUp size={13.5} aria-hidden="true" />
                          ) : (
                            <ChevronDown size={13.5} aria-hidden="true" />
                          )}
                        </button>
                      ) : null}
                    </>
                  )}
                </div>
              ) : null}

              {record.worldBank ? (
                <div className={record.routes.length > 0 ? styles.wbFollowup : undefined}>
                  <h3
                    id={record.routes.length === 0 ? "corridors-heading" : "world-bank-heading"}
                    className={styles.subHeading}
                  >
                    World Bank benchmark
                  </h3>
                  <p className={styles.surveyNotice}>
                    <Clock size={13} aria-hidden="true" />
                    <span>
                      {`Historical survey (${record.worldBank.period}) — not today's live quote`}
                    </span>
                  </p>

                  {wbSamples.length > 0 ? (
                    <>
                      <div className={styles.tableWrap}>
                        <table className={styles.wikiTable}>
                          <thead>
                            <tr>
                              <th>Corridor</th>
                              <th>Product</th>
                              <th className={styles.numCol}>Fee</th>
                              <th className={styles.numCol}>Total cost</th>
                              <th>Speed</th>
                            </tr>
                          </thead>
                          <tbody>
                            {visibleWbSamples.map((sample, idx) => {
                              const pair = splitCorridorTokens(sample.corridor);
                              return (
                                <tr key={`${sample.corridor}-${sample.product ?? ""}-${idx}`}>
                                  <td>
                                    <span className={styles.corridorCell}>
                                      {pair ? (
                                        <span className={styles.corridorPair}>
                                          <span>{pair[0]}</span>
                                          <ArrowRight
                                            size={11}
                                            className={styles.corridorArrow}
                                            aria-hidden="true"
                                          />
                                          <span>{pair[1]}</span>
                                        </span>
                                      ) : (
                                        <span className={styles.corridorPair}>
                                          {sample.corridor}
                                        </span>
                                      )}
                                      {sample.toCountryName ? (
                                        <span className={styles.tableSub}>
                                          {`${sample.fromCurrency} to ${sample.toCountryName}`}
                                        </span>
                                      ) : null}
                                    </span>
                                  </td>
                                  <td>
                                    <span>{sample.product ?? "—"}</span>
                                    {sample.channel ? (
                                      <span className={styles.tableSub}>{sample.channel}</span>
                                    ) : null}
                                  </td>
                                  <td className={styles.numCol}>{formatPct(sample.feePct)}</td>
                                  <td className={styles.numCol}>
                                    {formatPct(sample.totalCostPct)}
                                  </td>
                                  <td>{sample.speed ?? "—"}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {wbSamples.length > INITIAL_WB_SAMPLES ? (
                        <button
                          type="button"
                          className={styles.expandTextBtn}
                          aria-expanded={showAllWb}
                          onClick={() => setShowAllWb((prev) => !prev)}
                        >
                          <span>
                            {showAllWb
                              ? "Show fewer samples"
                              : `Show all ${wbSamples.length} samples`}
                          </span>
                          {showAllWb ? (
                            <ChevronUp size={13.5} aria-hidden="true" />
                          ) : (
                            <ChevronDown size={13.5} aria-hidden="true" />
                          )}
                        </button>
                      ) : null}
                    </>
                  ) : null}

                  <p className={styles.attributionLine}>
                    <span>{record.worldBank.attribution}</span>
                    {wbSourceUrl ? (
                      <>
                        {" "}
                        <a
                          href={wbSourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={styles.attributionLink}
                        >
                          <span>{hostLabel(wbSourceUrl)}</span>
                          <ExternalLink size={11} aria-hidden="true" />
                        </a>
                      </>
                    ) : null}
                  </p>
                </div>
              ) : null}
            </section>
          ) : null}

          {/* 10. Use Cases — Circle Alliance 3-Column Card Grid */}
          {record.useCaseCards.length > 0 ? (
            <section className={styles.editorialSection} aria-labelledby="use-cases-heading">
              <h2 id="use-cases-heading" className={styles.useCasesHeading}>
                Use Cases
              </h2>
              <div className={styles.useCaseGrid}>
                {record.useCaseCards.map((card) => {
                  const href = safeInternalHref(card.compareHref, defaultConverterHref);
                  return (
                    <Link key={card.id} href={href} className={styles.useCaseCard}>
                      <div className={styles.useCaseBody}>
                        <h3 className={styles.useCaseTitle}>{card.title}</h3>
                        <p className={styles.useCaseDesc}>{card.description}</p>
                      </div>
                      <span className={styles.useCaseAction}>
                        <span>{card.compareLabel || "Read more"}</span>
                        <ArrowRight size={13} aria-hidden="true" />
                      </span>
                    </Link>
                  );
                })}
              </div>
            </section>
          ) : null}

          {/* 11. Italic Last Updated */}
          {lastUpdated ? (
            <p className={styles.lastUpdated}>{`Last updated on ${lastUpdated}`}</p>
          ) : null}

          {/* 12. Wikipedia-style References & Sources */}
          {citations.length > 0 ? (
            <section className={styles.referencesSection} aria-labelledby="references-heading">
              <h3 id="references-heading" className={styles.refHeading}>
                <span>References &amp; sources</span>
                <span className={styles.headingCount}>{citations.length}</span>
              </h3>

              <ol className={styles.refList}>
                {visibleCitations.map((cite) => {
                  const safeUrl = safeHttpUrl(cite.url);
                  const domain = cite.domain || (safeUrl ? hostLabel(safeUrl) : "");
                  const observed = formatUtcDate(cite.observedAt);
                  return (
                    <li key={cite.refNum} id={`ref-${cite.refNum}`} className={styles.refItem}>
                      <span className={styles.refNum}>{`[${cite.refNum}]`}</span>
                      {safeUrl ? (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={styles.refLink}
                        >
                          <span className={styles.refTitle}>{cite.label}</span>
                          <ExternalLink
                            size={11.5}
                            className={styles.refIcon}
                            aria-hidden="true"
                          />
                          <span className={styles.refMeta}>
                            {[domain, observed].filter(Boolean).join(" · ")}
                          </span>
                        </a>
                      ) : (
                        <span className={styles.refStatic}>
                          <span className={styles.refTitle}>{cite.label}</span>
                          {observed ? <span className={styles.refMeta}>{observed}</span> : null}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ol>

              {citations.length > INITIAL_SOURCES ? (
                <button
                  type="button"
                  className={styles.expandTextBtn}
                  aria-expanded={showAllSources}
                  onClick={() => setShowAllSources((prev) => !prev)}
                >
                  <span>
                    {showAllSources
                      ? "Show fewer sources"
                      : `Show all ${citations.length} sources`}
                  </span>
                  {showAllSources ? (
                    <ChevronUp size={13.5} aria-hidden="true" />
                  ) : (
                    <ChevronDown size={13.5} aria-hidden="true" />
                  )}
                </button>
              ) : null}
            </section>
          ) : null}

          {/* 13. Quiet 2-line Italic Third-Party Disclaimer */}
          <footer className={styles.disclaimer}>
            <p>
              Product names, logos, and trademarks belong to their respective owners and do not
              imply endorsement or partnership. Figures summarize publicly observed documentation;
              confirm live exchange rates, fees, and eligibility directly with the provider before
              transferring funds.
            </p>
          </footer>
        </div>
      </div>

      {/* ── 3. Bottom CTA Strip ────────────────────────────────────────── */}
      <section className={styles.ctaBand} aria-labelledby="cta-band-heading">
        <div className={styles.ctaCopy}>
          <h2 id="cta-band-heading" className={styles.ctaTitle}>
            {`Ready to compare ${record.name}?`}
          </h2>
          <p className={styles.ctaSub}>
            Check live exchange rates, itemized fees, and settlement speeds across alternative rails
            for your exact corridor.
          </p>
        </div>

        <div className={styles.ctaActions}>
          <Link href={defaultConverterHref} className={styles.ctaPrimary}>
            <span>Compare the price yourself</span>
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
          {canUseAsk ? (
            <Link href="/app/ask" className={styles.ctaSecondary}>
              <Sparkles size={14} aria-hidden="true" />
              <span>Ask Metabolic</span>
            </Link>
          ) : null}
          <Link href={compareSideHref} className={styles.ctaSecondary}>
            <span>Compare side-by-side</span>
          </Link>
        </div>
      </section>

      {/* ── 4. Related Providers Grid ──────────────────────────────────── */}
      {relatedProviders.length > 0 ? (
        <section className={styles.relatedSection} aria-labelledby="related-heading">
          <div className={styles.relatedHead}>
            <h2 id="related-heading" className={styles.relatedTitle}>
              Related providers
            </h2>
            <Link href="/app/directory" className={styles.relatedBrowse}>
              <span>Browse directory</span>
              <ArrowRight size={13.5} aria-hidden="true" />
            </Link>
          </div>

          <div className={styles.relatedGrid}>
            {relatedProviders.map((peer) => {
              const peerMeta =
                peer.primaryCorridorLabel ??
                (peer.currencyCount > 0
                  ? `${peer.currencyCount} currencies`
                  : peer.countryCount > 0
                    ? `${peer.countryCount} countries`
                    : peer.scopeLabel ?? peer.primaryCategory);
              return (
                <Link
                  key={peer.slug}
                  href={`/app/directory/${encodeURIComponent(peer.slug)}`}
                  className={styles.peerCard}
                >
                  <div className={styles.peerIdentity}>
                    <div className={styles.peerLogo}>
                      {peer.hasWordmark ? (
                        <ProviderWordmark
                          slug={peer.slug}
                          name={peer.name}
                          size="compact"
                          decorative
                        />
                      ) : (
                        <ProviderLogo slug={peer.slug} name={peer.name} size={32} />
                      )}
                    </div>
                    <div className={styles.peerTitles}>
                      <h3 className={styles.peerName}>{peer.name}</h3>
                      <span className={styles.peerMeta}>{peerMeta}</span>
                    </div>
                  </div>
                  <p className={styles.peerSummary}>{peer.summary}</p>
                </Link>
              );
            })}
          </div>
        </section>
      ) : null}
    </article>
  );
}
