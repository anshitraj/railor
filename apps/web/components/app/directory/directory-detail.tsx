"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type JSX, type ReactNode } from "react";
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
  Code2,
  Coins,
  Copy,
  ExternalLink,
  FileText,
  Globe2,
  Landmark,
  Layers,
  Minus,
  Scale,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import type {
  DirectoryCryptoVenue,
  DirectoryDetailRecord,
  DirectoryPricingTier,
  DirectoryRouteRecord,
  DirectorySourceLink,
} from "../../../lib/provider-directory-types";
import { CurrencyLogo } from "../../marketing/currency-logo";
import { NetworkLogo } from "../../marketing/network-logo";
import { ProviderLogo } from "../provider-logo";
import { ProviderWordmark } from "../provider-wordmark";
import { RailorSwapCard, buildConverterHref } from "./railor-swap-card";
import styles from "./directory-detail.module.css";

const UTC_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const SOURCE_KIND_LABELS: Readonly<Record<DirectorySourceLink["kind"], string>> = {
  website: "Website",
  pricing: "Pricing",
  docs: "Docs",
  status: "Status",
  kyc: "KYC",
  compliance: "Compliance",
  audit: "Audit",
  survey: "Survey",
  evidence: "Evidence",
};

const CRYPTO_VENUE_KIND_LABELS: Readonly<Record<DirectoryCryptoVenue["kind"], string>> = {
  global_cashout: "Global cash-out exchange",
  india_exchange: "India exchange",
  partner_ramp: "Partner ramp",
};

const ROUTE_SOURCE_LABELS: Readonly<Record<DirectoryRouteRecord["source"], string>> = {
  database: "Capability graph",
  receiving_endpoint: "Receiving account",
  corridor_discovery: "Corridor record",
};

function pricingTierMeta(tier: DirectoryPricingTier): {
  label: string;
  tone: "good" | "warn" | "neutral";
} {
  switch (tier) {
    case "live_quote":
      return { label: "Live quote", tone: "good" };
    case "complete_schedule":
      return { label: "Complete fee schedule", tone: "good" };
    case "partial_schedule":
      return { label: "Published schedule", tone: "warn" };
    case "survey_only":
      return { label: "World Bank RPW", tone: "neutral" };
    case "directory_only":
    default:
      return { label: "Directory listing", tone: "neutral" };
  }
}

function safeExternalUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function urlHostname(raw: string): string {
  try {
    return new URL(raw).hostname.replace(/^www\./, "");
  } catch {
    return raw;
  }
}

function formatIsoDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const trimmed = iso.trim();
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (dateOnly) {
    const year = Number(dateOnly[1]);
    const monthIdx = Number(dateOnly[2]) - 1;
    const day = Number(dateOnly[3]);
    if (monthIdx >= 0 && monthIdx < 12 && day >= 1 && day <= 31) {
      return `${UTC_MONTHS[monthIdx]} ${day}, ${year}`;
    }
  }
  const parsed = Date.parse(trimmed);
  if (!Number.isFinite(parsed)) return trimmed;
  const d = new Date(parsed);
  return `${UTC_MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

function formatBps(bps: number | null): string | null {
  if (bps === null || !Number.isFinite(bps)) return null;
  const pct = bps / 100;
  const pctLabel = pct % 1 === 0 ? pct.toFixed(0) : pct.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
  return `${pctLabel}% (${bps} bps)`;
}

function formatPct(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return `${value.toFixed(2)}%`;
}

function toNetworkLogoSlug(label: string): string {
  const key = label.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (key === "bnb" || key === "bsc" || key === "binance-smart-chain" || key === "bnb-smart-chain") {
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
  return key || "network";
}

function isTickerLike(value: string): boolean {
  return /^[A-Z0-9]{2,6}$/.test(value.trim());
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

interface SpecListGroupProps {
  title: string;
  items: ReadonlyArray<{ key: string; label: string; code?: string; icon?: ReactNode }>;
  initialVisible?: number;
  showCount?: boolean;
  emptyLabel?: string;
}

function SpecListGroup({
  title,
  items,
  initialVisible = 5,
  showCount = false,
  emptyLabel,
}: SpecListGroupProps): JSX.Element | null {
  const [expanded, setExpanded] = useState(false);

  if (items.length === 0) {
    if (!emptyLabel) return null;
    return (
      <div className={styles.specGroup}>
        <h3 className={styles.specGroupTitle}>{title}</h3>
        <p className={styles.specMuted}>{emptyLabel}</p>
      </div>
    );
  }

  const canExpand = items.length > initialVisible;
  const visible = canExpand && !expanded ? items.slice(0, initialVisible) : items;
  const hiddenCount = items.length - initialVisible;

  return (
    <div className={styles.specGroup}>
      <h3 className={styles.specGroupTitle}>
        <span>{title}</span>
        {showCount ? <span className={styles.specCount}>{items.length}</span> : null}
      </h3>
      <ul className={styles.specList}>
        {visible.map((item) => (
          <li key={item.key} className={styles.specItem}>
            {item.icon ? (
              <span className={styles.specIconWrap} aria-hidden="true">
                {item.icon}
              </span>
            ) : (
              <CheckCircle2 size={14} className={styles.specCheck} aria-hidden="true" />
            )}
            <span className={styles.specItemText}>
              {item.label}
              {item.code ? <span className={styles.specItemCode}>{item.code}</span> : null}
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
          {expanded ? (
            <>
              Show less
              <ChevronUp size={13} aria-hidden="true" />
            </>
          ) : (
            <>
              Show more (+{hiddenCount})
              <ChevronDown size={13} aria-hidden="true" />
            </>
          )}
        </button>
      ) : null}
    </div>
  );
}

export function DirectoryDetailView({
  record,
  canUseAsk = false,
}: {
  record: DirectoryDetailRecord;
  canUseAsk?: boolean;
}): JSX.Element {
  const [mobileSpecOpen, setMobileSpecOpen] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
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

  const websiteHref = safeExternalUrl(record.websiteUrl);
  const pricingHref = safeExternalUrl(record.pricingPageUrl);
  const docsHref = safeExternalUrl(record.docsUrl);
  const statusHref = safeExternalUrl(record.statusPageUrl);
  const copyTarget = websiteHref ?? (record.domain ? `https://${record.domain}` : null);

  const tier = pricingTierMeta(record.pricingTier);
  const lastReviewed = formatIsoDate(record.lastVerifiedAt);
  const hqLabel = [record.headquartersCity, record.headquartersCountry]
    .filter((part): part is string => Boolean(part && part.trim()))
    .join(", ");

  const defaultConverterHref = buildConverterHref({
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
  });

  const compareSideHref = `/app/compare?providers=${encodeURIComponent(record.slug)}`;

  const developerItems = useMemo(() => {
    const items: Array<{ key: string; label: string }> = [];
    if (record.hasApi) items.push({ key: "api", label: "Public / partner API" });
    if (record.hasSandbox) items.push({ key: "sandbox", label: "Sandbox environment" });
    if (record.hasWebhooks) items.push({ key: "webhooks", label: "Webhooks supported" });
    for (const lang of record.sdkLanguages) {
      items.push({ key: `sdk-${lang}`, label: `SDK: ${lang}` });
    }
    return items;
  }, [record.hasApi, record.hasSandbox, record.hasWebhooks, record.sdkLanguages]);

  const kycPartners = useMemo(() => {
    const set = new Set<string>();
    for (const k of record.kycRecords) {
      for (const partner of k.verifiedBy) {
        if (partner.trim()) set.add(partner.trim());
      }
    }
    return Array.from(set);
  }, [record.kycRecords]);

  const primaryKycApproval = record.kycRecords[0]?.approvalTime ?? null;

  const hasAnyPricing =
    record.liveQuoteAdapters.length > 0 ||
    record.publishedSchedules.length > 0 ||
    record.receivingProduct !== null ||
    record.cryptoVenue !== null ||
    record.pricingReview !== null ||
    record.dbProducts.length > 0 ||
    record.dbFees.length > 0 ||
    record.dbLimits.length > 0 ||
    record.facts.length > 0 ||
    record.delivery !== null ||
    record.payerReceiptNote !== null;

  const filteredRoutes = useMemo(() => {
    const q = routeQuery.trim().toLowerCase();
    if (!q) return record.routes;
    return record.routes.filter((r) => {
      const haystack = [
        r.fromCurrency,
        r.toCurrency,
        r.originCountry,
        r.destinationCountry,
        r.product,
        r.rail,
        r.network,
        r.asset,
        r.settlement,
        r.availability,
        r.note,
        ...r.profiles,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [record.routes, routeQuery]);

  const visibleRoutes = showAllRoutes ? filteredRoutes : filteredRoutes.slice(0, 12);
  const wbSamples = record.worldBank?.samples ?? [];
  const visibleWbSamples = showAllWb ? wbSamples : wbSamples.slice(0, 10);
  const visibleSources = showAllSources ? record.sourceLinks : record.sourceLinks.slice(0, 8);

  const mobileSpecSummary = [
    record.currencies.length > 0 ? `${record.currencies.length} currencies` : null,
    record.countryNames.length > 0
      ? `${record.countryNames.length} countries`
      : record.scopeLabel,
    record.blockchains.length > 0 ? `${record.blockchains.length} chains` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const handleCopyUrl = async () => {
    if (!copyTarget) return;
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(copyTarget);
      }
      setCopiedUrl(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      setCopiedUrl(false);
    }
  };

  return (
    <article className={styles.page}>
      {/* ── Top Back Link & Breadcrumb ─────────────────────────────── */}
      <div className={styles.topBar}>
        <Link href="/app/directory" className={styles.backLink}>
          <ArrowLeft size={15} aria-hidden="true" />
          <span>Back to provider directory</span>
        </Link>

        <nav className={styles.breadcrumb} aria-label="Breadcrumb">
          <Link href="/app/directory">Directory</Link>
          <span aria-hidden="true">/</span>
          <span>{record.primaryCategory}</span>
          <span aria-hidden="true">/</span>
          <span className={styles.breadcrumbCurrent} aria-current="page">
            {record.name}
          </span>
        </nav>
      </div>

      {/* ── Editorial Identity Header ──────────────────────────────── */}
      <header className={styles.hero}>
        <div className={styles.heroIdentity}>
          <div className={styles.logoTile}>
            {record.hasWordmark ? (
              <span className={styles.logoTileWordmark}>
                <ProviderWordmark
                  slug={record.slug}
                  name={record.name}
                  size="large"
                  decorative
                />
              </span>
            ) : (
              <ProviderLogo
                slug={record.slug}
                name={record.name}
                size={48}
                loading="eager"
              />
            )}
          </div>

          <div className={styles.heroTitleBlock}>
            <div className={styles.badgeRow}>
              <span className={styles.categoryBadge}>{record.primaryCategory}</span>
              <span className={styles.tierBadge} data-tone={tier.tone}>
                <span className={styles.tierDot} aria-hidden="true" />
                {tier.label}
              </span>
              {record.hasApi ? (
                <span className={styles.apiBadge}>
                  <Code2 size={11} aria-hidden="true" />
                  API
                </span>
              ) : null}
              {record.alerts.length > 0 ? (
                <span className={styles.tierBadge} data-tone="bad">
                  <AlertTriangle size={11} aria-hidden="true" />
                  {record.alerts.length === 1
                    ? "1 active notice"
                    : `${record.alerts.length} active notices`}
                </span>
              ) : null}
            </div>

            <h1 className={styles.heroTitle}>{record.name}</h1>

            <div className={styles.heroMeta}>
              {hqLabel ? (
                <span className={styles.heroMetaItem}>
                  <Globe2 size={13} aria-hidden="true" />
                  <span>HQ: {hqLabel}</span>
                </span>
              ) : null}
              {lastReviewed ? (
                <span className={styles.heroMetaItem}>
                  <Clock size={13} aria-hidden="true" />
                  <span>Last reviewed {lastReviewed}</span>
                </span>
              ) : null}
              {record.sourceCount > 0 ? (
                <span className={styles.heroMetaItem}>
                  <FileText size={13} aria-hidden="true" />
                  <span>
                    {record.sourceCount}{" "}
                    {record.sourceCount === 1 ? "recorded source" : "recorded sources"}
                  </span>
                </span>
              ) : null}
              {record.aliases.length > 0 ? (
                <span className={styles.heroMetaItem}>
                  <span>Also known as {record.aliases.slice(0, 3).join(", ")}</span>
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <div className={styles.heroActions}>
          {websiteHref ? (
            <a
              href={websiteHref}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.actionPill}
            >
              <span>Visit website</span>
              <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          ) : null}
          {pricingHref ? (
            <a
              href={pricingHref}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.actionPill}
            >
              <span>Pricing page</span>
              <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          ) : null}
          {docsHref ? (
            <a
              href={docsHref}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.actionPill}
            >
              <span>API docs</span>
              <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          ) : null}
          <Link href={compareSideHref} className={`${styles.actionPill} ${styles.actionPillPrimary}`}>
            <span>Compare side-by-side</span>
          </Link>
        </div>
      </header>

      {/* ── Active Alert Banner ────────────────────────────────────── */}
      {record.alerts.length > 0 ? (
        <section className={styles.alertBanner} aria-label="Active regulatory and compliance notices">
          <div className={styles.alertHeader}>
            <AlertTriangle size={14} aria-hidden="true" />
            <span>
              {record.alerts.length === 1
                ? "Active regulatory notice"
                : `${record.alerts.length} active regulatory notices`}
            </span>
          </div>
          <ul className={styles.alertList}>
            {record.alerts.map((alert, index) => {
              const noticeUrl = safeExternalUrl(alert.sourceUrl);
              const alertDate = formatIsoDate(alert.reviewedAt);
              return (
                <li key={`${alert.regime}-${alert.title}-${index}`} className={styles.alertItem}>
                  <div className={styles.alertItemHead}>
                    <span className={styles.alertItemTitle}>{alert.title}</span>
                    <span className={styles.alertRegime}>{alert.regime}</span>
                    {alert.status ? (
                      <span className={styles.monoMeta}>{alert.status}</span>
                    ) : null}
                    {alertDate ? (
                      <span className={styles.monoMeta}>Reviewed {alertDate}</span>
                    ) : null}
                  </div>
                  <p className={styles.alertSummary}>{alert.summary}</p>
                  {noticeUrl ? (
                    <a
                      href={noticeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.alertLink}
                    >
                      <span>View official notice</span>
                      <ArrowUpRight size={13} aria-hidden="true" />
                    </a>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {/* ── 2-Column Editorial Split ───────────────────────────────── */}
      <div className={styles.split}>
        {/* Left Sticky Specification Rail */}
        <aside className={styles.specRail} aria-label={`${record.name} specifications`}>
          <button
            type="button"
            className={styles.mobileSpecToggle}
            aria-expanded={mobileSpecOpen}
            onClick={() => setMobileSpecOpen((open) => !open)}
          >
            <span>
              Provider specifications
              {mobileSpecSummary ? (
                <span className={styles.mobileSpecMeta}> — {mobileSpecSummary}</span>
              ) : null}
            </span>
            {mobileSpecOpen ? (
              <ChevronUp size={16} aria-hidden="true" />
            ) : (
              <ChevronDown size={16} aria-hidden="true" />
            )}
          </button>

          <div className={styles.specGroups} data-mobile-open={mobileSpecOpen}>
            <SpecListGroup
              title="Category"
              items={record.categories.map((cat) => ({ key: cat, label: cat }))}
              initialVisible={6}
            />

            <SpecListGroup
              title="Use Cases"
              items={record.useCases.map((uc) => ({ key: uc, label: uc }))}
              initialVisible={6}
            />

            <SpecListGroup
              title="Railor Data Coverage"
              items={record.dataCoverage.map((dc) => ({ key: dc, label: dc }))}
              initialVisible={6}
            />

            <SpecListGroup
              title="Blockchains Supported"
              showCount
              initialVisible={5}
              items={record.blockchains.map((chain) => ({
                key: chain,
                label: chain,
                icon: <NetworkLogo slug={toNetworkLogoSlug(chain)} size={16} />,
              }))}
            />

            <SpecListGroup
              title="Payment Rails"
              showCount
              initialVisible={5}
              items={record.paymentRails.map((rail) => ({ key: rail, label: rail }))}
            />

            <SpecListGroup
              title="On / Off-Ramps"
              items={record.rampSupport.map((ramp) => ({ key: ramp, label: ramp }))}
              initialVisible={5}
              emptyLabel="Not recorded"
            />

            <SpecListGroup
              title="Assets & Stablecoins"
              showCount
              initialVisible={6}
              items={record.assets.map((asset) => ({
                key: asset,
                label: asset,
                icon: isTickerLike(asset) ? (
                  <CurrencyLogo symbol={asset.trim()} size={15} />
                ) : undefined,
              }))}
            />

            <SpecListGroup
              title="Currencies Supported"
              showCount
              initialVisible={6}
              items={record.currencies.map((code) => ({ key: code, label: code }))}
            />

            <SpecListGroup
              title="Platform & Developer"
              initialVisible={6}
              items={developerItems}
            />

            <SpecListGroup
              title="Audience"
              items={record.audiences.map((aud) => ({ key: aud, label: aud }))}
              initialVisible={5}
            />

            <SpecListGroup
              title="Regions"
              items={record.regions.map((region) => ({ key: region, label: region }))}
              initialVisible={6}
            />

            {record.countryNames.length > 0 ? (
              <SpecListGroup
                title="Countries"
                showCount
                initialVisible={6}
                items={record.countryNames.map((c) => ({
                  key: c.code,
                  label: c.name,
                  code: c.code,
                }))}
              />
            ) : record.scopeLabel ? (
              <div className={styles.specGroup}>
                <h3 className={styles.specGroupTitle}>Countries</h3>
                <ul className={styles.specList}>
                  <li className={styles.specItem}>
                    <Globe2 size={14} className={styles.specCheck} aria-hidden="true" />
                    <span className={styles.specItemText}>{record.scopeLabel}</span>
                  </li>
                </ul>
              </div>
            ) : null}

            {hqLabel ? (
              <div className={styles.specGroup}>
                <h3 className={styles.specGroupTitle}>Headquarters</h3>
                <ul className={styles.specList}>
                  <li className={styles.specItem}>
                    <Landmark size={14} className={styles.specCheck} aria-hidden="true" />
                    <span className={styles.specItemText}>{hqLabel}</span>
                  </li>
                </ul>
              </div>
            ) : null}

            {primaryKycApproval || kycPartners.length > 0 || record.onboardingDays !== null ? (
              <div className={styles.specGroup}>
                <h3 className={styles.specGroupTitle}>KYC Turnaround</h3>
                <ul className={styles.specList}>
                  {primaryKycApproval ? (
                    <li className={styles.specItem}>
                      <Clock size={14} className={styles.specCheck} aria-hidden="true" />
                      <span className={styles.specItemText}>{primaryKycApproval}</span>
                    </li>
                  ) : null}
                  {!primaryKycApproval && record.onboardingDays !== null ? (
                    <li className={styles.specItem}>
                      <Clock size={14} className={styles.specCheck} aria-hidden="true" />
                      <span className={styles.specItemText}>
                        Approx. {record.onboardingDays}{" "}
                        {record.onboardingDays === 1 ? "day" : "days"} onboarding
                      </span>
                    </li>
                  ) : null}
                </ul>
                {kycPartners.length > 0 ? (
                  <>
                    <p className={styles.specSubLabel}>Verification partners</p>
                    <ul className={styles.specList}>
                      {kycPartners.map((partner) => (
                        <li key={partner} className={styles.specItem}>
                          <ShieldCheck size={14} className={styles.specCheck} aria-hidden="true" />
                          <span className={styles.specItemText}>{partner}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                ) : null}
              </div>
            ) : null}

            {record.domain || websiteHref || pricingHref || docsHref || statusHref ? (
              <div className={styles.specGroup}>
                <h3 className={styles.specGroupTitle}>Support &amp; Links</h3>
                {record.domain ? (
                  <div className={styles.domainRow}>
                    <span className={styles.domainText} title={record.domain}>
                      {record.domain}
                    </span>
                    {copyTarget ? (
                      <button
                        type="button"
                        className={styles.copyBtn}
                        data-copied={copiedUrl}
                        onClick={handleCopyUrl}
                        aria-label={`Copy ${record.name} URL`}
                      >
                        {copiedUrl ? (
                          <>
                            <Check size={11} aria-hidden="true" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy size={11} aria-hidden="true" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    ) : null}
                  </div>
                ) : null}
                <div className={styles.railLinks}>
                  {websiteHref ? (
                    <a
                      href={websiteHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.railLink}
                    >
                      <span>Official website</span>
                      <ArrowUpRight size={14} aria-hidden="true" />
                    </a>
                  ) : null}
                  {pricingHref ? (
                    <a
                      href={pricingHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.railLink}
                    >
                      <span>Pricing schedule</span>
                      <ArrowUpRight size={14} aria-hidden="true" />
                    </a>
                  ) : null}
                  {docsHref ? (
                    <a
                      href={docsHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.railLink}
                    >
                      <span>Developer docs</span>
                      <ArrowUpRight size={14} aria-hidden="true" />
                    </a>
                  ) : null}
                  {statusHref ? (
                    <a
                      href={statusHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.railLink}
                    >
                      <span>System status</span>
                      <ArrowUpRight size={14} aria-hidden="true" />
                    </a>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        </aside>

        {/* Right Editorial Main Column */}
        <div className={styles.main}>
          {/* 1. Overview & Headline */}
          <section className={styles.section} aria-labelledby="overview-heading">
            <div>
              <span className={styles.kicker}>Overview</span>
              <h2 id="overview-heading" className={styles.overviewHeadline}>
                {record.headline}
              </h2>
            </div>

            {record.overviewParagraphs.length > 0 ? (
              <div className={styles.proseStack}>
                {record.overviewParagraphs.map((para, i) => (
                  <p key={i}>{para}</p>
                ))}
              </div>
            ) : record.summary ? (
              <div className={styles.proseStack}>
                <p>{record.summary}</p>
              </div>
            ) : null}

            {record.customerProfileNote ? (
              <p className={styles.profileNote}>{record.customerProfileNote}</p>
            ) : null}

            {record.highlights.length > 0 ? (
              <ul className={styles.highlightList}>
                {record.highlights.map((item, i) => (
                  <li key={i}>
                    <CheckCircle2 size={15} aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            ) : null}

            {record.advertisedSettlement || record.onboardingDays !== null ? (
              <dl className={styles.quickStats}>
                {record.advertisedSettlement ? (
                  <div className={styles.quickStatTile}>
                    <dt>Published settlement</dt>
                    <dd>{record.advertisedSettlement}</dd>
                  </div>
                ) : null}
                {record.onboardingDays !== null ? (
                  <div className={styles.quickStatTile}>
                    <dt>Recorded onboarding</dt>
                    <dd>
                      {record.onboardingDays} {record.onboardingDays === 1 ? "day" : "days"}
                    </dd>
                  </div>
                ) : null}
              </dl>
            ) : null}

            {record.recordedDimensions.length > 0 ? (
              <div className={styles.matrixBox}>
                <span className={styles.matrixLabel}>Recorded data matrix</span>
                <div className={styles.matrixPills}>
                  {record.recordedDimensions.map((dim) => (
                    <span
                      key={dim.label}
                      className={styles.matrixPill}
                      data-recorded={dim.recorded}
                      title={dim.detail}
                    >
                      {dim.recorded ? (
                        <CheckCircle2 size={13} aria-hidden="true" />
                      ) : (
                        <Minus size={13} aria-hidden="true" />
                      )}
                      <span>{dim.label}</span>
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
          </section>

          {/* 2. Signature Interactive Railor Swap Card */}
          <RailorSwapCard
            variant="detail"
            defaults={record.converterDefaults}
            providerSlug={record.slug}
            providerName={record.name}
          />

          {/* 3. Recorded Fees & Pricing Schedules */}
          <section className={styles.section} aria-labelledby="pricing-heading">
            <div className={styles.sectionHead}>
              <div>
                <span className={styles.kicker}>Fees &amp; pricing</span>
                <h2 id="pricing-heading" className={styles.sectionTitle}>
                  Recorded fees &amp; pricing schedules
                </h2>
              </div>
              {pricingHref ? (
                <a
                  href={pricingHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.sourceAnchor}
                >
                  <span>Official pricing page</span>
                  <ArrowUpRight size={14} aria-hidden="true" />
                </a>
              ) : null}
            </div>

            {!hasAnyPricing ? (
              <div className={styles.emptyCard}>
                <h3>No published fee schedule recorded yet</h3>
                <p>
                  Railor does not fabricate exchange rates or transfer fees. Check the live
                  converter to compare providers that publish real-time quotes or verified fee
                  schedules on your route.
                </p>
                <Link href={defaultConverterHref} className={styles.sourceAnchor}>
                  <span>Check live converter</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </div>
            ) : (
              <div className={styles.cardStack}>
                {/* Live quote adapters */}
                {record.liveQuoteAdapters.length > 0 ? (
                  <div className={styles.liveAdapterCallout}>
                    <div className={styles.liveAdapterCopy}>
                      <ShieldCheck size={17} aria-hidden="true" />
                      <div>
                        <strong>Live public quotes active on Railor</strong>
                        <span>
                          Quoted via {record.liveQuoteAdapters.join(", ")} on supported corridors.
                        </span>
                      </div>
                    </div>
                    <Link href={defaultConverterHref} className={styles.tableCompareLink}>
                      <span>Open live quote</span>
                      <ArrowRight size={13} aria-hidden="true" />
                    </Link>
                  </div>
                ) : null}

                {/* Receiving product (e.g. India export collections) */}
                {record.receivingProduct ? (
                  <div className={styles.dossierCard}>
                    <div className={styles.dossierCardHead}>
                      <div>
                        <h3 className={styles.dossierCardTitle}>
                          {record.receivingProduct.name}
                        </h3>
                        <p className={styles.dossierCardSub}>
                          Recorded receiving account product
                        </p>
                      </div>
                      <span className={styles.tierBadge} data-tone="good">
                        <span className={styles.tierDot} aria-hidden="true" />
                        Receiving product
                      </span>
                    </div>
                    <div className={styles.dossierCardBody}>
                      <p className={styles.feeHighlight}>{record.receivingProduct.fee}</p>
                      {record.receivingProduct.currencies.length > 0 ? (
                        <div className={styles.pillList}>
                          {record.receivingProduct.currencies.map((code) => (
                            <span key={code} className={`${styles.softPill} ${styles.monoPill}`}>
                              {code}
                            </span>
                          ))}
                        </div>
                      ) : null}
                      <dl className={styles.infoGrid}>
                        {record.receivingProduct.delivery ? (
                          <div className={styles.infoCell}>
                            <dt>Delivery</dt>
                            <dd>{record.receivingProduct.delivery}</dd>
                          </div>
                        ) : null}
                        {record.receivingProduct.receipt ? (
                          <div className={styles.infoCell}>
                            <dt>Receipt / eFIRA</dt>
                            <dd>{record.receivingProduct.receipt}</dd>
                          </div>
                        ) : null}
                        {record.receivingProduct.feeTax ? (
                          <div className={styles.infoCell}>
                            <dt>Fee tax</dt>
                            <dd>{record.receivingProduct.feeTax}</dd>
                          </div>
                        ) : null}
                        {record.receivingProduct.exportTax ? (
                          <div className={styles.infoCell}>
                            <dt>Export tax</dt>
                            <dd>{record.receivingProduct.exportTax}</dd>
                          </div>
                        ) : null}
                      </dl>
                    </div>
                    {safeExternalUrl(record.receivingProduct.url) ? (
                      <div className={styles.dossierCardFoot}>
                        <span className={styles.monoMeta}>
                          {urlHostname(record.receivingProduct.url)}
                        </span>
                        <a
                          href={safeExternalUrl(record.receivingProduct.url)!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={styles.sourceAnchor}
                        >
                          <span>View product source</span>
                          <ArrowUpRight size={13} aria-hidden="true" />
                        </a>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {/* Crypto / exchange venue */}
                {record.cryptoVenue ? (
                  <div className={styles.dossierCard}>
                    <div className={styles.dossierCardHead}>
                      <div>
                        <h3 className={styles.dossierCardTitle}>
                          {record.cryptoVenue.displayName}
                        </h3>
                        <p className={styles.dossierCardSub}>
                          {CRYPTO_VENUE_KIND_LABELS[record.cryptoVenue.kind]}
                        </p>
                      </div>
                      <div className={styles.badgeRow}>
                        <span className={styles.categoryBadge}>
                          <Coins size={12} aria-hidden="true" />
                          Stablecoin venue
                        </span>
                        {record.cryptoVenue.personalOnly ? (
                          <span className={styles.tierBadge} data-tone="warn">
                            Personal accounts only
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <div className={styles.dossierCardBody}>
                      <p className={styles.feeHighlight}>{record.cryptoVenue.feeSummary}</p>
                      {record.cryptoVenue.withdrawalNote ? (
                        <p className={styles.profileNote}>{record.cryptoVenue.withdrawalNote}</p>
                      ) : null}
                      <dl className={styles.infoGrid}>
                        {record.cryptoVenue.assets.length > 0 ? (
                          <div className={styles.infoCell}>
                            <dt>Assets</dt>
                            <dd className={styles.pillList}>
                              {record.cryptoVenue.assets.map((asset) => (
                                <span
                                  key={asset}
                                  className={`${styles.softPill} ${styles.monoPill}`}
                                >
                                  {asset}
                                </span>
                              ))}
                            </dd>
                          </div>
                        ) : null}
                        {record.cryptoVenue.networks.length > 0 ? (
                          <div className={styles.infoCell}>
                            <dt>Networks</dt>
                            <dd className={styles.pillList}>
                              {record.cryptoVenue.networks.map((net) => (
                                <span key={net} className={styles.softPill}>
                                  <NetworkLogo slug={toNetworkLogoSlug(net)} size={14} />
                                  {net}
                                </span>
                              ))}
                            </dd>
                          </div>
                        ) : null}
                        {record.cryptoVenue.currencies.length > 0 ? (
                          <div className={styles.infoCell}>
                            <dt>Fiat books ({record.cryptoVenue.currencies.length})</dt>
                            <dd>{record.cryptoVenue.currencies.join(", ")}</dd>
                          </div>
                        ) : null}
                      </dl>
                    </div>
                    {safeExternalUrl(record.cryptoVenue.sourceUrl) ? (
                      <div className={styles.dossierCardFoot}>
                        <span className={styles.monoMeta}>
                          {urlHostname(record.cryptoVenue.sourceUrl!)}
                        </span>
                        <a
                          href={safeExternalUrl(record.cryptoVenue.sourceUrl)!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={styles.sourceAnchor}
                        >
                          <span>View fee schedule</span>
                          <ArrowUpRight size={13} aria-hidden="true" />
                        </a>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {/* Published fee schedules */}
                {record.publishedSchedules.map((schedule, index) => {
                  const sourceHref = safeExternalUrl(schedule.sourceUrl);
                  const observed = formatIsoDate(schedule.observedAt);
                  return (
                    <div
                      key={`${schedule.product}-${schedule.observedAt}-${index}`}
                      className={styles.dossierCard}
                    >
                      <div className={styles.dossierCardHead}>
                        <div>
                          <h3 className={styles.dossierCardTitle}>{schedule.product}</h3>
                          {schedule.side ? (
                            <p className={styles.dossierCardSub}>
                              Applies to: {schedule.side} side
                            </p>
                          ) : null}
                        </div>
                        {schedule.partial ? (
                          <span className={styles.tierBadge} data-tone="warn">
                            <span className={styles.tierDot} aria-hidden="true" />
                            Partial reference
                          </span>
                        ) : (
                          <span className={styles.tierBadge} data-tone="good">
                            <span className={styles.tierDot} aria-hidden="true" />
                            Complete schedule
                          </span>
                        )}
                      </div>

                      <div className={styles.dossierCardBody}>
                        {schedule.partial && schedule.missing.length > 0 ? (
                          <div className={styles.missingBox}>
                            <span className={styles.missingTitle}>
                              <AlertTriangle size={14} aria-hidden="true" />
                              Not yet recorded in this partial reference:
                            </span>
                            <ul className={styles.missingList}>
                              {schedule.missing.map((item, i) => (
                                <li key={i}>{item}</li>
                              ))}
                            </ul>
                          </div>
                        ) : null}

                        {schedule.payMethods.length > 0 ? (
                          <div className={styles.pillList}>
                            {schedule.payMethods.map((method) => (
                              <span key={method} className={styles.softPill}>
                                {method}
                              </span>
                            ))}
                          </div>
                        ) : null}

                        {schedule.receipt || schedule.taxIncluded !== null || schedule.taxNote ? (
                          <dl className={styles.infoGrid}>
                            {schedule.receipt ? (
                              <div className={styles.infoCell}>
                                <dt>Receipt / proof</dt>
                                <dd>{schedule.receipt}</dd>
                              </div>
                            ) : null}
                            {schedule.taxIncluded !== null ? (
                              <div className={styles.infoCell}>
                                <dt>Tax treatment</dt>
                                <dd>
                                  {schedule.taxIncluded
                                    ? "Included in displayed fee"
                                    : "Charged separately or itemized"}
                                </dd>
                              </div>
                            ) : null}
                            {schedule.taxNote ? (
                              <div className={styles.infoCell}>
                                <dt>Tax note</dt>
                                <dd>{schedule.taxNote}</dd>
                              </div>
                            ) : null}
                          </dl>
                        ) : null}

                        {schedule.notes.length > 0 ? (
                          <ul className={styles.bulletNotes}>
                            {schedule.notes.map((note, i) => (
                              <li key={i}>{note}</li>
                            ))}
                          </ul>
                        ) : null}
                      </div>

                      <div className={styles.dossierCardFoot}>
                        <span className={styles.monoMeta}>
                          {observed ? `Observed ${observed}` : "Published reference"}
                        </span>
                        {sourceHref ? (
                          <a
                            href={sourceHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={styles.sourceAnchor}
                          >
                            <span>Official source</span>
                            <ArrowUpRight size={13} aria-hidden="true" />
                          </a>
                        ) : null}
                      </div>
                    </div>
                  );
                })}

                {/* Recorded DB Products */}
                {record.dbProducts.length > 0 ? (
                  <div className={styles.dossierCard}>
                    <div className={styles.dossierCardHead}>
                      <div>
                        <h3 className={styles.dossierCardTitle}>Recorded products</h3>
                        <p className={styles.dossierCardSub}>
                          Structured product definitions in Railor&apos;s registry
                        </p>
                      </div>
                      <span className={styles.monoMeta}>
                        <Layers size={12} aria-hidden="true" /> {record.dbProducts.length}
                      </span>
                    </div>
                    <div className={styles.dossierCardBody}>
                      <dl className={styles.infoGrid}>
                        {record.dbProducts.map((prod) => (
                          <div key={prod.code} className={styles.infoCell}>
                            <dt>
                              {prod.code}
                              {prod.availability ? ` · ${prod.availability}` : ""}
                            </dt>
                            <dd>
                              <strong>{prod.name}</strong>
                              {prod.description ? (
                                <span className={styles.tableSecondary}>{prod.description}</span>
                              ) : null}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  </div>
                ) : null}

                {/* DB Fees table */}
                {record.dbFees.length > 0 ? (
                  <div className={styles.dossierCard}>
                    <div className={styles.dossierCardHead}>
                      <div>
                        <h3 className={styles.dossierCardTitle}>Recorded fee entries</h3>
                        <p className={styles.dossierCardSub}>
                          Verified percent, fixed, and FX spread records
                        </p>
                      </div>
                    </div>
                    <div className={styles.tableScroll}>
                      <table className={styles.table}>
                        <thead>
                          <tr>
                            <th>Product / Currency</th>
                            <th>Percent fee</th>
                            <th>Fixed fee</th>
                            <th>FX spread</th>
                            <th>Summary</th>
                          </tr>
                        </thead>
                        <tbody>
                          {record.dbFees.map((fee, i) => (
                            <tr key={`${fee.product ?? "fee"}-${fee.destinationCurrency ?? ""}-${i}`}>
                              <td>
                                <span className={styles.tablePrimary}>
                                  {fee.product ?? "General"}
                                </span>
                                {fee.destinationCurrency ? (
                                  <span className={styles.tableSecondary}>
                                    {fee.destinationCurrency}
                                  </span>
                                ) : null}
                              </td>
                              <td>{formatBps(fee.percentBps) ?? "—"}</td>
                              <td>
                                {fee.fixedAmount
                                  ? `${fee.fixedAmount}${fee.fixedCurrency ? ` ${fee.fixedCurrency}` : ""}`
                                  : "—"}
                              </td>
                              <td>{formatBps(fee.fxSpreadBps) ?? "—"}</td>
                              <td>
                                {fee.summary ?? "—"}
                                {fee.lastVerifiedAt ? (
                                  <span className={styles.tableSecondary}>
                                    Verified {formatIsoDate(fee.lastVerifiedAt)}
                                  </span>
                                ) : null}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : null}

                {/* DB Limits table */}
                {record.dbLimits.length > 0 ? (
                  <div className={styles.dossierCard}>
                    <div className={styles.dossierCardHead}>
                      <div>
                        <h3 className={styles.dossierCardTitle}>Recorded transfer limits</h3>
                        <p className={styles.dossierCardSub}>
                          Published minimums, maximums, and periodic caps
                        </p>
                      </div>
                    </div>
                    <div className={styles.tableScroll}>
                      <table className={styles.table}>
                        <thead>
                          <tr>
                            <th>Product / Profile</th>
                            <th>Currency</th>
                            <th>Per transfer</th>
                            <th>Daily / Monthly</th>
                            <th>Note</th>
                          </tr>
                        </thead>
                        <tbody>
                          {record.dbLimits.map((limit, i) => {
                            const perTransfer =
                              limit.minAmount || limit.maxAmount
                                ? `${limit.minAmount ?? "—"} to ${limit.maxAmount ?? "—"}`
                                : "—";
                            const periodic = [
                              limit.dailyMax ? `Daily: ${limit.dailyMax}` : null,
                              limit.monthlyMax ? `Monthly: ${limit.monthlyMax}` : null,
                            ]
                              .filter(Boolean)
                              .join(" · ");
                            return (
                              <tr key={`${limit.product ?? "lim"}-${limit.currency ?? ""}-${i}`}>
                                <td>
                                  <span className={styles.tablePrimary}>
                                    {limit.product ?? "General"}
                                  </span>
                                  {limit.customerType ? (
                                    <span className={styles.tableSecondary}>
                                      {limit.customerType}
                                    </span>
                                  ) : null}
                                </td>
                                <td>{limit.currency ?? "—"}</td>
                                <td>{perTransfer}</td>
                                <td>{periodic || "—"}</td>
                                <td>{limit.summary ?? "—"}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : null}

                {/* Provider facts, delivery & payer receipt */}
                {record.facts.length > 0 || record.delivery || record.payerReceiptNote ? (
                  <div className={styles.dossierCard}>
                    <div className={styles.dossierCardHead}>
                      <div>
                        <h3 className={styles.dossierCardTitle}>
                          Key published facts &amp; delivery
                        </h3>
                        <p className={styles.dossierCardSub}>
                          First-party operational terms referenced during price comparison
                        </p>
                      </div>
                    </div>
                    <div className={styles.dossierCardBody}>
                      {record.delivery ? (
                        <div className={styles.infoCell}>
                          <dt>Delivery speed &amp; methods</dt>
                          <dd>
                            <strong>{record.delivery.headline}</strong>
                            {record.delivery.detail ? (
                              <span className={styles.tableSecondary}>
                                {record.delivery.detail}
                              </span>
                            ) : null}
                            {record.delivery.methods.length > 0 ? (
                              <div className={styles.pillList} style={{ marginTop: 8 }}>
                                {record.delivery.methods.map((m) => (
                                  <span key={m} className={styles.softPill}>
                                    {m}
                                  </span>
                                ))}
                              </div>
                            ) : null}
                            {safeExternalUrl(record.delivery.sourceUrl) ? (
                              <div style={{ marginTop: 8 }}>
                                <a
                                  href={safeExternalUrl(record.delivery.sourceUrl)!}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className={styles.sourceAnchor}
                                >
                                  <span>Delivery source</span>
                                  <ArrowUpRight size={12} aria-hidden="true" />
                                </a>
                              </div>
                            ) : null}
                          </dd>
                        </div>
                      ) : null}

                      {record.facts.length > 0 ? (
                        <dl className={styles.infoGrid}>
                          {record.facts.map((fact, i) => {
                            const factHref = safeExternalUrl(fact.sourceUrl);
                            return (
                              <div key={`${fact.label}-${i}`} className={styles.infoCell}>
                                <dt>{fact.label}</dt>
                                <dd>
                                  <span>{fact.value}</span>
                                  {factHref ? (
                                    <div style={{ marginTop: 4 }}>
                                      <a
                                        href={factHref}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className={styles.sourceAnchor}
                                      >
                                        <span>Source</span>
                                        <ArrowUpRight size={11} aria-hidden="true" />
                                      </a>
                                    </div>
                                  ) : null}
                                </dd>
                              </div>
                            );
                          })}
                        </dl>
                      ) : null}

                      {record.payerReceiptNote ? (
                        <div className={styles.infoCell}>
                          <dt>
                            Payer receipt &amp; tax ·{" "}
                            {record.payerReceiptNote.taxIncluded
                              ? "Tax included"
                              : "Tax separate"}
                          </dt>
                          <dd>
                            <span>{record.payerReceiptNote.receipt}</span>
                            {record.payerReceiptNote.taxNote ? (
                              <span className={styles.tableSecondary}>
                                {record.payerReceiptNote.taxNote}
                              </span>
                            ) : null}
                            {record.payerReceiptNote.sources.length > 0 ? (
                              <div className={styles.pillList} style={{ marginTop: 8 }}>
                                {record.payerReceiptNote.sources.map((src, i) => {
                                  const valid = safeExternalUrl(src);
                                  if (!valid) return null;
                                  return (
                                    <a
                                      key={src}
                                      href={valid}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className={styles.sourceAnchor}
                                    >
                                      <span>
                                        Source {record.payerReceiptNote!.sources.length > 1 ? i + 1 : ""}
                                      </span>
                                      <ArrowUpRight size={11} aria-hidden="true" />
                                    </a>
                                  );
                                })}
                              </div>
                            ) : null}
                          </dd>
                        </div>
                      ) : null}
                    </div>
                  </div>
                ) : null}

                {/* Pricing review & route notes */}
                {record.pricingReview ? (
                  <div className={styles.dossierCard}>
                    <div className={styles.dossierCardHead}>
                      <div>
                        <h3 className={styles.dossierCardTitle}>Pricing verification review</h3>
                        {record.pricingReview.method ? (
                          <p className={styles.dossierCardSub}>
                            Method: {record.pricingReview.method}
                          </p>
                        ) : null}
                      </div>
                      <span className={styles.categoryBadge}>{record.pricingReview.status}</span>
                    </div>
                    <div className={styles.dossierCardBody}>
                      <p className={styles.complianceSummary}>{record.pricingReview.summary}</p>
                      {record.pricingReview.routeNotes.length > 0 ? (
                        <div className={styles.routeNotesGrid}>
                          {record.pricingReview.routeNotes.map((rn, i) => (
                            <div key={`${rn.corridor}-${i}`} className={styles.routeNoteCard}>
                              <span className={styles.routeNoteCorridor}>{rn.corridor}</span>
                              <strong>{rn.label}</strong>
                              {rn.feeHighlight ? (
                                <span className={`${styles.softPill} ${styles.monoPill}`}>
                                  {rn.feeHighlight}
                                </span>
                              ) : null}
                              <p>{rn.reason}</p>
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </div>
                    {record.pricingReview.checkedAt ||
                    safeExternalUrl(record.pricingReview.sourceUrl) ? (
                      <div className={styles.dossierCardFoot}>
                        <span className={styles.monoMeta}>
                          {record.pricingReview.checkedAt
                            ? `Checked ${formatIsoDate(record.pricingReview.checkedAt)}`
                            : "Pricing audit"}
                        </span>
                        {safeExternalUrl(record.pricingReview.sourceUrl) ? (
                          <a
                            href={safeExternalUrl(record.pricingReview.sourceUrl)!}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={styles.sourceAnchor}
                          >
                            <span>Review source</span>
                            <ArrowUpRight size={13} aria-hidden="true" />
                          </a>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            )}
          </section>

          {/* 4. Supported Corridors, Routes & World Bank Benchmarks */}
          {record.routes.length > 0 || record.worldBank ? (
            <section className={styles.section} aria-labelledby="corridors-heading">
              <div>
                <span className={styles.kicker}>Corridors &amp; benchmarks</span>
                <h2 id="corridors-heading" className={styles.sectionTitle}>
                  Supported corridors, routes &amp; benchmarks
                </h2>
              </div>

              <div className={styles.cardStack}>
                {record.routes.length > 0 ? (
                  <div className={styles.dossierCard}>
                    <div className={styles.dossierCardHead}>
                      <div>
                        <h3 className={styles.dossierCardTitle}>Recorded corridors &amp; routes</h3>
                        <p className={styles.dossierCardSub}>
                          {record.routes.length}{" "}
                          {record.routes.length === 1 ? "route" : "routes"} recorded across
                          Railor&apos;s registry
                        </p>
                      </div>
                    </div>

                    {record.routes.length > 6 ? (
                      <div className={styles.tableToolbar}>
                        <div className={styles.searchField}>
                          <Search size={14} aria-hidden="true" />
                          <input
                            type="search"
                            value={routeQuery}
                            onChange={(e) => {
                              setRouteQuery(e.target.value);
                              setShowAllRoutes(false);
                            }}
                            placeholder="Filter by currency, country, rail, or network..."
                            aria-label="Filter recorded routes"
                          />
                          {routeQuery ? (
                            <button
                              type="button"
                              className={styles.searchClear}
                              onClick={() => setRouteQuery("")}
                              aria-label="Clear route filter"
                            >
                              <X size={13} aria-hidden="true" />
                            </button>
                          ) : null}
                        </div>
                        <span className={styles.monoMeta}>
                          Showing {visibleRoutes.length} of {filteredRoutes.length}
                        </span>
                      </div>
                    ) : null}

                    {filteredRoutes.length === 0 ? (
                      <div className={styles.dossierCardBody}>
                        <p className={styles.specMuted}>
                          No recorded routes match &ldquo;{routeQuery}&rdquo;.
                        </p>
                      </div>
                    ) : (
                      <div className={styles.tableScroll}>
                        <table className={styles.table}>
                          <thead>
                            <tr>
                              <th>Corridor</th>
                              <th>Product &amp; rail</th>
                              <th>Settlement &amp; limits</th>
                              <th>Profiles</th>
                              <th>Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {visibleRoutes.map((route, i) => {
                              const pair =
                                route.fromCurrency && route.toCurrency
                                  ? `${route.fromCurrency} → ${route.toCurrency}`
                                  : route.asset && route.toCurrency
                                    ? `${route.asset} → ${route.toCurrency}`
                                    : route.fromCurrency ||
                                      route.toCurrency ||
                                      route.asset ||
                                      "Multi-currency";
                              const geo =
                                route.originCountry || route.destinationCountry
                                  ? `${route.originCountry ?? "Any"} → ${route.destinationCountry ?? "Any"}`
                                  : null;
                              const compareHref = buildRouteCompareHref(route, record);
                              const routeSourceHref = safeExternalUrl(route.sourceUrl);
                              return (
                                <tr
                                  key={`${route.source}-${pair}-${route.rail ?? ""}-${route.network ?? ""}-${i}`}
                                >
                                  <td>
                                    <span className={styles.tablePrimary}>{pair}</span>
                                    <span className={styles.tableSecondary}>
                                      {geo ? `${geo} · ` : ""}
                                      {ROUTE_SOURCE_LABELS[route.source]}
                                    </span>
                                  </td>
                                  <td>
                                    <span className={styles.tablePrimary}>
                                      {route.product ?? route.rail ?? "Standard transfer"}
                                    </span>
                                    {route.rail && route.product && route.rail !== route.product ? (
                                      <span className={styles.tableSecondary}>{route.rail}</span>
                                    ) : null}
                                    {route.network || route.asset ? (
                                      <span className={styles.tableSecondary}>
                                        {[route.asset, route.network].filter(Boolean).join(" on ")}
                                      </span>
                                    ) : null}
                                    {route.note ? (
                                      <span className={styles.tableSecondary}>{route.note}</span>
                                    ) : null}
                                  </td>
                                  <td>
                                    <span>{route.settlement ?? "—"}</span>
                                    {route.limits ? (
                                      <span className={styles.tableSecondary}>{route.limits}</span>
                                    ) : null}
                                  </td>
                                  <td>
                                    <span>
                                      {route.profiles.length > 0
                                        ? route.profiles.join(", ")
                                        : route.availability ?? "—"}
                                    </span>
                                    {route.profiles.length > 0 && route.availability ? (
                                      <span className={styles.tableSecondary}>
                                        {route.availability}
                                      </span>
                                    ) : null}
                                  </td>
                                  <td>
                                    {compareHref ? (
                                      <Link href={compareHref} className={styles.tableCompareLink}>
                                        <span>Compare</span>
                                        <ArrowRight size={12} aria-hidden="true" />
                                      </Link>
                                    ) : routeSourceHref ? (
                                      <a
                                        href={routeSourceHref}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className={styles.sourceAnchor}
                                      >
                                        <span>Source</span>
                                        <ArrowUpRight size={12} aria-hidden="true" />
                                      </a>
                                    ) : (
                                      <span className={styles.monoMeta}>—</span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {filteredRoutes.length > 12 ? (
                      <div className={styles.expandRow}>
                        <button
                          type="button"
                          className={styles.expandBtn}
                          aria-expanded={showAllRoutes}
                          onClick={() => setShowAllRoutes((prev) => !prev)}
                        >
                          {showAllRoutes ? (
                            <>
                              Show first 12 routes
                              <ChevronUp size={14} aria-hidden="true" />
                            </>
                          ) : (
                            <>
                              Show all {filteredRoutes.length} routes
                              <ChevronDown size={14} aria-hidden="true" />
                            </>
                          )}
                        </button>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {/* World Bank RPW Benchmark Table */}
                {record.worldBank ? (
                  <div className={styles.dossierCard}>
                    <div className={styles.dossierCardHead}>
                      <div>
                        <h3 className={styles.dossierCardTitle}>
                          World Bank Remittance Prices Worldwide (RPW)
                        </h3>
                        <p className={styles.dossierCardSub}>
                          Benchmark survey observations for {record.name}
                        </p>
                      </div>
                      <span className={styles.surveyBadge}>
                        <Clock size={12} aria-hidden="true" />
                        Historical survey ({record.worldBank.period}) — not today&apos;s live quote
                      </span>
                    </div>

                    <dl className={styles.wbMetrics}>
                      <div className={styles.wbMetric}>
                        <dt>Provider type</dt>
                        <dd>{record.worldBank.providerType}</dd>
                      </div>
                      <div className={styles.wbMetric}>
                        <dt>Survey samples</dt>
                        <dd>{record.worldBank.sampleCount}</dd>
                      </div>
                      <div className={styles.wbMetric}>
                        <dt>Source currencies</dt>
                        <dd>{record.worldBank.sourceCurrencies.length}</dd>
                      </div>
                      <div className={styles.wbMetric}>
                        <dt>Receiving countries</dt>
                        <dd>{record.worldBank.receivingCountries.length}</dd>
                      </div>
                    </dl>

                    {wbSamples.length > 0 ? (
                      <div className={styles.tableScroll}>
                        <table className={styles.table}>
                          <thead>
                            <tr>
                              <th>Corridor</th>
                              <th>Receiving country</th>
                              <th>Product / Channel</th>
                              <th>Fee %</th>
                              <th>Total cost %</th>
                              <th>Speed</th>
                            </tr>
                          </thead>
                          <tbody>
                            {visibleWbSamples.map((sample, i) => (
                              <tr key={`${sample.corridor}-${sample.product ?? ""}-${i}`}>
                                <td>
                                  <span className={styles.tablePrimary}>{sample.corridor}</span>
                                  <span className={styles.tableSecondary}>
                                    From {sample.fromCurrency}
                                  </span>
                                </td>
                                <td>
                                  {sample.toCountryName}{" "}
                                  <span className={styles.specItemCode}>{sample.toCountry}</span>
                                </td>
                                <td>
                                  <span>{sample.product ?? "—"}</span>
                                  {sample.channel ? (
                                    <span className={styles.tableSecondary}>{sample.channel}</span>
                                  ) : null}
                                </td>
                                <td>{formatPct(sample.feePct)}</td>
                                <td>
                                  <strong>{formatPct(sample.totalCostPct)}</strong>
                                </td>
                                <td>{sample.speed ?? "—"}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : null}

                    {wbSamples.length > 10 ? (
                      <div className={styles.expandRow}>
                        <button
                          type="button"
                          className={styles.expandBtn}
                          aria-expanded={showAllWb}
                          onClick={() => setShowAllWb((prev) => !prev)}
                        >
                          {showAllWb ? (
                            <>
                              Show first 10 samples
                              <ChevronUp size={14} aria-hidden="true" />
                            </>
                          ) : (
                            <>
                              Show all {wbSamples.length} samples
                              <ChevronDown size={14} aria-hidden="true" />
                            </>
                          )}
                        </button>
                      </div>
                    ) : null}

                    <div className={styles.dossierCardFoot}>
                      <span>{record.worldBank.attribution}</span>
                      {safeExternalUrl(record.worldBank.sourceUrl) ? (
                        <a
                          href={safeExternalUrl(record.worldBank.sourceUrl)!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={styles.sourceAnchor}
                        >
                          <span>World Bank dataset</span>
                          <ArrowUpRight size={13} aria-hidden="true" />
                        </a>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </div>
            </section>
          ) : null}

          {/* 5. KYC, Verification & Onboarding Requirements */}
          {record.kycRecords.length > 0 || record.dbRequirements.length > 0 ? (
            <section className={styles.section} aria-labelledby="kyc-heading">
              <div>
                <span className={styles.kicker}>Identity &amp; verification</span>
                <h2 id="kyc-heading" className={styles.sectionTitle}>
                  KYC, verification &amp; onboarding requirements
                </h2>
              </div>

              <div className={styles.cardStack}>
                {record.kycRecords.map((kyc, i) => {
                  const docHref = safeExternalUrl(kyc.documentsUrl);
                  return (
                    <div key={`${kyc.forLabel}-${i}`} className={styles.dossierCard}>
                      <div className={styles.dossierCardHead}>
                        <div>
                          <div className={styles.badgeRow} style={{ marginBottom: 6 }}>
                            <span className={styles.categoryBadge}>{kyc.forLabel}</span>
                            {kyc.countries.map((code) => (
                              <span key={code} className={`${styles.softPill} ${styles.monoPill}`}>
                                {code}
                              </span>
                            ))}
                          </div>
                          <p className={styles.dossierCardSub}>{kyc.scope}</p>
                        </div>
                        {kyc.approvalTime ? (
                          <span className={styles.approvalPill}>
                            <Clock size={12} aria-hidden="true" />
                            {kyc.approvalTime}
                          </span>
                        ) : null}
                      </div>

                      <div className={styles.dossierCardBody}>
                        {kyc.verifiedBy.length > 0 ? (
                          <div className={styles.verifiedByRow}>
                            <span>Verified via:</span>
                            {kyc.verifiedBy.map((partner) => (
                              <span key={partner} className={styles.softPill}>
                                <ShieldCheck size={12} aria-hidden="true" />
                                {partner}
                              </span>
                            ))}
                          </div>
                        ) : null}

                        {kyc.documents.length > 0 ? (
                          <ul className={styles.kycChecklist}>
                            {kyc.documents.map((doc, j) => (
                              <li key={j}>
                                <CheckCircle2 size={14} aria-hidden="true" />
                                <span>{doc}</span>
                              </li>
                            ))}
                          </ul>
                        ) : null}

                        {kyc.documentsNote ? (
                          <p className={styles.profileNote}>{kyc.documentsNote}</p>
                        ) : null}
                      </div>

                      {docHref ? (
                        <div className={styles.dossierCardFoot}>
                          <span className={styles.monoMeta}>{urlHostname(kyc.documentsUrl)}</span>
                          <a
                            href={docHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={styles.sourceAnchor}
                          >
                            <span>Source</span>
                            <ArrowUpRight size={13} aria-hidden="true" />
                          </a>
                        </div>
                      ) : null}
                    </div>
                  );
                })}

                {record.dbRequirements.length > 0 ? (
                  <div className={styles.dossierCard}>
                    <div className={styles.dossierCardHead}>
                      <div>
                        <h3 className={styles.dossierCardTitle}>
                          Additional recorded onboarding requirements
                        </h3>
                      </div>
                    </div>
                    <div className={styles.tableScroll}>
                      <table className={styles.table}>
                        <thead>
                          <tr>
                            <th>Requirement</th>
                            <th>Status</th>
                            <th>Country</th>
                            <th>Customer type</th>
                          </tr>
                        </thead>
                        <tbody>
                          {record.dbRequirements.map((req, i) => (
                            <tr key={`${req.label}-${i}`}>
                              <td>
                                <span className={styles.tablePrimary}>{req.label}</span>
                              </td>
                              <td>
                                <span
                                  className={styles.tierBadge}
                                  data-tone={req.mandatory ? "warn" : "neutral"}
                                >
                                  {req.mandatory ? "Mandatory" : "Conditional"}
                                </span>
                              </td>
                              <td>{req.entityCountry ?? "—"}</td>
                              <td>{req.customerType ?? "—"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : null}
              </div>
            </section>
          ) : null}

          {/* 6. Regulatory, Licensing & Compliance Record */}
          {record.licensingSummary || record.complianceRecords.length > 0 ? (
            <section className={styles.section} aria-labelledby="compliance-heading">
              <div>
                <span className={styles.kicker}>Compliance &amp; licensing</span>
                <h2 id="compliance-heading" className={styles.sectionTitle}>
                  Regulatory, licensing &amp; compliance record
                </h2>
              </div>

              {record.licensingSummary ? (
                <div className={styles.licensingBox}>
                  <Scale size={18} aria-hidden="true" />
                  <p>{record.licensingSummary}</p>
                </div>
              ) : null}

              {record.complianceRecords.length > 0 ? (
                <div className={styles.dossierCard}>
                  {record.complianceRecords.map((item, i) => {
                    const compHref = safeExternalUrl(item.sourceUrl);
                    const tone =
                      item.severity === "alert"
                        ? "bad"
                        : item.severity === "compliant"
                          ? "good"
                          : "neutral";
                    return (
                      <div key={`${item.regime}-${item.title}-${i}`} className={styles.complianceRow}>
                        <div className={styles.complianceHead}>
                          <div className={styles.complianceLeft}>
                            <span className={styles.tierBadge} data-tone={tone}>
                              <span className={styles.tierDot} aria-hidden="true" />
                              {item.status}
                            </span>
                            <span className={`${styles.softPill} ${styles.monoPill}`}>
                              {item.regime}
                            </span>
                            {item.countries.length > 0 ? (
                              <span className={styles.monoMeta}>
                                {item.countries.join(", ")}
                              </span>
                            ) : null}
                          </div>
                          {item.reviewedAt ? (
                            <span className={styles.monoMeta}>
                              Reviewed {formatIsoDate(item.reviewedAt)}
                            </span>
                          ) : null}
                        </div>

                        <h3 className={styles.complianceTitle}>{item.title}</h3>
                        <p className={styles.complianceSummary}>{item.summary}</p>

                        <div className={styles.complianceHead}>
                          {item.currencies.length > 0 ? (
                            <div className={styles.pillList}>
                              {item.currencies.map((code) => (
                                <span
                                  key={code}
                                  className={`${styles.softPill} ${styles.monoPill}`}
                                >
                                  {code}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span />
                          )}
                          {compHref ? (
                            <a
                              href={compHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={styles.sourceAnchor}
                            >
                              <span>Official notice</span>
                              <ArrowUpRight size={13} aria-hidden="true" />
                            </a>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </section>
          ) : null}

          {/* 7. Use Cases (Circle Alliance 3-column grid) */}
          {record.useCaseCards.length > 0 ? (
            <section className={styles.section} aria-labelledby="use-cases-heading">
              <div>
                <span className={styles.kicker}>Use cases</span>
                <h2 id="use-cases-heading" className={styles.sectionTitle}>
                  How teams use {record.name}
                </h2>
              </div>

              <div className={styles.useCasesGrid}>
                {record.useCaseCards.map((card) => (
                  <div key={card.id} className={styles.useCaseCard}>
                    <span className={styles.useCaseEyebrow}>{card.eyebrow}</span>
                    <h3 className={styles.useCaseTitle}>{card.title}</h3>
                    <p className={styles.useCaseDesc}>{card.description}</p>
                    <Link href={card.compareHref} className={styles.useCaseLink}>
                      <span>{card.compareLabel}</span>
                      <ArrowRight size={13} aria-hidden="true" />
                    </Link>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {/* 8. Verified Sources & Evidence Trail */}
          {record.sourceLinks.length > 0 ? (
            <section className={styles.section} aria-labelledby="sources-heading">
              <div className={styles.sectionHead}>
                <div>
                  <span className={styles.kicker}>Evidence trail</span>
                  <h2 id="sources-heading" className={styles.sectionTitle}>
                    Verified sources
                  </h2>
                </div>
                <span className={styles.monoMeta}>
                  {record.sourceLinks.length}{" "}
                  {record.sourceLinks.length === 1 ? "source" : "sources"}
                </span>
              </div>

              <div className={styles.dossierCard}>
                <ul className={styles.sourceList}>
                  {visibleSources.map((src, i) => {
                    const validHref = safeExternalUrl(src.url);
                    if (!validHref) return null;
                    const observed = formatIsoDate(src.observedAt);
                    return (
                      <li key={`${src.url}-${i}`} className={styles.sourceItem}>
                        <a
                          href={validHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={styles.sourceRowLink}
                        >
                          <span className={styles.sourceKindTag}>
                            {SOURCE_KIND_LABELS[src.kind]}
                          </span>
                          <span className={styles.sourceRowMain}>
                            <span className={styles.sourceRowLabel}>{src.label}</span>
                            <span className={styles.sourceRowHost}>{urlHostname(src.url)}</span>
                          </span>
                          <span className={styles.sourceRowDate}>{observed ?? ""}</span>
                          <ExternalLink
                            size={14}
                            className={styles.sourceRowIcon}
                            aria-hidden="true"
                          />
                        </a>
                      </li>
                    );
                  })}
                </ul>

                {record.sourceLinks.length > 8 ? (
                  <div className={styles.expandRow}>
                    <button
                      type="button"
                      className={styles.expandBtn}
                      aria-expanded={showAllSources}
                      onClick={() => setShowAllSources((prev) => !prev)}
                    >
                      {showAllSources ? (
                        <>
                          Show fewer sources
                          <ChevronUp size={14} aria-hidden="true" />
                        </>
                      ) : (
                        <>
                          Show all {record.sourceLinks.length} sources
                          <ChevronDown size={14} aria-hidden="true" />
                        </>
                      )}
                    </button>
                  </div>
                ) : null}

                {record.contributingRegistries.length > 0 ? (
                  <div className={styles.dossierCardFoot}>
                    <span className={styles.monoMeta}>
                      Datasets: {record.contributingRegistries.join(" · ")}
                    </span>
                  </div>
                ) : null}
              </div>
            </section>
          ) : null}

          {/* 9. Quiet Last Updated + Honest Third-Party Disclaimer */}
          <footer className={styles.disclaimerBlock}>
            {lastReviewed ? (
              <p className={styles.disclaimerDate}>Last updated {lastReviewed}</p>
            ) : null}
            <p>
              All product names, logos, and trademarks are the property of their respective owners
              and do not imply endorsement or partnership. Directory records reflect publicly
              documented sources and registries observed by Railor. Confirm live FX quotes, fees,
              and eligibility directly with the provider before transferring funds.
            </p>
          </footer>
        </div>
      </div>

      {/* ── Bottom Obsidian CTA Band ───────────────────────────────── */}
      <section className={styles.ctaBand} aria-labelledby="cta-band-heading">
        <div className={styles.ctaBandCopy}>
          <span className={styles.ctaBandEyebrow}>Live multi-provider comparison</span>
          <h2 id="cta-band-heading" className={styles.ctaBandTitle}>
            Ready to compare {record.name}?
          </h2>
          <p className={styles.ctaBandSub}>
            Open Railor&apos;s converter to see live exchange rates, itemized fees, and settlement
            timing alongside alternative rails for your exact corridor.
          </p>
        </div>

        <div className={styles.ctaBandActions}>
          <Link href={defaultConverterHref} className={styles.ctaBandPrimary}>
            <span>Compare the price yourself</span>
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
          <Link href={compareSideHref} className={styles.ctaBandSecondary}>
            <span>Compare side-by-side</span>
          </Link>
          {canUseAsk ? (
            <Link href="/app/ask" className={styles.ctaBandSecondary}>
              <Sparkles size={14} aria-hidden="true" />
              <span>Ask Metabolic</span>
            </Link>
          ) : websiteHref ? (
            <a
              href={websiteHref}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.ctaBandSecondary}
            >
              <span>Visit website</span>
              <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          ) : null}
        </div>
      </section>

      {/* ── Related Providers Strip ────────────────────────────────── */}
      {record.relatedProviders.length > 0 ? (
        <section className={styles.relatedSection} aria-labelledby="related-heading">
          <div className={styles.sectionHead}>
            <div>
              <span className={styles.kicker}>Peer rails</span>
              <h2 id="related-heading" className={styles.sectionTitle}>
                Related providers
              </h2>
            </div>
            <Link href="/app/directory" className={styles.sourceAnchor}>
              <span>Browse full directory</span>
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>

          <div className={styles.relatedGrid}>
            {record.relatedProviders.map((peer) => {
              const peerTier = pricingTierMeta(peer.pricingTier);
              const peerMeta =
                peer.primaryCorridorLabel ??
                (peer.currencyCount > 0
                  ? `${peer.currencyCount} currencies`
                  : peer.countryCount > 0
                    ? `${peer.countryCount} countries`
                    : peer.scopeLabel ?? "Directory record");
              return (
                <Link
                  key={peer.slug}
                  href={`/app/directory/${encodeURIComponent(peer.slug)}`}
                  className={styles.peerCard}
                >
                  <div className={styles.peerTop}>
                    <div className={styles.peerLogoBox}>
                      {peer.hasWordmark ? (
                        <ProviderWordmark
                          slug={peer.slug}
                          name={peer.name}
                          size="compact"
                          decorative
                        />
                      ) : (
                        <ProviderLogo slug={peer.slug} name={peer.name} size={34} />
                      )}
                    </div>
                    <span className={styles.tierBadge} data-tone={peerTier.tone}>
                      <span className={styles.tierDot} aria-hidden="true" />
                      {peerTier.label}
                    </span>
                  </div>

                  <div>
                    <h3 className={styles.peerName}>{peer.name}</h3>
                    <span className={styles.peerCategory}>{peer.primaryCategory}</span>
                  </div>

                  <p className={styles.peerSummary}>{peer.summary}</p>

                  <div className={styles.peerFoot}>
                    <span className={styles.monoMeta}>{peerMeta}</span>
                    <span className={styles.peerView}>
                      <span>View profile</span>
                      <ArrowRight size={12} aria-hidden="true" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      ) : null}
    </article>
  );
}
