"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpDown,
  Check,
  ChevronDown,
  Code2,
  Globe2,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import type {
  DirectoryCatalogPayload,
  DirectoryConverterDefaults,
  DirectoryFacetOption,
  DirectoryFacets,
  DirectoryIndexItem,
} from "../../../lib/provider-directory-types";
import { NetworkLogo, type NetworkSlug } from "../../marketing/network-logo";
import { ProviderLogo } from "../provider-logo";
import { ProviderWordmark } from "../provider-wordmark";
import { RailorSwapCard } from "./railor-swap-card";
import styles from "./directory-browser.module.css";

export type DirectorySortKey =
  | "richness"
  | "name_asc"
  | "name_desc"
  | "live_first"
  | "countries_desc"
  | "currencies_desc";

export interface DirectoryInitialFilters {
  q?: string;
  category?: string;
  useCase?: string;
  coverage?: string;
  blockchain?: string;
  rail?: string;
  ramp?: string;
  audience?: string;
  region?: string;
  country?: string;
  currency?: string;
  sort?: DirectorySortKey;
  api?: boolean | string;
  alert?: boolean | string;
}

export interface DirectoryFilterState {
  q: string;
  categories: string[];
  useCases: string[];
  dataCoverage: string[];
  blockchains: string[];
  paymentRails: string[];
  rampSupport: string[];
  audiences: string[];
  regions: string[];
  countries: string[];
  currencies: string[];
  apiOnly: boolean;
  alertOnly: boolean;
  sort: DirectorySortKey;
}

type FacetKey = keyof DirectoryFacets;

interface FacetConfig {
  key: FacetKey;
  param: keyof DirectoryInitialFilters;
  label: string;
  chipLabel: string;
  searchable?: boolean;
  showNetworkLogo?: boolean;
}

const FACET_CONFIGS: readonly FacetConfig[] = [
  { key: "categories", param: "category", label: "CATEGORY", chipLabel: "Category" },
  { key: "useCases", param: "useCase", label: "USE CASES", chipLabel: "Use case" },
  { key: "dataCoverage", param: "coverage", label: "DATA & PRICING", chipLabel: "Data" },
  {
    key: "blockchains",
    param: "blockchain",
    label: "BLOCKCHAINS SUPPORTED",
    chipLabel: "Blockchain",
    showNetworkLogo: true,
  },
  { key: "paymentRails", param: "rail", label: "PAYMENT RAILS", chipLabel: "Rail" },
  { key: "rampSupport", param: "ramp", label: "ON / OFF-RAMPS", chipLabel: "Ramp" },
  { key: "audiences", param: "audience", label: "AUDIENCE", chipLabel: "Audience" },
  { key: "regions", param: "region", label: "REGION", chipLabel: "Region" },
  { key: "countries", param: "country", label: "COUNTRY", chipLabel: "Country", searchable: true },
  { key: "currencies", param: "currency", label: "CURRENCY", chipLabel: "Currency", searchable: true },
];

const SORT_OPTIONS: ReadonlyArray<{ value: DirectorySortKey; label: string }> = [
  { value: "richness", label: "Richest data" },
  { value: "name_asc", label: "Name (A–Z)" },
  { value: "name_desc", label: "Name (Z–A)" },
  { value: "live_first", label: "Live quotes first" },
  { value: "countries_desc", label: "Most countries" },
  { value: "currencies_desc", label: "Most currencies" },
];

const VALID_SORT_KEYS = new Set<DirectorySortKey>(SORT_OPTIONS.map((opt) => opt.value));

const PAGE_SIZE = 24;
const BULK_PAGE_SIZE = 72;

const DIRECTORY_SWAP_DEFAULTS: DirectoryConverterDefaults = {
  mode: "fiat",
  from: "USD",
  to: "INR",
  amount: 1000,
  profile: "personal",
  direction: "send",
  quickCorridors: [
    { from: "USD", to: "INR", label: "USD → INR", mode: "fiat" },
    { from: "USD", to: "EUR", label: "USD → EUR", mode: "fiat" },
    { from: "GBP", to: "INR", label: "GBP → INR", mode: "fiat" },
    { from: "USDC", to: "INR", label: "USDC → INR", mode: "stablecoin", asset: "USDC", network: "base" },
  ],
  recordedFeeHint: null,
};

const NETWORK_SLUG_ALIASES: Readonly<Record<string, NetworkSlug>> = {
  base: "base",
  ethereum: "ethereum",
  eth: "ethereum",
  polygon: "polygon",
  "polygon-pos": "polygon",
  matic: "polygon",
  pol: "polygon",
  arbitrum: "arbitrum",
  "arbitrum-one": "arbitrum",
  arb: "arbitrum",
  solana: "solana",
  sol: "solana",
  tron: "tron",
  trx: "tron",
  avalanche: "avalanche",
  "avalanche-c-chain": "avalanche",
  avax: "avalanche",
  optimism: "optimism",
  "op-mainnet": "optimism",
  op: "optimism",
  "bnb-chain": "bnb-chain",
  "bnb-smart-chain": "bnb-chain",
  "binance-smart-chain": "bnb-chain",
  bnb: "bnb-chain",
  bsc: "bnb-chain",
  celo: "celo",
  stellar: "stellar",
  xlm: "stellar",
  ton: "ton",
  arc: "arc",
  plasma: "plasma",
};

function resolveKnownNetworkSlug(value: string): NetworkSlug | null {
  const normalized = value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return Object.hasOwn(NETWORK_SLUG_ALIASES, normalized)
    ? (NETWORK_SLUG_ALIASES[normalized] ?? null)
    : null;
}

function parseBoolFlag(value: boolean | string | undefined): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value !== "string") return false;
  const normalized = value.trim().toLowerCase();
  return normalized === "1" || normalized === "true" || normalized === "yes";
}

let cachedRegionDisplayNames: Intl.DisplayNames | null | undefined;
const countryNameCache = new Map<string, string>();

function regionDisplayName(code: string): string {
  const upper = code.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(upper)) return "";
  const hit = countryNameCache.get(upper);
  if (hit !== undefined) return hit;
  if (cachedRegionDisplayNames === undefined) {
    try {
      cachedRegionDisplayNames = new Intl.DisplayNames(["en"], { type: "region" });
    } catch {
      cachedRegionDisplayNames = null;
    }
  }
  let name = "";
  try {
    name = cachedRegionDisplayNames?.of(upper) ?? "";
  } catch {
    name = "";
  }
  const resolved = name && name.toUpperCase() !== upper ? name.toLowerCase() : "";
  countryNameCache.set(upper, resolved);
  return resolved;
}

function createEmptyFilterState(sort: DirectorySortKey = "richness"): DirectoryFilterState {
  return {
    q: "",
    categories: [],
    useCases: [],
    dataCoverage: [],
    blockchains: [],
    paymentRails: [],
    rampSupport: [],
    audiences: [],
    regions: [],
    countries: [],
    currencies: [],
    apiOnly: false,
    alertOnly: false,
    sort,
  };
}

