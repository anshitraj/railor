/**
 * Read models over the capability graph.
 *
 * Everything the product answers with comes through here, so provenance is
 * attached at the point of loading rather than bolted on in the UI layer.
 */
import { and, desc, eq, inArray, or, sql } from "drizzle-orm";
import {
  changeEvents,
  countryFactSources,
  countryProfiles,
  countryResearchRuns,
  countrySources,
  evidence as evidenceTable,
  fees as feesTable,
  getDb,
  healthChecks,
  limits as limitsTable,
  namedRails,
  providerCapabilities,
  providerRoutes,
  providerProducts,
  providerRequirements,
  providers,
  receivingEndpoints,
  requirements as requirementsTable,
  sourceDocuments,
} from "@railor/database";
import type { SourceType } from "@railor/types";
import type { CapabilityFacet, ProviderInput } from "./eligibility.js";
import { getConformanceSummary, getObservationSummary, getRecentIncidents } from "./analytics.js";

export interface ProviderSummary {
  id: string;
  slug: string;
  name: string;
  category: string;
  description: string;
  isDemo: boolean;
  headquartersCountry: string | null;
  licensingSummary: string | null;
  hasApi: boolean;
  hasSandbox: boolean;
  hasWebhooks: boolean;
  sdkLanguages: string[];
  advertisedSettlement: string | null;
  onboardingDays: number | null;
  lastVerifiedAt: Date | null;
  products: string[];
  countryCount: number;
  currencyCount: number;
  assets: string[];
  networks: string[];
  customerTypes: string[];
}

const num = (v: string | number | null | undefined): number | undefined => {
  if (v === null || v === undefined) return undefined;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : undefined;
};

/**
 * Opt-in read cache for the shared, slow-changing reads every search, decision
 * and page makes (the provider graph is 9 queries). Off unless a server turns
 * it on (tests always read fresh); stale entries are served while one refresh
 * runs. Writers that change provider data call invalidateReadCache().
 */
// One cache per process even when a bundler duplicates this module across routes.
const cacheHome = globalThis as typeof globalThis & { __railorReadCache?: Map<string, { at: number; value: Promise<unknown>; refreshing?: boolean }>; __railorReadCacheTtl?: number };
const readCache = (cacheHome.__railorReadCache ??= new Map());
const ttlFromEnv = () => cacheHome.__railorReadCacheTtl ?? (Number(process.env.RAILOR_READ_CACHE_MS) || 0);

export function configureReadCache(ttlMs: number) {
  cacheHome.__railorReadCacheTtl = Math.max(0, ttlMs);
  readCache.clear();
}

export function invalidateReadCache() {
  readCache.clear();
}

export function readThrough<T>(key: string, load: () => Promise<T>): Promise<T> {
  const ttl = ttlFromEnv();
  if (ttl <= 0) return load();
  const hit = readCache.get(key);
  const now = Date.now();
  if (hit && now - hit.at < ttl) return hit.value as Promise<T>;
  if (hit && !hit.refreshing) {
    // Stale: keep serving it; refresh once in the background.
    hit.refreshing = true;
    load()
      .then((value) => readCache.set(key, { at: Date.now(), value: Promise.resolve(value) }))
      .catch(() => {
        hit.refreshing = false;
      });
    return hit.value as Promise<T>;
  }
  if (hit) return hit.value as Promise<T>;
  const value = load();
  readCache.set(key, { at: now, value });
  value.catch(() => readCache.delete(key));
  return value;
}

/** Loads every provider with the facets, costs and health the engine needs. */
export function loadProviderInputs(): Promise<ProviderInput[]> {
  return readThrough("provider-inputs", loadProviderInputsFresh);
}

