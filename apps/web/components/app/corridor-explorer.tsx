"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Bookmark,
  Building2,
  CheckCircle2,
  ChevronDown,
  Code2,
  Compass,
  FileCheck2,
  Globe2,
  Landmark,
  Layers3,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  XCircle,
  Zap,
} from "lucide-react";
import {
  Button,
  Card,
  Chip,
  CodeSample,
  EmptyState,
  Flag,
  InterpretationBar,
  ResultRow,
  SectionLabel,
  WhyPanel,
  currencyFlagCode,
  type PickerOption,
  type Verdict,
} from "@railor/ui";
import { CurrencyLogo } from "../marketing/currency-logo";
import { RouteOptionPicker } from "./route-option-picker";
import { saveCorridor, monitorCorridor } from "../../app/app/corridors/actions";
import { ProviderLogo } from "./provider-logo";
import { RailorLoadingScreen } from "../railor-loading-screen";
import { postSearch } from "../../lib/search-client";
import {
  analyzeWhyThisRoute,
  formatDimensionLabel,
  type CorridorResultItem,
  type RouteCountryContext,
} from "../../lib/route-why-analysis";
import styles from "./corridor-explorer.module.css";

type Query = Record<string, string | number | undefined>;

export interface SearchPayload {
  interpretation: {
    tokens: Array<{
      field: string;
      value: string | number;
      label: string;
      confidence: number;
      matchedText?: string;
    }>;
    missing: string[];
    query: Query;
  };
  providersChecked: number;
  preset?: string;
  counts: Record<Verdict, number>;
  results: CorridorResultItem[];
  countryContext: RouteCountryContext | null;
  marketDiscovery?: {
    status: "complete" | "partial" | "unavailable";
    triggerReason: string;
    generatedAt: string;
    expiresAt: string;
    recommendation: {
      candidateName: string;
      label: string;
      rationale: string;
      basis: "lowest_comparable_fee" | "best_evidenced";
    } | null;
    warnings: string[];
    candidates: Array<{
      name: string;
      category: string;
      routeSummary: string;
      pricingSummary: string | null;
      feePercent: number | null;
      speedSummary: string | null;
      whyConsider: string[];
      limitations: string[];
      confidence: number;
      status: "research_required";
      sources: Array<{ title: string; url: string; publishedAt: string | null; excerpt: string }>;
    }>;
  } | null;
}

const EASE = [0.22, 1, 0.36, 1] as const;

const ROUTE_CONFIRMATION_LABEL: Record<string, string> = {
  confirmed: "Full route confirmed",
  partially_confirmed: "Partial route proof",
  unconfirmed: "Unconfirmed combination",
  unsupported: "Unsupported",
  unknown: "Unverified",
};

const ROUTE_CONFIRMATION_TONE: Record<string, "ok" | "warn" | "bad" | "neutral"> = {
  confirmed: "ok",
  partially_confirmed: "warn",
  unconfirmed: "neutral",
  unsupported: "bad",
  unknown: "neutral",
};

const STABLECOIN_MODE_LABEL: Record<string, string> = {
  direct_stablecoin: "Direct stablecoin",
  stablecoin_funded_fiat: "Stablecoin-funded fiat",
  fiat_only: "Fiat only",
  stablecoin_only: "Stablecoin only",
  hybrid: "Hybrid rail",
  unknown: "Unknown mode",
};

const PRESETS: Array<{ value: string; label: string; hint: string }> = [
  { value: "balanced", label: "Balanced", hint: "Default ranking across cost, speed and reliability" },
  { value: "cheapest", label: "Cheapest", hint: "Weights published fees and FX spread" },
  { value: "fastest", label: "Fastest settlement", hint: "Weights advertised settlement time" },
  { value: "easiest_onboarding", label: "Easiest onboarding", hint: "Weights documents and days to live" },
  { value: "widest_coverage", label: "Widest coverage", hint: "Weights published destination reach" },
  { value: "max_recipient_amount", label: "Max recipient amount", hint: "Weights published fees, proxying for what the recipient would net" },
  { value: "most_reliable", label: "Most reliable", hint: "Weights observed uptime over cost or speed" },
];

const FACT_LABELS: Record<string, string> = {
  productLabel: "Product",
  feeSummary: "Fees",
  limitSummary: "Limits",
  settlementSummary: "Settlement",
  kybSummary: "KYB",
};

const ENDPOINT_TYPE_LABEL: Record<string, string> = {
  bank_account: "Bank account",
  mobile_money: "Mobile money",
  card: "Card",
  stablecoin_wallet: "Stablecoin wallet",
  virtual_account: "Virtual account",
  merchant_checkout: "Merchant checkout",
  payment_link: "Payment link",
  local_instant_rail: "Local instant rail",
  cash_pickup: "Cash pickup",
};

type AuditBucket = "supported" | "additional_requirements" | "unavailable" | "unknown";

function labelForOption(options: PickerOption[] | undefined, value: string | number | undefined, fallback: string): string {
  if (value === undefined || value === null || value === "") return fallback;
  const str = String(value);
  return options?.find((o) => o.value === str)?.label ?? str;
}

/** Animated circular score ring for the featured working rail. */
function ScoreRing({ score, tone }: { score: number; tone: "ok" | "warn" | "bad" }) {
  const reduce = useReducedMotion();
  const r = 24;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, score));
  const targetOffset = c * (1 - clamped / 100);
  const strokeColor = tone === "ok" ? "#16a34a" : tone === "warn" ? "#d97706" : "#dc2626";

  return (
    <div className={styles.scoreRing} aria-label={`Route fit score ${clamped} out of 100`}>
      <svg viewBox="0 0 60 60" width="58" height="58" aria-hidden="true">
        <circle cx="30" cy="30" r={r} fill="none" stroke="rgba(21, 19, 16, 0.08)" strokeWidth="4.5" />
        <motion.circle
          cx="30"
          cy="30"
          r={r}
          fill="none"
          stroke={strokeColor}
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeDasharray={c}
          transform="rotate(-90 30 30)"
          initial={reduce ? { strokeDashoffset: targetOffset } : { strokeDashoffset: c }}
          animate={{ strokeDashoffset: targetOffset }}
          transition={{ duration: reduce ? 0 : 0.75, ease: EASE }}
        />
      </svg>
      <div className={styles.scoreRingText}>
        <strong>{clamped}</strong>
        <span>/100</span>
      </div>
    </div>
  );
}