function parseFacetParam(raw: string | undefined, options: readonly DirectoryFacetOption[]): string[] {
  if (!raw) return [];
  const trimmed = raw.trim();
  if (!trimmed) return [];
  const canonicalByLower = new Map<string, string>();
  for (const opt of options) {
    canonicalByLower.set(opt.value.toLowerCase(), opt.value);
    canonicalByLower.set(opt.label.toLowerCase(), opt.value);
  }
  const direct = canonicalByLower.get(trimmed.toLowerCase());
  if (direct) return [direct];

  const out: string[] = [];
  const seen = new Set<string>();
  for (const part of trimmed.split(",")) {
    const cleaned = part.trim();
    if (!cleaned) continue;
    const canonical = canonicalByLower.get(cleaned.toLowerCase()) ?? cleaned;
    const key = canonical.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(canonical);
  }
  return out;
}

function buildInitialState(
  initialFilters: DirectoryInitialFilters | undefined,
  facets: DirectoryFacets,
): DirectoryFilterState {
  if (!initialFilters) return createEmptyFilterState();
  const sort =
    initialFilters.sort && VALID_SORT_KEYS.has(initialFilters.sort)
      ? initialFilters.sort
      : "richness";
  return {
    q: initialFilters.q?.trim() ?? "",
    categories: parseFacetParam(initialFilters.category, facets.categories),
    useCases: parseFacetParam(initialFilters.useCase, facets.useCases),
    dataCoverage: parseFacetParam(initialFilters.coverage, facets.dataCoverage),
    blockchains: parseFacetParam(initialFilters.blockchain, facets.blockchains),
    paymentRails: parseFacetParam(initialFilters.rail, facets.paymentRails),
    rampSupport: parseFacetParam(initialFilters.ramp, facets.rampSupport),
    audiences: parseFacetParam(initialFilters.audience, facets.audiences),
    regions: parseFacetParam(initialFilters.region, facets.regions),
    countries: parseFacetParam(initialFilters.country, facets.countries),
    currencies: parseFacetParam(initialFilters.currency, facets.currencies),
    apiOnly: parseBoolFlag(initialFilters.api),
    alertOnly: parseBoolFlag(initialFilters.alert),
    sort,
  };
}

function matchesAny(itemValues: readonly string[], selected: readonly string[]): boolean {
  if (selected.length === 0) return true;
  if (itemValues.length === 0) return false;
  const lowered = new Set(itemValues.map((v) => v.toLowerCase()));
  for (const target of selected) {
    if (lowered.has(target.toLowerCase())) return true;
  }
  return false;
}

function matchesDataCoverage(provider: DirectoryIndexItem, selected: readonly string[]): boolean {
  if (selected.length === 0) return true;
  if (matchesAny(provider.dataCoverage, selected)) return true;
  for (const target of selected) {
    const norm = target.toLowerCase();
    if (norm === "live_quote" && provider.hasLiveQuote) return true;
  }
  return false;
}

function getProviderFacetValues(provider: DirectoryIndexItem, key: FacetKey): string[] {
  if (key === "categories") {
    return provider.primaryCategory
      ? [provider.primaryCategory, ...provider.categories]
      : provider.categories;
  }
  return provider[key];
}

function matchesSearchTokens(provider: DirectoryIndexItem, tokens: readonly string[]): boolean {
  if (tokens.length === 0) return true;
  const parts: string[] = [
    provider.name,
    provider.slug,
    provider.primaryCategory,
    provider.summary,
    provider.domain ?? "",
    provider.headquartersCountry ?? "",
    provider.headquartersCity ?? "",
    provider.primaryCorridorLabel ?? "",
    provider.scopeLabel ?? "",
    ...provider.aliases,
    ...provider.categories,
    ...provider.useCases,
    ...provider.dataCoverage,
    ...provider.blockchains,
    ...provider.paymentRails,
    ...provider.rampSupport,
    ...provider.assets,
    ...provider.audiences,
    ...provider.regions,
    ...provider.countries,
    ...provider.currencies,
  ];
  const baseHaystack = parts.join(" ").toLowerCase();
  let countryHaystack: string | null = null;

  for (const token of tokens) {
    if (baseHaystack.includes(token)) continue;
    if (countryHaystack === null) {
      const names = provider.countries.map(regionDisplayName).filter(Boolean);
      if (provider.headquartersCountry) {
        const hq = regionDisplayName(provider.headquartersCountry);
        if (hq) names.push(hq);
      }
      countryHaystack = names.join(" ");
    }
    if (!countryHaystack.includes(token)) return false;
  }
  return true;
}

function matchesProviderFilters(
  provider: DirectoryIndexItem,
  state: DirectoryFilterState,
  tokens: readonly string[],
  omitFacet?: FacetKey,
  omitToggle?: "api" | "alert",
): boolean {
  if (!matchesSearchTokens(provider, tokens)) return false;
  if (omitFacet !== "categories" && !matchesAny(getProviderFacetValues(provider, "categories"), state.categories)) {
    return false;
  }
  if (omitFacet !== "useCases" && !matchesAny(provider.useCases, state.useCases)) return false;
  if (omitFacet !== "dataCoverage" && !matchesDataCoverage(provider, state.dataCoverage)) return false;
  if (omitFacet !== "blockchains" && !matchesAny(provider.blockchains, state.blockchains)) return false;
  if (omitFacet !== "paymentRails" && !matchesAny(provider.paymentRails, state.paymentRails)) return false;
  if (omitFacet !== "rampSupport" && !matchesAny(provider.rampSupport, state.rampSupport)) return false;
  if (omitFacet !== "audiences" && !matchesAny(provider.audiences, state.audiences)) return false;
  if (omitFacet !== "regions" && !matchesAny(provider.regions, state.regions)) return false;
  if (omitFacet !== "countries" && !matchesAny(provider.countries, state.countries)) return false;
  if (omitFacet !== "currencies" && !matchesAny(provider.currencies, state.currencies)) return false;
  if (omitToggle !== "api" && state.apiOnly && !provider.hasApi) return false;
  if (omitToggle !== "alert" && state.alertOnly && !provider.hasActiveAlert) return false;
  return true;
}

function pricingTierRank(provider: DirectoryIndexItem): number {
  if (provider.hasLiveQuote || provider.pricingTier === "live_quote") return 0;
  if (provider.hasCompleteSchedule || provider.pricingTier === "complete_schedule") return 1;
  if (provider.pricingTier === "partial_schedule" || provider.hasPublishedSchedule) return 2;
  if (provider.pricingTier === "survey_only" || provider.hasWorldBankData) return 3;
  return 4;
}

function compareNameAsc(a: DirectoryIndexItem, b: DirectoryIndexItem): number {
  const byName = a.name.localeCompare(b.name, "en", { sensitivity: "base" });
  return byName !== 0 ? byName : a.slug.localeCompare(b.slug);
}