async function loadProviderInputsFresh(): Promise<ProviderInput[]> {
  const db = await getDb();

  const [providerRows, productRows, facetRows, exactRouteRows, endpointRows, reqRows, feeRows, limitRows, healthRows] =
    await Promise.all([
      db.select().from(providers),
      db.select().from(providerProducts),
      db
        .select({
          id: providerCapabilities.id,
          providerId: providerCapabilities.providerId,
          product: providerCapabilities.product,
          entityCountry: providerCapabilities.entityCountry,
          customerCountry: providerCapabilities.customerCountry,
          customerType: providerCapabilities.customerType,
          sourceCountry: providerCapabilities.sourceCountry,
          sourceEndpointType: providerCapabilities.sourceEndpointType,
          sourceNamedRail: providerCapabilities.sourceNamedRail,
          sourceAsset: providerCapabilities.sourceAsset,
          sourceNetwork: providerCapabilities.sourceNetwork,
          sourceCurrency: providerCapabilities.sourceCurrency,
          destinationCountry: providerCapabilities.destinationCountry,
          destinationCurrency: providerCapabilities.destinationCurrency,
          paymentMethod: providerCapabilities.paymentMethod,
          availability: providerCapabilities.availability,
          note: providerCapabilities.note,
          lastVerifiedAt: providerCapabilities.lastVerifiedAt,
          evidenceId: evidenceTable.id,
          evidenceUrl: evidenceTable.sourceUrl,
          evidenceTitle: evidenceTable.sourceTitle,
          evidenceType: evidenceTable.sourceType,
          evidenceVerificationType: evidenceTable.verificationType,
          evidenceConfidence: evidenceTable.confidence,
          evidenceRetrievedAt: evidenceTable.retrievedAt,
          evidenceRawHash: evidenceTable.rawHash,
          evidenceExcerpt: evidenceTable.rawExcerpt,
        })
        .from(providerCapabilities)
        .leftJoin(evidenceTable, eq(providerCapabilities.evidenceId, evidenceTable.id)),
      db
        .select({
          id: providerRoutes.id,
          providerId: providerRoutes.providerId,
          product: providerRoutes.product,
          entityCountry: providerRoutes.entityCountry,
          customerType: providerRoutes.customerType,
          sourceCountry: providerRoutes.sourceCountry,
          sourceEndpointType: providerRoutes.sourceEndpointType,
          sourceNamedRail: providerRoutes.sourceNamedRail,
          sourceAsset: providerRoutes.sourceAsset,
          sourceNetwork: providerRoutes.sourceNetwork,
          sourceCurrency: providerRoutes.sourceCurrency,
          destinationCountry: providerRoutes.destinationCountry,
          destinationCurrency: providerRoutes.destinationCurrency,
          endpointType: providerRoutes.destinationEndpointType,
          namedRailCode: providerRoutes.destinationNamedRail,
          paymentMethod: providerRoutes.paymentMethod,
          availability: providerRoutes.availability,
          note: providerRoutes.note,
          lastVerifiedAt: providerRoutes.lastVerifiedAt,
          evidenceId: evidenceTable.id,
          evidenceUrl: evidenceTable.sourceUrl,
          evidenceTitle: evidenceTable.sourceTitle,
          evidenceType: evidenceTable.sourceType,
          evidenceVerificationType: evidenceTable.verificationType,
          evidenceConfidence: evidenceTable.confidence,
          evidenceRetrievedAt: evidenceTable.retrievedAt,
          evidenceRawHash: evidenceTable.rawHash,
          evidenceExcerpt: evidenceTable.rawExcerpt,
        })
        .from(providerRoutes)
        .leftJoin(evidenceTable, eq(providerRoutes.evidenceId, evidenceTable.id)),
      db
        .select({
          id: receivingEndpoints.id,
          providerId: receivingEndpoints.providerId,
          countryCode: receivingEndpoints.countryCode,
          endpointType: receivingEndpoints.endpointType,
          stablecoinMode: receivingEndpoints.stablecoinMode,
          customerType: receivingEndpoints.customerType,
          incomingAsset: receivingEndpoints.incomingAsset,
          incomingNetwork: receivingEndpoints.incomingNetwork,
          destinationCurrency: receivingEndpoints.destinationCurrency,
          namedRailCode: receivingEndpoints.namedRail,
          namedRailName: namedRails.name,
          paymentMethod: receivingEndpoints.paymentMethod,
          settlementEstimate: receivingEndpoints.settlementEstimate,
          complianceDocs: receivingEndpoints.complianceDocs,
          availability: receivingEndpoints.availability,
          note: receivingEndpoints.note,
          lastVerifiedAt: receivingEndpoints.lastVerifiedAt,
          evidenceId: evidenceTable.id,
          evidenceUrl: evidenceTable.sourceUrl,
          evidenceTitle: evidenceTable.sourceTitle,
          evidenceType: evidenceTable.sourceType,
          evidenceVerificationType: evidenceTable.verificationType,
          evidenceConfidence: evidenceTable.confidence,
          evidenceRetrievedAt: evidenceTable.retrievedAt,
          evidenceRawHash: evidenceTable.rawHash,
          evidenceExcerpt: evidenceTable.rawExcerpt,
        })
        .from(receivingEndpoints)
        .leftJoin(evidenceTable, eq(receivingEndpoints.evidenceId, evidenceTable.id))
        .leftJoin(namedRails, eq(receivingEndpoints.namedRail, namedRails.code)),
      db
        .select({
          providerId: providerRequirements.providerId,
          entityCountry: providerRequirements.entityCountry,
          mandatory: providerRequirements.mandatory,
          key: requirementsTable.key,
          label: requirementsTable.label,
        })
        .from(providerRequirements)
        .innerJoin(
          requirementsTable,
          eq(providerRequirements.requirementId, requirementsTable.id),
        ),
      db.select().from(feesTable),
      db.select().from(limitsTable),
      db
        .select({
          providerId: healthChecks.providerId,
          ok: healthChecks.ok,
        })
        .from(healthChecks),
    ]);

  const facetsByProvider = new Map<string, CapabilityFacet[]>();
  for (const f of facetRows) {
    const list = facetsByProvider.get(f.providerId) ?? [];
    list.push({
      id: f.id,
      product: f.product,
      entityCountry: f.entityCountry,
      customerCountry: f.customerCountry,
      customerType: f.customerType,
      sourceCountry: f.sourceCountry,
      sourceEndpointType: f.sourceEndpointType,
      sourceNamedRail: f.sourceNamedRail,
      sourceAsset: f.sourceAsset,
      sourceNetwork: f.sourceNetwork,
      sourceCurrency: f.sourceCurrency,
      destinationCountry: f.destinationCountry,
      destinationCurrency: f.destinationCurrency,
      paymentMethod: f.paymentMethod,
      availability: f.availability,
      note: f.note,
      lastVerifiedAt: f.lastVerifiedAt,
      evidenceConfidence: num(f.evidenceConfidence) ?? null,
      evidenceSourceType: (f.evidenceType as SourceType | null) ?? null,
      evidenceVerificationType: f.evidenceVerificationType ?? null,
      evidenceId: f.evidenceId,
      evidenceUrl: f.evidenceUrl,
      evidenceTitle: f.evidenceTitle,
      evidenceRetrievedAt: f.evidenceRetrievedAt,
      evidenceRawHash: f.evidenceRawHash,
      evidenceExcerpt: f.evidenceExcerpt,
    });
    facetsByProvider.set(f.providerId, list);
  }

  // Atomic routes are deliberately loaded separately. They may contribute to
  // ordinary capability explanations, but only these rows can satisfy the
  // strict exact-route gate in eligibility.ts.
  for (const f of exactRouteRows) {
    const list = facetsByProvider.get(f.providerId) ?? [];
    list.push({
      id: f.id,
      product: f.product,
      entityCountry: f.entityCountry,
      customerCountry: null,
      customerType: f.customerType,
      sourceCountry: f.sourceCountry,
      sourceEndpointType: f.sourceEndpointType,
      sourceNamedRail: f.sourceNamedRail,
      sourceAsset: f.sourceAsset,
      sourceNetwork: f.sourceNetwork,
      sourceCurrency: f.sourceCurrency,
      destinationCountry: f.destinationCountry,
      destinationCurrency: f.destinationCurrency,
      paymentMethod: f.paymentMethod,
      endpointType: f.endpointType,
      namedRailCode: f.namedRailCode,
      namedRailName: f.namedRailCode,
      availability: f.availability,
      note: f.note,
      lastVerifiedAt: f.lastVerifiedAt,
      evidenceConfidence: num(f.evidenceConfidence) ?? null,
      evidenceSourceType: (f.evidenceType as SourceType | null) ?? null,
      evidenceVerificationType: f.evidenceVerificationType ?? null,
      evidenceId: f.evidenceId,
      evidenceUrl: f.evidenceUrl,
      evidenceTitle: f.evidenceTitle,
      evidenceRetrievedAt: f.evidenceRetrievedAt,
      evidenceRawHash: f.evidenceRawHash,
      evidenceExcerpt: f.evidenceExcerpt,
      isAtomicRoute: true,
    });
    facetsByProvider.set(f.providerId, list);
  }

  // `receiving_endpoints` rows describe how money lands for a recipient in a
  // country — a "payout"/"off_ramp" fact by nature, so they fold into the
  // corridor family checks under a synthetic `product: "payout"` alongside
  // any providerCapabilities row for the same product family. This is how
  // the Skydo-vs-Xflow stablecoin_mode distinction reaches the eligibility
  // engine without a parallel evaluation path.
  //
  // `familyOf()` in eligibility.ts buckets a facet into exactly one family,
  // by priority: entity > corridor (destinationCountry) > asset > network.
  // A receiving_endpoints row naturally carries country + asset + network
  // all at once, so a single synthetic facet would only ever classify as
  // "corridor" and the asset/network checks would never see it. The demo
  // dataset avoids this by writing separate asset-only and network-only
  // capability rows (see seed/run.ts's two push() loops) — mirrored here by
  // emitting up to three shaped copies of the same underlying fact.
  const providersWithReceivingEndpoints = new Set<string>();
  for (const e of endpointRows) {
    providersWithReceivingEndpoints.add(e.providerId);
    const list = facetsByProvider.get(e.providerId) ?? [];

    const shared = {
      product: "payout" as const,
      entityCountry: null,
      customerCountry: null,
      customerType: e.customerType,
      sourceCountry: null,
      sourceEndpointType: null,
      sourceNamedRail: null,
      sourceCurrency: null,
      paymentMethod: e.paymentMethod,
      availability: e.availability,
      note: e.note,
      lastVerifiedAt: e.lastVerifiedAt,
      evidenceConfidence: num(e.evidenceConfidence) ?? null,
      evidenceSourceType: (e.evidenceType as SourceType | null) ?? null,
      evidenceVerificationType: e.evidenceVerificationType ?? null,
      evidenceId: e.evidenceId,
      evidenceUrl: e.evidenceUrl,
      evidenceTitle: e.evidenceTitle,
      evidenceRetrievedAt: e.evidenceRetrievedAt,
      evidenceRawHash: e.evidenceRawHash,
      evidenceExcerpt: e.evidenceExcerpt,
      stablecoinMode: e.stablecoinMode,
      endpointType: e.endpointType,
      namedRailCode: e.namedRailCode,
      namedRailName: e.namedRailName,
      settlementEstimate: e.settlementEstimate,
      complianceDocs: e.complianceDocs,
    };

    // Corridor-shaped: how this country/currency/rail combination is served.
    list.push({
      ...shared,
      id: e.id,
      sourceAsset: e.incomingAsset,
      sourceNetwork: e.incomingNetwork,
      destinationCountry: e.countryCode,
      destinationCurrency: e.destinationCurrency,
    });
    // Asset-shaped: so a query's asset check can find this fact too.
    if (e.incomingAsset) {
      list.push({
        ...shared,
        id: `${e.id}:asset`,
        sourceAsset: e.incomingAsset,
        sourceNetwork: null,
        destinationCountry: null,
        destinationCurrency: null,
      });
    }
    // Network-shaped: same reasoning, for the network check.
    if (e.incomingNetwork) {
      list.push({
        ...shared,
        id: `${e.id}:network`,
        sourceAsset: null,
        sourceNetwork: e.incomingNetwork,
        destinationCountry: null,
        destinationCurrency: null,
      });
    }
    facetsByProvider.set(e.providerId, list);
  }

  const health = new Map<string, { ok: number; total: number }>();
  for (const h of healthRows) {
    const agg = health.get(h.providerId) ?? { ok: 0, total: 0 };
    agg.total += 1;
    if (h.ok) agg.ok += 1;
    health.set(h.providerId, agg);
  }

  return providerRows.map((p) => {
    const facets = facetsByProvider.get(p.id) ?? [];
    const reqs = reqRows.filter((r) => r.providerId === p.id);
    const providerFees = feeRows.filter((f) => f.providerId === p.id);
    const providerLimits = limitRows.filter((l) => l.providerId === p.id);
    const agg = health.get(p.id);

    const costs = providerFees
      .map((f) => (f.percentBps ?? 0) + (f.fxSpreadBps ?? 0))
      .filter((n) => n > 0);

    const TRANSFER_FEE_PRODUCTS = new Set(["payout", "collection", "off_ramp", "on_ramp"]);
    const feeCostsByCurrency: Record<string, { feeBps: number; summary: string }> = {};
    for (const f of providerFees) {
      if (!f.destinationCurrency || !TRANSFER_FEE_PRODUCTS.has(f.product)) continue;
      const total = (f.percentBps ?? 0) + (f.fxSpreadBps ?? 0);
      if (total <= 0) continue;
      const cur = f.destinationCurrency.toUpperCase();
      const prev = feeCostsByCurrency[cur];
      if (!prev || total < prev.feeBps) {
        feeCostsByCurrency[cur] = { feeBps: total, summary: f.summary };
      }
    }

    return {
      id: p.id,
      slug: p.slug,
      name: p.name,
      category: p.category,
      isDemo: p.isDemo,
      // A receiving_endpoints row is itself evidence of a "payout" product,
      // even when the provider has no explicit providerProducts catalog
      // entry (real providers like Xflow/Skydo were seeded with the former
      // but not the latter) — without this union, evaluateProvider's first
      // gate rejects them before their receiving-endpoint facts are ever read.
      products: [
        ...new Set([
          ...productRows.filter((x) => x.providerId === p.id).map((x) => x.product),
          ...(providersWithReceivingEndpoints.has(p.id) ? ["payout"] : []),
        ]),
      ],
      facets,
      advertisedSettlement: p.advertisedSettlement,
      onboardingDays: p.onboardingDays,
      hasApi: p.hasApi,
      hasSandbox: p.hasSandbox,
      lastVerifiedAt: p.lastVerifiedAt,
      feeSummary: providerFees[0]?.summary,
      feeCostBps: costs.length ? Math.min(...costs) : undefined,
      ...(Object.keys(feeCostsByCurrency).length ? { feeCostsByCurrency } : {}),
      limitSummary: providerLimits[0]?.summary,
      limitMin: num(providerLimits[0]?.minAmount),
      limitMax: num(providerLimits[0]?.maxAmount),
      requirementKeys: reqs.filter((r) => r.mandatory).map((r) => r.key),
      requirementLabels: Object.fromEntries(reqs.map((r) => [r.key, r.label])),
      // null (not a fabricated 1.0) when Railor has zero real health-check
      // rows for this provider — see eligibility.ts's ProviderInput doc
      // comment and scoreProvider, which excludes a null factor from ranking
      // instead of quietly crediting an unobserved provider with perfect uptime.
      healthOkRatio: agg && agg.total ? agg.ok / agg.total : null,
      destinationCountryCount: new Set(
        facets.filter((f) => f.destinationCountry).map((f) => f.destinationCountry),
      ).size,
    } satisfies ProviderInput;
  });
}

