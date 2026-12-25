/**
 * The global cross-border route graph behind the world map.
 *
 * Combines Railor's three first-party verified sources into one unified
 * cross-border corridor atlas (domestic self-loops are excluded):
 *  1. Database capability graph (`loadProviderInputs` + `evaluateProvider`)
 *  2. Published fee schedules (`PUBLISHED_PRICING` in `pricing.ts`) evaluated at
 *     a standard 1,000-unit transfer in the corridor's source currency — with
 *     zero fabricated FX rates and strict separation between complete vs partial
 *     fee schedules.
 *  3. Researched corridor discovery directory (`corridor-discovery.json`) covering
 *     113+ transfer, remittance, bank and fintech providers across 62+ countries.
 */
import type { CorridorQuery, RankingPreset } from "@railor/types";
import { evaluateProvider, scoreProvider, type ProviderInput } from "./eligibility.js";
import { PUBLISHED_PRICING, type PriceCheckInput } from "./pricing.js";
import corridorDiscovery from "./public-pricing/corridor-discovery.json";
import { loadProviderInputs, readThrough } from "./repository.js";

/** Primary ISO-4217 currency for each country code on the global route map. */
export const COUNTRY_CURRENCY: Record<string, string> = {
  US: "USD", GB: "GBP", IN: "INR", CA: "CAD", AU: "AUD", NZ: "NZD", SG: "SGD", HK: "HKD",
  AE: "AED", SA: "SAR", QA: "QAR", KW: "KWD", BH: "BHD", OM: "OMR", CH: "CHF",
  DE: "EUR", FR: "EUR", NL: "EUR", ES: "EUR", IT: "EUR", PT: "EUR", IE: "EUR", AT: "EUR",
  BE: "EUR", FI: "EUR", GR: "EUR", LU: "EUR", EE: "EUR", LT: "EUR", LV: "EUR", SK: "EUR",
  SI: "EUR", CY: "EUR", MT: "EUR", HR: "EUR",
  SE: "SEK", NO: "NOK", DK: "DKK", PL: "PLN", CZ: "CZK", HU: "HUF", RO: "RON", BG: "BGN",
  IS: "ISK", UA: "UAH", TR: "TRY", IL: "ILS", RS: "RSD", AL: "ALL", GE: "GEL", AM: "AMD", AZ: "AZN",
  MX: "MXN", BR: "BRL", AR: "ARS", CO: "COP", CL: "CLP", PE: "PEN", UY: "UYU", EC: "USD",
  BO: "BOB", PY: "PYG", CR: "CRC", PA: "USD", GT: "GTQ", DO: "DOP", JM: "JMD", HN: "HNL", SV: "USD",
  NG: "NGN", KE: "KES", ZA: "ZAR", GH: "GHS", EG: "EGP", MA: "MAD", TZ: "TZS", UG: "UGX",
  CI: "XOF", SN: "XOF", ET: "ETB", RW: "RWF", ZM: "ZMW", CM: "XAF", BJ: "XOF", BW: "BWP",
  CD: "CDF", GA: "XAF", ML: "XOF", MW: "MWK", MZ: "MZN", TN: "TND", DZ: "DZD", ZW: "USD", MU: "MUR",
  JP: "JPY", KR: "KRW", CN: "CNY", TW: "TWD", PH: "PHP", ID: "IDR", MY: "MYR", TH: "THB",
  VN: "VND", PK: "PKR", BD: "BDT", LK: "LKR", NP: "NPR", KH: "KHR", MM: "MMK", MN: "MNT",
  BA: "BAM", BB: "BBD", BS: "BSD", BZ: "BZD", FJ: "FJD",
  GY: "GYD", KG: "KGS", NI: "NIO", SC: "SCR", TT: "TTD",
  JO: "JOD", LB: "LBP", KZ: "KZT", UZ: "UZS",
};

export interface RouteProviderRef {
  slug: string;
  name: string;
}