export function filterAndSortDirectoryProviders(
  providers: readonly DirectoryIndexItem[],
  state: DirectoryFilterState,
): DirectoryIndexItem[] {
  const tokens = state.q
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  const matched = providers.filter((provider) => matchesProviderFilters(provider, state, tokens));

  matched.sort((a, b) => {
    switch (state.sort) {
      case "name_asc":
        return compareNameAsc(a, b);
      case "name_desc":
        return compareNameAsc(b, a);
      case "live_first": {
        const tierDiff = pricingTierRank(a) - pricingTierRank(b);
        if (tierDiff !== 0) return tierDiff;
        if (b.richnessScore !== a.richnessScore) return b.richnessScore - a.richnessScore;
        if (b.hasWordmark !== a.hasWordmark) return Number(b.hasWordmark) - Number(a.hasWordmark);
        return compareNameAsc(a, b);
      }
      case "countries_desc": {
        if (b.countryCount !== a.countryCount) return b.countryCount - a.countryCount;
        if (b.richnessScore !== a.richnessScore) return b.richnessScore - a.richnessScore;
        return compareNameAsc(a, b);
      }
      case "currencies_desc": {
        if (b.currencyCount !== a.currencyCount) return b.currencyCount - a.currencyCount;
        if (b.richnessScore !== a.richnessScore) return b.richnessScore - a.richnessScore;
        return compareNameAsc(a, b);
      }
      case "richness":
      default: {
        if (b.richnessScore !== a.richnessScore) return b.richnessScore - a.richnessScore;
        if (b.hasLiveQuote !== a.hasLiveQuote) return Number(b.hasLiveQuote) - Number(a.hasLiveQuote);
        if (b.hasWordmark !== a.hasWordmark) return Number(b.hasWordmark) - Number(a.hasWordmark);
        if (b.hasLocalLogo !== a.hasLocalLogo) return Number(b.hasLocalLogo) - Number(a.hasLocalLogo);
        if (b.sourceCount !== a.sourceCount) return b.sourceCount - a.sourceCount;
        return compareNameAsc(a, b);
      }
    }
  });

  return matched;
}

function toggleValue(list: readonly string[], value: string): string[] {
  const target = value.toLowerCase();
  const exists = list.some((item) => item.toLowerCase() === target);
  if (exists) return list.filter((item) => item.toLowerCase() !== target);
  return [...list, value];
}

function hasValue(list: readonly string[], value: string): boolean {
  const target = value.toLowerCase();
  return list.some((item) => item.toLowerCase() === target);
}