/** Navigation only needs names and links, not the full capability/evidence graph. */
export function loadProviderNavigation() {
  return readThrough("provider-navigation", async () => {
    const db = await getDb();
    return db.select({ slug: providers.slug, name: providers.name, category: providers.category }).from(providers);
  });
}

/** Directory rows: enough to filter and compare without loading the graph. */
export function loadProviderSummaries(): Promise<ProviderSummary[]> {
  return readThrough("provider-summaries", loadProviderSummariesFresh);
}

async function loadProviderSummariesFresh(): Promise<ProviderSummary[]> {
  const inputs = await loadProviderInputs();
  const db = await getDb();
  const rows = await db.select().from(providers);

  return rows.map((p) => {
    const input = inputs.find((i) => i.id === p.id);
    // Coverage counts only what a provider actually serves: an explicit
    // "unsupported" row (e.g. MoonPay's API saying sell is blocked in a
    // country) or an "unknown" one is evidence, not coverage.
    const facets = (input?.facets ?? []).filter((f) => f.availability === "supported" || f.availability === "partial");
    return {
      id: p.id,
      slug: p.slug,
      name: p.name,
      category: p.category,
      description: p.description,
      isDemo: p.isDemo,
      headquartersCountry: p.headquartersCountry,
      licensingSummary: p.licensingSummary,
      hasApi: p.hasApi,
      hasSandbox: p.hasSandbox,
      hasWebhooks: p.hasWebhooks,
      sdkLanguages: p.sdkLanguages ?? [],
      advertisedSettlement: p.advertisedSettlement,
      onboardingDays: p.onboardingDays,
      lastVerifiedAt: p.lastVerifiedAt,
      products: input?.products ?? [],
      countryCount: new Set(
        facets
          .flatMap((f) => [f.destinationCountry, f.entityCountry])
          .filter((c): c is string => Boolean(c)),
      ).size,
      currencyCount: new Set(
        facets.map((f) => f.destinationCurrency).filter((c): c is string => Boolean(c)),
      ).size,
      assets: [...new Set(facets.map((f) => f.sourceAsset).filter((a): a is string => Boolean(a)))],
      networks: [
        ...new Set(facets.map((f) => f.sourceNetwork).filter((n): n is string => Boolean(n))),
      ],
      customerTypes: [
        ...new Set(facets.map((f) => f.customerType).filter((c): c is string => Boolean(c))),
      ],
    };
  });
}