export interface RouteMapProvider extends RouteProviderRef {
  status: "supported" | "additional_requirements";
  /** Corridor-specific complete published fee in bps (null when partial or unquoted). */
  feeBps: number | null;
  /** Upfront published fee bps when FX spread is separate/unquoted (never ranked against complete fees). */
  indicativeFeeBps?: number | null;
  feePartial?: boolean;
  feeSummary?: string | null;
  source?: "capability" | "published" | "directory";
}

/**
 * The cheapest complete published option on a route.
 * `feeBps` is only ever populated from complete corridor-matched pricing —
 * partial schedules with unquoted FX spreads never claim to be cheapest.
 */
export interface RouteCheapest {
  provider: RouteProviderRef;
  feeBps: number;
  feeSummary: string | null;
}

export interface GlobalRoute {
  entityCountry: string;
  destinationCountry: string;
  sourceCurrency?: string;
  destinationCurrency?: string;
  /** Providers that can serve this route outright. */
  supported: number;
  /** Providers that could, once the org clears outstanding requirements. */
  conditional: number;
  /** Highest-scoring supported provider under the requested preset. */
  best: RouteProviderRef | null;
  /** Top providers for the corridor preview drawer. */
  providers: RouteMapProvider[];
  rankScore: number | null;
  /** Cheapest complete published fee on this corridor. */
  cheapest: RouteCheapest | null;
  /** Lowest upfront published fee when FX spread is quoted separately by the provider. */
  indicativeFee?: RouteCheapest | null;
  /** Set when no supported provider on this route publishes a complete comparable fee. */
  cheapestUnknownReason: string | null;
}

export interface GlobalRouteMap {
  routes: GlobalRoute[];
  entityCountries: string[];
  destinationCountries: string[];
  providersChecked: number;
  preset: RankingPreset;
  generatedAt: Date;
  /** Cheapest route across the whole graph, by complete published fee. */
  cheapestOverall: (GlobalRoute & { cheapest: RouteCheapest }) | null;
}

function distinct(values: (string | null | undefined)[]): string[] {
  return [...new Set(values.filter((v): v is string => Boolean(v)))].sort();
}

interface CatalogProviderHit {
  slug: string;
  name: string;
  feeBps: number | null;
  indicativeFeeBps: number | null;
  feePartial: boolean;
  feeSummary: string | null;
  source: "published" | "directory";
}

interface CatalogCorridorEntry {
  origin: string;
  destination: string;
  from: string;
  to: string;
  providers: Map<string, CatalogProviderHit>;
}

const STANDARD_PROBE_AMOUNT = 1000;

/** Key corridors probed against `PUBLISHED_PRICING` in addition to DB and corridor-discovery pairs. */
const PUBLISHED_PROBE_ORIGINS = [
  "US", "GB", "DE", "FR", "NL", "ES", "IT", "IE", "AT", "BE", "CA", "AU", "SG", "AE",
  "CH", "SE", "NO", "DK", "PL", "HK", "JP", "SA", "QA", "OM", "MY", "IN", "IL", "TR",
  "BR", "MX", "NG", "KE", "ZA",
] as const;

const PUBLISHED_PROBE_DESTINATIONS = [
  "IN", "US", "GB", "DE", "FR", "NL", "ES", "IT", "CA", "AU", "SG", "AE", "MX", "BR",
  "PH", "NG", "KE", "GH", "UG", "TZ", "RW", "ZA", "BD", "PK", "NP", "LK", "VN", "TH",
  "ID", "MY", "CN", "JP", "KR", "HK", "CH", "PL", "SE", "NO", "DK", "IL", "TR", "EG",
  "MA", "AR", "CO", "CL", "PE", "NZ",
] as const;

let cachedCatalogIndex: {
  corridors: Map<string, CatalogCorridorEntry>;
  providerSlugs: Set<string>;
} | null = null;