function formatUtcDate(iso: string | null): string | null {
  if (!iso) return null;
  const parsed = new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatNumber(n: number): string {
  return n.toLocaleString("en-US");
}

function buildCardFooterMeta(provider: DirectoryIndexItem): {
  kind: "scope" | "counts" | "corridor" | "fallback";
  text: string;
} {
  if (provider.scopeLabel) {
    return { kind: "scope", text: provider.scopeLabel };
  }
  const parts: string[] = [];
  if (provider.countryCount > 0) {
    parts.push(`${formatNumber(provider.countryCount)} ${provider.countryCount === 1 ? "country" : "countries"}`);
  }
  if (provider.currencyCount > 0) {
    parts.push(`${formatNumber(provider.currencyCount)} ${provider.currencyCount === 1 ? "currency" : "currencies"}`);
  }
  if (parts.length > 0) {
    return { kind: "counts", text: parts.join(" · ") };
  }
  if (provider.primaryCorridorLabel) {
    return { kind: "corridor", text: provider.primaryCorridorLabel };
  }
  return { kind: "fallback", text: "Recorded profile" };
}

function HeroCornerSculpture({ side }: { side: "left" | "right" }): JSX.Element {
  const isRight = side === "right";
  return (
    <div
      className={isRight ? styles.heroSculptureRight : styles.heroSculptureLeft}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 260 280"
        fill="none"
        preserveAspectRatio={isRight ? "xMaxYMid slice" : "xMinYMid slice"}
        className={styles.heroSculptureSvg}
      >
        <g transform={isRight ? "translate(260 0) scale(-1 1)" : undefined}>
          {/* Upper architectural warm stone monolith */}
          <rect
            x="-14"
            y="-18"
            width="104"
            height="108"
            rx="16"
            fill="#e9e1d4"
            stroke="rgb(21 19 16 / 0.08)"
          />
          {/* Frosted parchment offset step */}
          <rect
            x="64"
            y="16"
            width="86"
            height="64"
            rx="14"
            fill="#fffefb"
            fillOpacity="0.88"
            stroke="rgb(21 19 16 / 0.08)"
          />
          {/* Soft blush terracotta architectural block */}
          <rect
            x="18"
            y="68"
            width="92"
            height="76"
            rx="15"
            fill="#f6d8c8"
            fillOpacity="0.78"
            stroke="rgb(200 68 32 / 0.16)"
          />
          {/* Small warm sand cube floating inward */}
          <rect
            x="128"
            y="96"
            width="46"
            height="46"
            rx="11"
            fill="#f2ece1"
            stroke="rgb(21 19 16 / 0.07)"
          />
          {/* Deep espresso grounding block */}
          <rect
            x="-22"
            y="156"
            width="84"
            height="92"
            rx="16"
            fill="#231f1b"
            fillOpacity="0.92"
          />
          {/* Crisp burgundy sliver echoing Railor brand accent */}
          <rect
            x="48"
            y="186"
            width="58"
            height="42"
            rx="11"
            fill="#5a0124"
            fillOpacity="0.86"
          />
          {/* Bottom frosted parchment tile */}
          <rect
            x="84"
            y="214"
            width="98"
            height="80"
            rx="16"
            fill="#fffefb"
            fillOpacity="0.9"
            stroke="rgb(21 19 16 / 0.08)"
          />
          {/* Fine terracotta edge accent bar */}
          <rect
            x="116"
            y="160"
            width="36"
            height="10"
            rx="5"
            fill="#e9562a"
            fillOpacity="0.82"
          />
        </g>
      </svg>
    </div>
  );
}

interface FilterDropdownProps {
  idPrefix: string;
  label: string;
  options: readonly DirectoryFacetOption[];
  selected: readonly string[];
  liveCounts: ReadonlyMap<string, number> | null;
  open: boolean;
  onToggleOpen: () => void;
  onClose: () => void;
  onToggleOption: (value: string) => void;
  onClearFacet: () => void;
  searchable?: boolean;
  showNetworkLogo?: boolean;
}

function FilterDropdown({
  idPrefix,
  label,
  options,
  selected,
  liveCounts,
  open,
  onToggleOpen,
  onClose,
  onToggleOption,
  onClearFacet,
  searchable = false,
  showNetworkLogo = false,
}: FilterDropdownProps): JSX.Element {
  const [localQuery, setLocalQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const panelId = `${idPrefix}-panel`;
  const headingId = `${idPrefix}-label`;
  const valueId = `${idPrefix}-value`;

  const shouldSearch = searchable || options.length > 10;

  useEffect(() => {
    if (!open) {
      setLocalQuery("");
      return;
    }
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && containerRef.current && !containerRef.current.contains(target)) {
        onClose();
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open, onClose]);

  useEffect(() => {
    if (open && shouldSearch) {
      searchInputRef.current?.focus({ preventScroll: true });
    }
  }, [open, shouldSearch]);

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      onClose();
      triggerRef.current?.focus();
    }
  };

  const labelByLower = useMemo(() => {
    const map = new Map<string, string>();
    for (const opt of options) {
      map.set(opt.value.toLowerCase(), opt.label);
    }
    return map;
  }, [options]);

  const filteredOptions = useMemo(() => {
    const q = localQuery.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) => opt.label.toLowerCase().includes(q) || opt.value.toLowerCase().includes(q),
    );
  }, [localQuery, options]);

  const selectedCount = selected.length;
  const summaryText = useMemo(() => {
    const firstSelected = selected[0];
    if (!firstSelected) return null;
    const first = labelByLower.get(firstSelected.toLowerCase()) ?? firstSelected;
    if (selectedCount === 1) return first;
    return `${first}, +${selectedCount - 1}`;
  }, [labelByLower, selected, selectedCount]);

  return (
    <div ref={containerRef} className={styles.facetGroup} onKeyDown={handleKeyDown}>
      <div className={styles.facetHead}>
        <span id={headingId} className={styles.facetLabel}>
          {label}
        </span>
        {selectedCount > 0 ? (
          <button
            type="button"
            className={styles.facetClearBtn}
            onClick={onClearFacet}
            aria-label={`Clear ${label.toLowerCase()} filters`}
          >
            Clear
          </button>
        ) : null}
      </div>

      <button
        ref={triggerRef}
        type="button"
        className={styles.dropdownTrigger}
        data-open={open ? "true" : "false"}
        data-has-value={selectedCount > 0 ? "true" : "false"}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={open ? panelId : undefined}
        aria-labelledby={`${headingId} ${valueId}`}
        onClick={onToggleOpen}
      >
        <span
          id={valueId}
          className={
            summaryText
              ? styles.dropdownTriggerText
              : `${styles.dropdownTriggerText} ${styles.dropdownPlaceholder}`
          }
        >
          {summaryText ?? "Select options"}
        </span>
        <span className={styles.dropdownTriggerMeta}>
          {selectedCount > 0 ? (
            <span className={styles.dropdownCountPill}>{selectedCount}</span>
          ) : null}
          <ChevronDown size={15} strokeWidth={2} className={styles.dropdownChevron} aria-hidden />
        </span>
      </button>

      {open ? (
        <div className={styles.dropdownMenu}>
          {shouldSearch ? (
            <div className={styles.dropdownSearchWrap}>
              <Search size={13} strokeWidth={2} className={styles.dropdownSearchIcon} aria-hidden />
              <input
                ref={searchInputRef}
                type="text"
                value={localQuery}
                onChange={(e) => setLocalQuery(e.target.value)}
                placeholder={`Filter ${label.toLowerCase()}...`}
                aria-label={`Filter ${label.toLowerCase()} options`}
                className={styles.dropdownSearchInput}
              />
              {localQuery ? (
                <button
                  type="button"
                  className={styles.dropdownSearchClear}
                  onClick={() => setLocalQuery("")}
                  aria-label="Clear filter search"
                >
                  <X size={12} strokeWidth={2.2} aria-hidden />
                </button>
              ) : null}
            </div>
          ) : null}

          <div
            id={panelId}
            role="listbox"
            aria-multiselectable="true"
            aria-label={label}
            className={styles.dropdownList}
          >
            {filteredOptions.length === 0 ? (
              <div className={styles.dropdownEmpty}>
                {options.length === 0 ? "No options recorded" : "No matching options"}
              </div>
            ) : (
              filteredOptions.map((opt) => {
                const isSelected = hasValue(selected, opt.value);
                const count = liveCounts ? (liveCounts.get(opt.value.toLowerCase()) ?? 0) : opt.count;
                const networkSlug = showNetworkLogo ? resolveKnownNetworkSlug(opt.value) : null;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    data-muted={!isSelected && count === 0 ? "true" : "false"}
                    className={styles.dropdownOption}
                    onClick={() => onToggleOption(opt.value)}
                  >
                    <span
                      className={styles.checkboxBox}
                      data-checked={isSelected ? "true" : "false"}
                      aria-hidden="true"
                    >
                      {isSelected ? <Check size={11} strokeWidth={3} /> : null}
                    </span>
                    {networkSlug ? (
                      <span className={styles.networkIconWrap} aria-hidden="true">
                        <NetworkLogo slug={networkSlug} size={16} />
                      </span>
                    ) : null}
                    <span className={styles.optionLabel}>{opt.label}</span>
                    <span className={styles.optionCount}>{formatNumber(count)}</span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

interface FilterRailContentProps {
  idPrefix: string;
  facets: DirectoryFacets;
  state: DirectoryFilterState;
  liveFacetCounts: Record<FacetKey, Map<string, number>> | null;
  apiCount: number;
  alertCount: number;
  openFacet: FacetKey | null;
  hasActiveFilters: boolean;
  onSetOpenFacet: (key: FacetKey | null) => void;
  onToggleFacetValue: (key: FacetKey, value: string) => void;
  onClearFacet: (key: FacetKey) => void;
  onToggleApi: () => void;
  onToggleAlert: () => void;
  onResetAll: () => void;
}

function FilterRailContent({
  idPrefix,
  facets,
  state,
  liveFacetCounts,
  apiCount,
  alertCount,
  openFacet,
  hasActiveFilters,
  onSetOpenFacet,
  onToggleFacetValue,
  onClearFacet,
  onToggleApi,
  onToggleAlert,
  onResetAll,
}: FilterRailContentProps): JSX.Element {
  return (
    <div className={styles.filterStack}>
      {FACET_CONFIGS.map((cfg) => (
        <FilterDropdown
          key={cfg.key}
          idPrefix={`${idPrefix}-${cfg.key}`}
          label={cfg.label}
          options={facets[cfg.key]}
          selected={state[cfg.key]}
          liveCounts={liveFacetCounts ? liveFacetCounts[cfg.key] : null}
          open={openFacet === cfg.key}
          onToggleOpen={() => onSetOpenFacet(openFacet === cfg.key ? null : cfg.key)}
          onClose={() => onSetOpenFacet(null)}
          onToggleOption={(value) => onToggleFacetValue(cfg.key, value)}
          onClearFacet={() => onClearFacet(cfg.key)}
          searchable={cfg.searchable}
          showNetworkLogo={cfg.showNetworkLogo}
        />
      ))}

      <div className={styles.sidebarDivider} role="separator" />

      <div className={styles.quickChecks}>
        <label
          className={styles.quickCheckLabel}
          data-checked={state.apiOnly ? "true" : "false"}
        >
          <input
            type="checkbox"
            className={styles.srCheckbox}
            checked={state.apiOnly}
            onChange={onToggleApi}
          />
          <span
            className={styles.checkboxBox}
            data-checked={state.apiOnly ? "true" : "false"}
            aria-hidden="true"
          >
            {state.apiOnly ? <Check size={11} strokeWidth={3} /> : null}
          </span>
          <Code2 size={14} strokeWidth={2} className={styles.quickCheckIcon} aria-hidden />
          <span className={styles.quickCheckText}>Developer API available</span>
          <span className={styles.optionCount}>{formatNumber(apiCount)}</span>
        </label>

        <label
          className={styles.quickCheckLabel}
          data-tone="alert"
          data-checked={state.alertOnly ? "true" : "false"}
        >
          <input
            type="checkbox"
            className={styles.srCheckbox}
            checked={state.alertOnly}
            onChange={onToggleAlert}
          />
          <span
            className={styles.checkboxBox}
            data-tone="alert"
            data-checked={state.alertOnly ? "true" : "false"}
            aria-hidden="true"
          >
            {state.alertOnly ? <Check size={11} strokeWidth={3} /> : null}
          </span>
          <AlertTriangle size={14} strokeWidth={2} className={styles.quickCheckIcon} aria-hidden />
          <span className={styles.quickCheckText}>Has regulatory alert</span>
          <span className={styles.optionCount}>{formatNumber(alertCount)}</span>
        </label>
      </div>

      {hasActiveFilters ? (
        <button type="button" className={styles.resetAllBtn} onClick={onResetAll}>
          <RotateCcw size={13} strokeWidth={2} aria-hidden />
          Reset all filters
        </button>
      ) : null}
    </div>
  );
}

function renderCardBadge(provider: DirectoryIndexItem): JSX.Element | null {
  if (provider.hasActiveAlert) {
    return (
      <span className={styles.cardBadge} data-tone="alert">
        <AlertTriangle size={10.5} strokeWidth={2.4} aria-hidden />
        Alert
      </span>
    );
  }
  if (provider.hasLiveQuote) {
    return (
      <span className={styles.cardBadge} data-tone="live">
        <span className={styles.liveDot} aria-hidden="true" />
        Live
      </span>
    );
  }
  if (provider.hasCompleteSchedule) {
    return (
      <span className={styles.cardBadge} data-tone="verified">
        Verified fee
      </span>
    );
  }
  if (provider.hasApi) {
    return (
      <span className={styles.cardBadge} data-tone="api">
        API
      </span>
    );
  }
  return null;
}

export function DirectoryBrowser({
  catalog,
  initialFilters,
  canUseAsk = false,
}: {
  catalog: DirectoryCatalogPayload;
  initialFilters?: DirectoryInitialFilters;
  canUseAsk?: boolean;
}): JSX.Element {
  const baseId = useId();
  const [state, setState] = useState<DirectoryFilterState>(() =>
    buildInitialState(initialFilters, catalog.facets),
  );
  const [visibleLimit, setVisibleLimit] = useState<number>(PAGE_SIZE);
  const [openDesktopFacet, setOpenDesktopFacet] = useState<FacetKey | null>(null);
  const [openMobileFacet, setOpenMobileFacet] = useState<FacetKey | null>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState<boolean>(false);
  const didMountRef = useRef(false);

  const updateState = useCallback(
    (updater: (prev: DirectoryFilterState) => DirectoryFilterState) => {
      setState(updater);
      setVisibleLimit(PAGE_SIZE);
    },
    [],
  );

  const searchTokens = useMemo(
    () =>
      state.q
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean),
    [state.q],
  );

  const activeFacetFilterCount = useMemo(() => {
    let total = 0;
    for (const cfg of FACET_CONFIGS) {
      total += state[cfg.key].length;
    }
    if (state.apiOnly) total += 1;
    if (state.alertOnly) total += 1;
    return total;
  }, [state]);

  const hasActiveFilters = activeFacetFilterCount > 0 || state.q.trim().length > 0;

  // Resolve the catalog's real dataCoverage facet value for "Live quotes" quick pill so sidebar stays synced.
  const liveCoverageValue = useMemo(() => {
    const found = catalog.facets.dataCoverage.find(
      (opt) =>
        opt.value.toLowerCase() === "live_quote" ||
        opt.value.toLowerCase() === "live-quote" ||
        /\blive\b/i.test(opt.label),
    );
    return found?.value ?? "live_quote";
  }, [catalog.facets.dataCoverage]);

  const filteredProviders = useMemo(
    () => filterAndSortDirectoryProviders(catalog.providers, state),
    [catalog.providers, state],
  );

  const visibleProviders = useMemo(
    () => filteredProviders.slice(0, visibleLimit),
    [filteredProviders, visibleLimit],
  );

  const remainingCount = Math.max(0, filteredProviders.length - visibleProviders.length);

  // Cross-filtered facet counts computed only when at least one filter/search is active.
  const crossCounts = useMemo(() => {
    if (!hasActiveFilters) {
      return {
        facets: null,
        apiCount: catalog.stats.apiProviderCount,
        alertCount: catalog.stats.activeAlertCount,
      };
    }

    const facetMaps = {} as Record<FacetKey, Map<string, number>>;
    for (const cfg of FACET_CONFIGS) {
      const counts = new Map<string, number>();
      for (const provider of catalog.providers) {
        if (!matchesProviderFilters(provider, state, searchTokens, cfg.key)) continue;
        const vals = getProviderFacetValues(provider, cfg.key);
        const seen = new Set<string>();
        for (const v of vals) {
          const k = v.toLowerCase();
          if (seen.has(k)) continue;
          seen.add(k);
          counts.set(k, (counts.get(k) ?? 0) + 1);
        }
        if (cfg.key === "dataCoverage" && provider.hasLiveQuote && !seen.has("live_quote")) {
          counts.set("live_quote", (counts.get("live_quote") ?? 0) + 1);
        }
      }
      facetMaps[cfg.key] = counts;
    }

    let apiCount = 0;
    let alertCount = 0;
    for (const provider of catalog.providers) {
      if (provider.hasApi && matchesProviderFilters(provider, state, searchTokens, undefined, "api")) {
        apiCount += 1;
      }
      if (provider.hasActiveAlert && matchesProviderFilters(provider, state, searchTokens, undefined, "alert")) {
        alertCount += 1;
      }
    }

    return { facets: facetMaps, apiCount, alertCount };
  }, [
    catalog.providers,
    catalog.stats.activeAlertCount,
    catalog.stats.apiProviderCount,
    hasActiveFilters,
    searchTokens,
    state,
  ]);

  // Fast option-label lookup for active filter chips.
  const optionLabelLookup = useMemo(() => {
    const maps = {} as Record<FacetKey, Map<string, string>>;
    for (const cfg of FACET_CONFIGS) {
      const m = new Map<string, string>();
      for (const opt of catalog.facets[cfg.key]) {
        m.set(opt.value.toLowerCase(), opt.label);
      }
      maps[cfg.key] = m;
    }
    return maps;
  }, [catalog.facets]);

  // URL query param sync via replaceState after mount.
  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    if (typeof window === "undefined") return;

    const params = new URLSearchParams();
    const trimmedQ = state.q.trim();
    if (trimmedQ) params.set("q", trimmedQ);
    for (const cfg of FACET_CONFIGS) {
      const vals = state[cfg.key];
      if (vals.length > 0) params.set(cfg.param, vals.join(","));
    }
    if (state.sort !== "richness") params.set("sort", state.sort);
    if (state.apiOnly) params.set("api", "1");
    if (state.alertOnly) params.set("alert", "1");

    const basePath = window.location.pathname || "/app/directory";
    const qs = params.toString();
    const nextUrl = qs ? `${basePath}?${qs}` : basePath;
    const currentUrl = `${window.location.pathname}${window.location.search}`;
    if (nextUrl !== currentUrl) {
      window.history.replaceState(null, "", nextUrl);
    }
  }, [state]);

  // Lock body scroll and support Escape close for the mobile filter drawer.
  useEffect(() => {
    if (!mobileFiltersOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileFiltersOpen(false);
        setOpenMobileFacet(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileFiltersOpen]);

  const handleToggleFacetValue = useCallback(
    (key: FacetKey, value: string) => {
      updateState((prev) => ({
        ...prev,
        [key]: toggleValue(prev[key], value),
      }));
    },
    [updateState],
  );

  const handleClearFacet = useCallback(
    (key: FacetKey) => {
      updateState((prev) => ({ ...prev, [key]: [] }));
    },
    [updateState],
  );

  const handleResetAll = useCallback(() => {
    setState(createEmptyFilterState());
    setVisibleLimit(PAGE_SIZE);
    setOpenDesktopFacet(null);
    setOpenMobileFacet(null);
  }, []);

  const topCategoryPills = useMemo(
    () => catalog.facets.categories.slice(0, 6),
    [catalog.facets.categories],
  );

  const isLivePillActive = hasValue(state.dataCoverage, liveCoverageValue);
  const isAllPillActive =
    state.categories.length === 0 && !isLivePillActive && !state.alertOnly;

  const activeChips = useMemo(() => {
    const chips: Array<{
      id: string;
      group: string;
      label: string;
      onRemove: () => void;
    }> = [];

    const trimmedQ = state.q.trim();
    if (trimmedQ) {
      chips.push({
        id: "q",
        group: "Search",
        label: `“${trimmedQ}”`,
        onRemove: () => updateState((prev) => ({ ...prev, q: "" })),
      });
    }

    for (const cfg of FACET_CONFIGS) {
      for (const val of state[cfg.key]) {
        const display =
          optionLabelLookup[cfg.key].get(val.toLowerCase()) ??
          (cfg.key === "dataCoverage" && val.toLowerCase() === "live_quote" ? "Live quotes" : val);
        chips.push({
          id: `${cfg.key}:${val}`,
          group: cfg.chipLabel,
          label: display,
          onRemove: () => handleToggleFacetValue(cfg.key, val),
        });
      }
    }

    if (state.apiOnly) {
      chips.push({
        id: "api",
        group: "Capability",
        label: "Developer API",
        onRemove: () => updateState((prev) => ({ ...prev, apiOnly: false })),
      });
    }

    if (state.alertOnly) {
      chips.push({
        id: "alert",
        group: "Status",
        label: "Regulatory alert",
        onRemove: () => updateState((prev) => ({ ...prev, alertOnly: false })),
      });
    }

    return chips;
  }, [handleToggleFacetValue, optionLabelLookup, state, updateState]);

  const heroStats = [
    { value: formatNumber(catalog.stats.totalProviders), label: "recorded providers" },
    { value: formatNumber(catalog.stats.countryCount), label: "countries" },
    { value: formatNumber(catalog.stats.publishedScheduleCount), label: "fee schedules" },
    { value: formatNumber(catalog.stats.kycVerifiedCount), label: "KYC guides" },
    { value: formatNumber(catalog.stats.worldBankCount), label: "World Bank benchmarks" },
  ];

  const reviewedLabel = formatUtcDate(catalog.stats.lastReviewedAt);
  const progressPct =
    filteredProviders.length > 0
      ? Math.min(100, Math.round((visibleProviders.length / filteredProviders.length) * 100))
      : 100;

  return (
    <div className={styles.root}>
      {/* 1. Architectural Hero Banner */}
      <header className={styles.hero}>
        <HeroCornerSculpture side="left" />
        <HeroCornerSculpture side="right" />
        <div className={styles.heroInner}>
          <div className={styles.heroEyebrow}>
            <span className={styles.heroEyebrowDot} aria-hidden="true" />
            Verified Registry Index
          </div>
          <h1 className={styles.heroTitle}>Railor Provider Directory</h1>
          <p className={styles.heroSubtitle}>
            Every bank, transfer app, export receiving account, stablecoin rail, and crypto venue
            recorded in Railor — with verified fees, KYC rules, and compliance evidence.
          </p>
          <div className={styles.heroStats} aria-label="Directory coverage statistics">
            {heroStats.map((stat) => (
              <div key={stat.label} className={styles.heroStat}>
                <strong className={styles.heroStatValue}>{stat.value}</strong>
                <span className={styles.heroStatLabel}>{stat.label}</span>
              </div>
            ))}
          </div>
        </div>
      </header>

      {/* 2. Embedded Railor Swap Strip */}
      <section className={styles.swapSection} aria-label="Quick currency price check">
        <RailorSwapCard
          variant="strip"
          defaults={DIRECTORY_SWAP_DEFAULTS}
          heading="Compare the price yourself"
          subtitle="Check live exchange rates, fees, and payout delivery for any corridor."
          converterPath="/app/prices"
        />
      </section>

      {/* 3. Find Providers Split Catalog */}
      <section className={styles.catalogSection} aria-labelledby={`${baseId}-heading`}>
        <div className={styles.sectionHeader}>
          <div className={styles.sectionTitleGroup}>
            <h2 id={`${baseId}-heading`} className={styles.sectionTitle}>
              Find Providers
            </h2>
            <span className={styles.sectionCount} aria-live="polite">
              {hasActiveFilters
                ? `${formatNumber(filteredProviders.length)} of ${formatNumber(catalog.providers.length)}`
                : `${formatNumber(catalog.providers.length)} providers`}
            </span>
          </div>

          <button
            type="button"
            className={styles.mobileFilterBtn}
            onClick={() => setMobileFiltersOpen(true)}
            aria-expanded={mobileFiltersOpen}
            aria-controls={`${baseId}-mobile-drawer`}
          >
            <SlidersHorizontal size={15} strokeWidth={2} aria-hidden />
            <span>Filters</span>
            {activeFacetFilterCount > 0 ? (
              <span className={styles.mobileFilterBadge}>{activeFacetFilterCount}</span>
            ) : null}
          </button>
        </div>

        <div className={styles.split}>
          {/* Left Sticky Filter Rail */}
          <aside className={styles.sidebar} aria-label="Directory filters">
            <FilterRailContent
              idPrefix={`${baseId}-desk`}
              facets={catalog.facets}
              state={state}
              liveFacetCounts={crossCounts.facets}
              apiCount={crossCounts.apiCount}
              alertCount={crossCounts.alertCount}
              openFacet={openDesktopFacet}
              hasActiveFilters={hasActiveFilters}
              onSetOpenFacet={setOpenDesktopFacet}
              onToggleFacetValue={handleToggleFacetValue}
              onClearFacet={handleClearFacet}
              onToggleApi={() => updateState((prev) => ({ ...prev, apiOnly: !prev.apiOnly }))}
              onToggleAlert={() => updateState((prev) => ({ ...prev, alertOnly: !prev.alertOnly }))}
              onResetAll={handleResetAll}
            />
          </aside>

          {/* Right Main Column */}
          <div className={styles.main}>
            {/* Top Search + Sort Toolbar */}
            <div className={styles.toolbar}>
              <div className={styles.searchWrap}>
                <Search size={16} strokeWidth={2} className={styles.searchIcon} aria-hidden />
                <input
                  type="search"
                  value={state.q}
                  onChange={(e) => updateState((prev) => ({ ...prev, q: e.target.value }))}
                  placeholder="Search providers, aliases, countries, currencies, or rails..."
                  aria-label="Search providers"
                  className={styles.searchInput}
                />
                {state.q ? (
                  <button
                    type="button"
                    className={styles.searchClearBtn}
                    onClick={() => updateState((prev) => ({ ...prev, q: "" }))}
                    aria-label="Clear search query"
                  >
                    <X size={15} strokeWidth={2.2} aria-hidden />
                  </button>
                ) : null}
              </div>

              <label className={styles.sortWrap}>
                <ArrowUpDown size={14} strokeWidth={2} className={styles.sortIcon} aria-hidden />
                <span className={styles.sortPrefix}>Sort by</span>
                <span className={styles.sortValue} aria-hidden>
                  {SORT_OPTIONS.find((opt) => opt.value === state.sort)?.label ?? "Richest data"}
                </span>
                <ChevronDown size={14} strokeWidth={2} className={styles.sortChevron} aria-hidden />
                <select
                  value={state.sort}
                  onChange={(e) =>
                    updateState((prev) => ({
                      ...prev,
                      sort: e.target.value as DirectorySortKey,
                    }))
                  }
                  aria-label="Sort providers"
                  className={styles.sortSelect}
                >
                  {SORT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Quick Category Pill Strip */}
            <div className={styles.pillStrip} role="group" aria-label="Quick category filters">
              <button
                type="button"
                className={styles.quickPill}
                aria-pressed={isAllPillActive}
                onClick={() =>
                  updateState((prev) => ({
                    ...prev,
                    categories: [],
                    dataCoverage: prev.dataCoverage.filter(
                      (v) => v.toLowerCase() !== liveCoverageValue.toLowerCase(),
                    ),
                    alertOnly: false,
                  }))
                }
              >
                <span>All</span>
                <span className={styles.quickPillCount}>
                  {formatNumber(catalog.stats.totalProviders)}
                </span>
              </button>

              <button
                type="button"
                className={styles.quickPill}
                data-tone="live"
                aria-pressed={isLivePillActive}
                onClick={() => handleToggleFacetValue("dataCoverage", liveCoverageValue)}
              >
                <span className={styles.pillLiveDot} aria-hidden="true" />
                <span>Live quotes</span>
                <span className={styles.quickPillCount}>
                  {formatNumber(catalog.stats.liveQuoteCount)}
                </span>
              </button>

              {topCategoryPills.map((cat) => {
                const active = hasValue(state.categories, cat.value);
                return (
                  <button
                    key={cat.value}
                    type="button"
                    className={styles.quickPill}
                    aria-pressed={active}
                    onClick={() => handleToggleFacetValue("categories", cat.value)}
                  >
                    <span>{cat.label}</span>
                    <span className={styles.quickPillCount}>{formatNumber(cat.count)}</span>
                  </button>
                );
              })}

              {catalog.stats.activeAlertCount > 0 ? (
                <button
                  type="button"
                  className={styles.quickPill}
                  data-tone="alert"
                  aria-pressed={state.alertOnly}
                  onClick={() => updateState((prev) => ({ ...prev, alertOnly: !prev.alertOnly }))}
                >
                  <AlertTriangle size={12.5} strokeWidth={2.2} aria-hidden />
                  <span>Active alerts</span>
                  <span className={styles.quickPillCount}>
                    {formatNumber(catalog.stats.activeAlertCount)}
                  </span>
                </button>
              ) : null}
            </div>

            {/* Active Filter Chips */}
            {activeChips.length > 0 ? (
              <div className={styles.activeChipsRow} aria-label="Active filters">
                {activeChips.map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    className={styles.activeChip}
                    onClick={chip.onRemove}
                    aria-label={`Remove ${chip.group}: ${chip.label}`}
                  >
                    <span className={styles.activeChipGroup}>{chip.group}:</span>
                    <span className={styles.activeChipVal}>{chip.label}</span>
                    <X size={12} strokeWidth={2.4} className={styles.activeChipX} aria-hidden />
                  </button>
                ))}
                <button type="button" className={styles.clearAllInline} onClick={handleResetAll}>
                  Clear all
                </button>
              </div>
            ) : null}

            {/* Result Count Bar */}
            <div className={styles.resultBar}>
              <span>
                {filteredProviders.length === 0 ? (
                  <>Showing <strong>0</strong> providers</>
                ) : (
                  <>
                    Showing <strong>1–{formatNumber(visibleProviders.length)}</strong> of{" "}
                    <strong>{formatNumber(filteredProviders.length)}</strong>{" "}
                    {filteredProviders.length === 1 ? "provider" : "providers"}
                    {hasActiveFilters && filteredProviders.length !== catalog.providers.length
                      ? ` (filtered from ${formatNumber(catalog.providers.length)} total)`
                      : ""}
                  </>
                )}
              </span>
              {reviewedLabel ? (
                <span className={styles.resultReviewed}>Reviewed {reviewedLabel}</span>
              ) : null}
            </div>

            {/* 3-Column Logo Card Grid or Empty State */}
            {filteredProviders.length === 0 ? (
              <div className={styles.emptyState} role="status">
                <div className={styles.emptyIcon} aria-hidden="true">
                  <Search size={20} strokeWidth={1.8} />
                </div>
                <h3 className={styles.emptyTitle}>No providers match those filters</h3>
                <p className={styles.emptyBody}>
                  {state.q.trim()
                    ? `No recorded provider matched “${state.q.trim()}” with the current facet selections. Try broadening a filter or searching by currency, country code, or payment rail.`
                    : "Try removing one or more sidebar filters to widen the matching set of recorded providers."}
                </p>
                <button type="button" className={styles.emptyResetBtn} onClick={handleResetAll}>
                  <RotateCcw size={14} strokeWidth={2.2} aria-hidden />
                  Reset all filters
                </button>
              </div>
            ) : (
              <>
                <div className={styles.grid}>
                  {visibleProviders.map((provider) => {
                    const footerMeta = buildCardFooterMeta(provider);
                    const kicker = provider.headquartersCountry
                      ? `${provider.primaryCategory} · HQ: ${provider.headquartersCountry}`
                      : provider.primaryCategory;

                    return (
                      <Link
                        key={provider.slug}
                        href={`/app/directory/${provider.slug}`}
                        className={styles.card}
                      >
                        <div className={styles.cardLogoStage}>
                          {renderCardBadge(provider)}
                          <div className={styles.cardLogoInner}>
                            {provider.hasWordmark ? (
                              <span className={styles.wordmarkWrap}>
                                <ProviderWordmark
                                  slug={provider.slug}
                                  name={provider.name}
                                  size="large"
                                  decorative
                                />
                              </span>
                            ) : (
                              <ProviderLogo
                                slug={provider.slug}
                                name={provider.name}
                                size={52}
                                loading="lazy"
                              />
                            )}
                          </div>
                        </div>

                        <div className={styles.cardBody}>
                          <h3 className={styles.cardName}>{provider.name}</h3>
                          <p className={styles.cardKicker}>{kicker}</p>
                          <p className={styles.cardSummary}>{provider.summary}</p>

                          <div className={styles.cardFooter}>
                            <span className={styles.cardMeta}>
                              {footerMeta.kind === "scope" ? (
                                <>
                                  <Globe2
                                    size={12}
                                    strokeWidth={2}
                                    className={styles.cardMetaIcon}
                                    aria-hidden
                                  />
                                  <span className={styles.cardMetaText}>{footerMeta.text}</span>
                                </>
                              ) : footerMeta.kind === "corridor" ? (
                                <span className={styles.corridorChip}>{footerMeta.text}</span>
                              ) : (
                                <span className={styles.cardMetaText}>{footerMeta.text}</span>
                              )}
                            </span>
                            <span className={styles.cardArrow} aria-hidden="true">
                              <ArrowRight size={13.5} strokeWidth={2.2} />
                            </span>
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>

                {/* Smooth Pagination */}
                {remainingCount > 0 ? (
                  <div className={styles.paginationBar}>
                    <div className={styles.progressTrack} aria-hidden="true">
                      <div
                        className={styles.progressFill}
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                    <p className={styles.paginationCaption}>
                      Showing {formatNumber(visibleProviders.length)} of{" "}
                      {formatNumber(filteredProviders.length)} providers
                    </p>
                    <div className={styles.paginationActions}>
                      <button
                        type="button"
                        className={styles.loadMorePrimary}
                        onClick={() => setVisibleLimit((prev) => prev + PAGE_SIZE)}
                      >
                        <span>Show {Math.min(PAGE_SIZE, remainingCount)} more</span>
                        <span className={styles.loadMoreHint}>
                          {formatNumber(remainingCount)} remaining
                        </span>
                      </button>
                      {remainingCount > PAGE_SIZE ? (
                        <button
                          type="button"
                          className={styles.loadMoreSecondary}
                          onClick={() => setVisibleLimit((prev) => prev + BULK_PAGE_SIZE)}
                        >
                          Show {Math.min(BULK_PAGE_SIZE, remainingCount)} more
                        </button>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </>
            )}
          </div>
        </div>
      </section>

      {/* Mobile Filter Drawer */}
      {mobileFiltersOpen ? (
        <div
          className={styles.drawerBackdrop}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setMobileFiltersOpen(false);
              setOpenMobileFacet(null);
            }
          }}
        >
          <div
            id={`${baseId}-mobile-drawer`}
            role="dialog"
            aria-modal="true"
            aria-label="Filter providers"
            className={styles.drawerPanel}
          >
            <div className={styles.drawerHeader}>
              <h2 className={styles.drawerTitle}>
                Filters{activeFacetFilterCount > 0 ? ` (${activeFacetFilterCount})` : ""}
              </h2>
              <button
                type="button"
                className={styles.drawerCloseBtn}
                onClick={() => {
                  setMobileFiltersOpen(false);
                  setOpenMobileFacet(null);
                }}
                aria-label="Close filters"
              >
                <X size={17} strokeWidth={2.2} aria-hidden />
              </button>
            </div>
            <div className={styles.drawerBody}>
              <FilterRailContent
                idPrefix={`${baseId}-mob`}
                facets={catalog.facets}
                state={state}
                liveFacetCounts={crossCounts.facets}
                apiCount={crossCounts.apiCount}
                alertCount={crossCounts.alertCount}
                openFacet={openMobileFacet}
                hasActiveFilters={false}
                onSetOpenFacet={setOpenMobileFacet}
                onToggleFacetValue={handleToggleFacetValue}
                onClearFacet={handleClearFacet}
                onToggleApi={() => updateState((prev) => ({ ...prev, apiOnly: !prev.apiOnly }))}
                onToggleAlert={() =>
                  updateState((prev) => ({ ...prev, alertOnly: !prev.alertOnly }))
                }
                onResetAll={handleResetAll}
              />
            </div>
            <div className={styles.drawerFooter}>
              {hasActiveFilters ? (
                <button type="button" className={styles.drawerResetBtn} onClick={handleResetAll}>
                  Reset
                </button>
              ) : null}
              <button
                type="button"
                className={styles.drawerApplyBtn}
                onClick={() => {
                  setMobileFiltersOpen(false);
                  setOpenMobileFacet(null);
                }}
              >
                Show {formatNumber(filteredProviders.length)}{" "}
                {filteredProviders.length === 1 ? "provider" : "providers"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* 4. Floating Bottom-Right AI CTA Pill */}
      <Link href={canUseAsk ? "/app/ask" : "/app/prices"} className={styles.floatingCta}>
        <span className={styles.floatingCtaBadge} aria-hidden="true">
          <Sparkles size={13} strokeWidth={2.2} />
        </span>
        <span>{canUseAsk ? "Find with Metabolic" : "Compare live prices"}</span>
        <ArrowRight size={14} strokeWidth={2.2} className={styles.floatingCtaArrow} aria-hidden />
      </Link>
    </div>
  );
}