export async function loadProviderBySlug(slug: string) {
  const db = await getDb();
  const [provider] = await db.select().from(providers).where(eq(providers.slug, slug)).limit(1);
  if (!provider) return null;

  const [products, facets, receiving, reqs, fees, limits, changes, sources, health, observed, conformance, incidents] =
    await Promise.all([
    db.select().from(providerProducts).where(eq(providerProducts.providerId, provider.id)),
    db
      .select({
        capability: providerCapabilities,
        evidence: evidenceTable,
      })
      .from(providerCapabilities)
      .leftJoin(evidenceTable, eq(providerCapabilities.evidenceId, evidenceTable.id))
      .where(eq(providerCapabilities.providerId, provider.id)),
    db
      .select({
        endpoint: receivingEndpoints,
        namedRailName: namedRails.name,
        evidence: evidenceTable,
      })
      .from(receivingEndpoints)
      .leftJoin(evidenceTable, eq(receivingEndpoints.evidenceId, evidenceTable.id))
      .leftJoin(namedRails, eq(receivingEndpoints.namedRail, namedRails.code))
      .where(eq(receivingEndpoints.providerId, provider.id)),
    db
      .select({
        key: requirementsTable.key,
        label: requirementsTable.label,
        kind: requirementsTable.kind,
        description: requirementsTable.description,
        mandatory: providerRequirements.mandatory,
        note: providerRequirements.note,
        customerType: providerRequirements.customerType,
        entityCountry: providerRequirements.entityCountry,
        evidenceId: providerRequirements.evidenceId,
        lastVerifiedAt: providerRequirements.lastVerifiedAt,
      })
      .from(providerRequirements)
      .innerJoin(requirementsTable, eq(providerRequirements.requirementId, requirementsTable.id))
      .where(eq(providerRequirements.providerId, provider.id)),
    db.select().from(feesTable).where(eq(feesTable.providerId, provider.id)),
    db.select().from(limitsTable).where(eq(limitsTable.providerId, provider.id)),
    db
      .select()
      .from(changeEvents)
      .where(eq(changeEvents.providerId, provider.id))
      .orderBy(desc(changeEvents.detectedAt)),
    db.select().from(sourceDocuments).where(eq(sourceDocuments.providerId, provider.id)),
    db
      .select()
      .from(healthChecks)
      .where(eq(healthChecks.providerId, provider.id))
      .orderBy(desc(healthChecks.checkedAt))
      .limit(12),
    getObservationSummary(provider.id),
    getConformanceSummary(provider.id),
    getRecentIncidents(provider.id),
  ]);

  return {
    provider,
    products,
    facets,
    receivingEndpoints: receiving,
    requirements: reqs,
    fees,
    limits,
    changes,
    sources,
    health,
    observed,
    conformance,
    incidents,
  };
}