function mergeCatalogProvider(map: Map<string, CatalogProviderHit>, next: CatalogProviderHit) {
  const existing = map.get(next.slug);
  if (!existing) {
    map.set(next.slug, next);
    return;
  }
  // Complete published pricing always takes precedence over partial or directory-only entries.
  const nextComplete = next.feeBps !== null && !next.feePartial;
  const existingComplete = existing.feeBps !== null && !existing.feePartial;
  if (nextComplete && (!existingComplete || next.feeBps! < existing.feeBps!)) {
    map.set(next.slug, next);
    return;
  }
  if (!existingComplete && next.indicativeFeeBps !== null && (existing.indicativeFeeBps === null || next.indicativeFeeBps < existing.indicativeFeeBps)) {
    map.set(next.slug, next);
  }
}

function getPublishedCorridorIndex(): {
  corridors: Map<string, CatalogCorridorEntry>;
  providerSlugs: Set<string>;
} {
  if (cachedCatalogIndex) return cachedCatalogIndex;

  const corridors = new Map<string, CatalogCorridorEntry>();
  const providerSlugs = new Set<string>();
  const pairSet = new Set<string>();

  const ensureCorridor = (origin: string, destination: string, from?: string, to?: string) => {
    const key = `${origin}→${destination}`;
    let entry = corridors.get(key);
    if (!entry) {
      entry = {
        origin,
        destination,
        from: (from ?? COUNTRY_CURRENCY[origin] ?? "").toUpperCase(),
        to: (to ?? COUNTRY_CURRENCY[destination] ?? "").toUpperCase(),
        providers: new Map(),
      };
      corridors.set(key, entry);
    }
    return entry;
  };

  // 1. Ingest all 113+ first-party researched providers from corridor-discovery.json.
  for (const provider of corridorDiscovery.providers) {
    providerSlugs.add(provider.slug);
    for (const route of provider.routes) {
      if (!route.origin || !route.destination || route.origin === route.destination) continue;
      pairSet.add(`${route.origin}→${route.destination}`);
      const entry = ensureCorridor(route.origin, route.destination, route.from, route.to);
      mergeCatalogProvider(entry.providers, {
        slug: provider.slug,
        name: provider.name,
        feeBps: null,
        indicativeFeeBps: null,
        feePartial: false,
        feeSummary: null,
        source: "directory",
      });
    }
  }

  // 2. Add major cross-border origin × destination pairs to probe PUBLISHED_PRICING.
  for (const origin of PUBLISHED_PROBE_ORIGINS) {
    for (const destination of PUBLISHED_PROBE_DESTINATIONS) {
      if (origin !== destination) pairSet.add(`${origin}→${destination}`);
    }
  }

  // 3. Evaluate all 294 first-party verified schedules in PUBLISHED_PRICING against cross-border pairs.
  for (const schedule of PUBLISHED_PRICING) providerSlugs.add(schedule.slug);

  for (const key of pairSet) {
    const [origin, destination] = key.split("→") as [string, string];
    const from = COUNTRY_CURRENCY[origin];
    const to = COUNTRY_CURRENCY[destination];
    if (!from || !to || from === to) continue;

    const amountUsd = from === "USD" ? STANDARD_PROBE_AMOUNT : null;
    const probeContexts: Array<PriceCheckInput["context"]> = [
      { profile: "business", country: destination, direction: "receive", purpose: "services" },
      { profile: "business", country: origin, direction: "send", purpose: "services" },
      { profile: "personal", country: origin, direction: "send", purpose: "personal" },
    ];

    for (const schedule of PUBLISHED_PRICING) {
      let matchedInput: PriceCheckInput | null = null;
      for (const context of probeContexts) {
        const probe: PriceCheckInput = {
          sourceCurrency: from,
          destinationCurrency: to,
          destinationCountry: destination,
          amount: STANDARD_PROBE_AMOUNT,
          context,
        };
        if (schedule.appliesTo(probe) === null) {
          matchedInput = probe;
          break;
        }
      }
      if (!matchedInput) continue;

      const fee = schedule.fee(matchedInput, amountUsd, null);
      const isPartial = Boolean(schedule.partial);
      let exactBps: number | null = null;
      if (fee && fee.currency.toUpperCase() === from && Number.isFinite(fee.amount) && fee.amount >= 0) {
        const bps = Math.round((fee.amount / STANDARD_PROBE_AMOUNT) * 10_000);
        // Never label a partial 0% upfront fee (with hidden FX spread) as 0 bps.
        if (!isPartial || bps > 0) exactBps = bps;
      }

      const entry = ensureCorridor(origin, destination, from, to);
      mergeCatalogProvider(entry.providers, {
        slug: schedule.slug,
        name: schedule.name.split(" · ")[0]?.trim() || schedule.name,
        feeBps: !isPartial ? exactBps : null,
        indicativeFeeBps: isPartial ? exactBps : null,
        feePartial: isPartial,
        feeSummary: fee?.parts[0] ?? null,
        source: "published",
      });
    }
  }

  cachedCatalogIndex = { corridors, providerSlugs };
  return cachedCatalogIndex;
}