/**
 * "Why this route" — Company-grade route feasibility dossier.
 * Shows what works right now, what blocks incompatible rails, what changes unlock more rails,
 * and destination regulatory readiness — without duplicating the provider directory search.
 */
export function CorridorExplorer({
  initial,
  initialQuery,
  optionsByField,
  fieldLabels,
  savedCorridorId,
  apiKey,
  savedRoutes = [],
}: {
  initial: SearchPayload;
  initialQuery: Query;
  optionsByField: Record<string, PickerOption[]>;
  fieldLabels: Record<string, string>;
  savedCorridorId?: string;
  apiKey?: string;
  /** The workspace's saved routes, shown as one-tap shortcuts above the dossier. */
  savedRoutes?: Array<{ id: string; label: string }>;
}) {
  const reduce = useReducedMotion();
  const [query, setQuery] = useState<Query>(initialQuery);
  const [preset, setPreset] = useState(initial.preset ?? "balanced");
  const [data, setData] = useState<SearchPayload>(initial);
  const [loading, setLoading] = useState(false);
  const [savedId, setSavedId] = useState<string | undefined>(savedCorridorId);
  const [monitored, setMonitored] = useState(false);
  const [showApi, setShowApi] = useState(false);
  const [pending, startTransition] = useTransition();
  const [first, setFirst] = useState(true);
  const [naturalInput, setNaturalInput] = useState("");
  const [parsing, setParsing] = useState(false);
  const [searchError, setSearchError] = useState("");
  const skipNextFetch = useRef(false);

  const analysis = useMemo(
    () =>
      analyzeWhyThisRoute({
        results: data.results,
        counts: data.counts,
        providersChecked: data.providersChecked,
        countryContext: data.countryContext,
        discoveryCount: data.marketDiscovery?.candidates.length ?? 0,
      }),
    [data],
  );

  const [focusedSlug, setFocusedSlug] = useState<string | null>(analysis.primaryRail?.provider.slug ?? null);
  const [auditBucket, setAuditBucket] = useState<AuditBucket>(
    analysis.workingRails.length > 0
      ? "supported"
      : analysis.conditionalRails.length > 0
        ? "additional_requirements"
        : "unavailable",
  );
  const [auditExpanded, setAuditExpanded] = useState(false);
  const [inspectedSlug, setInspectedSlug] = useState<string | null>(null);

  useEffect(() => {
    setFocusedSlug(analysis.primaryRail?.provider.slug ?? null);
    setInspectedSlug(null);
    setAuditExpanded(false);
    setAuditBucket(
      analysis.workingRails.length > 0
        ? "supported"
        : analysis.conditionalRails.length > 0
          ? "additional_requirements"
          : "unavailable",
    );
  }, [data, analysis.primaryRail?.provider.slug, analysis.workingRails.length, analysis.conditionalRails.length]);

  useEffect(() => {
    if (first) {
      setFirst(false);
      return;
    }
    if (skipNextFetch.current) {
      skipNextFetch.current = false;
      return;
    }
    let cancelled = false;
    setLoading(true);
    postSearch<SearchPayload>({ query, preset })
      .then((result) => {
        if (cancelled) return;
        if (result.ok) {
          setSearchError("");
          setData(result.data);
        } else setSearchError(result.message);
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(query), preset]);

  const runNaturalSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!naturalInput.trim() || parsing) return;
    setParsing(true);
    try {
      const result = await postSearch<SearchPayload>({ input: naturalInput, discover: true });
      if (!result.ok) {
        setSearchError(result.message);
        return;
      }
      setSearchError("");
      const json = result.data;
      skipNextFetch.current = true;
      setData(json);
      setQuery(json.interpretation.query);
      setSavedId(undefined);
      setMonitored(false);
      setNaturalInput("");
    } finally {
      setParsing(false);
    }
  };

  const setField = (field: string, value: string) => {
    setSavedId(undefined);
    setMonitored(false);
    setQuery((q) => ({ ...q, [field]: value }));
  };

  const clearField = (field: string) => {
    setSavedId(undefined);
    setMonitored(false);
    setQuery((q) => {
      const next = { ...q };
      delete next[field];
      return next;
    });
  };

  const save = () =>
    startTransition(async () => {
      const res = await saveCorridor(query);
      if (res.ok && res.id) setSavedId(res.id);
    });

  const monitor = () =>
    startTransition(async () => {
      let id = savedId;
      if (!id) {
        const res = await saveCorridor(query);
        if (!res.ok || !res.id) return;
        id = res.id;
        setSavedId(id);
      }
      const res = await monitorCorridor(id);
      if (res.ok) setMonitored(true);
    });

  const activeRail =
    analysis.actionableRails.find((r) => r.provider.slug === focusedSlug) ?? analysis.primaryRail;

  const entityCountryCode = query.entityCountry ? String(query.entityCountry) : null;
  const destCountryCode = query.destinationCountry ? String(query.destinationCountry) : data.countryContext?.iso2 ?? null;
  const sourceAsset = query.sourceAsset ? String(query.sourceAsset) : null;
  const destCurrency = query.destinationCurrency ? String(query.destinationCurrency) : null;
  const customerTypeLabel = labelForOption(optionsByField.customerType, query.customerType, "Business");
  const entityCountryName = labelForOption(optionsByField.entityCountry, query.entityCountry, "Global entity");
  const destCountryName =
    data.countryContext?.countryName ??
    labelForOption(optionsByField.destinationCountry, query.destinationCountry, "Any destination");

  const totalEvaluated = Math.max(1, data.providersChecked);
  const pctSupported = (data.counts.supported / totalEvaluated) * 100;
  const pctConditional = (data.counts.additional_requirements / totalEvaluated) * 100;
  const pctBlocked = (data.counts.unavailable / totalEvaluated) * 100;
  const pctUnknown = Math.max(0, 100 - pctSupported - pctConditional - pctBlocked);

  const bucketItems =
    auditBucket === "supported"
      ? analysis.workingRails
      : auditBucket === "additional_requirements"
        ? analysis.conditionalRails
        : auditBucket === "unavailable"
          ? analysis.blockedRails
          : analysis.insufficientRails;
  const visibleBucketItems = auditExpanded ? bucketItems : bucketItems.slice(0, 6);

  return (
    <div className={styles.explorer}>
      {/* YC-grade Executive Page Header */}
      <header className={styles.heading}>
        <div className={styles.headingText}>
          <span className={styles.eyebrow}>
            <Sparkles size={12} aria-hidden />
            Corporate route intelligence
          </span>
          <h1>{savedId ? "Why this saved route" : "Why this route"}</h1>
          <p>
            Company-grade feasibility breakdown — see exactly what works, which rails break and why, and what unlocks this corridor.
          </p>
        </div>
        <div className={styles.headingActions}>
          <button
            type="button"
            className={styles.apiToggle}
            data-active={showApi || undefined}
            onClick={() => setShowApi((v) => !v)}
          >
            <Code2 size={14} aria-hidden />
            {showApi ? "Hide API" : "API"}
          </button>
          <Button variant="secondary" size="sm" onClick={save} disabled={pending}>
            <Bookmark size={14} />
            {savedId ? "Saved" : "Save route"}
          </Button>
          <Button size="sm" onClick={monitor} disabled={pending || monitored}>
            <Bell size={14} />
            {monitored ? "Watching" : "Watch for changes"}
          </Button>
        </div>
      </header>

      {savedRoutes.length ? (
        <nav aria-label="Saved routes" className="saved-routes">
          <span>Saved</span>
          {savedRoutes.map((route) => (
            <a key={route.id} href={`/app/corridors?saved=${route.id}`} aria-current={route.id === savedId ? "page" : undefined}>
              {route.label}
            </a>
          ))}
          <a href="/app/corridors" className="saved-routes-new">
            + New route
          </a>
        </nav>
      ) : null}

      {/* Sleek Route Selector Command Surface */}
      <section className={styles.builder} aria-label="Route configuration">
        <form onSubmit={runNaturalSearch} className={styles.naturalSearch}>
          <Search size={16} className={styles.searchIcon} aria-hidden />
          <input
            value={naturalInput}
            onChange={(e) => setNaturalInput(e.target.value)}
            placeholder="Describe a company route — e.g. “Singapore B2B paying suppliers in UAE” or “USDT to NGN”"
            aria-label="Describe a company route"
          />
          <Button type="submit" size="sm" disabled={parsing || !naturalInput.trim()} className="w-full shrink-0 sm:w-auto">
            {parsing ? "Analyzing…" : "Analyze route"}
          </Button>
        </form>

        {searchError ? (
          <p role="alert" className="mt-3 text-[13px] font-medium text-[var(--color-bad)]">
            {searchError}
          </p>
        ) : null}

        <div className={styles.filters}>
          {["entityCountry", "customerType", "destinationCountry", "sourceAsset", "destinationCurrency"].map((field) => (
            <div key={field}>
              <label>{fieldLabels[field] ?? field}</label>
              <RouteOptionPicker
                label={fieldLabels[field] ?? field}
                options={optionsByField[field] ?? []}
                value={String(query[field] ?? "")}
                onChange={(value) => (value ? setField(field, value) : clearField(field))}
                placeholder="Any"
                renderMark={(value) =>
                  field.includes("Country") ? (
                    <Flag code={value} size={15} />
                  ) : field === "sourceAsset" ? (
                    <CurrencyLogo symbol={value} size={20} />
                  ) : field === "destinationCurrency" && currencyFlagCode(value) ? (
                    <Flag code={currencyFlagCode(value)!} size={15} />
                  ) : (
                    <Building2 size={16} />
                  )
                }
              />
            </div>
          ))}
        </div>

        <div className={styles.controlsBar}>
          <div className={styles.rankings}>
            <span className={styles.sortLabel}>Optimize for</span>
            {PRESETS.map((p) => (
              <Chip
                key={p.value}
                active={preset === p.value}
                onClick={() => setPreset(p.value)}
                title={p.hint}
                className="text-[12.5px]"
              >
                {p.label}
              </Chip>
            ))}
          </div>
          <details className={styles.advanced}>
            <summary>
              <SlidersHorizontal size={13} aria-hidden />
              More filters
            </summary>
            <div className={styles.advancedBody}>
              <InterpretationBar
                tokens={data.interpretation.tokens}
                missing={[
                  ...data.interpretation.missing,
                  ...["sourceNetwork", "paymentMethod", "product", "customerType"].filter(
                    (f) => !data.interpretation.tokens.some((t) => t.field === f),
                  ),
                ]}
                optionsByField={optionsByField}
                fieldLabels={fieldLabels}
                onChange={setField}
                onRemove={clearField}
              />
            </div>
          </details>
        </div>

        {showApi ? (
          <div className="mt-4">
            <CodeSample
              apiKey={apiKey}
              variants={[
                {
                  language: "curl",
                  label: "cURL",
                  code: `curl ${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/v1/corridors/search \\
  -H "Authorization: Bearer RAILOR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '${JSON.stringify(toSnake(query), null, 2)}'`,
                },
                {
                  language: "ts",
                  label: "TypeScript",
                  code: `const routes = await railor.corridors.search(${JSON.stringify(query, null, 2)})`,
                },
              ]}
              caption="Exact route evaluation payload behind this dossier."
            />
          </div>
        ) : null}
      </section>

      {/* SHOWSTOPPER: Matte Obsidian Corridor Verdict & Animated Rail Topology */}
      <motion.section
        className={styles.verdictHero}
        data-tone={analysis.verdictTone}
        aria-label="Corridor feasibility verdict"
        aria-busy={loading || parsing}
        initial={reduce ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduce ? 0 : 0.3, ease: EASE }}
      >
        <AnimatePresence>
          {loading || parsing ? (
            <RailorLoadingScreen
              key="why-route-loading"
              variant="overlay"
              title="Evaluating corporate route feasibility"
              steps={["Checking entity & country rules", "Testing provider rails & limits", "Mapping blockers & unlocks"]}
            />
          ) : null}
        </AnimatePresence>

        <div className={styles.verdictTop}>
          <div className={styles.verdictStatus}>
            <span className={styles.verdictDot} data-tone={analysis.verdictTone} aria-hidden />
            <strong>{analysis.verdictLabel}</strong>
          </div>
          <span className={styles.verdictTelemetry}>
            {data.providersChecked} rails audited · {PRESETS.find((p) => p.value === preset)?.label ?? "Balanced"} ranking
          </span>
        </div>

        {/* Animated 3-Node Visual Corridor Topology */}
        <div className={styles.topology}>
          <div className={styles.nodeCard}>
            <span className={styles.nodeKicker}>Origin entity</span>
            <div className={styles.nodeMain}>
              {entityCountryCode ? <Flag code={entityCountryCode} size={22} round /> : <Globe2 size={20} className="text-slate-400" />}
              <strong>{entityCountryName}</strong>
            </div>
            <div className={styles.nodeTags}>
              <span>{customerTypeLabel}</span>
              {sourceAsset ? (
                <span className={styles.assetTag}>
                  <CurrencyLogo symbol={sourceAsset} size={13} />
                  {sourceAsset}
                </span>
              ) : null}
            </div>
          </div>

          <div className={styles.railBridge} aria-hidden="true">
            <span className={styles.railLine}>
              {!reduce && analysis.verdictTone !== "blocked" ? (
                <motion.span
                  className={styles.railPulse}
                  data-tone={analysis.verdictTone}
                  initial={{ x: "-100%", opacity: 0 }}
                  animate={{ x: "320%", opacity: [0, 1, 1, 0] }}
                  transition={{ duration: 2.3, repeat: Infinity, ease: "easeInOut", repeatDelay: 0.45 }}
                />
              ) : null}
            </span>
            <div className={styles.railCenterChip} data-tone={analysis.verdictTone}>
              {analysis.primaryRail ? (
                <>
                  <ProviderLogo slug={analysis.primaryRail.provider.slug} name={analysis.primaryRail.provider.name} size={26} loading="eager" />
                  <div className={styles.railCenterCopy}>
                    <strong>{analysis.primaryRail.provider.name}</strong>
                    <span>Score {analysis.primaryRail.score}/100</span>
                  </div>
                </>
              ) : (
                <>
                  <ShieldAlert size={18} className="text-rose-400" />
                  <div className={styles.railCenterCopy}>
                    <strong>No direct rail</strong>
                    <span>{data.counts.unavailable} blocked</span>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className={styles.nodeCard} data-align="end">
            <span className={styles.nodeKicker}>Destination settlement</span>
            <div className={styles.nodeMain}>
              {destCountryCode ? <Flag code={destCountryCode} size={22} round /> : <Globe2 size={20} className="text-slate-400" />}
              <strong>{destCountryName}</strong>
            </div>
            <div className={styles.nodeTags}>
              {destCurrency ? <span>{destCurrency}</span> : null}
              {data.countryContext?.instantPaymentSystem ? (
                <span className={styles.instantTag}>
                  <Zap size={10.5} aria-hidden />
                  {data.countryContext.instantPaymentSystem}
                </span>
              ) : (
                <span>Local payout rail</span>
              )}
            </div>
          </div>
        </div>

        <p className={styles.verdictSentence}>{analysis.verdictSummary}</p>

        {/* Animated Proportional Breakdown Bar */}
        <div className={styles.proportionWrap}>
          <div className={styles.proportionBar} role="img" aria-label={`${data.counts.supported} compatible, ${data.counts.additional_requirements} conditional, ${data.counts.unavailable} blocked, ${data.counts.unknown} insufficient data out of ${data.providersChecked} rails`}>
            {pctSupported > 0 ? (
              <motion.span
                className={styles.segOk}
                initial={reduce ? false : { width: 0 }}
                animate={{ width: `${Math.max(pctSupported, 2)}%` }}
                transition={{ duration: 0.65, ease: EASE }}
              />
            ) : null}
            {pctConditional > 0 ? (
              <motion.span
                className={styles.segWarn}
                initial={reduce ? false : { width: 0 }}
                animate={{ width: `${Math.max(pctConditional, 2)}%` }}
                transition={{ duration: 0.65, delay: 0.05, ease: EASE }}
              />
            ) : null}
            {pctBlocked > 0 ? (
              <motion.span
                className={styles.segBad}
                initial={reduce ? false : { width: 0 }}
                animate={{ width: `${pctBlocked}%` }}
                transition={{ duration: 0.65, delay: 0.1, ease: EASE }}
              />
            ) : null}
            {pctUnknown > 0 ? (
              <motion.span
                className={styles.segMuted}
                initial={reduce ? false : { width: 0 }}
                animate={{ width: `${pctUnknown}%` }}
                transition={{ duration: 0.65, delay: 0.15, ease: EASE }}
              />
            ) : null}
          </div>

          <div className={styles.metricRow}>
            <MetricPill count={data.counts.supported} label="Works now" tone="ok" />
            <MetricPill count={data.counts.additional_requirements} label="Needs checks" tone="warn" />
            <MetricPill count={data.counts.unavailable} label="Blocked" tone="bad" />
            <MetricPill count={data.counts.unknown} label="Insufficient data" tone="muted" />
          </div>
        </div>
      </motion.section>

      {/* Main Executive Two-Column Workspace */}
      <div className={styles.content}>
        <div className={styles.main}>
          {/* SECTION A: WHAT WORKS FOR YOUR COMPANY */}
          <section className={styles.dossierSection} aria-label="What works for this route">
            <div className={styles.sectionHead}>
              <div>
                <span className={styles.sectionKicker} data-tone="ok">
                  <CheckCircle2 size={13} aria-hidden />
                  What works
                </span>
                <h2>Verified rails ready for your company</h2>
              </div>
              {analysis.actionableRails.length > 0 ? (
                <span className={styles.sectionBadge} data-tone="ok">
                  {analysis.actionableRails.length} {analysis.actionableRails.length === 1 ? "option" : "options"}
                </span>
              ) : (
                <span className={styles.sectionBadge} data-tone="bad">
                  0 catalog matches
                </span>
              )}
            </div>

            {analysis.actionableRails.length > 1 ? (
              <div className={styles.railSwitcher} role="tablist" aria-label="Compare working rails">
                {analysis.actionableRails.slice(0, 8).map((rail) => {
                  const selected = rail.provider.slug === activeRail?.provider.slug;
                  return (
                    <button
                      key={rail.provider.slug}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      className={styles.railTab}
                      data-active={selected || undefined}
                      onClick={() => setFocusedSlug(rail.provider.slug)}
                    >
                      <ProviderLogo slug={rail.provider.slug} name={rail.provider.name} size={22} />
                      <span className={styles.railTabName}>{rail.provider.name}</span>
                      <span className={styles.railTabScore} data-verdict={rail.eligibility}>
                        {rail.score}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : null}

            <AnimatePresence mode="wait">
              {activeRail ? (
                <motion.article
                  key={activeRail.provider.slug}
                  className={styles.winnerCard}
                  initial={reduce ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduce ? undefined : { opacity: 0, y: -4 }}
                  transition={{ duration: reduce ? 0 : 0.22, ease: EASE }}
                >
                  <div className={styles.winnerHead}>
                    <div className={styles.winnerIdentity}>
                      <ProviderLogo slug={activeRail.provider.slug} name={activeRail.provider.name} size={46} loading="eager" />
                      <div>
                        <div className={styles.winnerTitleRow}>
                          <h3>{activeRail.provider.name}</h3>
                          <span className={styles.verdictChip} data-verdict={activeRail.eligibility}>
                            {activeRail.eligibility === "supported" ? "Compatible" : "Needs onboarding checks"}
                          </span>
                          {activeRail.routeConfirmation ? (
                            <span
                              className={styles.confirmChip}
                              data-tone={ROUTE_CONFIRMATION_TONE[activeRail.routeConfirmation] ?? "neutral"}
                            >
                              {ROUTE_CONFIRMATION_LABEL[activeRail.routeConfirmation] ?? activeRail.routeConfirmation}
                            </span>
                          ) : null}
                        </div>
                        <p className={styles.winnerSub}>
                          {activeRail.provider.category.replaceAll("_", " ")} · {Math.round(activeRail.confidence * 100)}% evidence confidence
                          {activeRail.lastVerifiedAt
                            ? ` · Verified ${new Date(activeRail.lastVerifiedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}`
                            : ""}
                        </p>
                      </div>
                    </div>

                    <div className={styles.winnerRight}>
                      <ScoreRing
                        score={activeRail.score}
                        tone={activeRail.eligibility === "supported" ? "ok" : "warn"}
                      />
                      <Link href={`/app/providers/${activeRail.provider.slug}`} className={styles.profileLink}>
                        Provider profile <ArrowUpRight size={13} aria-hidden />
                      </Link>
                    </div>
                  </div>

                  {/* Why this rail works */}
                  {activeRail.reasons.length > 0 ? (
                    <div className={styles.whyBox}>
                      <span className={styles.subKicker}>Why {activeRail.provider.name} works here</span>
                      <ul>
                        {activeRail.reasons.map((r, i) => (
                          <li key={`${r.code}-${i}`}>
                            <CheckCircle2 size={14} aria-hidden />
                            <span>
                              {r.message}
                              {r.alsoTrue.length > 0 ? ` — ${r.alsoTrue.join("; ")}` : ""}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {/* Verified vs Unconfirmed Dimension Pills */}
                  {activeRail.confirmedDimensions.length > 0 || activeRail.unconfirmedDimensions.length > 0 ? (
                    <div className={styles.dimensionBox}>
                      <span className={styles.subKicker}>Route dimension proof</span>
                      <div className={styles.dimensionPills}>
                        {activeRail.confirmedDimensions.map((dim) => (
                          <span key={`ok-${dim}`} className={styles.dimPill} data-state="ok">
                            <CheckCircle2 size={12} aria-hidden />
                            {formatDimensionLabel(dim)}
                          </span>
                        ))}
                        {activeRail.unconfirmedDimensions.map((dim) => (
                          <span key={`miss-${dim}`} className={styles.dimPill} data-state="missing">
                            <XCircle size={12} aria-hidden />
                            {formatDimensionLabel(dim)} (unconfirmed)
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {/* Corporate Operational Specs Grid */}
                  <div className={styles.specGrid}>
                    {[
                      { label: "Fees", value: activeRail.facts.feeSummary },
                      { label: "Settlement", value: activeRail.receivingMode?.settlementEstimate ?? activeRail.facts.settlementSummary },
                      { label: "Limits", value: activeRail.facts.limitSummary },
                      { label: "KYB / Onboarding", value: activeRail.facts.kybSummary },
                      {
                        label: "Receiving mode",
                        value: activeRail.receivingMode
                          ? STABLECOIN_MODE_LABEL[activeRail.receivingMode.stablecoinMode] ?? activeRail.receivingMode.stablecoinMode
                          : undefined,
                      },
                      {
                        label: "Named rail / Endpoint",
                        value:
                          activeRail.receivingMode?.namedRail ??
                          (activeRail.receivingMode?.endpointType
                            ? ENDPOINT_TYPE_LABEL[activeRail.receivingMode.endpointType] ?? activeRail.receivingMode.endpointType
                            : undefined),
                      },
                    ]
                      .filter((spec): spec is { label: string; value: string } => Boolean(spec.value))
                      .map((spec) => (
                        <div key={spec.label} className={styles.specTile}>
                          <span>{spec.label}</span>
                          <strong>{spec.value}</strong>
                        </div>
                      ))}
                  </div>

                  {/* Outstanding onboarding checks */}
                  {activeRail.outstandingRequirements.length > 0 ? (
                    <div className={styles.checksBox}>
                      <span className={styles.subKicker} data-tone="warn">
                        <AlertTriangle size={12} aria-hidden />
                        Required before going live
                      </span>
                      <ul>
                        {activeRail.outstandingRequirements.map((req) => (
                          <li key={req}>{req}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {/* Expandable full first-party evidence & ranking breakdown */}
                  <details className={styles.evidenceDrawer}>
                    <summary>
                      <FileCheck2 size={14} aria-hidden />
                      <span>
                        Inspect first-party evidence &amp; scoring ({activeRail.evidence.length}{" "}
                        {activeRail.evidence.length === 1 ? "source" : "sources"})
                      </span>
                      <ChevronDown size={15} className={styles.drawerChevron} aria-hidden />
                    </summary>
                    <div className={styles.evidenceBody}>
                      <WhyPanel
                        providerName={activeRail.provider.name}
                        verdict={activeRail.eligibility}
                        reasons={activeRail.reasons}
                        evidence={activeRail.evidence}
                        lastVerifiedAt={activeRail.lastVerifiedAt}
                        outstandingRequirements={activeRail.outstandingRequirements}
                        rankingConfidence={activeRail.rankingConfidence}
                        rankingInputsUsed={activeRail.rankingInputsUsed}
                        rankingInputsMissing={activeRail.rankingInputsMissing}
                      />
                    </div>
                  </details>
                </motion.article>
              ) : (
                <div className={styles.noWinnerCard}>
                  <div className={styles.noWinnerIcon}>
                    <ShieldAlert size={20} aria-hidden />
                  </div>
                  <div>
                    <h3>No verified direct rail covers every constraint yet</h3>
                    <p>
                      Railor checked {data.providersChecked} providers without fabricating a fallback match. Inspect the exact blockers below or adjust entity/asset constraints to unlock working rails.
                    </p>
                  </div>
                </div>
              )}
            </AnimatePresence>
          </section>

          {/* SECTION B: WHAT DOESN'T WORK & WHY (BLOCKERS + UNLOCK LEVERS) */}
          <section className={styles.dossierSection} aria-label="What does not work on this route">
            <div className={styles.sectionHead}>
              <div>
                <span className={styles.sectionKicker} data-tone="bad">
                  <XCircle size={13} aria-hidden />
                  What doesn’t work
                </span>
                <h2>Why other rails fail on this route</h2>
              </div>
              <span className={styles.sectionBadge} data-tone="bad">
                {data.counts.unavailable} blocked · {data.counts.unknown} unverified
              </span>
            </div>

            {/* Concrete Unlock Levers (derived purely from real reason.wouldChange) */}
            {analysis.unlockLevers.length > 0 ? (
              <div className={styles.unlockBanner}>
                <div className={styles.unlockHead}>
                  <Compass size={15} aria-hidden />
                  <strong>What would unlock more rails</strong>
                </div>
                <ul className={styles.unlockList}>
                  {analysis.unlockLevers.map((lever) => (
                    <li key={lever.action}>
                      <div className={styles.unlockText}>
                        <span>{lever.action}</span>
                        <small>Affects {lever.affectedCount} blocked {lever.affectedCount === 1 ? "rail" : "rails"}</small>
                      </div>
                      <div className={styles.avatarStack} aria-hidden="true">
                        {lever.sampleProviders.map((p) => (
                          <span key={p.slug} title={p.name} className={styles.avatarItem}>
                            <ProviderLogo slug={p.slug} name={p.name} size={22} localOnly />
                          </span>
                        ))}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {/* Grouped Blocker Cards with Provider Logo Stacks */}
            {analysis.blockers.length > 0 ? (
              <div className={styles.blockerGrid}>
                {analysis.blockers.map((blocker, idx) => (
                  <motion.article
                    key={blocker.key}
                    className={styles.blockerCard}
                    initial={reduce ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: reduce ? 0 : 0.24, delay: reduce ? 0 : idx * 0.04, ease: EASE }}
                  >
                    <div className={styles.blockerTop}>
                      <span className={styles.blockerCount}>{blocker.count} blocked</span>
                      <span className={styles.blockerCode}>{blocker.code.replaceAll("_", " ")}</span>
                    </div>
                    <h3>{blocker.headline}</h3>
                    <div className={styles.blockerLogos}>
                      <div className={styles.avatarStack}>
                        {blocker.providers.slice(0, 5).map((p) => (
                          <span key={p.slug} title={p.name} className={styles.avatarItem}>
                            <ProviderLogo slug={p.slug} name={p.name} size={24} localOnly />
                          </span>
                        ))}
                      </div>
                      <span className={styles.blockerNames}>
                        {blocker.providers
                          .slice(0, 3)
                          .map((p) => p.name)
                          .join(", ")}
                        {blocker.count > 3 ? ` +${blocker.count - 3} more` : ""}
                      </span>
                    </div>
                    {blocker.wouldChange[0] ? (
                      <p className={styles.blockerTip}>
                        <strong>Unlock:</strong> {blocker.wouldChange[0]}
                      </p>
                    ) : null}
                  </motion.article>
                ))}
              </div>
            ) : (
              <p className={styles.emptyNote}>
                {data.counts.unavailable === 0
                  ? "No hard rejections recorded across evaluated providers for this configuration."
                  : "Expand the full rail breakdown below to inspect individual provider notes."}
              </p>
            )}

            {/* Bucketed Audit Inspector (replaces redundant provider search table) */}
            <div className={styles.auditCard}>
              <div className={styles.auditHead}>
                <div>
                  <h3>Full rail-by-rail audit</h3>
                  <p>Filter by verdict to inspect exact evidence for any of the {data.results.length} evaluated rails.</p>
                </div>
                <div className={styles.bucketTabs} role="tablist" aria-label="Filter rails by verdict">
                  {([
                    { id: "supported", label: "Works", count: analysis.workingRails.length },
                    { id: "additional_requirements", label: "Checks", count: analysis.conditionalRails.length },
                    { id: "unavailable", label: "Blocked", count: analysis.blockedRails.length },
                    { id: "unknown", label: "No data", count: analysis.insufficientRails.length },
                  ] as const).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={auditBucket === tab.id}
                      data-active={auditBucket === tab.id || undefined}
                      data-bucket={tab.id}
                      onClick={() => {
                        setAuditBucket(tab.id);
                        setAuditExpanded(false);
                        setInspectedSlug(null);
                      }}
                    >
                      {tab.label} <span>{tab.count}</span>
                    </button>
                  ))}
                </div>
              </div>

              {visibleBucketItems.length > 0 ? (
                <div className={styles.auditList}>
                  {visibleBucketItems.map((item) => {
                    const isOpen = inspectedSlug === item.provider.slug;
                    return (
                      <div key={item.provider.slug} className={styles.auditRowWrap} data-open={isOpen || undefined}>
                        <button
                          type="button"
                          className={styles.auditRow}
                          aria-expanded={isOpen}
                          onClick={() => setInspectedSlug(isOpen ? null : item.provider.slug)}
                        >
                          <div className={styles.auditProvider}>
                            <ProviderLogo slug={item.provider.slug} name={item.provider.name} size={26} localOnly />
                            <div>
                              <strong>{item.provider.name}</strong>
                              <small>{item.reasons[0]?.message ?? item.facts.feeSummary ?? "Click to inspect evidence"}</small>
                            </div>
                          </div>
                          <span className={styles.auditMeta}>
                            <span className={styles.verdictChip} data-verdict={item.eligibility}>
                              {item.eligibility === "supported"
                                ? "Works"
                                : item.eligibility === "additional_requirements"
                                  ? "Needs checks"
                                  : item.eligibility === "unavailable"
                                    ? "Blocked"
                                    : "Insufficient data"}
                            </span>
                            <ChevronDown size={14} className={styles.auditChevron} aria-hidden />
                          </span>
                        </button>
                        {isOpen ? (
                          <div className={styles.auditDetail}>
                            <ResultRow
                              defaultOpen
                              mark={<ProviderLogo slug={item.provider.slug} name={item.provider.name} size={34} />}
                              name={item.provider.name}
                              category={item.provider.category}
                              verdict={item.eligibility}
                              confidence={item.confidence}
                              lastVerifiedAt={item.lastVerifiedAt}
                              isDemo={item.provider.isDemo}
                              facts={Object.entries(item.facts)
                                .filter(([, v]) => Boolean(v))
                                .map(([k, v]) => ({ label: FACT_LABELS[k] ?? k, value: String(v) }))}
                              actions={
                                <Link href={`/app/providers/${item.provider.slug}`} className="text-[12.5px] font-medium text-[var(--color-purple)]">
                                  Profile →
                                </Link>
                              }
                            >
                              <WhyPanel
                                providerName={item.provider.name}
                                verdict={item.eligibility}
                                reasons={item.reasons}
                                evidence={item.evidence}
                                lastVerifiedAt={item.lastVerifiedAt}
                                outstandingRequirements={item.outstandingRequirements}
                                rankingConfidence={item.rankingConfidence}
                                rankingInputsUsed={item.rankingInputsUsed}
                                rankingInputsMissing={item.rankingInputsMissing}
                              />
                            </ResultRow>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className={styles.emptyNote}>No providers in this bucket for the current corridor.</p>
              )}

              {bucketItems.length > 6 ? (
                <button
                  type="button"
                  className={styles.showAllBtn}
                  onClick={() => setAuditExpanded((v) => !v)}
                >
                  {auditExpanded ? "Show fewer rails" : `Show all ${bucketItems.length} rails in this group`}
                </button>
              ) : null}
            </div>
          </section>

          {data.marketDiscovery ? (
            <details className={styles.discovery} open={!analysis.primaryRail}>
              <summary>
                <Layers3 size={15} aria-hidden />
                Fresh market discovery · {data.marketDiscovery.candidates.length} leads outside catalog
              </summary>
              <MarketDiscoveryPanel discovery={data.marketDiscovery} />
            </details>
          ) : null}

          {!data.results.length && !destCountryCode && !sourceAsset ? (
            <EmptyState
              what="No providers evaluated"
              why="Add at least a destination or an asset and Railor will evaluate every mapped provider against it."
              actionLabel="Add a destination"
              onAction={() => setField("destinationCountry", "AE")}
            />
          ) : null}
        </div>

        {/* RIGHT SIDEBAR: Dynamic Company Readiness + Destination Regulatory Dossier */}
        <aside className={styles.sidebar}>
          <section className={styles.readinessCard} aria-label="Company readiness brief">
            <div className={styles.sidebarHead}>
              <ShieldCheck size={16} aria-hidden />
              <h2>Company readiness</h2>
            </div>
            <ul className={styles.readinessList}>
              {analysis.readiness.map((item) => (
                <li key={item.id} data-status={item.status}>
                  <span className={styles.readinessIcon} aria-hidden>
                    {item.status === "pass" ? (
                      <CheckCircle2 size={15} />
                    ) : item.status === "warn" ? (
                      <AlertTriangle size={15} />
                    ) : item.status === "fail" ? (
                      <XCircle size={15} />
                    ) : (
                      <Landmark size={15} />
                    )}
                  </span>
                  <div>
                    <strong>{item.title}</strong>
                    <p>{item.detail}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className={styles.contextCard} aria-label="Destination regulatory dossier">
            <div className={styles.sidebarHead}>
              <Globe2 size={16} aria-hidden />
              <h2>Market &amp; regulation</h2>
              {data.countryContext ? (
                <span className={styles.contextFlag}>
                  <Flag code={data.countryContext.iso2} size={16} round />
                </span>
              ) : null}
            </div>

            {data.countryContext ? (
              <>
                <p className={styles.contextCountry}>
                  {data.countryContext.countryName ?? data.countryContext.iso2} · Destination corridor rules
                </p>
                <dl className={styles.contextGrid}>
                  {data.countryContext.instantPaymentSystem ? (
                    <div className={styles.contextTile}>
                      <dt>Instant rail</dt>
                      <dd>{data.countryContext.instantPaymentSystem}</dd>
                    </div>
                  ) : null}
                  {data.countryContext.localPaymentRails.length > 0 ? (
                    <div className={styles.contextTile}>
                      <dt>Local bank rails</dt>
                      <dd>{data.countryContext.localPaymentRails.join(", ")}</dd>
                    </div>
                  ) : null}
                  {data.countryContext.cryptoStatus ? (
                    <div className={styles.contextTile}>
                      <dt>Crypto status</dt>
                      <dd>{data.countryContext.cryptoStatus}</dd>
                    </div>
                  ) : null}
                  {data.countryContext.stablecoinStatus ? (
                    <div className={styles.contextTile}>
                      <dt>Stablecoins</dt>
                      <dd>{data.countryContext.stablecoinStatus}</dd>
                    </div>
                  ) : null}
                </dl>

                {data.countryContext.kycRequirements.length +
                  data.countryContext.kybRequirements.length +
                  data.countryContext.amlRequirements.length +
                  data.countryContext.crossBorderRestrictions.length >
                0 ? (
                  <details className={styles.regulatoryDetails}>
                    <summary>
                      <span>KYB, AML &amp; cross-border rules</span>
                      <ChevronDown size={14} aria-hidden />
                    </summary>
                    <ul>
                      {[
                        ...data.countryContext.kybRequirements,
                        ...data.countryContext.kycRequirements,
                        ...data.countryContext.amlRequirements,
                        ...data.countryContext.crossBorderRestrictions,
                      ].map((item, index) => (
                        <li key={index}>{item}</li>
                      ))}
                    </ul>
                  </details>
                ) : null}

                <p className={styles.contextDisclaimer}>
                  Country-level regulatory research — explains local market rules without overriding provider verdicts.
                </p>
                {data.countryContext.lastResearchedAt ? (
                  <small className={styles.contextDate}>
                    Updated {new Date(data.countryContext.lastResearchedAt).toLocaleDateString("en-GB", { timeZone: "UTC" })}
                  </small>
                ) : null}
              </>
            ) : (
              <p className={styles.emptyNote}>
                {destCountryCode
                  ? `No destination regulatory profile indexed yet for ${destCountryName}.`
                  : "Pick a destination country above to load its local rail and regulatory dossier."}
              </p>
            )}

            <Link href="/docs/pricing#routing" className={styles.methodologyLink}>
              How Railor evaluates company routes <ArrowRight size={12} aria-hidden />
            </Link>
          </section>
        </aside>
      </div>
    </div>
  );
}

function MetricPill({
  count,
  label,
  tone,
}: {
  count: number;
  label: string;
  tone: "ok" | "warn" | "bad" | "muted";
}) {
  return (
    <div className={styles.metricPill} data-tone={tone}>
      <span className={styles.metricDot} aria-hidden />
      <strong>{count}</strong>
      <span>{label}</span>
    </div>
  );
}

function MarketDiscoveryPanel({ discovery }: { discovery: NonNullable<SearchPayload["marketDiscovery"]> }) {
  return (
    <Card className="mt-3 flex flex-col gap-4 border-[var(--color-purple)]/25 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <SectionLabel>Fresh market discovery</SectionLabel>
          <h2 className="text-[18px] font-semibold">New rails and providers outside the verified catalog</h2>
          <p className="max-w-3xl text-[12.5px] text-[var(--color-muted)]">{discovery.triggerReason}</p>
        </div>
        <span className="rounded-full bg-[var(--color-lavender)] px-2.5 py-1 text-[12px] font-medium text-[var(--color-purple-deep)]">
          Refreshed {new Date(discovery.generatedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" })} UTC
        </span>
      </div>

      {discovery.recommendation ? (
        <div className="rounded-[14px] bg-[var(--color-lavender)] p-4">
          <p className="text-[12.5px] font-bold text-[var(--color-purple-deep)]">{discovery.recommendation.label}</p>
          <p className="mt-1 text-[16px] font-semibold">{discovery.recommendation.candidateName}</p>
          <p className="mt-1 text-[12.5px] text-[var(--color-muted)]">{discovery.recommendation.rationale}</p>
        </div>
      ) : null}

      {discovery.candidates.length ? (
        <div className="grid gap-3 lg:grid-cols-2">
          {discovery.candidates.map((candidate) => (
            <article key={`${candidate.name}-${candidate.sources[0]?.url}`} className="flex flex-col gap-3 rounded-[16px] border border-[var(--color-line)] p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-semibold">{candidate.name}</h3>
                  <p className="text-[12.5px] font-semibold text-[var(--color-faint)]">
                    {candidate.category.replaceAll("_", " ")} · research required
                  </p>
                </div>
                <span className="text-[12px] font-medium text-[var(--color-purple)]">
                  {Math.round(candidate.confidence * 100)}% confidence
                </span>
              </div>
              <p className="text-[13px] text-[var(--color-muted)]">{candidate.routeSummary}</p>
              <div className="grid gap-2 text-[12.5px] sm:grid-cols-2">
                <p><span className="font-medium">Pricing: </span>{candidate.pricingSummary ?? "Not found"}</p>
                <p><span className="font-medium">Speed: </span>{candidate.speedSummary ?? "Not found"}</p>
              </div>
              {candidate.whyConsider.length ? (
                <div>
                  <p className="text-[12.5px] font-bold text-[var(--color-faint)]">Why consider it</p>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-[12px] text-[var(--color-muted)]">
                    {candidate.whyConsider.map((reason) => (
                      <li key={reason}>{reason}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <div className="flex flex-wrap gap-x-3 gap-y-1 border-t border-[var(--color-line)] pt-3">
                {candidate.sources.map((source) => (
                  <a key={source.url} href={source.url} target="_blank" rel="noreferrer" className="text-[12px] font-medium text-[var(--color-purple)]" title={source.excerpt}>
                    {source.title} ↗
                  </a>
                ))}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <p className="text-[13px] text-[var(--color-muted)]">No current source passed Railor’s citation checks for this exact direction.</p>
      )}

      <p className="text-[12.5px] text-[var(--color-faint)]">{discovery.warnings.join(" ")}</p>
    </Card>
  );
}

function toSnake(query: Query) {
  const map: Record<string, string> = {
    entityCountry: "entity_country",
    customerType: "customer_type",
    sourceCountry: "source_country",
    sourceCurrency: "source_currency",
    destinationCountry: "destination_country",
    sourceAsset: "asset",
    sourceNetwork: "network",
    destinationCurrency: "destination_currency",
    paymentMethod: "payment_method",
  };
  return Object.fromEntries(
    Object.entries(query)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => [map[k] ?? k, v]),
  );
}