export interface ChangeFeedFilter {
  excludeDemo?: boolean;
  /** Leaves out detections nobody has reviewed yet, and rejected ones. */
  publishedOnly?: boolean;
  providerSlugs?: string[];
  countries?: string[];
  limit?: number;
  /** Only changes detected at or after this instant. */
  since?: Date;
}

/** "7d" / "24h" / "30m" → a cutoff Date. Falls back to parsing as an ISO date. */
export function parseSince(raw: string, now: Date = new Date()): Date | null {
  const relative = raw.trim().match(/^(\d+)\s*(m|h|d|w)$/i);
  if (relative) {
    const amount = Number(relative[1]);
    const unitMs = { m: 60_000, h: 3_600_000, d: 86_400_000, w: 604_800_000 }[
      relative[2]!.toLowerCase() as "m" | "h" | "d" | "w"
    ];
    return new Date(now.getTime() - amount * unitMs);
  }
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export async function loadChangeFeed(filter: ChangeFeedFilter = {}) {
  const db = await getDb();
  const rows = await db
    .select({
      change: changeEvents,
      providerName: providers.name,
      providerSlug: providers.slug,
    })
    .from(changeEvents)
    .innerJoin(providers, eq(changeEvents.providerId, providers.id))
    .where(and(
      filter.excludeDemo ? eq(providers.isDemo, false) : undefined,
      // An edited page is an observed fact. Any other pending event is a detector's guess about what changed.
      filter.publishedOnly ? or(
        inArray(changeEvents.reviewStatus, ["approved", "auto_published"]),
        and(eq(changeEvents.reviewStatus, "pending"), eq(changeEvents.kind, "documentation_changed"), eq(changeEvents.field, "content_hash")),
      ) : undefined,
      filter.providerSlugs?.length ? inArray(providers.slug, filter.providerSlugs) : undefined,
    ))
    .orderBy(desc(changeEvents.detectedAt))
    .limit(filter.limit ?? 25);

  const sinceFiltered = filter.since
    ? rows.filter((r) => r.change.detectedAt >= filter.since!)
    : rows;

  if (!filter.countries?.length) return sinceFiltered;
  const wanted = new Set(filter.countries);
  return sinceFiltered.filter((r) => {
    const affects = r.change.affects ?? {};
    const values = Object.values(affects);
    return values.length === 0 || values.some((v) => wanted.has(v));
  });
}

export function loadReferenceData() {
  return readThrough("reference-data", loadReferenceDataFresh);
}

async function loadReferenceDataFresh() {
  const db = await getDb();
  const { countries, currencies, assets, blockchains, namedRails: namedRailsTable } = await import("@railor/database");
  const [countryRows, currencyRows, assetRows, chainRows, railRows] = await Promise.all([
    db.select().from(countries).orderBy(desc(countries.popularity)),
    db.select().from(currencies).orderBy(desc(currencies.popularity)),
    db.select().from(assets).orderBy(desc(assets.popularity)),
    db.select().from(blockchains).orderBy(desc(blockchains.popularity)),
    db.select().from(namedRailsTable).orderBy(namedRailsTable.countryCode, namedRailsTable.name),
  ]);
  return {
    countries: countryRows,
    currencies: currencyRows,
    assets: assetRows,
    chains: chainRows,
    namedRails: railRows,
  };
}

export function loadPlatformCounts() {
  return readThrough("platform-counts", loadPlatformCountsFresh);
}

async function loadPlatformCountsFresh() {
  const db = await getDb();
  const [[p], [c], [s], [ch]] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int` }).from(providers),
    db.select({ n: sql<number>`count(*)::int` }).from(providerCapabilities),
    db.select({ n: sql<number>`count(*)::int` }).from(sourceDocuments),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(changeEvents)
      .where(sql`${changeEvents.detectedAt} > now() - interval '30 days'`),
  ]);
  const { countries } = await import("@railor/database");
  const [[countryCount]] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int` }).from(countries),
  ]);
  return {
    providers: p?.n ?? 0,
    capabilities: c?.n ?? 0,
    sources: s?.n ?? 0,
    changes30d: ch?.n ?? 0,
    countries: countryCount?.n ?? 0,
  };
}