/**
 * Evaluates one corridor against a preloaded DB provider snapshot, using
 * destination-currency-matched DB fees (never bleeding unrelated domestic or
 * wallet fees across every global corridor).
 */
export function evaluateRoute(
  inputs: ProviderInput[],
  entityCountry: string,
  destinationCountry: string,
  preset: RankingPreset,
  now: Date,
): GlobalRoute {
  const query: CorridorQuery = {
    entityCountry,
    destinationCountry,
    customerType: "business",
  };
  const sourceCurrency = COUNTRY_CURRENCY[entityCountry];
  const destinationCurrency = COUNTRY_CURRENCY[destinationCountry];

  let supported = 0;
  let conditional = 0;
  let best: RouteProviderRef | null = null;
  let bestScore = -Infinity;
  let cheapest: RouteCheapest | null = null;
  const ranked: Array<{ provider: RouteMapProvider; score: number }> = [];
  let supportedWithoutPricing = 0;

  for (const provider of inputs) {
    const evaluation = evaluateProvider(provider, query, { now });

    if (evaluation.verdict !== "supported" && evaluation.verdict !== "additional_requirements") continue;
    const { score } = scoreProvider(provider, evaluation, preset);
    const currencyFee = destinationCurrency ? provider.feeCostsByCurrency?.[destinationCurrency] : undefined;
    const corridorFeeBps = evaluation.verdict === "supported" ? (currencyFee?.feeBps ?? null) : null;

    ranked.push({
      score,
      provider: {
        slug: provider.slug,
        name: provider.name,
        status: evaluation.verdict,
        feeBps: corridorFeeBps,
        feeSummary: currencyFee?.summary ?? null,
        source: "capability",
      },
    });
    if (evaluation.verdict === "additional_requirements") conditional += 1;
    if (evaluation.verdict !== "supported") continue;
    supported += 1;

    if (score > bestScore) {
      bestScore = score;
      best = { slug: provider.slug, name: provider.name };
    }

    if (corridorFeeBps === null) {
      supportedWithoutPricing += 1;
      continue;
    }
    if (!cheapest || corridorFeeBps < cheapest.feeBps) {
      cheapest = {
        provider: { slug: provider.slug, name: provider.name },
        feeBps: corridorFeeBps,
        feeSummary: currencyFee?.summary ?? provider.feeSummary ?? null,
      };
    }
  }

  let cheapestUnknownReason: string | null = null;
  if (!cheapest) {
    cheapestUnknownReason =
      supported === 0
        ? "No provider serves this route yet."
        : supportedWithoutPricing === 1
          ? "The one provider on this route publishes no comparable fee."
          : `None of the ${supportedWithoutPricing} providers on this route publish a comparable fee.`;
  }

  ranked.sort(
    (a, b) =>
      Number(b.provider.status === "supported") - Number(a.provider.status === "supported") ||
      b.score - a.score ||
      a.provider.name.localeCompare(b.provider.name),
  );

  return {
    entityCountry,
    destinationCountry,
    ...(sourceCurrency ? { sourceCurrency } : {}),
    ...(destinationCurrency ? { destinationCurrency } : {}),
    supported,
    conditional,
    best,
    providers: ranked.slice(0, 12).map(({ provider }) => provider),
    rankScore: best ? bestScore : null,
    cheapest,
    indicativeFee: null,
    cheapestUnknownReason,
  };
}

