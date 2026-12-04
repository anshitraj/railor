"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { AnimatePresence } from "motion/react";
import Link from "next/link";
import { Search, Bookmark, Bell, Building2, SlidersHorizontal, ArrowRight, Map, Info } from "lucide-react";
import { Flag, currencyFlagCode } from "@railor/ui";
import { CurrencyLogo } from "../marketing/currency-logo";
import { RouteOptionPicker } from "./route-option-picker";
import styles from "./corridor-explorer.module.css";
import {
  Button,
  Card,
  Chip,
  CodeSample,
  EmptyState,
  InterpretationBar,
  ResultRow,
  SectionLabel,
  WhyPanel,
  type PickerOption,
  type Verdict,
} from "@railor/ui";
import { saveCorridor, monitorCorridor } from "../../app/app/corridors/actions";
import { ProviderLogo } from "./provider-logo";
import { RailorLoadingScreen } from "../railor-loading-screen";
import { postSearch } from "../../lib/search-client";

type Query = Record<string, string | number | undefined>;

interface SearchPayload {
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
  results: Array<{
    provider: { slug: string; name: string; category: string; isDemo?: boolean };
    eligibility: Verdict;
    confidence: number;
    lastVerifiedAt: string | null;
    reasons: Array<{ code: string; message: string; alsoTrue: string[]; wouldChange: string[] }>;
    outstandingRequirements: string[];
    facts: Record<string, string | undefined>;
    evidence: Array<{
      sourceUrl: string;
      sourceTitle: string;
      sourceType: string;
      retrievedAt: string;
      lastVerifiedAt: string;
      confidence: number;
      rawExcerpt?: string;
    }>;
    receivingMode: {
      stablecoinMode: string;
      endpointType: string | null;
      namedRail: string | null;
      settlementEstimate: string | null;
      complianceDocs: string | null;
    } | null;
    /** How complete the evidence is for the exact requested route — a different axis from `eligibility`. Null when the query never asked for a full route. */
    routeConfirmation: string | null;
    confirmedDimensions: string[];
    unconfirmedDimensions: string[];
    rankingConfidence: number;
    score: number;
    rankingInputsUsed: string[];
    rankingInputsMissing: string[];
  }>;
  countryContext: {
    iso2: string;
    countryName: string | null;
    cryptoStatus: string | null;
    stablecoinStatus: string | null;
    instantPaymentSystem: string | null;
    localPaymentRails: string[];
    kycRequirements: string[];
    kybRequirements: string[];
    amlRequirements: string[];
    crossBorderRestrictions: string[];
    lastResearchedAt: string | null;
  } | null;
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

const ROUTE_CONFIRMATION_LABEL: Record<string, string> = {
  confirmed: "Confirmed",
  partially_confirmed: "Partially confirmed",
  unconfirmed: "Unconfirmed",
  unsupported: "Unsupported",
  unknown: "Unknown",
};

const ROUTE_CONFIRMATION_STYLE: Record<string, string> = {
  confirmed: "bg-[var(--color-ok-bg)] text-[var(--color-ok)]",
  partially_confirmed: "bg-[var(--color-lavender)] text-[var(--color-purple-deep)]",
  unconfirmed: "bg-[var(--color-canvas)] text-[var(--color-muted)]",
  unsupported: "bg-[var(--color-bad-bg)] text-[var(--color-bad)]",
  unknown: "bg-[var(--color-canvas)] text-[var(--color-muted)]",
};

const STABLECOIN_MODE_LABEL: Record<string, string> = {
  direct_stablecoin: "Direct stablecoin",
  stablecoin_funded_fiat: "Stablecoin-funded fiat",
  fiat_only: "Fiat only",
  stablecoin_only: "Stablecoin only",
  hybrid: "Hybrid",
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

/**
 * The signature operational screen. It opens with a working answer on the
 * Balanced preset — filters refine, they are never a prerequisite.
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
  /** The workspace's saved routes, shown as one-tap shortcuts above the explorer. */
  savedRoutes?: Array<{ id: string; label: string }>;
}) {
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
  const [providerSearch, setProviderSearch] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const filteredProviders = data.results.filter(result => `${result.provider.name} ${result.provider.slug}`.toLowerCase().includes(providerSearch.trim().toLowerCase()));
  const visibleProviders = showAll ? filteredProviders : filteredProviders.slice(0, 5);
  useEffect(() => { setSelectedSlug(null); setShowAll(false); }, [data]);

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

  /**
   * The only "type a sentence" entry point once you're signed in — the
   * homepage's version is logged-out only. Reuses the same /api/search the
   * homepage and every other query path here already calls, so a full
   * corridor swap costs one request instead of two: this fetch's own
   * response replaces `data` directly, and the effect above skips its own
   * redundant refetch for the `query` change this triggers.
   */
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

  const setField = (field: string, value: string) => { setSavedId(undefined); setMonitored(false); setQuery((q) => ({ ...q, [field]: value })); };
  const clearField = (field: string) => {
    setSavedId(undefined); setMonitored(false);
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

  return (
    <div className={styles.explorer}>
      <div className={styles.heading}>
        <div className="flex flex-col gap-1">
          <span className="product-eyebrow">Route intelligence</span>
          <h1>{savedId ? "Your saved route" : "Explore a route"}</h1>
          <p>
            See which providers can serve this route, and why.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={save} disabled={pending}>
            <Bookmark size={14} />{savedId ? "Saved" : "Save route"}
          </Button>
          <Button size="sm" onClick={monitor} disabled={pending || monitored}>
            <Bell size={14} />{monitored ? "Watching" : "Watch for changes"}
          </Button>
        </div>
      </div>

      {savedRoutes.length ? <nav aria-label="Saved routes" className="saved-routes"><span>Saved</span>{savedRoutes.map((route) => <a key={route.id} href={`/app/corridors?saved=${route.id}`} aria-current={route.id === savedId ? "page" : undefined}>{route.label}</a>)}<a href="/app/corridors" className="saved-routes-new">+ New route</a></nav> : null}
      <section className={styles.builder}><h2>Choose a route</h2>
      <form
        onSubmit={runNaturalSearch}
        className={styles.naturalSearch}
      >
        <Search size={16} className="ml-2 hidden shrink-0 text-[var(--color-faint)] sm:block" aria-hidden />
        <input
          value={naturalInput}
          onChange={(e) => setNaturalInput(e.target.value)}
          placeholder="Describe it — e.g. “USDT to NGN for a Nigerian business”"
          className="w-full flex-1 bg-transparent px-2 py-2.5 text-[14px] outline-none sm:px-0 sm:text-[15px]"
          aria-label="Describe a new route"
        />
        <Button type="submit" size="sm" disabled={parsing || !naturalInput.trim()} className="w-full shrink-0 sm:w-auto">
          {parsing ? "Reading…" : "Search"}
        </Button>
      </form>

      {searchError ? (
        <p role="alert" className="text-[13px] font-medium text-[var(--color-bad)]">
          {searchError}
        </p>
      ) : null}

      <div className={styles.manual}>
        <p>Or pick the details</p>
        <div className={styles.filters}>{["entityCountry", "customerType", "destinationCountry", "sourceAsset", "destinationCurrency"].map(field => <div key={field}><label>{fieldLabels[field] ?? field}</label><RouteOptionPicker label={fieldLabels[field] ?? field} options={optionsByField[field] ?? []} value={String(query[field] ?? "")} onChange={value => value ? setField(field, value) : clearField(field)} placeholder="Any" renderMark={value => field.includes("Country") ? <Flag code={value} size={15} /> : field === "sourceAsset" ? <CurrencyLogo symbol={value} size={20} /> : field === "destinationCurrency" && currencyFlagCode(value) ? <Flag code={currencyFlagCode(value)!} size={15} /> : <Building2 size={16} />} /></div>)}</div>
      </div>
      <details className={styles.advanced}><summary><SlidersHorizontal size={14} />More filters</summary>
      <div className="flex flex-col gap-4 pt-4">
        <div className="flex flex-col gap-2">
          <SectionLabel>Route</SectionLabel>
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

      </div></details>
        <div className={styles.rankings}>
          <span className="mr-1 text-[13.5px] font-semibold text-[var(--color-ink-soft)]">Sort by</span>
          {PRESETS.map((p) => (
            <Chip
              key={p.value}
              active={preset === p.value}
              onClick={() => setPreset(p.value)}
              title={p.hint}
              className="text-[13px]"
            >
              {p.label}
            </Chip>
          ))}
          <span className="flex-1" />
          <button
            type="button"
            onClick={() => setShowApi((v) => !v)}
            className="text-[12.5px] font-medium text-[var(--color-purple)]"
          >
            {showApi ? "Hide API request" : "Show API request"}
          </button>
        </div>

        {showApi ? (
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
            caption="This is the exact query behind the results below."
          />
        ) : null}
      </section>

      <div className={styles.content}><div className={styles.main}>
      <div className={styles.summary}>
      <CatalogRecommendation results={data.results} preset={data.preset ?? preset} />

      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <Count value={data.providersChecked} label="providers checked" />
        <Count value={data.counts.supported} label="compatible" tone="ok" />
        <Count value={data.counts.additional_requirements} label="additional requirements" tone="warn" />
        <Count value={data.counts.unavailable} label="unavailable" tone="bad" />
        <Count value={data.counts.unknown} label="insufficient data" />
        {loading ? <span className="text-[12px] text-[var(--color-muted)]">Re-evaluating…</span> : null}
      </div>

      </div>


      <section className={styles.results} aria-label="Corridor provider results" aria-busy={loading || parsing}>
        <AnimatePresence>
          {loading || parsing ? (
            <RailorLoadingScreen
              key="corridor-loading"
              variant="overlay"
              title="Evaluating corridor providers"
              steps={["Checking corridor rules", "Matching eligible providers", "Scoring fees & compliance"]}
            />
          ) : null}
        </AnimatePresence>
        <div className={styles.resultsHeading}><div><h2>Providers ({visibleProviders.length} of {data.results.length})</h2><p>Each one checked against this route, with its evidence</p></div><label className={styles.providerSearch}><Search size={14} /><input aria-label="Search corridor providers" placeholder="Search providers" value={providerSearch} onChange={event => { setProviderSearch(event.target.value); setShowAll(false); }} /></label></div>
        <div className={styles.tableHead} aria-hidden><span>Provider</span><span>Result</span><span>Fees</span><span>Confidence</span><span /></div>
        <div className={styles.rows} data-expanded={showAll}>{visibleProviders.map(result => <div key={result.provider.slug} className={styles.row} data-selected={selectedSlug === result.provider.slug}>
          <div className={styles.provider}><ProviderLogo slug={result.provider.slug} name={result.provider.name} size={25} /><strong>{result.provider.name}</strong></div>
          <span className={styles.verdict} data-verdict={result.eligibility}>{result.routeConfirmation === "partially_confirmed" ? "Partial match" : result.eligibility === "supported" ? "Compatible" : result.eligibility === "additional_requirements" ? "Needs checks" : result.eligibility === "unavailable" ? "Not supported" : "Not enough data"}</span>
          <span className={styles.price} title={result.facts.feeSummary}>{result.facts.feeSummary ?? "Not available"}</span>
          <span className={styles.evidence}><i style={{ height: `${Math.max(4, result.confidence * 15)}px` }} />{Math.round(result.confidence * 100)}%<small>confidence</small></span>
          <button type="button" aria-expanded={selectedSlug === result.provider.slug} aria-controls="corridor-provider-details" onClick={() => setSelectedSlug(selectedSlug === result.provider.slug ? null : result.provider.slug)}>{selectedSlug === result.provider.slug ? "Hide details" : "View details"}<ArrowRight size={12} /></button>
        </div>)}</div>
        {!filteredProviders.length && <p className={styles.noMatches}>No providers match your search.</p>}
        {filteredProviders.length > 5 && <button type="button" className={styles.showAll} aria-expanded={showAll} onClick={() => setShowAll(value => !value)}>{showAll ? "Show fewer providers" : `Show all ${filteredProviders.length} providers`}</button>}
      </section>
      <div id="corridor-provider-details" className={styles.details}>
      {data.results.length ? (
        <div className="flex flex-col gap-2">
          {data.results.filter(result => result.provider.slug === selectedSlug).map((result) => (
            <ResultRow
              key={result.provider.slug}
              defaultOpen
              mark={<ProviderLogo slug={result.provider.slug} name={result.provider.name} size={36} />}
              name={result.provider.name}
              category={result.provider.category}
              verdict={result.eligibility}
              confidence={result.confidence}
              lastVerifiedAt={result.lastVerifiedAt}
              isDemo={result.provider.isDemo}
              facts={[
                ...Object.entries(result.facts)
                  .filter(([, v]) => Boolean(v))
                  .map(([k, v]) => ({ label: FACT_LABELS[k] ?? k, value: String(v) })),
                ...(result.receivingMode
                  ? [
                      {
                        label: "Receiving mode",
                        value:
                          STABLECOIN_MODE_LABEL[result.receivingMode.stablecoinMode] ??
                          result.receivingMode.stablecoinMode,
                      },
                      ...(result.receivingMode.namedRail
                        ? [{ label: "Named rail", value: result.receivingMode.namedRail }]
                        : []),
                      ...(result.receivingMode.endpointType
                        ? [
                            {
                              label: "Endpoint",
                              value:
                                ENDPOINT_TYPE_LABEL[result.receivingMode.endpointType] ??
                                result.receivingMode.endpointType,
                            },
                          ]
                        : []),
                      ...(result.receivingMode.settlementEstimate
                        ? [{ label: "Settlement", value: result.receivingMode.settlementEstimate }]
                        : []),
                      ...(result.receivingMode.complianceDocs
                        ? [{ label: "Compliance docs", value: result.receivingMode.complianceDocs }]
                        : []),
                    ]
                  : []),
              ]}
              actions={
                <Link
                  href={`/app/providers/${result.provider.slug}`}
                  className="text-[12.5px] font-medium text-[var(--color-purple)]"
                >
                  Profile →
                </Link>
              }
            >
              {result.routeConfirmation ? (
                <div className="flex flex-col gap-2 border-b border-[var(--color-line)] px-4 py-3">
                  <div className="flex items-center gap-2">
                    <span className="text-[12.5px] font-bold text-[var(--color-faint)]">
                      Route confirmation
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[12.5px] font-medium ${
                        ROUTE_CONFIRMATION_STYLE[result.routeConfirmation] ?? ROUTE_CONFIRMATION_STYLE.unknown
                      }`}
                    >
                      {ROUTE_CONFIRMATION_LABEL[result.routeConfirmation] ?? result.routeConfirmation}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px]">
                    {result.confirmedDimensions.map((d) => (
                      <span key={d} className="text-[var(--color-ok)]">
                        {d} ✓
                      </span>
                    ))}
                    {result.unconfirmedDimensions.map((d) => (
                      <span key={d} className="text-[var(--color-faint)]">
                        {d} ✗
                      </span>
                    ))}
                  </div>
                  {result.routeConfirmation === "partially_confirmed" || result.routeConfirmation === "unconfirmed" ? (
                    <p className="text-[13px] text-[var(--color-muted)]">
                      Railor understood exactly what you asked for — the pieces above are real, individually-verified
                      facts. It has no single source proving they hold together as one route yet.
                    </p>
                  ) : null}
                </div>
              ) : null}
              <WhyPanel
                providerName={result.provider.name}
                verdict={result.eligibility}
                reasons={result.reasons}
                evidence={result.evidence}
                lastVerifiedAt={result.lastVerifiedAt}
                outstandingRequirements={result.outstandingRequirements}
                rankingConfidence={result.rankingConfidence}
                rankingInputsUsed={result.rankingInputsUsed}
                rankingInputsMissing={result.rankingInputsMissing}
              />
            </ResultRow>
          ))}
        </div>
      ) : (
        <EmptyState
          what="No providers evaluated"
          why="Add at least a destination or an asset and Railor will evaluate every mapped provider against it."
          actionLabel="Add a destination"
          onAction={() => setField("destinationCountry", "AE")}
        />
      )}
      </div>
      {data.marketDiscovery && <details className={styles.discovery}><summary>Fresh market discovery · {data.marketDiscovery.candidates.length} leads</summary><MarketDiscoveryPanel discovery={data.marketDiscovery} /></details>}
      </div><aside className={styles.sidebar}>
        <section className={styles.nextSteps}><h2><Info size={17} />Next steps</h2><ol><li>Review provider coverage and evidence.</li><li>Check the destination’s regulatory context.</li><li>Monitor this corridor for updates.</li></ol></section>
        <section className={styles.context}><h2><Map size={17} />Market & regulatory context {data.countryContext && <Flag code={data.countryContext.iso2} size={15} />}</h2>
      {data.countryContext ? (
        <Card className="flex flex-col gap-2 p-5">
          <SectionLabel>
            {data.countryContext.countryName ?? data.countryContext.iso2} — regulatory context
          </SectionLabel>
          <div className="grid gap-x-6 gap-y-2 text-[13px] sm:grid-cols-2">
            {data.countryContext.cryptoStatus ? (
              <p>
                <span className="font-medium">Crypto: </span>
                <span className="text-[var(--color-muted)]">{data.countryContext.cryptoStatus}</span>
              </p>
            ) : null}
            {data.countryContext.stablecoinStatus ? (
              <p>
                <span className="font-medium">Stablecoins: </span>
                <span className="text-[var(--color-muted)]">{data.countryContext.stablecoinStatus}</span>
              </p>
            ) : null}
            {data.countryContext.instantPaymentSystem ? (
              <p>
                <span className="font-medium">Instant rail: </span>
                <span className="text-[var(--color-muted)]">{data.countryContext.instantPaymentSystem}</span>
              </p>
            ) : null}
            {data.countryContext.localPaymentRails.length ? (
              <p>
                <span className="font-medium">Local rails: </span>
                <span className="text-[var(--color-muted)]">
                  {data.countryContext.localPaymentRails.join(", ")}
                </span>
              </p>
            ) : null}
          </div>
          <p className="text-[12.5px] text-[var(--color-faint)]">
            Country-level research, not a per-provider statement — it never changes a verdict above, only
            explains the market.
          </p>
        </Card>
      ) : null}

{!data.countryContext && <p>Choose a destination country to see its available market research.</p>}
        {data.countryContext && <div className={styles.regulatoryDetails}><details><summary>Onboarding & cross-border requirements</summary><ul>{[...data.countryContext.kycRequirements, ...data.countryContext.kybRequirements, ...data.countryContext.amlRequirements, ...data.countryContext.crossBorderRestrictions].map((item,index) => <li key={index}>{item}</li>)}</ul></details>{data.countryContext.lastResearchedAt && <small>Research updated {new Date(data.countryContext.lastResearchedAt).toLocaleDateString("en-GB", { timeZone: "UTC" })}</small>}</div>}
        <Link href="/docs/pricing#routing">How routes and pricing are evaluated <ArrowRight size={12} /></Link></section>
      </aside></div>
    </div>
  );
}

function CatalogRecommendation({
  results,
  preset,
}: {
  results: SearchPayload["results"];
  preset: string;
}) {
  const winner = results.find(
    (result) => result.eligibility === "supported" || result.eligibility === "additional_requirements",
  );
  const lead = results.find((result) => result.routeConfirmation === "partially_confirmed");

  if (!winner) {
    return (
      <Card className="flex flex-col gap-1 p-4">
        <SectionLabel>No verified winner yet</SectionLabel>
        <p className="text-[14px] font-medium">
          {lead ? `${lead.provider.name} has the strongest partial catalog evidence, but the complete route is not confirmed.` : "The verified catalog cannot yet prove this complete route."}
        </p>
        <p className="text-[12px] text-[var(--color-muted)]">
          Railor will show fresh source-backed leads below instead of presenting an unsupported provider as the best rail.
        </p>
      </Card>
    );
  }

  return (
    <Card className="flex flex-col gap-2 border-[var(--color-ok)]/25 p-4">
      <span className="text-[13px] font-semibold text-[var(--color-orange-deep)]">{winner.routeConfirmation === "confirmed" ? "Best match" : "Best possible match"}</span>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-[18px] font-semibold">{winner.provider.name}</p>
        <p className="text-[12px] text-[var(--color-muted)]">
          Score {winner.score}/100
        </p>
      </div>
      <p className="text-[12.5px] text-[var(--color-muted)]">
        {winner.reasons[0]?.message ?? "This provider ranks highest among the eligible, evidence-backed catalog results."}
      </p>
    </Card>
  );
}

function MarketDiscoveryPanel({ discovery }: { discovery: NonNullable<SearchPayload["marketDiscovery"]> }) {
  return (
    <Card className="flex flex-col gap-4 border-[var(--color-purple)]/25 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <SectionLabel>Fresh market discovery</SectionLabel>
          <h2 className="text-[18px] font-semibold">New rails and providers outside the verified catalog</h2>
          <p className="max-w-3xl text-[12.5px] text-[var(--color-muted)]">{discovery.triggerReason}</p>
        </div>
        <span className="rounded-full bg-[var(--color-lavender)] px-2.5 py-1 text-[12.5px] font-medium text-[var(--color-purple-deep)]">
          Refreshed {new Date(discovery.generatedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }) + " UTC"}
        </span>
      </div>

      {discovery.recommendation ? (
        <div className="rounded-[14px] bg-[var(--color-lavender)] p-4">
          <p className="text-[12.5px] font-bold text-[var(--color-purple-deep)]">
            {discovery.recommendation.label}
          </p>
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
                  <p className="text-[12.5px] text-[var(--color-faint)] font-semibold">
                    {candidate.category.replaceAll("_", " ")} · research required
                  </p>
                </div>
                <span className="text-[12px] font-medium text-[var(--color-purple)]">
                  {Math.round(candidate.confidence * 100)}% evidence confidence
                </span>
              </div>
              <p className="text-[13px] text-[var(--color-muted)]">{candidate.routeSummary}</p>
              <div className="grid gap-2 text-[12.5px] sm:grid-cols-2">
                <p><span className="font-medium">Published pricing: </span>{candidate.pricingSummary ?? "Not found"}</p>
                <p><span className="font-medium">Published speed: </span>{candidate.speedSummary ?? "Not found"}</p>
              </div>
              {candidate.whyConsider.length ? (
                <div>
                  <p className="text-[12.5px] font-bold text-[var(--color-faint)]">Why consider it</p>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-[12px] text-[var(--color-muted)]">
                    {candidate.whyConsider.map((reason) => <li key={reason}>{reason}</li>)}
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

function Count({
  value,
  label,
  tone = "default",
}: {
  value: number;
  label: string;
  tone?: "default" | "ok" | "warn" | "bad";
}) {
  const color =
    tone === "ok"
      ? "text-[var(--color-ok)]"
      : tone === "warn"
        ? "text-[var(--color-warn)]"
        : tone === "bad"
          ? "text-[var(--color-bad)]"
          : "text-[var(--color-ink)]";
  return (
    <span className="flex items-baseline gap-1.5">
      <span className={`tabular text-[19px] font-semibold ${color}`}>{value}</span>
      <span className="text-[13px] text-[var(--color-muted)]">{label}</span>
    </span>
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