/* -------------------------------------------------------------------------- */
/* Country intelligence — DB-only reads. Never calls Tavily or Gemini.        */
/* -------------------------------------------------------------------------- */

/** Null when the country exists but hasn't been researched yet — never a fabricated all-null profile. */
export async function loadCountryProfile(iso2: string) {
  const db = await getDb();
  const [profile] = await db
    .select()
    .from(countryProfiles)
    .where(eq(countryProfiles.iso2, iso2))
    .limit(1);
  return profile ?? null;
}

export async function loadCountrySources(iso2: string) {
  const db = await getDb();
  return db
    .select()
    .from(countrySources)
    .where(and(eq(countrySources.countryIso2, iso2), eq(countrySources.isActive, true)))
    .orderBy(desc(countrySources.authorityLevel));
}

/** Which source(s) back each researched fact for a country — the field-level provenance view. */
export async function loadCountryFactSources(iso2: string) {
  const db = await getDb();
  return db
    .select({
      factKey: countryFactSources.factKey,
      confidence: countryFactSources.confidence,
      excerpt: countryFactSources.excerpt,
      sourceId: countrySources.id,
      sourceUrl: countrySources.url,
      sourceTitle: countrySources.title,
      authorityLevel: countrySources.authorityLevel,
    })
    .from(countryFactSources)
    .innerJoin(countrySources, eq(countryFactSources.sourceId, countrySources.id))
    .where(eq(countryFactSources.countryIso2, iso2));
}