/**
 * Every cross-border corridor Railor documents across its DB capability graph,
 * live-verified published fee schedules (`PUBLISHED_PRICING`), and researched
 * corridor directory (`corridor-discovery.json`). Domestic self-loops
 * (`entity === destination`) are excluded.
 */
export function buildGlobalRouteMap(
  options: { preset?: RankingPreset; now?: Date } = {},
): Promise<GlobalRouteMap> {
  const preset = options.preset ?? "balanced";
  // Scoring every pair takes seconds of CPU and the answer is the same for everyone, so it is
  // kept alongside the provider graph it comes from. A caller that fixes the clock gets a fresh run.
  if (options.now) return computeGlobalRouteMap(preset, options.now);
  return readThrough(`route-map:${preset}`, () => computeGlobalRouteMap(preset, new Date()));
}

async function computeGlobalRouteMap(preset: RankingPreset, now: Date): Promise<GlobalRouteMap> {
  const inputs = (await loadProviderInputs()).filter((p) => !p.isDemo);
  const catalog = getPublishedCorridorIndex();

  const dbEntities = distinct(inputs.flatMap((p) => p.facets.map((f) => f.entityCountry)));
  const dbDestinations = distinct(inputs.flatMap((p) => p.facets.map((f) => f.destinationCountry)));

  const allPairKeys = new Set<string>(catalog.corridors.keys());
  for (const entity of dbEntities) {
    for (const destination of dbDestinations) {
      if (entity !== destination) allPairKeys.add(`${entity}→${destination}`);
    }
  }

  const routes: GlobalRoute[] = [];
  const entitySet = new Set<string>();
  const destinationSet = new Set<string>();

  for (const key of allPairKeys) {
    const [entity, destination] = key.split("→") as [string, string];
    if (!entity || !destination || entity === destination) continue;

    const dbRoute = evaluateRoute(inputs, entity, destination, preset, now);
    const catalogEntry = catalog.corridors.get(key);

    // Merge DB providers + published schedules + corridor-discovery providers by canonical slug.
    const mergedBySlug = new Map<string, RouteMapProvider>();
    for (const p of dbRoute.providers) mergedBySlug.set(p.slug, p);

    if (catalogEntry) {
      for (const hit of catalogEntry.providers.values()) {
        const existing = mergedBySlug.get(hit.slug);
        if (!existing) {
          mergedBySlug.set(hit.slug, {
            slug: hit.slug,
            name: hit.name,
            status: "supported",
            feeBps: hit.feeBps,
            indicativeFeeBps: hit.indicativeFeeBps,
            feePartial: hit.feePartial,
            feeSummary: hit.feeSummary,
            source: hit.source,
          });
        } else {
          // Prefer corridor-specific published fee over DB fee when present.
          const usePublishedFee = hit.feeBps !== null;
          mergedBySlug.set(hit.slug, {
            ...existing,
            status: "supported",
            feeBps: usePublishedFee ? hit.feeBps : existing.feeBps,
            indicativeFeeBps: hit.indicativeFeeBps ?? existing.indicativeFeeBps ?? null,
            feePartial: usePublishedFee ? false : (existing.feeBps !== null ? false : hit.feePartial),
            feeSummary: hit.feeSummary ?? existing.feeSummary ?? null,
          });
        }
      }
    }

    const allProviders = [...mergedBySlug.values()];
    const supportedProviders = allProviders.filter((p) => p.status === "supported");
    const conditionalProviders = allProviders.filter((p) => p.status === "additional_requirements");
    if (supportedProviders.length === 0 && conditionalProviders.length === 0) continue;

    // Sort providers: complete published fees first (lowest bps), then indicative upfront fees, then documented coverage.
    allProviders.sort((a, b) => {
      const aSupported = a.status === "supported" ? 1 : 0;
      const bSupported = b.status === "supported" ? 1 : 0;
      if (aSupported !== bSupported) return bSupported - aSupported;
      const aComplete = a.feeBps !== null && !a.feePartial ? a.feeBps : Infinity;
      const bComplete = b.feeBps !== null && !b.feePartial ? b.feeBps : Infinity;
      if (aComplete !== bComplete) return aComplete - bComplete;
      const aIndicative = a.indicativeFeeBps ?? Infinity;
      const bIndicative = b.indicativeFeeBps ?? Infinity;
      if (aIndicative !== bIndicative) return aIndicative - bIndicative;
      return a.name.localeCompare(b.name);
    });

    let cheapest: RouteCheapest | null = null;
    let indicativeFee: RouteCheapest | null = null;
    for (const p of supportedProviders) {
      if (p.feeBps !== null && !p.feePartial) {
        if (!cheapest || p.feeBps < cheapest.feeBps) {
          cheapest = { provider: { slug: p.slug, name: p.name }, feeBps: p.feeBps, feeSummary: p.feeSummary ?? null };
        }
      } else if (p.indicativeFeeBps !== null && p.indicativeFeeBps !== undefined) {
        if (!indicativeFee || p.indicativeFeeBps < indicativeFee.feeBps) {
          indicativeFee = { provider: { slug: p.slug, name: p.name }, feeBps: p.indicativeFeeBps, feeSummary: p.feeSummary ?? null };
        }
      }
    }

    const sourceCurrency = catalogEntry?.from || COUNTRY_CURRENCY[entity];
    const destinationCurrency = catalogEntry?.to || COUNTRY_CURRENCY[destination];
    const topSupported = supportedProviders[0] ?? null;

    entitySet.add(entity);
    destinationSet.add(destination);

    routes.push({
      entityCountry: entity,
      destinationCountry: destination,
      ...(sourceCurrency ? { sourceCurrency } : {}),
      ...(destinationCurrency ? { destinationCurrency } : {}),
      supported: supportedProviders.length,
      conditional: conditionalProviders.length,
      best: dbRoute.best ?? (topSupported ? { slug: topSupported.slug, name: topSupported.name } : null),
      providers: allProviders.slice(0, 12),
      rankScore: dbRoute.rankScore,
      cheapest,
      indicativeFee: cheapest ? null : indicativeFee,
      cheapestUnknownReason: cheapest
        ? null
        : supportedProviders.length === 0
          ? "No provider serves this route yet."
          : `Compare live provider quotes on ${sourceCurrency ?? entity} → ${destinationCurrency ?? destination}.`,
    });
  }

  routes.sort(
    (a, b) =>
      b.supported - a.supported ||
      Number(Boolean(b.cheapest)) - Number(Boolean(a.cheapest)) ||
      a.entityCountry.localeCompare(b.entityCountry) ||
      a.destinationCountry.localeCompare(b.destinationCountry),
  );

  const priced = routes.filter(
    (r): r is GlobalRoute & { cheapest: RouteCheapest } => r.cheapest !== null,
  );
  const cheapestOverall = priced.length
    ? priced.reduce((min, r) => (r.cheapest.feeBps < min.cheapest.feeBps ? r : min))
    : null;

  const allProviderSlugs = new Set<string>([
    ...inputs.map((p) => p.slug),
    ...catalog.providerSlugs,
  ]);

  return {
    routes,
    entityCountries: [...entitySet].sort(),
    destinationCountries: [...destinationSet].sort(),
    providersChecked: allProviderSlugs.size,
    preset,
    generatedAt: now,
    cheapestOverall,
  };
}