/** Which providers can actually receive money in this country, and how — the country↔provider↔rail view. */
export async function loadReceivingEndpointsForCountry(iso2: string) {
  const db = await getDb();
  return db
    .select({
      endpoint: receivingEndpoints,
      providerSlug: providers.slug,
      providerName: providers.name,
      providerCategory: providers.category,
      namedRailName: namedRails.name,
      evidence: evidenceTable,
    })
    .from(receivingEndpoints)
    .innerJoin(providers, eq(receivingEndpoints.providerId, providers.id))
    .leftJoin(namedRails, eq(receivingEndpoints.namedRail, namedRails.code))
    .leftJoin(evidenceTable, eq(receivingEndpoints.evidenceId, evidenceTable.id))
    .where(eq(receivingEndpoints.countryCode, iso2));
}

export async function loadCountryResearchRuns(iso2: string, limit = 10) {
  const db = await getDb();
  return db
    .select()
    .from(countryResearchRuns)
    .where(eq(countryResearchRuns.countryIso2, iso2))
    .orderBy(desc(countryResearchRuns.startedAt))
    .limit(limit);
}

/** Latest run per researched country — the admin panel's list view. */
export async function loadLatestCountryResearchRuns(iso2List: string[]) {
  if (iso2List.length === 0) return new Map<string, typeof countryResearchRuns.$inferSelect>();
  const db = await getDb();
  const rows = await db
    .select()
    .from(countryResearchRuns)
    .where(inArray(countryResearchRuns.countryIso2, iso2List))
    .orderBy(desc(countryResearchRuns.startedAt));
  const latestByCountry = new Map<string, (typeof rows)[number]>();
  for (const row of rows) if (!latestByCountry.has(row.countryIso2)) latestByCountry.set(row.countryIso2, row);
  return latestByCountry;
}

export { and, eq };

export interface CapabilityFilter {
  provider?: string;
  product?: string;
  entityCountry?: string;
  destinationCountry?: string;
  destinationCurrency?: string;
  sourceAsset?: string;
  sourceNetwork?: string;
  availability?: string;
  limit?: number;
  /** Keyset cursor: the id of the last row on the previous page. */
  startingAfter?: string;
  /** Demonstration providers are excluded unless asked for, matching corridor search. */
  includeDemo?: boolean;
}

/**
 * Raw capability rows with their evidence, cursor-paginated by id. Demo rows
 * are excluded by default — this is the machine-readable ground truth, so it
 * returns fictional demonstration rows only when explicitly requested.
 */
export async function listCapabilities(filter: CapabilityFilter = {}) {
  const db = await getDb();
  const limit = Math.min(Math.max(filter.limit ?? 50, 1), 200);
  const conditions = filter.includeDemo ? [sql`true`] : [eq(providers.isDemo, false)];
  if (filter.provider) conditions.push(eq(providers.slug, filter.provider));
  if (filter.product) conditions.push(sql`${providerCapabilities.product} = ${filter.product}`);
  if (filter.entityCountry) conditions.push(eq(providerCapabilities.entityCountry, filter.entityCountry));
  if (filter.destinationCountry) conditions.push(eq(providerCapabilities.destinationCountry, filter.destinationCountry));
  if (filter.destinationCurrency) conditions.push(eq(providerCapabilities.destinationCurrency, filter.destinationCurrency));
  if (filter.sourceAsset) conditions.push(eq(providerCapabilities.sourceAsset, filter.sourceAsset));
  if (filter.sourceNetwork) conditions.push(eq(providerCapabilities.sourceNetwork, filter.sourceNetwork));
  if (filter.availability) conditions.push(sql`${providerCapabilities.availability} = ${filter.availability}`);
  if (filter.startingAfter) conditions.push(sql`${providerCapabilities.id} > ${filter.startingAfter}`);

  const rows = await db
    .select({
      capability: providerCapabilities,
      providerSlug: providers.slug,
      providerName: providers.name,
      providerIsDemo: providers.isDemo,
      evidence: evidenceTable,
    })
    .from(providerCapabilities)
    .innerJoin(providers, eq(providerCapabilities.providerId, providers.id))
    .leftJoin(evidenceTable, eq(providerCapabilities.evidenceId, evidenceTable.id))
    .where(and(...conditions))
    .orderBy(providerCapabilities.id)
    .limit(limit + 1);

  return { rows: rows.slice(0, limit), hasMore: rows.length > limit };
}
