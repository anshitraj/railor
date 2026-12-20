/**
 * Railor relational schema.
 *
 * Design rules:
 *  - Domain facts live in columns with constraints. JSONB is for raw payloads only.
 *  - Every published claim points at an evidence row. Evidence is append-only.
 *  - Capability rows are dimensioned; NULL on a dimension means "any value".
 *  - Organization owns all customer data. Nothing hangs off a bare user id.
 */
import { relations, sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const now = () => timestamp("created_at", { withTimezone: true }).defaultNow().notNull();
const updated = () =>
  timestamp("updated_at", { withTimezone: true }).defaultNow().notNull();

/* -------------------------------------------------------------------------- */
/* Enums                                                                       */
/* -------------------------------------------------------------------------- */

export const availabilityEnum = pgEnum("availability", [
  "supported",
  "partial",
  "unsupported",
  "unknown",
]);

export const customerTypeEnum = pgEnum("customer_type", ["business", "individual"]);

export const productTypeEnum = pgEnum("product_type", [
  "on_ramp",
  "off_ramp",
  "payout",
  "collection",
  "virtual_account",
  "card_issuing",
  "card_funding",
  "wallet",
  "treasury",
  "kyc_kyb",
]);

export const paymentMethodEnum = pgEnum("payment_method", [
  "bank_transfer_local",
  "bank_transfer_swift",
  "sepa",
  "faster_payments",
  "ach",
  "wire",
  "card",
  "wallet_transfer",
  "cash_pickup",
]);

/**
 * How a receiving endpoint relates to stablecoins — the question "Skydo vs
 * Xflow" actually turns on. Both are real Indian receivers; only one ever
 * touches a stablecoin. Collapsing that into a single "supported" boolean
 * is exactly the shallowness this enum exists to fix.
 */
export const stablecoinModeEnum = pgEnum("stablecoin_mode", [
  "direct_stablecoin",
  "stablecoin_funded_fiat",
  "fiat_only",
  "stablecoin_only",
  "hybrid",
  "unknown",
]);

/** What a recipient actually ends up holding at the end of a flow. */
export const receivingEndpointTypeEnum = pgEnum("receiving_endpoint_type", [
  "bank_account",
  "mobile_money",
  "card",
  "stablecoin_wallet",
  "virtual_account",
  "merchant_checkout",
  "payment_link",
  "local_instant_rail",
  "cash_pickup",
]);

/** Whether Railor could plug this provider into the unified API — separate from whether it's a good receiver. */
export const apiAccessEnum = pgEnum("api_access", ["public", "private", "partner", "none", "unknown"]);

export const sourceTypeEnum = pgEnum("source_type", [
  "official_docs",
  "api",
  "pricing",
  "help_center",
  "terms",
  "status_page",
  "github",
  "official_announcement",
  "manual_verified",
  "third_party",
]);

export const derivationEnum = pgEnum("derivation", ["source", "manual", "model"]);

/**
 * What Railor knows about the origin of an evidence-backed fact.  This is
 * intentionally independent from `source_type`: an official API can report
 * a capability, while a Railor conformance run can observe behaviour.  The
 * two must never be collapsed in a routing response.
 */
export const verificationTypeEnum = pgEnum("verification_type", [
  "provider_reported",
  "railor_observed",
  "provider_verified",
]);

export const changeKindEnum = pgEnum("change_kind", [
  "coverage_changed",
  "requirement_changed",
  "pricing_changed",
  "limit_changed",
  "api_changed",
  "documentation_changed",
  "service_degraded",
  "product_launched",
  "product_removed",
]);

export const reviewStatusEnum = pgEnum("review_status", [
  "pending",
  "approved",
  "rejected",
  "auto_published",
]);

export const orgRoleEnum = pgEnum("org_role", ["owner", "admin", "member", "viewer"]);

export const watchTargetEnum = pgEnum("watch_target", [
  "provider",
  "corridor",
  "country",
  "asset",
  "product",
]);

export const coverageGapStatusEnum = pgEnum("coverage_gap_status", ["open", "resolved"]);

export const kybItemStatusEnum = pgEnum("kyb_item_status", [
  "have",
  "missing",
  "unsure",
]);

export const requirementKindEnum = pgEnum("requirement_kind", ["kyc", "kyb", "technical"]);

export const apiKeyModeEnum = pgEnum("api_key_mode", ["test", "live"]);

export const entitlementPlanEnum = pgEnum("entitlement_plan", ["free", "founding", "plus", "freelancer", "pro", "business", "scale"]);
export const entitlementStatusEnum = pgEnum("entitlement_status", ["active", "expired", "revoked"]);
export const providerResearchStatusEnum = pgEnum("provider_research_status", [
  "pending",
  "discovering",
  "fetching",
  "extracting",
  "review",
  "completed",
  "partial",
  "failed",
  "budget_blocked",
]);

/* -------------------------------------------------------------------------- */
/* Control plane: Policy -> Decision                                          */
/* -------------------------------------------------------------------------- */

export const policyStatusEnum = pgEnum("policy_status", ["draft", "active", "superseded", "disabled"]);

/** Mirrors @railor/types' EligibilityVerdict exactly - kept as its own DB enum, not reused, since Postgres enums can't be shared across logical domains without coupling this table's migrations to eligibility's. */
export const decisionEligibilityStatusEnum = pgEnum("decision_eligibility_status", [
  "supported",
  "additional_requirements",
  "unavailable",
  "unknown",
]);

/** Mirrors @railor/types' RouteConfirmation exactly. */
export const routeConfirmationEnum = pgEnum("route_confirmation", [
  "confirmed",
  "partially_confirmed",
  "unconfirmed",
  "unsupported",
  "unknown",
]);

export const policyEvalResultEnum = pgEnum("policy_eval_result", ["pass", "fail", "unknown", "not_applicable"]);

export const decisionStatusEnum = pgEnum("decision_status", [
  "allow",
  "deny",
  "no_verified_route",
  "insufficient_data",
  "approval_required",
]);

export const quoteStateEnum = pgEnum("quote_state", ["live", "indicative", "historical", "none"]);
export const connectionStateEnum = pgEnum("connection_state", ["connected", "not_connected", "mixed", "unknown"]);
export const costCompletenessEnum = pgEnum("cost_completeness", ["complete", "partial", "unknown"]);

export const decisionEventKindEnum = pgEnum("decision_event_kind", [
  "created",
  "revalidation_requested",
  "quote_expired",
  "evidence_changed",
  "policy_changed",
  "provider_incident",
  "route_changed",
  "connection_state_changed",
  "revalidated",
  "recommendation_changed",
  "approval_required",
]);

export const conformanceTestKindEnum = pgEnum("conformance_test_kind", [
  "authentication",
  "sandbox_reachable",
  "quote_api",
  "quote_schema",
  "idempotency",
  "beneficiary_validation",
  "webhook_signature",
  "webhook_delivery",
  "webhook_retry",
  "status_endpoint",
  "asset_network_availability",
  "response_schema",
  "docs_parity",
]);

export const conformanceStatusEnum = pgEnum("conformance_status", [
  "pass",
  "fail",
  "warning",
  "not_tested",
  "access_required",
]);

export const incidentSeverityEnum = pgEnum("incident_severity", ["minor", "major", "critical"]);

export const incidentStatusEnum = pgEnum("incident_status", [
  "investigating",
  "identified",
  "monitoring",
  "resolved",
]);

/**
 * Country intelligence — the research topic a source addresses, not what kind
 * of document it is (that's countrySourceTypeEnum) or how much to trust it
 * (that's countrySourceAuthorityEnum). Three separate axes on purpose.
 */
export const countrySourceCategoryEnum = pgEnum("country_source_category", [
  "central_bank",
  "banking",
  "payment_rails",
  "cross_border",
  "stablecoin",
  "crypto",
  "aml",
  "kyc",
  "kyb",
  "payout",
  "government",
  "provider",
  "other",
]);

export const countrySourceTypeEnum = pgEnum("country_source_type", [
  "regulation",
  "official_guidance",
  "news_press",
  "help_faq",
  "report",
  "wiki_reference",
  "other",
]);

/** Trust ranking used to resolve conflicts: regulator > government > network > provider > secondary. */
export const countrySourceAuthorityEnum = pgEnum("country_source_authority", [
  "official_regulator",
  "government",
  "official_network",
  "official_provider",
  "international_organization",
  "reputable_secondary",
  "unknown",
]);

export const countryResearchStatusEnum = pgEnum("country_research_status", [
  "pending",
  "searching",
  "extracting",
  "validating",
  "completed",
  "failed",
  "partial",
]);

/** "scheduled" is unused today — reserved so a future scheduler needs no migration. */
export const countryResearchTriggerEnum = pgEnum("country_research_trigger", [
  "cli",
  "admin_refresh",
  "scheduled",
]);

/* -------------------------------------------------------------------------- */
/* Reference data                                                              */
/* -------------------------------------------------------------------------- */

export const countries = pgTable("countries", {
  code: text("code").primaryKey(), // ISO 3166-1 alpha-2
  name: text("name").notNull(),
  region: text("region").notNull(),
  flag: text("flag").notNull(),
  /** Rough usage weight, used to order pickers by likelihood. */
  popularity: integer("popularity").default(0).notNull(),
});

export const currencies = pgTable("currencies", {
  code: text("code").primaryKey(), // ISO 4217
  name: text("name").notNull(),
  symbol: text("symbol"),
  countryCode: text("country_code").references(() => countries.code),
  popularity: integer("popularity").default(0).notNull(),
});

export const blockchains = pgTable("blockchains", {
  slug: text("slug").primaryKey(),
  name: text("name").notNull(),
  chainId: text("chain_id"),
  finalitySeconds: integer("finality_seconds"),
  popularity: integer("popularity").default(0).notNull(),
});

export const assets = pgTable("assets", {
  symbol: text("symbol").primaryKey(),
  name: text("name").notNull(),
  kind: text("kind").notNull(), // stablecoin | crypto | fiat
  issuer: text("issuer"),
  peggedTo: text("pegged_to").references(() => currencies.code),
  popularity: integer("popularity").default(0).notNull(),
});

export const assetNetworks = pgTable(
  "asset_networks",
  {
    assetSymbol: text("asset_symbol")
      .notNull()
      .references(() => assets.symbol, { onDelete: "cascade" }),
    blockchainSlug: text("blockchain_slug")
      .notNull()
      .references(() => blockchains.slug, { onDelete: "cascade" }),
  },
  (t) => ({ pk: primaryKey({ columns: [t.assetSymbol, t.blockchainSlug] }) }),
);

/* -------------------------------------------------------------------------- */
/* Global reference catalog                                                    */
/* -------------------------------------------------------------------------- */

/**
 * A source registry for standards bodies, regulators and token issuers. These
 * are deliberately separate from `source_documents`: a World Bank or ISO
 * dataset is not a payment-provider document and must never enter the
 * provider-crawler/change-event path by accident.
 */
export const referenceSources = pgTable(
  "reference_sources",
  {
    id: text("id").primaryKey(),
    category: text("category").notNull(),
    authority: text("authority").notNull(),
    entity: text("entity"),
    sourceUrl: text("source_url").notNull(),
    sourceType: sourceTypeEnum("source_type").notNull(),
    verificationType: verificationTypeEnum("verification_type").notNull(),
    retrievedAt: timestamp("retrieved_at", { withTimezone: true }).notNull(),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }).notNull(),
    evidenceExcerpt: text("evidence_excerpt").notNull(),
    confidence: numeric("confidence", { precision: 3, scale: 2 }).notNull(),
    recommendedRefreshHours: integer("recommended_refresh_hours").notNull(),
    inputHash: text("input_hash").notNull(),
    active: boolean("active").default(true).notNull(),
    createdAt: now(),
    updatedAt: updated(),
  },
  (t) => ({ urlIdx: index("reference_sources_url_idx").on(t.sourceUrl) }),
);

/**
 * Source-backed token metadata. A row is a reference assertion about an asset
 * (not a provider capability and not evidence that it can be paid out in any
 * country). `status` exposes supplied conflicts/research requirements instead
 * of silently treating an incomplete source as an active chain deployment.
 */
export const assetReferences = pgTable(
  "asset_references",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    assetSymbol: text("asset_symbol")
      .notNull()
      .references(() => assets.symbol, { onDelete: "cascade" }),
    referenceSourceId: text("reference_source_id")
      .notNull()
      .references(() => referenceSources.id, { onDelete: "cascade" }),
    issuer: text("issuer").notNull(),
    referenceCurrency: text("reference_currency").references(() => currencies.code),
    sourceUrl: text("source_url").notNull(),
    sourceType: sourceTypeEnum("source_type").notNull(),
    verificationType: verificationTypeEnum("verification_type").notNull(),
    sourceAsOf: timestamp("source_as_of", { withTimezone: true }),
    retrievedAt: timestamp("retrieved_at", { withTimezone: true }).notNull(),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }).notNull(),
    evidenceExcerpt: text("evidence_excerpt").notNull(),
    confidence: numeric("confidence", { precision: 3, scale: 2 }).notNull(),
    status: text("status").default("accepted").notNull(),
    note: text("note"),
    inputHash: text("input_hash").notNull(),
    createdAt: now(),
    updatedAt: updated(),
  },
  (t) => ({
    assetSourceIdx: uniqueIndex("asset_references_asset_source_idx").on(t.assetSymbol, t.referenceSourceId),
  }),
);

/** One issuer/protocol-reported asset-to-network reference per source label. */
export const assetNetworkReferences = pgTable(
  "asset_network_references",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    assetReferenceId: uuid("asset_reference_id")
      .notNull()
      .references(() => assetReferences.id, { onDelete: "cascade" }),
    networkName: text("network_name").notNull(),
    blockchainSlug: text("blockchain_slug").references(() => blockchains.slug),
    sourceUrl: text("source_url").notNull(),
    sourceType: sourceTypeEnum("source_type").notNull(),
    verificationType: verificationTypeEnum("verification_type").notNull(),
    retrievedAt: timestamp("retrieved_at", { withTimezone: true }).notNull(),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }).notNull(),
    evidenceExcerpt: text("evidence_excerpt").notNull(),
    confidence: numeric("confidence", { precision: 3, scale: 2 }).notNull(),
    status: text("status").default("accepted").notNull(),
    note: text("note"),
    inputHash: text("input_hash").notNull(),
    createdAt: now(),
    updatedAt: updated(),
  },
  (t) => ({
    assetNetworkSourceIdx: uniqueIndex("asset_network_references_source_name_idx").on(
      t.assetReferenceId,
      t.networkName,
    ),
  }),
);

/**
 * Real, named local payment rails — UPI, PIX, SPEI, M-PESA — as opposed to
 * paymentMethodEnum's generic buckets (bank_transfer_local, wallet_transfer)
 * that every one of these otherwise collapses into. `category` keeps the
 * generic bucket too, so existing capability filtering by paymentMethodEnum
 * keeps working unchanged; this table adds the specific name on top of it.
 */
export const namedRails = pgTable("named_rails", {
  code: text("code").primaryKey(), // e.g. "UPI", "PIX", "MPESA"
  name: text("name").notNull(),
  countryCode: text("country_code")
    .notNull()
    .references(() => countries.code),
  category: paymentMethodEnum("category").notNull(),
  description: text("description"),
  /** Where the rail was verified (operator/central-bank page) and the sentence that names it — set by web discovery. */
  sourceUrl: text("source_url"),
  sourceQuote: text("source_quote"),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
});

/* -------------------------------------------------------------------------- */
/* Providers                                                                   */
/* -------------------------------------------------------------------------- */

export const providers = pgTable(
  "providers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    /** Demo data is labelled so it can never be mistaken for a real company. */
    isDemo: boolean("is_demo").default(true).notNull(),
    category: text("category").notNull(),
    description: text("description").notNull(),
    websiteUrl: text("website_url"),
    docsUrl: text("docs_url"),
    statusPageUrl: text("status_page_url"),
    headquartersCountry: text("headquarters_country").references(() => countries.code),
    licensingSummary: text("licensing_summary"),
    hasApi: boolean("has_api").default(false).notNull(),
    /** public = anyone can self-serve a key; partner = business relationship required; private = internal only. */
    apiAccess: apiAccessEnum("api_access").default("unknown").notNull(),
    hasSandbox: boolean("has_sandbox").default(false).notNull(),
    hasWebhooks: boolean("has_webhooks").default(false).notNull(),
    sdkLanguages: jsonb("sdk_languages").$type<string[]>().default([]).notNull(),
    /** Advertised settlement copy — always shown next to observed data. */
    advertisedSettlement: text("advertised_settlement"),
    onboardingDays: integer("onboarding_days"),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
    createdAt: now(),
    updatedAt: updated(),
  },
  (t) => ({ slugIdx: uniqueIndex("providers_slug_idx").on(t.slug) }),
);

export const providerProducts = pgTable(
  "provider_products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    providerId: uuid("provider_id")
      .notNull()
      .references(() => providers.id, { onDelete: "cascade" }),
    product: productTypeEnum("product").notNull(),
    name: text("name").notNull(),
    description: text("description"),
    availability: availabilityEnum("availability").default("supported").notNull(),
    launchedAt: timestamp("launched_at", { withTimezone: true }),
    retiredAt: timestamp("retired_at", { withTimezone: true }),
  },
  (t) => ({
    providerProductIdx: uniqueIndex("provider_products_unique").on(t.providerId, t.product),
  }),
);

/* -------------------------------------------------------------------------- */
/* Evidence & sources                                                          */
/* -------------------------------------------------------------------------- */

export const sourceDocuments = pgTable(
  "source_documents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    providerId: uuid("provider_id").references(() => providers.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    title: text("title").notNull(),
    sourceType: sourceTypeEnum("source_type").notNull(),
    crawlFrequencyHours: integer("crawl_frequency_hours").default(24).notNull(),
    parser: text("parser").default("generic_html").notNull(),
    requiresJs: boolean("requires_js").default(false).notNull(),
    enabled: boolean("enabled").default(true).notNull(),
    lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
    nextCheckAt: timestamp("next_check_at", { withTimezone: true }),
    etag: text("etag"),
    lastModified: text("last_modified"),
    contentHash: text("content_hash"),
    failureCount: integer("failure_count").default(0).notNull(),
    lastError: text("last_error"),
    createdAt: now(),
  },
  // A URL can legitimately document multiple providers (for example a
  // marketplace or regulator page). Scope identity to the provider so one
  // provider can never inherit another provider's source document.
  (t) => ({ providerUrlIdx: uniqueIndex("source_documents_provider_url_idx").on(t.providerId, t.url) }),
);

export const sourceSnapshots = pgTable(
  "source_snapshots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sourceDocumentId: uuid("source_document_id")
      .notNull()
      .references(() => sourceDocuments.id, { onDelete: "cascade" }),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).defaultNow().notNull(),
    httpStatus: integer("http_status"),
    contentHash: text("content_hash").notNull(),
    /** Path in object storage; the body itself never lives in Postgres. */
    storagePath: text("storage_path"),
    extractedText: text("extracted_text"),
    rawPayload: jsonb("raw_payload"),
  },
  (t) => ({ docIdx: index("source_snapshots_doc_idx").on(t.sourceDocumentId, t.fetchedAt) }),
);

/**
 * Exact corridor questions collected for source research.  These are not
 * provider capabilities: they deliberately stay out of the routing graph
 * until a provider API, documentation page, or observed run proves the
 * complete tuple.
 */
export const routeResearchQueue = pgTable(
  "route_research_queue",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    inputHash: text("input_hash").notNull(),
    sourceName: text("source_name").notNull(),
    generatedAt: timestamp("generated_at", { withTimezone: true }).notNull(),
    status: text("status").default("RESEARCH_REQUIRED").notNull(),
    // Research targets may mention a valid ISO/code not yet in Railor's
    // reference catalog. Keep them verbatim so a catalog gap cannot erase
    // the target before a researcher has reviewed it.
    entityCountry: text("entity_country"),
    customerType: customerTypeEnum("customer_type"),
    sourceAsset: text("source_asset"),
    sourceNetwork: text("source_network"),
    sourceCurrency: text("source_currency"),
    destinationCountry: text("destination_country"),
    destinationCurrency: text("destination_currency"),
    endpointType: receivingEndpointTypeEnum("endpoint_type"),
    namedRail: text("named_rail"),
    query: jsonb("query").$type<Record<string, string>>().notNull(),
    createdAt: now(),
    updatedAt: updated(),
  },
  (t) => ({
    inputHashIdx: uniqueIndex("route_research_queue_input_hash_idx").on(t.inputHash),
    statusIdx: index("route_research_queue_status_idx").on(t.status, t.generatedAt),
  }),
);

export const evidence = pgTable(
  "evidence",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    providerId: uuid("provider_id").references(() => providers.id, { onDelete: "cascade" }),
    sourceDocumentId: uuid("source_document_id").references(() => sourceDocuments.id),
    snapshotId: uuid("snapshot_id").references(() => sourceSnapshots.id),
    sourceUrl: text("source_url").notNull(),
    sourceTitle: text("source_title").notNull(),
    sourceType: sourceTypeEnum("source_type").notNull(),
    /**
     * `provider_reported` is a statement in the provider's own material;
     * `railor_observed` is measured by a real Railor run; and
     * `provider_verified` is manually corroborated against an authoritative
     * primary source such as a regulator or payment-network registry.
     */
    verificationType: verificationTypeEnum("verification_type")
      .default("provider_reported")
      .notNull(),
    retrievedAt: timestamp("retrieved_at", { withTimezone: true }).notNull(),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }).notNull(),
    confidence: numeric("confidence", { precision: 3, scale: 2 }).notNull(),
    rawExcerpt: text("raw_excerpt"),
    rawHash: text("raw_hash").notNull(),
    supersededBy: uuid("superseded_by"),
    createdAt: now(),
  },
  (t) => ({ providerIdx: index("evidence_provider_idx").on(t.providerId) }),
);

/* -------------------------------------------------------------------------- */
/* Capabilities — the heart of the graph                                       */
/* -------------------------------------------------------------------------- */

/**
 * A dimensioned claim about what a provider can do.
 * NULL on any dimension means "applies to any value of that dimension".
 */
export const providerCapabilities = pgTable(
  "provider_capabilities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    providerId: uuid("provider_id")
      .notNull()
      .references(() => providers.id, { onDelete: "cascade" }),
    product: productTypeEnum("product").notNull(),

    entityCountry: text("entity_country").references(() => countries.code),
    customerCountry: text("customer_country").references(() => countries.code),
    customerType: customerTypeEnum("customer_type"),
    /** Explicit payer jurisdiction/funding details. These are never inferred from destination facts. */
    sourceCountry: text("source_country").references(() => countries.code),
    sourceEndpointType: receivingEndpointTypeEnum("source_endpoint_type"),
    sourceNamedRail: text("source_named_rail").references(() => namedRails.code),
    sourceAsset: text("source_asset").references(() => assets.symbol),
    sourceNetwork: text("source_network").references(() => blockchains.slug),
    sourceCurrency: text("source_currency").references(() => currencies.code),
    destinationCountry: text("destination_country").references(() => countries.code),
    destinationCurrency: text("destination_currency").references(() => currencies.code),
    paymentMethod: paymentMethodEnum("payment_method"),

    availability: availabilityEnum("availability").notNull(),
    /** Shown verbatim when a capability is partial or unsupported. */
    note: text("note"),
    effectiveFrom: timestamp("effective_from", { withTimezone: true }),
    effectiveTo: timestamp("effective_to", { withTimezone: true }),
    derivation: derivationEnum("derivation").default("source").notNull(),
    evidenceId: uuid("evidence_id").references(() => evidence.id),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
    createdAt: now(),
    updatedAt: updated(),
  },
  (t) => ({
    lookupIdx: index("capabilities_lookup_idx").on(
      t.providerId,
      t.product,
      t.entityCountry,
      t.destinationCountry,
    ),
    corridorIdx: index("capabilities_corridor_idx").on(
      t.sourceAsset,
      t.destinationCurrency,
      t.destinationCountry,
    ),
  }),
);

/**
 * An atomic, evidence-backed route assertion. Unlike providerCapabilities and
 * receivingEndpoints, this is the only graph fact that can prove a complete
 * source-to-destination route. Null does not authorize a join to another row.
 */
export const providerRoutes = pgTable(
  "provider_routes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    providerId: uuid("provider_id").notNull().references(() => providers.id, { onDelete: "cascade" }),
    product: productTypeEnum("product").notNull(),
    entityCountry: text("entity_country").references(() => countries.code),
    customerType: customerTypeEnum("customer_type"),
    sourceCountry: text("source_country").references(() => countries.code),
    sourceEndpointType: receivingEndpointTypeEnum("source_endpoint_type"),
    sourceNamedRail: text("source_named_rail").references(() => namedRails.code),
    sourceAsset: text("source_asset").references(() => assets.symbol),
    sourceNetwork: text("source_network").references(() => blockchains.slug),
    sourceCurrency: text("source_currency").references(() => currencies.code),
    destinationCountry: text("destination_country").notNull().references(() => countries.code),
    destinationCurrency: text("destination_currency").references(() => currencies.code),
    destinationEndpointType: receivingEndpointTypeEnum("destination_endpoint_type"),
    destinationNamedRail: text("destination_named_rail").references(() => namedRails.code),
    paymentMethod: paymentMethodEnum("payment_method"),
    minAmount: numeric("min_amount", { precision: 20, scale: 8 }),
    maxAmount: numeric("max_amount", { precision: 20, scale: 8 }),
    amountCurrency: text("amount_currency").references(() => currencies.code),
    availability: availabilityEnum("availability").notNull(),
    note: text("note"),
    evidenceId: uuid("evidence_id").references(() => evidence.id),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
    createdAt: now(),
    updatedAt: updated(),
  },
  (t) => ({
    exactLookupIdx: index("provider_routes_exact_lookup_idx").on(t.providerId, t.product, t.entityCountry, t.sourceAsset, t.sourceCurrency, t.destinationCountry),
    destinationIdx: index("provider_routes_destination_idx").on(t.destinationCountry, t.destinationCurrency),
  }),
);

/**
 * The other half of a corridor: not "which provider works" but "how does
 * money actually reach someone in this country through it" — Skydo and
 * Xflow are both real Indian receivers, and `stablecoinMode` is the one
 * field that tells them apart (fiat_only vs stablecoin_funded_fiat). Shaped
 * like providerCapabilities on purpose: one row per asset/network/rail
 * combination a provider actually supports, not an array crammed into one
 * row — multiple rows, same dimensioned-claim pattern, same evidence gate.
 */
export const receivingEndpoints = pgTable(
  "receiving_endpoints",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    providerId: uuid("provider_id")
      .notNull()
      .references(() => providers.id, { onDelete: "cascade" }),
    countryCode: text("country_code")
      .notNull()
      .references(() => countries.code),
    endpointType: receivingEndpointTypeEnum("endpoint_type").notNull(),
    stablecoinMode: stablecoinModeEnum("stablecoin_mode").default("unknown").notNull(),
    customerType: customerTypeEnum("customer_type"),

    incomingAsset: text("incoming_asset").references(() => assets.symbol),
    incomingNetwork: text("incoming_network").references(() => blockchains.slug),
    destinationCurrency: text("destination_currency").references(() => currencies.code),
    namedRail: text("named_rail").references(() => namedRails.code),
    paymentMethod: paymentMethodEnum("payment_method"),

    /** Free text on purpose — "T+2", "instant", "1-3 business days" isn't worth a fake-precise enum. */
    settlementEstimate: text("settlement_estimate"),
    /** e.g. "e-FIRA" — compliance documentation the recipient gets, when a provider states one. */
    complianceDocs: text("compliance_docs"),

    availability: availabilityEnum("availability").default("unknown").notNull(),
    /** Shown verbatim for anything short of a clean "yes" — composite/unverified routes especially. */
    note: text("note"),
    derivation: derivationEnum("derivation").default("source").notNull(),
    evidenceId: uuid("evidence_id").references(() => evidence.id),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
    createdAt: now(),
    updatedAt: updated(),
  },
  (t) => ({
    lookupIdx: index("receiving_endpoints_lookup_idx").on(t.providerId, t.countryCode, t.endpointType),
    countryModeIdx: index("receiving_endpoints_country_mode_idx").on(t.countryCode, t.stablecoinMode),
  }),
);

export const requirements = pgTable(
  "requirements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Normalized key, e.g. `ubo_disclosure` — many provider phrasings map here. */
    key: text("key").notNull(),
    kind: requirementKindEnum("kind").notNull(),
    label: text("label").notNull(),
    description: text("description"),
    /** Alternate names seen in the wild, used by the normalizer. */
    aliases: jsonb("aliases").$type<string[]>().default([]).notNull(),
  },
  (t) => ({ keyIdx: uniqueIndex("requirements_key_idx").on(t.key) }),
);

export const providerRequirements = pgTable(
  "provider_requirements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    providerId: uuid("provider_id")
      .notNull()
      .references(() => providers.id, { onDelete: "cascade" }),
    requirementId: uuid("requirement_id")
      .notNull()
      .references(() => requirements.id, { onDelete: "cascade" }),
    customerType: customerTypeEnum("customer_type"),
    entityCountry: text("entity_country").references(() => countries.code),
    mandatory: boolean("mandatory").default(true).notNull(),
    note: text("note"),
    evidenceId: uuid("evidence_id").references(() => evidence.id),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
  },
  (t) => ({ providerIdx: index("provider_requirements_provider_idx").on(t.providerId) }),
);

export const fees = pgTable("fees", {
  id: uuid("id").primaryKey().defaultRandom(),
  providerId: uuid("provider_id")
    .notNull()
    .references(() => providers.id, { onDelete: "cascade" }),
  product: productTypeEnum("product").notNull(),
  destinationCurrency: text("destination_currency").references(() => currencies.code),
  percentBps: integer("percent_bps"),
  fixedAmount: numeric("fixed_amount", { precision: 12, scale: 2 }),
  fixedCurrency: text("fixed_currency").references(() => currencies.code),
  fxSpreadBps: integer("fx_spread_bps"),
  summary: text("summary").notNull(),
  evidenceId: uuid("evidence_id").references(() => evidence.id),
  lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
});

export const limits = pgTable("limits", {
  id: uuid("id").primaryKey().defaultRandom(),
  providerId: uuid("provider_id")
    .notNull()
    .references(() => providers.id, { onDelete: "cascade" }),
  product: productTypeEnum("product").notNull(),
  customerType: customerTypeEnum("customer_type"),
  currency: text("currency").references(() => currencies.code),
  minAmount: numeric("min_amount", { precision: 18, scale: 2 }),
  maxAmount: numeric("max_amount", { precision: 18, scale: 2 }),
  dailyMax: numeric("daily_max", { precision: 18, scale: 2 }),
  monthlyMax: numeric("monthly_max", { precision: 18, scale: 2 }),
  summary: text("summary").notNull(),
  evidenceId: uuid("evidence_id").references(() => evidence.id),
  lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
});

/* -------------------------------------------------------------------------- */
/* Change detection                                                            */
/* -------------------------------------------------------------------------- */

export const changeEvents = pgTable(
  "change_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    providerId: uuid("provider_id")
      .notNull()
      .references(() => providers.id, { onDelete: "cascade" }),
    kind: changeKindEnum("kind").notNull(),
    field: text("field").notNull(),
    previousValue: text("previous_value"),
    currentValue: text("current_value"),
    /** One-sentence plain-language summary of the diff. */
    summary: text("summary").notNull(),
    detectedAt: timestamp("detected_at", { withTimezone: true }).defaultNow().notNull(),
    sourceDocumentId: uuid("source_document_id").references(() => sourceDocuments.id),
    evidenceId: uuid("evidence_id").references(() => evidence.id),
    confidence: numeric("confidence", { precision: 3, scale: 2 }).notNull(),
    reviewStatus: reviewStatusEnum("review_status").default("pending").notNull(),
    reviewedBy: uuid("reviewed_by"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    /** Dimensions touched, so alerts can match a watched corridor precisely. */
    affects: jsonb("affects").$type<Record<string, string>>().default({}).notNull(),
  },
  (t) => ({
    detectedIdx: index("change_events_detected_idx").on(t.detectedAt),
    providerIdx: index("change_events_provider_idx").on(t.providerId),
  }),
);

/* Future benchmark surface — schema exists now, populated later. */
export const observations = pgTable("observations", {
  id: uuid("id").primaryKey().defaultRandom(),
  providerId: uuid("provider_id")
    .notNull()
    .references(() => providers.id, { onDelete: "cascade" }),
  corridorKey: text("corridor_key").notNull(),
  quoteMs: integer("quote_ms"),
  executionMs: integer("execution_ms"),
  settlementMs: integer("settlement_ms"),
  success: boolean("success"),
  failureReason: text("failure_reason"),
  spreadBps: integer("spread_bps"),
  feeAmount: numeric("fee_amount", { precision: 18, scale: 2 }),
  observedAt: timestamp("observed_at", { withTimezone: true }).defaultNow().notNull(),
});

export const healthChecks = pgTable("health_checks", {
  id: uuid("id").primaryKey().defaultRandom(),
  providerId: uuid("provider_id")
    .notNull()
    .references(() => providers.id, { onDelete: "cascade" }),
  checkedAt: timestamp("checked_at", { withTimezone: true }).defaultNow().notNull(),
  ok: boolean("ok").notNull(),
  latencyMs: integer("latency_ms"),
  statusText: text("status_text"),
});

/**
 * Catalog of what Railor checks for a provider (architecture, not a claim).
 * A row existing here says nothing about the world; only `conformance_runs`
 * does, and only once something has actually run the check.
 */
export const conformanceTests = pgTable(
  "conformance_tests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    providerId: uuid("provider_id")
      .notNull()
      .references(() => providers.id, { onDelete: "cascade" }),
    kind: conformanceTestKindEnum("kind").notNull(),
    label: text("label").notNull(),
    enabled: boolean("enabled").default(true).notNull(),
    createdAt: now(),
  },
  (t) => ({
    providerKindIdx: uniqueIndex("conformance_tests_provider_kind_idx").on(t.providerId, t.kind),
  }),
);

export const conformanceRuns = pgTable(
  "conformance_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    testId: uuid("test_id")
      .notNull()
      .references(() => conformanceTests.id, { onDelete: "cascade" }),
    status: conformanceStatusEnum("status").notNull(),
    detail: text("detail"),
    latencyMs: integer("latency_ms"),
    ranAt: timestamp("ran_at", { withTimezone: true }).defaultNow().notNull(),
    evidenceId: uuid("evidence_id").references(() => evidence.id),
  },
  (t) => ({
    testIdx: index("conformance_runs_test_idx").on(t.testId, t.ranAt),
  }),
);

export const incidents = pgTable(
  "incidents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    providerId: uuid("provider_id")
      .notNull()
      .references(() => providers.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    severity: incidentSeverityEnum("severity").notNull(),
    status: incidentStatusEnum("status").default("investigating").notNull(),
    sourceUrl: text("source_url"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: now(),
  },
  (t) => ({
    providerIdx: index("incidents_provider_idx").on(t.providerId, t.startedAt),
  }),
);

/* -------------------------------------------------------------------------- */
/* Identity & organizations                                                    */
/* -------------------------------------------------------------------------- */

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    name: text("name"),
    avatarUrl: text("avatar_url"),
    isAdmin: boolean("is_admin").default(false).notNull(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
    createdAt: now(),
  },
  (t) => ({ emailIdx: uniqueIndex("users_email_idx").on(t.email) }),
);

/** Transient proof of work email and DNS control. Deleted on successful setup. */
export const businessVerifications = pgTable("business_verifications", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  workEmail: text("work_email").notNull(),
  challenge: uuid("challenge").defaultRandom().notNull(),
  codeHash: text("code_hash"),
  attempts: integer("attempts").default(0).notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
  domainVerifiedAt: timestamp("domain_verified_at", { withTimezone: true }),
});

export const magicLinks = pgTable("magic_links", {
  token: text("token").primaryKey(),
  email: text("email").notNull(),
  /** The query the visitor typed before signing up — restored after auth. */
  returnTo: text("return_to"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  consumedAt: timestamp("consumed_at", { withTimezone: true }),
  createdAt: now(),
});

export const sessions = pgTable(
  "sessions",
  {
    token: text("token").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: now(),
  },
  (t) => ({ userIdx: index("sessions_user_idx").on(t.userId) }),
);

export const organizations = pgTable(
  "organizations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    emailDomain: text("email_domain"),
    companyDomain: text("company_domain"),
    teamSize: text("team_size"),
    /** Approval state for business accounts: null (legacy), "none", "pending", "approved", "rejected". */
    businessStatus: text("business_status"),
    businessApprovedAt: timestamp("business_approved_at", { withTimezone: true }),
    businessApprovedBy: uuid("business_approved_by").references(() => users.id),
    entityCountry: text("entity_country").references(() => countries.code),
    building: text("building"),
    targetCountries: jsonb("target_countries").$type<string[]>().default([]).notNull(),
    settlementCurrencies: jsonb("settlement_currencies").$type<string[]>().default([]).notNull(),
    interests: jsonb("interests").$type<string[]>().default([]).notNull(),
    /** Skipped onboarding steps recorded as explicit, visible assumptions. */
    assumptions: jsonb("assumptions").$type<string[]>().default([]).notNull(),
    referralSource: text("referral_source"),
    onboardingStep: integer("onboarding_step").default(0).notNull(),
    onboardingCompletedAt: timestamp("onboarding_completed_at", { withTimezone: true }),
    createdAt: now(),
    updatedAt: updated(),
  },
  (t) => ({ slugIdx: uniqueIndex("organizations_slug_idx").on(t.slug) }),
);

/** One current entitlement row per organization. Expired rows resolve to the free plan at read time. */
export const organizationEntitlements = pgTable(
  "organization_entitlements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    plan: entitlementPlanEnum("plan").default("free").notNull(),
    status: entitlementStatusEnum("status").default("active").notNull(),
    validFrom: timestamp("valid_from", { withTimezone: true }).defaultNow().notNull(),
    validUntil: timestamp("valid_until", { withTimezone: true }),
    activationReference: text("activation_reference"),
    limits: jsonb("limits").$type<Record<string, number | boolean>>().default({}).notNull(),
    activatedBy: uuid("activated_by").references(() => users.id),
    createdAt: now(),
    updatedAt: updated(),
  },
  (t) => ({ organizationIdx: uniqueIndex("organization_entitlements_org_idx").on(t.organizationId) }),
);

export const organizationMembers = pgTable(
  "organization_members",
  {
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: orgRoleEnum("role").default("member").notNull(),
    createdAt: now(),
  },
  (t) => ({ pk: primaryKey({ columns: [t.organizationId, t.userId] }) }),
);

export const invites = pgTable("invites", {
  token: text("token").primaryKey(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  email: text("email").notNull(),
  role: orgRoleEnum("role").default("member").notNull(),
  invitedBy: uuid("invited_by").references(() => users.id),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  createdAt: now(),
});

/** Business onboarding & Personal-to-Business upgrade applications reviewed by Railor admins. */
export const businessAccessRequests = pgTable(
  "business_access_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    workEmail: text("work_email").notNull(),
    companyName: text("company_name").notNull(),
    companyDomain: text("company_domain").notNull(),
    domainVerified: boolean("domain_verified").default(false).notNull(),
    teamSize: text("team_size").notNull(),
    referralSource: text("referral_source"),
    selectedPlan: text("selected_plan").default("free").notNull(),
    note: text("note"),
    status: text("status").default("pending").notNull(),
    reviewedBy: uuid("reviewed_by").references(() => users.id),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewNote: text("review_note"),
    createdAt: now(),
    updatedAt: updated(),
  },
  (t) => ({
    orgIdx: index("business_access_requests_org_idx").on(t.organizationId, t.createdAt),
    statusIdx: index("business_access_requests_status_idx").on(t.status, t.createdAt),
  }),
);

/* -------------------------------------------------------------------------- */
/* Organization workspace data                                                 */
/* -------------------------------------------------------------------------- */

export const savedSearches = pgTable("saved_searches", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  createdBy: uuid("created_by").references(() => users.id),
  input: text("input").notNull(),
  query: jsonb("query").$type<Record<string, unknown>>().notNull(),
  createdAt: now(),
});

/** Email when a saved pair's best complete price reaches the person's target. */
export const rateAlerts = pgTable(
  "rate_alerts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    savedSearchId: uuid("saved_search_id").notNull().references(() => savedSearches.id, { onDelete: "cascade" }),
    /** The price-check input the alert repeats, resolved when it was set. */
    input: jsonb("input").$type<Record<string, unknown>>().notNull(),
    /** Destination-currency amount that should arrive. */
    targetAmount: numeric("target_amount", { precision: 20, scale: 4, mode: "number" }).notNull(),
    /** Best complete price when the alert was set. */
    baselineAmount: numeric("baseline_amount", { precision: 20, scale: 4, mode: "number" }),
    active: boolean("active").default(true).notNull(),
    lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
    lastBestAmount: numeric("last_best_amount", { precision: 20, scale: 4, mode: "number" }),
    lastBestProvider: text("last_best_provider"),
    lastMet: boolean("last_met").default(false).notNull(),
    lastNotifiedAt: timestamp("last_notified_at", { withTimezone: true }),
    /** How often to email an update: daily, weekly, or smart (only when the best price moves). */
    frequency: text("frequency").default("weekly").notNull(),
    /** When the last scheduled or price-moved update went out, and the best price it showed. */
    lastDigestAt: timestamp("last_digest_at", { withTimezone: true }),
    lastDigestAmount: numeric("last_digest_amount", { precision: 20, scale: 4, mode: "number" }),
    unsubscribeToken: text("unsubscribe_token").notNull(),
    createdAt: now(),
    updatedAt: updated(),
  },
  (t) => ({
    pairUserIdx: uniqueIndex("rate_alerts_pair_user_idx").on(t.savedSearchId, t.userId),
    unsubscribeIdx: uniqueIndex("rate_alerts_unsubscribe_idx").on(t.unsubscribeToken),
    dueIdx: index("rate_alerts_due_idx").on(t.active, t.lastCheckedAt),
  }),
);

/** A Telegram chat or WhatsApp account a person connected to get rate-target alerts there. */
export const messageChannels = pgTable(
  "message_channels",
  {
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    channel: text("channel").$type<"telegram" | "whatsapp">().notNull(),
    /** Telegram chat id; for WhatsApp the phone number, or the business-scoped user id when WhatsApp hides the number. */
    address: text("address").notNull(),
    connectedAt: timestamp("connected_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    pk: primaryKey({ name: "message_channels_pk", columns: [t.userId, t.channel] }),
    addressIdx: uniqueIndex("message_channels_address_idx").on(t.channel, t.address),
    channelCheck: check("message_channels_channel_check", sql`${t.channel} in ('telegram','whatsapp')`),
  }),
);

/**
 * Rate updates for people who aren't signed in: an email address and a pair,
 * confirmed by a link in the address's own inbox before anything is sent.
 */
export const emailSubscriptions = pgTable(
  "email_subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    sourceCurrency: text("source_currency").notNull(),
    destinationCurrency: text("destination_currency").notNull(),
    amount: numeric("amount", { precision: 18, scale: 2, mode: "number" }).notNull(),
    frequency: text("frequency").default("weekly").notNull(),
    confirmToken: text("confirm_token").notNull(),
    unsubscribeToken: text("unsubscribe_token").notNull(),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    unsubscribedAt: timestamp("unsubscribed_at", { withTimezone: true }),
    lastConfirmSentAt: timestamp("last_confirm_sent_at", { withTimezone: true }),
    lastSentAt: timestamp("last_sent_at", { withTimezone: true }),
    lastAmount: numeric("last_amount", { precision: 20, scale: 4, mode: "number" }),
    createdAt: now(),
  },
  (t) => ({
    confirmIdx: uniqueIndex("email_subscriptions_confirm_idx").on(t.confirmToken),
    unsubscribeIdx: uniqueIndex("email_subscriptions_unsubscribe_idx").on(t.unsubscribeToken),
    pairIdx: index("email_subscriptions_pair_idx").on(t.email, t.sourceCurrency, t.destinationCurrency),
    dueIdx: index("email_subscriptions_due_idx").on(t.confirmedAt, t.unsubscribedAt, t.lastSentAt),
  }),
);

export const savedCorridors = pgTable(
  "saved_corridors",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    query: jsonb("query").$type<Record<string, unknown>>().notNull(),
    /** True when Railor created it from onboarding rather than the user. */
    suggested: boolean("suggested").default(false).notNull(),
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: now(),
    updatedAt: updated(),
  },
  (t) => ({ orgIdx: index("saved_corridors_org_idx").on(t.organizationId) }),
);

export const watchlists = pgTable(
  "watchlists",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    targetType: watchTargetEnum("target_type").notNull(),
    /** provider slug, country code, asset symbol, or saved_corridor id */
    targetId: text("target_id").notNull(),
    label: text("label").notNull(),
    kinds: jsonb("kinds").$type<string[]>().default([]).notNull(),
    channelEmail: boolean("channel_email").default(true).notNull(),
    digest: text("digest").default("instant").notNull(),
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: now(),
  },
  (t) => ({ orgIdx: index("watchlists_org_idx").on(t.organizationId) }),
);

export const alerts = pgTable(
  "alerts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    watchlistId: uuid("watchlist_id").references(() => watchlists.id, {
      onDelete: "cascade",
    }),
    changeEventId: uuid("change_event_id")
      .notNull()
      .references(() => changeEvents.id, { onDelete: "cascade" }),
    readAt: timestamp("read_at", { withTimezone: true }),
    emailedAt: timestamp("emailed_at", { withTimezone: true }),
    createdAt: now(),
  },
  (t) => ({ orgIdx: index("alerts_org_idx").on(t.organizationId, t.createdAt) }),
);

/* -------------------------------------------------------------------------- */
/* Coverage gaps & demand telemetry                                            */
/* -------------------------------------------------------------------------- */

/**
 * One row per (provider, corridor) that a real search evaluated to
 * `unknown` — the structured "missing edge" from evaluateProvider's own
 * reasons, not a reinterpretation. Self-accumulating (times_requested) on
 * every repeat search, and self-resolving: coverage-gaps.ts re-runs the same
 * evaluation later and flips this to resolved (linking the change_events row
 * that told existing watchers) the moment real data answers it — nobody has
 * to remember to close it out by hand.
 */
export const coverageGaps = pgTable(
  "coverage_gaps",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    providerId: uuid("provider_id")
      .notNull()
      .references(() => providers.id, { onDelete: "cascade" }),
    corridorKey: text("corridor_key").notNull(),
    /** The exact CorridorQuery that produced this gap — replayed verbatim on revalidation, never reconstructed from corridorKey. */
    query: jsonb("query").$type<Record<string, unknown>>().notNull(),
    /** evaluateProvider's own EligibilityReason[] at gap-creation time. */
    reasons: jsonb("reasons").$type<Array<Record<string, unknown>>>().notNull(),
    status: coverageGapStatusEnum("status").default("open").notNull(),
    timesRequested: integer("times_requested").default(1).notNull(),
    firstRequestedAt: timestamp("first_requested_at", { withTimezone: true }).defaultNow().notNull(),
    lastRequestedAt: timestamp("last_requested_at", { withTimezone: true }).defaultNow().notNull(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    resolvedChangeEventId: uuid("resolved_change_event_id").references(() => changeEvents.id),
  },
  (t) => ({
    providerCorridorIdx: uniqueIndex("coverage_gaps_provider_corridor_idx").on(t.providerId, t.corridorKey),
    statusIdx: index("coverage_gaps_status_idx").on(t.status),
  }),
);

/**
 * One row per distinct corridor shape, aggregated across every real search —
 * never per-user, never storing who searched. Purely a demand signal: which
 * corridors people actually ask about, and how often, to rank research and
 * provider-integration priority. `totalRequestedVolume` only sums searches
 * that specified a real amount — `volumeSearchCount` is the honest
 * denominator for an average, since most searches don't specify one and
 * treating those as zero would understate real demand.
 */
export const corridorDemand = pgTable(
  "corridor_demand",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    corridorKey: text("corridor_key").notNull(),
    query: jsonb("query").$type<Record<string, unknown>>().notNull(),
    searchCount: integer("search_count").default(1).notNull(),
    totalRequestedVolume: numeric("total_requested_volume", { precision: 18, scale: 2 }),
    volumeSearchCount: integer("volume_search_count").default(0).notNull(),
    firstSearchedAt: timestamp("first_searched_at", { withTimezone: true }).defaultNow().notNull(),
    lastSearchedAt: timestamp("last_searched_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({ corridorKeyIdx: uniqueIndex("corridor_demand_key_idx").on(t.corridorKey) }),
);

export const orgKybItems = pgTable(
  "org_kyb_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    requirementId: uuid("requirement_id")
      .notNull()
      .references(() => requirements.id, { onDelete: "cascade" }),
    status: kybItemStatusEnum("status").default("unsure").notNull(),
    note: text("note"),
    updatedBy: uuid("updated_by").references(() => users.id),
    updatedAt: updated(),
  },
  (t) => ({
    orgReqIdx: uniqueIndex("org_kyb_items_unique").on(t.organizationId, t.requirementId),
  }),
);

/** Customer-owned credentials for their own provider accounts (apps/web/lib/connections.ts writes/reads this) — never Railor's own credentials, and never returned to a client; only decrypted server-side, immediately before an adapter call. */
export const providerConnections = pgTable("provider_connections", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  providerId: uuid("provider_id")
    .notNull()
    .references(() => providers.id, { onDelete: "cascade" }),
  status: text("status").default("not_connected").notNull(),
  /** AES-256-GCM ciphertext (apps/web/lib/credentials.ts), written by connectProvider(). Requires CREDENTIALS_ENCRYPTION_KEY — connectProvider refuses to write if that's unset. */
  encryptedCredentials: text("encrypted_credentials"),
  /** `sandbox` connections can only ever carry test-mode payments; `production` only live ones. */
  environment: text("environment").$type<"sandbox" | "production">().default("sandbox").notNull(),
  lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
  lastCheckDetail: text("last_check_detail"),
  connectedAt: timestamp("connected_at", { withTimezone: true }),
  createdAt: now(),
});

/* -------------------------------------------------------------------------- */
/* Money movement — payments executed through the org's own provider accounts */
/* -------------------------------------------------------------------------- */

export type PaymentStatus =
  | "requires_approval"
  | "ready"
  | "blocked"
  | "submitting"
  | "awaiting_funds"
  | "processing"
  | "completed"
  | "failed"
  | "returned"
  | "cancelled"
  | "unknown";

export type PaymentAttemptStatus = "pending" | "accepted" | "rejected" | "unknown" | "completed" | "failed" | "returned" | "cancelled";

export type BeneficiaryMethod = "bank_us" | "iban" | "gb" | "clabe" | "pix" | "in_bank" | "crypto_address";

/** Who gets paid. Account details are AES-256-GCM encrypted; only a masked hint is stored in clear. */
export const beneficiaries = pgTable(
  "beneficiaries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    holderType: text("holder_type").$type<"business" | "individual">().notNull(),
    holderName: text("holder_name").notNull(),
    country: text("country").notNull(),
    currency: text("currency").notNull(),
    method: text("method").$type<BeneficiaryMethod>().notNull(),
    network: text("network"),
    displayHint: text("display_hint").notNull(),
    encryptedDetails: text("encrypted_details").notNull(),
    fingerprint: text("fingerprint").notNull(),
    createdBy: uuid("created_by").references(() => users.id),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: now(),
  },
  (t) => ({ orgIdx: index("beneficiaries_org_idx").on(t.organizationId) }),
);

/** A beneficiary registered with one provider account (Bridge external account, Circle recipient…). */
export const beneficiaryProviderRefs = pgTable(
  "beneficiary_provider_refs",
  {
    beneficiaryId: uuid("beneficiary_id")
      .notNull()
      .references(() => beneficiaries.id, { onDelete: "cascade" }),
    providerSlug: text("provider_slug").notNull(),
    connectionId: uuid("connection_id").notNull(),
    providerRef: text("provider_ref").notNull(),
    status: text("status").default("active").notNull(),
    createdAt: now(),
  },
  (t) => ({ pk: primaryKey({ columns: [t.beneficiaryId, t.connectionId] }) }),
);

export const payments = pgTable("payments", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  mode: text("mode").$type<"test" | "live">().notNull(),
  status: text("status").$type<PaymentStatus>().notNull(),
  intent: jsonb("intent").$type<Record<string, unknown>>().notNull(),
  amount: numeric("amount", { precision: 24, scale: 8 }).notNull(),
  sourceCurrency: text("source_currency").notNull(),
  destinationCurrency: text("destination_currency").notNull(),
  destinationCountry: text("destination_country").notNull(),
  beneficiaryId: uuid("beneficiary_id")
    .notNull()
    .references(() => beneficiaries.id),
  decisionId: uuid("decision_id").references(() => decisions.id),
  pinnedProvider: text("pinned_provider"),
  routePlan: jsonb("route_plan").$type<Record<string, unknown>>().default({}).notNull(),
  selectedProvider: text("selected_provider"),
  providerReference: text("provider_reference"),
  recipientAmount: numeric("recipient_amount", { precision: 24, scale: 8 }),
  feeAmount: numeric("fee_amount", { precision: 24, scale: 8 }),
  feeCurrency: text("fee_currency"),
  depositInstructions: jsonb("deposit_instructions").$type<Record<string, unknown> | null>(),
  failureCode: text("failure_code"),
  failureMessage: text("failure_message"),
  reference: text("reference"),
  idempotencyKey: text("idempotency_key"),
  requestHash: text("request_hash"),
  createdBy: uuid("created_by").references(() => users.id),
  submittedBy: uuid("submitted_by").references(() => users.id),
  createdAt: now(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  submittedAt: timestamp("submitted_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
});

export const paymentAttempts = pgTable("payment_attempts", {
  id: uuid("id").primaryKey().defaultRandom(),
  paymentId: uuid("payment_id")
    .notNull()
    .references(() => payments.id, { onDelete: "cascade" }),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  attemptNumber: integer("attempt_number").notNull(),
  providerSlug: text("provider_slug").notNull(),
  environment: text("environment").$type<"sandbox" | "production">().notNull(),
  /** `provider` = the provider's own API via the org's connection; `railor_sandbox` = Railor's test-mode simulator. */
  executor: text("executor").$type<"provider" | "railor_sandbox">().notNull(),
  connectionId: uuid("connection_id"),
  idempotencyKey: uuid("idempotency_key").notNull(),
  status: text("status").$type<PaymentAttemptStatus>().notNull(),
  providerReference: text("provider_reference"),
  providerStatus: text("provider_status"),
  errorCode: text("error_code"),
  errorMessage: text("error_message"),
  requestSnapshot: jsonb("request_snapshot").$type<Record<string, unknown>>().default({}).notNull(),
  responseSnapshot: jsonb("response_snapshot").$type<Record<string, unknown> | null>(),
  createdAt: now(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

/** Append-only history of every payment state change and who/what caused it. */
export const paymentEvents = pgTable("payment_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  paymentId: uuid("payment_id")
    .notNull()
    .references(() => payments.id, { onDelete: "cascade" }),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  type: text("type").notNull(),
  fromStatus: text("from_status"),
  toStatus: text("to_status"),
  source: text("source").$type<"user" | "api" | "provider_webhook" | "reconciler" | "system" | "admin">().notNull(),
  actorId: uuid("actor_id").references(() => users.id),
  detail: jsonb("detail").$type<Record<string, unknown>>().default({}).notNull(),
  createdAt: now(),
});

export const orgPaymentSettings = pgTable("org_payment_settings", {
  organizationId: uuid("organization_id")
    .primaryKey()
    .references(() => organizations.id, { onDelete: "cascade" }),
  /** Defaults to true for all workspaces with safe default limits; a Railor admin can revoke or edit per organization. */
  liveEnabled: boolean("live_enabled").default(true).notNull(),
  liveEnabledBy: uuid("live_enabled_by").references(() => users.id),
  liveEnabledAt: timestamp("live_enabled_at", { withTimezone: true }),
  liveNote: text("live_note"),
  maxPaymentAmount: numeric("max_payment_amount", { precision: 24, scale: 8 }),
  dailyPaymentAmount: numeric("daily_payment_amount", { precision: 24, scale: 8 }),
  routingPreset: text("routing_preset").default("balanced").notNull(),
  preferredProviders: jsonb("preferred_providers").$type<string[]>().default([]).notNull(),
  blockedProviders: jsonb("blocked_providers").$type<string[]>().default([]).notNull(),
  fallbackEnabled: boolean("fallback_enabled").default(true).notNull(),
  maxAttempts: integer("max_attempts").default(2).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

/** Platform-wide operator switches (payments kill switch, providers approved for live payouts). */
export const platformSettings = pgTable("platform_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").$type<unknown>().notNull(),
  updatedBy: uuid("updated_by").references(() => users.id),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const webhookEndpoints = pgTable("webhook_endpoints", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  url: text("url").notNull(),
  description: text("description"),
  mode: text("mode").$type<"test" | "live">().notNull(),
  events: jsonb("events").$type<string[]>().default(["payment.*"]).notNull(),
  encryptedSecret: text("encrypted_secret").notNull(),
  secretHint: text("secret_hint").notNull(),
  enabled: boolean("enabled").default(true).notNull(),
  disabledReason: text("disabled_reason"),
  createdBy: uuid("created_by").references(() => users.id),
  createdAt: now(),
});

export const webhookDeliveries = pgTable(
  "webhook_deliveries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    endpointId: uuid("endpoint_id")
      .notNull()
      .references(() => webhookEndpoints.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    eventId: uuid("event_id").notNull(),
    eventType: text("event_type").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    status: text("status").$type<"pending" | "delivered" | "failed">().default("pending").notNull(),
    attempts: integer("attempts").default(0).notNull(),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).defaultNow().notNull(),
    lastStatusCode: integer("last_status_code"),
    lastError: text("last_error"),
    createdAt: now(),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
  },
  (t) => ({ dueIdx: index("webhook_deliveries_due_idx").on(t.status, t.nextAttemptAt) }),
);

/** Inbound provider webhooks, deduplicated by (provider, connection, provider event id). */
export const providerWebhookEvents = pgTable(
  "provider_webhook_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    providerSlug: text("provider_slug").notNull(),
    connectionId: uuid("connection_id").notNull(),
    eventId: text("event_id").notNull(),
    payloadHash: text("payload_hash").notNull(),
    outcome: text("outcome").notNull(),
    receivedAt: timestamp("received_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({ dedupe: uniqueIndex("provider_webhook_events_dedupe_idx").on(t.providerSlug, t.connectionId, t.eventId) }),
);

/* -------------------------------------------------------------------------- */
/* Developer surface                                                           */
/* -------------------------------------------------------------------------- */

export const apiKeys = pgTable(
  "api_keys",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    mode: apiKeyModeEnum("mode").notNull(),
    /** First 12 chars, safe to display. Full key is never stored. */
    prefix: text("prefix").notNull(),
    keyHash: text("key_hash").notNull(),
    /** Test keys stay revealable; live keys are shown exactly once. */
    revealableSecret: text("revealable_secret"),
    monthlyRequestCap: integer("monthly_request_cap"),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: now(),
  },
  (t) => ({
    hashIdx: uniqueIndex("api_keys_hash_idx").on(t.keyHash),
    orgIdx: index("api_keys_org_idx").on(t.organizationId),
  }),
);

export const apiUsage = pgTable(
  "api_usage",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    apiKeyId: uuid("api_key_id").references(() => apiKeys.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id").references(() => organizations.id, {
      onDelete: "cascade",
    }),
    endpoint: text("endpoint").notNull(),
    method: text("method").notNull(),
    status: integer("status").notNull(),
    latencyMs: integer("latency_ms"),
    createdAt: now(),
  },
  (t) => ({
    orgIdx: index("api_usage_org_idx").on(t.organizationId, t.createdAt),
    keyIdx: index("api_usage_key_idx").on(t.apiKeyId, t.createdAt),
  }),
);

/** Cross-instance fixed-window limiter. Postgres is intentionally the only queue/cache dependency. */
export const rateLimitBuckets = pgTable(
  "rate_limit_buckets",
  {
    key: text("key").notNull(),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
    count: integer("count").default(0).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => ({ pk: primaryKey({ columns: [t.key, t.windowStart] }), expiresIdx: index("rate_limit_buckets_expires_idx").on(t.expiresAt) }),
);

/**
 * Daily rollup of `api_usage`, one row per org/key/endpoint/day. Populated by
 * `rollupApiUsageDay` (see @railor/core's analytics module) so the 30-day
 * usage chart and quota checks never have to scan the raw event table.
 * `api_usage` itself is pruned after rollup — this table is what survives.
 */
export const apiUsageDaily = pgTable(
  "api_usage_daily",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id").references(() => organizations.id, {
      onDelete: "cascade",
    }),
    apiKeyId: uuid("api_key_id").references(() => apiKeys.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull(),
    /** UTC midnight for the day this row summarizes. */
    day: timestamp("day", { withTimezone: true }).notNull(),
    requestCount: integer("request_count").default(0).notNull(),
    errorCount: integer("error_count").default(0).notNull(),
    latencySumMs: integer("latency_sum_ms").default(0).notNull(),
    latencySampleCount: integer("latency_sample_count").default(0).notNull(),
    latencyMaxMs: integer("latency_max_ms"),
    createdAt: now(),
    updatedAt: updated(),
  },
  (t) => ({
    unique: uniqueIndex("api_usage_daily_unique").on(
      t.organizationId,
      t.apiKeyId,
      t.endpoint,
      t.day,
    ),
    orgDayIdx: index("api_usage_daily_org_day_idx").on(t.organizationId, t.day),
  }),
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id").references(() => organizations.id, {
      onDelete: "cascade",
    }),
    actorId: uuid("actor_id").references(() => users.id),
    action: text("action").notNull(),
    target: text("target"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().default({}).notNull(),
    createdAt: now(),
  },
  (t) => ({ orgIdx: index("audit_logs_org_idx").on(t.organizationId, t.createdAt) }),
);

/** "Notify me" on roadmap surfaces labelled Coming soon — one row per feature per address. */
export const featureInterest = pgTable(
  "feature_interest",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    feature: text("feature").notNull(),
    email: text("email").notNull(),
    providerRequested: text("provider_requested"),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    organizationId: uuid("organization_id").references(() => organizations.id, { onDelete: "set null" }),
    createdAt: now(),
  },
  (t) => ({ featureEmailIdx: uniqueIndex("feature_interest_feature_email_provider_idx").on(t.feature, t.email, sql`coalesce(${t.providerRequested}, '')`, sql`coalesce(${t.organizationId}, '00000000-0000-0000-0000-000000000000'::uuid)`) }),
);

/**
 * One row per public or app page view, written by Railor's own counter. No IP address and no cookie id:
 * `visitor` is a one-way code that changes every day, so people can be counted per day and never followed.
 */
export const siteVisits = pgTable(
  "site_visits",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    visitor: text("visitor").notNull(),
    path: text("path").notNull(),
    /** Host of the site that linked here, on the first page of a visit only. */
    referrer: text("referrer"),
    device: text("device").notNull(),
    signedIn: boolean("signed_in").default(false).notNull(),
    createdAt: now(),
  },
  (t) => ({ createdIdx: index("site_visits_created_idx").on(t.createdAt) }),
);

/** Only the currency pair, result bucket and first provider click. No amounts or account IDs. */
export const comparisonChecks = pgTable(
  "comparison_checks",
  {
    id: uuid("id").primaryKey(),
    visitor: text("visitor").notNull(),
    pair: text("pair").notNull(),
    signedIn: boolean("signed_in").notNull(),
    stage: integer("stage").notNull(),
    outcome: text("outcome").notNull(),
    provider: text("provider"),
    createdAt: now(),
  },
  (t) => ({ createdIdx: index("comparison_checks_created_idx").on(t.createdAt) }),
);

/**
 * Features that open by invitation. An invite is for one signed-in email address
 * and carries the company that address works for, spelled as the company writes it.
 */
export const featureInvites = pgTable(
  "feature_invites",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    feature: text("feature").notNull(),
    /** Lower case, matched against the verified email the person signs in with. */
    email: text("email").notNull(),
    companyName: text("company_name").notNull(),
    invitedBy: uuid("invited_by").references(() => users.id, { onDelete: "set null" }),
    codeHash: text("code_hash"),
    codeExpiresAt: timestamp("code_expires_at", { withTimezone: true }),
    redeemedAt: timestamp("redeemed_at", { withTimezone: true }),
    redeemedBy: uuid("redeemed_by").references(() => users.id, { onDelete: "set null" }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: now(),
    updatedAt: updated(),
  },
  (t) => ({
    featureEmailIdx: uniqueIndex("feature_invites_feature_email_idx").on(t.feature, t.email),
    featureCheck: check("feature_invites_feature_check", sql`${t.feature} in ('sunday', 'business')`),
    emailCheck: check("feature_invites_email_check", sql`${t.email} = lower(${t.email})`),
  }),
);

export const sharedComparisons = pgTable("shared_comparisons", {
  id: text("id").primaryKey(),
  organizationId: uuid("organization_id").references(() => organizations.id, {
    onDelete: "cascade",
  }),
  title: text("title").notNull(),
  providerSlugs: jsonb("provider_slugs").$type<string[]>().notNull(),
  query: jsonb("query").$type<Record<string, unknown>>().default({}).notNull(),
  createdAt: now(),
});

/* -------------------------------------------------------------------------- */
/* Country intelligence                                                       */
/*                                                                             */
/* A separate, additive subsystem: static/semi-static country-level payment   */
/* infrastructure facts (regulators, rails, IBAN/SWIFT, KYC/KYB/AML, crypto    */
/* status), researched offline by Tavily+OpenAI and read cheaply at request   */
/* time. Deliberately NOT wired into providerCapabilities/namedRails/         */
/* receivingEndpoints — this never feeds the live routing/eligibility graph.  */
/* -------------------------------------------------------------------------- */

/** One row per researched country. No status column — current status is always the latest countryResearchRuns row. */
export const countryProfiles = pgTable("country_profiles", {
  iso2: text("iso2").primaryKey().references(() => countries.code),
  /** Filled from a static map + countries.name at ingestion — never LLM-researched. */
  iso3: text("iso3"),
  countryName: text("country_name"),
  currencyCode: text("currency_code").references(() => currencies.code),
  currencyName: text("currency_name"),

  centralBankName: text("central_bank_name"),
  regulatorNames: jsonb("regulator_names").$type<string[]>().default([]).notNull(),
  pspLicensingSummary: text("psp_licensing_summary"),

  ibanSupported: boolean("iban_supported"),
  ibanNote: text("iban_note"),
  swiftSupported: boolean("swift_supported"),
  swiftNote: text("swift_note"),

  instantPaymentAvailable: boolean("instant_payment_available"),
  instantPaymentSystem: text("instant_payment_system"),
  localPaymentRails: jsonb("local_payment_rails").$type<string[]>().default([]).notNull(),
  bankAccountRequirements: jsonb("bank_account_requirements").$type<string[]>().default([]).notNull(),
  routingCodeType: text("routing_code_type"),
  routingCodeDescription: text("routing_code_description"),

  cryptoStatus: text("crypto_status"),
  stablecoinStatus: text("stablecoin_status"),

  kycRequirements: jsonb("kyc_requirements").$type<string[]>().default([]).notNull(),
  kybRequirements: jsonb("kyb_requirements").$type<string[]>().default([]).notNull(),
  amlRequirements: jsonb("aml_requirements").$type<string[]>().default([]).notNull(),
  crossBorderRestrictions: jsonb("cross_border_restrictions").$type<string[]>().default([]).notNull(),
  supportedPayoutCurrencies: jsonb("supported_payout_currencies").$type<string[]>().default([]).notNull(),

  lastResearchedAt: timestamp("last_researched_at", { withTimezone: true }),
  lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
  createdAt: now(),
  updatedAt: updated(),
});

/** One row per distinct URL used per country. The unique (countryIso2, url) index is the dedup mechanism. */
export const countrySources = pgTable(
  "country_sources",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    countryIso2: text("country_iso2")
      .notNull()
      .references(() => countries.code),
    url: text("url").notNull(),
    domain: text("domain").notNull(),
    title: text("title"),
    category: countrySourceCategoryEnum("category").notNull(),
    sourceType: countrySourceTypeEnum("source_type").notNull(),
    authorityLevel: countrySourceAuthorityEnum("authority_level").default("unknown").notNull(),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    accessedAt: timestamp("accessed_at", { withTimezone: true }).defaultNow().notNull(),
    contentHash: text("content_hash"),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: now(),
  },
  (t) => ({
    countryUrlIdx: uniqueIndex("country_sources_country_url_idx").on(t.countryIso2, t.url),
    categoryIdx: index("country_sources_category_idx").on(t.countryIso2, t.category),
  }),
);

/**
 * Field-level provenance: which source(s) back one specific fact on
 * countryProfiles (factKey e.g. "kyc_requirements", "instant_payment_system").
 * Without this, provenance can only be "sources used for this country
 * somewhere," not "this fact came from this source" — and conflicting
 * sources on different facts couldn't be represented. Rewritten (delete +
 * reinsert) wholesale for a country on every ingestion run, in the same
 * transaction as the countryProfiles upsert.
 */
export const countryFactSources = pgTable(
  "country_fact_sources",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    countryIso2: text("country_iso2")
      .notNull()
      .references(() => countries.code),
    factKey: text("fact_key").notNull(),
    sourceId: uuid("source_id")
      .notNull()
      .references(() => countrySources.id, { onDelete: "cascade" }),
    confidence: numeric("confidence", { precision: 3, scale: 2 }),
    excerpt: text("excerpt"),
    createdAt: now(),
  },
  (t) => ({
    countryFactIdx: index("country_fact_sources_country_fact_idx").on(t.countryIso2, t.factKey),
  }),
);

/**
 * One row per research pipeline execution, updated at each phase transition
 * (pending -> searching -> extracting -> validating -> completed/failed/partial)
 * rather than written once at the end, so a run's progress is observable
 * mid-flight and a failure records exactly which phase it failed in.
 */
export const countryResearchRuns = pgTable(
  "country_research_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    countryIso2: text("country_iso2")
      .notNull()
      .references(() => countries.code),
    status: countryResearchStatusEnum("status").default("pending").notNull(),
    triggerType: countryResearchTriggerEnum("trigger_type").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    queriesCount: integer("queries_count").default(0).notNull(),
    sourcesDiscovered: integer("sources_discovered").default(0).notNull(),
    sourcesUsed: integer("sources_used").default(0).notNull(),
    modelUsed: text("model_used"),
    usageMetadata: jsonb("usage_metadata").$type<Record<string, unknown>>().default({}).notNull(),
    errorMessage: text("error_message"),
    /** Which pipeline phase failed, e.g. "searching" — status='failed' alone doesn't say that. */
    errorPhase: text("error_phase"),
    createdAt: now(),
  },
  (t) => ({
    countryStartedIdx: index("country_research_runs_country_started_idx").on(t.countryIso2, t.startedAt),
    statusIdx: index("country_research_runs_status_idx").on(t.status),
  }),
);

/** Durable paid-research budget. A scope can be a monthly or campaign ledger. */
export const researchBudgetAccounts = pgTable(
  "research_budget_accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    vendor: text("vendor").notNull(),
    scopeKey: text("scope_key").notNull(),
    maxSpendUsd: numeric("max_spend_usd", { precision: 12, scale: 4 }).notNull(),
    reserveUsd: numeric("reserve_usd", { precision: 12, scale: 4 }).notNull(),
    committedUsd: numeric("committed_usd", { precision: 12, scale: 4 }).default("0").notNull(),
    reservedUsd: numeric("reserved_usd", { precision: 12, scale: 4 }).default("0").notNull(),
    createdAt: now(),
    updatedAt: updated(),
  },
  (t) => ({ vendorScopeIdx: uniqueIndex("research_budget_accounts_vendor_scope_idx").on(t.vendor, t.scopeKey) }),
);

/** Append-only reservation/commit history for paid research calls. */
export const researchSpendLedger = pgTable(
  "research_spend_ledger",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id").notNull().references(() => researchBudgetAccounts.id, { onDelete: "cascade" }),
    idempotencyKey: text("idempotency_key").notNull(),
    operationType: text("operation_type").notNull(),
    mode: text("mode").notNull(),
    unitCount: integer("unit_count").notNull(),
    estimatedUsd: numeric("estimated_usd", { precision: 12, scale: 4 }).notNull(),
    status: text("status").notNull(),
    country: text("country"),
    provider: text("provider"),
    campaign: text("campaign"),
    accountLabel: text("account_label"),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    actualUsd: numeric("actual_usd", { precision: 12, scale: 4 }),
    summary: text("summary"),
    errorMessage: text("error_message"),
    createdAt: now(),
    finalizedAt: timestamp("finalized_at", { withTimezone: true }),
  },
  (t) => ({
    idempotencyIdx: uniqueIndex("research_spend_ledger_idempotency_idx").on(t.idempotencyKey),
    accountStatusIdx: index("research_spend_ledger_account_status_idx").on(t.accountId, t.status, t.createdAt),
  }),
);

/** A durable, resumable campaign for one launch provider. */
export const providerResearchRuns = pgTable(
  "provider_research_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campaign: text("campaign").notNull(),
    providerId: uuid("provider_id").notNull().references(() => providers.id, { onDelete: "cascade" }),
    status: providerResearchStatusEnum("status").default("pending").notNull(),
    accountLabel: text("account_label"),
    dimensions: jsonb("dimensions").$type<string[]>().default([]).notNull(),
    sourceCount: integer("source_count").default(0).notNull(),
    claimCount: integer("claim_count").default(0).notNull(),
    spendUsd: numeric("spend_usd", { precision: 12, scale: 4 }).default("0").notNull(),
    failureCount: integer("failure_count").default(0).notNull(),
    errorMessage: text("error_message"),
    startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: now(),
    updatedAt: updated(),
  },
  (t) => ({ campaignProviderIdx: uniqueIndex("provider_research_runs_campaign_provider_idx").on(t.campaign, t.providerId), statusIdx: index("provider_research_runs_status_idx").on(t.status) }),
);

/** Typed candidate facts. They never enter the live graph until an operator approves them. */
export const providerResearchClaims = pgTable(
  "provider_research_claims",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    runId: uuid("run_id").notNull().references(() => providerResearchRuns.id, { onDelete: "cascade" }),
    providerId: uuid("provider_id").notNull().references(() => providers.id, { onDelete: "cascade" }),
    claimKind: text("claim_kind").notNull(),
    dedupeKey: text("dedupe_key").notNull(),
    value: jsonb("value").$type<Record<string, unknown>>().notNull(),
    quote: text("quote").notNull(),
    sourceUrls: jsonb("source_urls").$type<string[]>().notNull(),
    confidence: numeric("confidence", { precision: 3, scale: 2 }).default("0.85").notNull(),
    reviewStatus: reviewStatusEnum("review_status").default("pending").notNull(),
    reviewedBy: uuid("reviewed_by").references(() => users.id),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    rejectionReason: text("rejection_reason"),
    publishedEvidenceId: uuid("published_evidence_id").references(() => evidence.id),
    createdAt: now(),
    updatedAt: updated(),
  },
  (t) => ({ runDedupeIdx: uniqueIndex("provider_research_claims_run_dedupe_idx").on(t.runId, t.dedupeKey), reviewIdx: index("provider_research_claims_review_idx").on(t.reviewStatus, t.createdAt) }),
);

/* -------------------------------------------------------------------------- */
/* Relations                                                                   */
/* -------------------------------------------------------------------------- */

export const providersRelations = relations(providers, ({ many }) => ({
  products: many(providerProducts),
  capabilities: many(providerCapabilities),
  requirements: many(providerRequirements),
  fees: many(fees),
  limits: many(limits),
  changes: many(changeEvents),
  sources: many(sourceDocuments),
}));

export const providerCapabilitiesRelations = relations(providerCapabilities, ({ one }) => ({
  provider: one(providers, {
    fields: [providerCapabilities.providerId],
    references: [providers.id],
  }),
  evidence: one(evidence, {
    fields: [providerCapabilities.evidenceId],
    references: [evidence.id],
  }),
}));

export const providerRoutesRelations = relations(providerRoutes, ({ one }) => ({
  provider: one(providers, { fields: [providerRoutes.providerId], references: [providers.id] }),
  evidence: one(evidence, { fields: [providerRoutes.evidenceId], references: [evidence.id] }),
}));

export const organizationsRelations = relations(organizations, ({ many }) => ({
  members: many(organizationMembers),
  corridors: many(savedCorridors),
  watchlists: many(watchlists),
  keys: many(apiKeys),
  entitlements: many(organizationEntitlements),
}));

export const countryProfilesRelations = relations(countryProfiles, ({ many }) => ({
  sources: many(countrySources),
  factSources: many(countryFactSources),
  runs: many(countryResearchRuns),
}));

export const countrySourcesRelations = relations(countrySources, ({ many }) => ({
  factSources: many(countryFactSources),
}));

export const countryFactSourcesRelations = relations(countryFactSources, ({ one }) => ({
  source: one(countrySources, {
    fields: [countryFactSources.sourceId],
    references: [countrySources.id],
  }),
}));

/* -------------------------------------------------------------------------- */
/* Control plane: Policy                                                      */
/* -------------------------------------------------------------------------- */

export const policies = pgTable(
  "policies",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    status: policyStatusEnum("status").default("draft").notNull(),
    // No FK constraint: policyVersions.policyId points back at this table, so
    // a forward reference here would be circular. Enforced at the
    // application layer (policy.ts) instead - every write to this column
    // goes through activatePolicyVersion, never a bare update.
    activeVersionId: uuid("active_version_id"),
    createdAt: now(),
    updatedAt: updated(),
  },
  (t) => ({ orgIdx: index("policies_org_idx").on(t.organizationId) }),
);

export const policyVersions = pgTable(
  "policy_versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    policyId: uuid("policy_id")
      .notNull()
      .references(() => policies.id, { onDelete: "cascade" }),
    // Denormalized: every row needing to prove which org a version belongs
    // to (tenant-isolation checks, direct reads) can filter without a join
    // back through policies.
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    versionNumber: integer("version_number").notNull(),
    status: policyStatusEnum("status").default("draft").notNull(),
    /** Typed JSON, validated by PolicyRules (Zod) at the application layer - never a free-form expression language. */
    rules: jsonb("rules").$type<Record<string, unknown>>().notNull(),
    /** Immutable once activated - see activatePolicyVersion. A DRAFT row may still be edited in place; ACTIVE/SUPERSEDED never are. */
    createdAt: now(),
    activatedAt: timestamp("activated_at", { withTimezone: true }),
    supersededAt: timestamp("superseded_at", { withTimezone: true }),
  },
  (t) => ({
    policyVersionIdx: uniqueIndex("policy_versions_policy_version_idx").on(t.policyId, t.versionNumber),
    orgIdx: index("policy_versions_org_idx").on(t.organizationId),
  }),
);

/* -------------------------------------------------------------------------- */
/* Control plane: Decision                                                    */
/* -------------------------------------------------------------------------- */

/**
 * One immutable record per Decision Engine run. Never updated after
 * creation - a revalidation creates a new row linked via previousDecisionId,
 * exactly like provider_capabilities is never mutated in place elsewhere in
 * this schema. `intentSnapshot`, `candidateSnapshotHash` inputs and
 * `decisionHash` together are what makes a Decision replayable without
 * trusting today's mutable provider/evidence state.
 */
export const decisions = pgTable(
  "decisions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    mode: text("mode").default("optimize").notNull(),
    proposedExecutor: text("proposed_executor"),
    createdBy: uuid("created_by").references(() => users.id),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    /** Canonical PaymentIntent, exactly as validated - the full input snapshot, not reconstructed from other columns. */
    intentSnapshot: jsonb("intent_snapshot").$type<Record<string, unknown>>().notNull(),
    policyId: uuid("policy_id")
      .notNull()
      .references(() => policies.id),
    policyVersionId: uuid("policy_version_id")
      .notNull()
      .references(() => policyVersions.id),
    policyVersionNumber: integer("policy_version_number").notNull(),
    engineVersion: text("engine_version").notNull(),
    status: decisionStatusEnum("status").notNull(),
    recommendedProviderId: uuid("recommended_provider_id").references(() => providers.id),
    /** Denormalized so history reads never depend on a provider row that could later be renamed. */
    recommendedProviderSlug: text("recommended_provider_slug"),
    recommendedRouteId: uuid("recommended_route_id"),
    certainty: routeConfirmationEnum("certainty"),
    rankingConfidence: numeric("ranking_confidence", { precision: 3, scale: 2 }).notNull(),
    quoteState: quoteStateEnum("quote_state").notNull(),
    connectionState: connectionStateEnum("connection_state").notNull(),
    evaluatedAt: timestamp("evaluated_at", { withTimezone: true }).defaultNow().notNull(),
    validUntil: timestamp("valid_until", { withTimezone: true }),
    revalidationRequired: boolean("revalidation_required").default(false).notNull(),
    /** sha256 of the canonical replay inputs - see decision-engine.ts's hashDecisionInputs. */
    decisionHash: text("decision_hash").notNull(),
    warnings: jsonb("warnings").$type<string[]>().default([]).notNull(),
    explain: jsonb("explain").$type<Record<string, unknown>>().notNull(),
    /** Set only when this Decision was produced by revalidating an earlier one. */
    previousDecisionId: uuid("previous_decision_id"),
    createdAt: now(),
  },
  (t) => ({
    orgIdx: index("decisions_org_idx").on(t.organizationId, t.evaluatedAt),
    previousIdx: index("decisions_previous_idx").on(t.previousDecisionId),
  }),
);

export const decisionCandidates = pgTable(
  "decision_candidates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    decisionId: uuid("decision_id")
      .notNull()
      .references(() => decisions.id, { onDelete: "cascade" }),
    // Denormalized alongside decisionId so a tenant-isolation query never has
    // to join back through decisions to prove ownership.
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    providerId: uuid("provider_id")
      .notNull()
      .references(() => providers.id),
    providerSlug: text("provider_slug").notNull(),
    providerName: text("provider_name").notNull(),
    routeId: uuid("route_id"),
    eligibilityStatus: decisionEligibilityStatusEnum("eligibility_status").notNull(),
    routeCertainty: routeConfirmationEnum("route_certainty"),
    /** Independent from routeCertainty — reuses the same tier vocabulary (this type never stores "unconfirmed") because both express "how well is this fact established," just about two different, orthogonal questions. See EntityEligibility in @railor/types. */
    entityEligibility: routeConfirmationEnum("entity_eligibility"),
    policyResult: policyEvalResultEnum("policy_result").notNull(),
    policyEvaluation: jsonb("policy_evaluation").$type<Record<string, unknown>>().default({}).notNull(),
    dependencySnapshot: jsonb("dependency_snapshot").$type<Record<string, unknown>>().default({}).notNull(),
    policyReasonCodes: jsonb("policy_reason_codes").$type<string[]>().default([]).notNull(),
    quoteSnapshot: jsonb("quote_snapshot").$type<Record<string, unknown> | null>(),
    quoteType: text("quote_type"),
    quoteObservedAt: timestamp("quote_observed_at", { withTimezone: true }),
    quoteExpiresAt: timestamp("quote_expires_at", { withTimezone: true }),
    costCompleteness: costCompletenessEnum("cost_completeness").default("unknown").notNull(),
    reliabilitySnapshot: numeric("reliability_snapshot", { precision: 3, scale: 2 }),
    rank: integer("rank"),
    selected: boolean("selected").default(false).notNull(),
    rejectionReasonCodes: jsonb("rejection_reason_codes").$type<string[]>().default([]).notNull(),
    /** Evidence row ids this candidate's facts depended on at decision time - enough to replay "why", without re-reading today's (possibly changed) evidence. */
    evidenceIds: jsonb("evidence_ids").$type<string[]>().default([]).notNull(),
    createdAt: now(),
  },
  (t) => ({
    decisionIdx: index("decision_candidates_decision_idx").on(t.decisionId),
    orgIdx: index("decision_candidates_org_idx").on(t.organizationId),
  }),
);

export const decisionEvents = pgTable(
  "decision_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    decisionId: uuid("decision_id")
      .notNull()
      .references(() => decisions.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    kind: decisionEventKindEnum("kind").notNull(),
    detail: text("detail").notNull(),
    data: jsonb("data").$type<Record<string, unknown>>().default({}).notNull(),
    createdAt: now(),
  },
  (t) => ({
    decisionIdx: index("decision_events_decision_idx").on(t.decisionId, t.createdAt),
    orgIdx: index("decision_events_org_idx").on(t.organizationId),
  }),
);

export const policiesRelations = relations(policies, ({ many }) => ({
  versions: many(policyVersions),
  decisions: many(decisions),
}));

export const policyVersionsRelations = relations(policyVersions, ({ one }) => ({
  policy: one(policies, { fields: [policyVersions.policyId], references: [policies.id] }),
}));

export const decisionsRelations = relations(decisions, ({ one, many }) => ({
  policy: one(policies, { fields: [decisions.policyId], references: [policies.id] }),
  policyVersion: one(policyVersions, { fields: [decisions.policyVersionId], references: [policyVersions.id] }),
  candidates: many(decisionCandidates),
  events: many(decisionEvents),
}));

export const decisionCandidatesRelations = relations(decisionCandidates, ({ one }) => ({
  decision: one(decisions, { fields: [decisionCandidates.decisionId], references: [decisions.id] }),
  provider: one(providers, { fields: [decisionCandidates.providerId], references: [providers.id] }),
}));

export const decisionEventsRelations = relations(decisionEvents, ({ one }) => ({
  decision: one(decisions, { fields: [decisionEvents.decisionId], references: [decisions.id] }),
}));

export const decisionApprovals = pgTable("decision_approvals", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  decisionId: uuid("decision_id").notNull().references(() => decisions.id),
  decisionHash: text("decision_hash").notNull(),
  status: text("status").default("pending").notNull(),
  requestedBy: uuid("requested_by").references(() => users.id),
  reviewedBy: uuid("reviewed_by").references(() => users.id),
  comment: text("comment").default("").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  createdAt: now(),
}, (t) => ({ decisionIdx: uniqueIndex("decision_approvals_decision_idx").on(t.decisionId), orgIdx: index("decision_approvals_org_idx").on(t.organizationId, t.status) }));

export const productEvents = pgTable("product_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  actorId: uuid("actor_id").references(() => users.id),
  kind: text("kind").notNull(),
  targetId: text("target_id").notNull(),
  data: jsonb("data").$type<Record<string, unknown>>().default({}).notNull(),
  createdAt: now(),
}, (t) => ({ orgIdx: index("product_events_org_idx").on(t.organizationId, t.createdAt) }));

/**
 * Web discovery (apps/worker, Google Search grounding): operators queue a job,
 * the worker runs it. Verified claims land in change_events for review; unknown
 * companies land in provider_candidates. Nothing here is published data.
 */
export const discoveryJobs = pgTable("discovery_jobs", {
  id: uuid("id").primaryKey().defaultRandom(),
  kind: text("kind").$type<"corridor" | "provider" | "company">().notNull(),
  query: jsonb("query").$type<Record<string, unknown>>().notNull(),
  status: text("status").$type<"queued" | "running" | "done" | "failed">().default("queued").notNull(),
  requestedBy: uuid("requested_by").references(() => users.id, { onDelete: "set null" }),
  summary: jsonb("summary").$type<Record<string, unknown>>().default({}).notNull(),
  error: text("error"),
  createdAt: now(),
  startedAt: timestamp("started_at", { withTimezone: true }),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
}, (t) => ({ statusIdx: index("discovery_jobs_status_idx").on(t.status, t.createdAt) }));

export interface CandidateEvidence {
  url: string;
  title: string;
  quote: string;
  statement: string;
  kind: string;
  official: boolean;
  hash: string;
}

export const providerCandidates = pgTable("provider_candidates", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  domain: text("domain").notNull(),
  websiteUrl: text("website_url").notNull(),
  evidence: jsonb("evidence").$type<CandidateEvidence[]>().default([]).notNull(),
  corridor: jsonb("corridor").$type<Record<string, unknown>>().default({}).notNull(),
  jobId: uuid("job_id").references(() => discoveryJobs.id, { onDelete: "set null" }),
  status: text("status").$type<"pending" | "approved" | "rejected">().default("pending").notNull(),
  providerId: uuid("provider_id").references(() => providers.id, { onDelete: "set null" }),
  reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "set null" }),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  reviewNote: text("review_note"),
  createdAt: now(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  domainIdx: uniqueIndex("provider_candidates_domain_idx").on(t.domain),
  statusIdx: index("provider_candidates_status_idx").on(t.status, t.lastSeenAt),
}));

/**
 * Google-grounded checks of what a price row implies ("Wise can pay INR into
 * an Indian bank account"). A verdict counts only when its quote was found
 * verbatim on a page Railor fetched itself. A cache with an expiry, not
 * published data: a check can demote a price row, never publish a capability.
 */
export const webFactChecks = pgTable("web_fact_checks", {
  key: text("key").primaryKey(),
  providerSlug: text("provider_slug").notNull(),
  kind: text("kind").$type<"corridor" | "profile">().notNull(),
  statement: text("statement").notNull(),
  verdict: text("verdict").$type<"supported" | "contradicted" | "unclear">().notNull(),
  quote: text("quote"),
  sourceUrl: text("source_url"),
  sourceTitle: text("source_title"),
  official: boolean("official").default(false).notNull(),
  searchQueries: jsonb("search_queries").$type<string[]>().default([]).notNull(),
  pages: jsonb("pages").$type<Array<{ url: string; title: string }>>().default([]).notNull(),
  note: text("note"),
  model: text("model").notNull(),
  checkedAt: timestamp("checked_at", { withTimezone: true }).notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
}, (t) => ({ providerIdx: index("web_fact_checks_provider_idx").on(t.providerSlug, t.checkedAt) }));

/** Saved market leads are tenant-private research, never executable route facts. */
export const discoveryReviews = pgTable("discovery_reviews", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  fingerprint: text("fingerprint").notNull(),
  query: jsonb("query").$type<Record<string, unknown>>().notNull(),
  candidate: jsonb("candidate").$type<Record<string, unknown>>().notNull(),
  status: text("status").default("pending").notNull(),
  comment: text("comment").default("").notNull(),
  reviewedBy: uuid("reviewed_by").references(() => users.id),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  discoveredAt: timestamp("discovered_at", { withTimezone: true }).notNull(),
  createdAt: now(),
}, (t) => ({ dedupeIdx: uniqueIndex("discovery_reviews_dedupe_idx").on(t.organizationId, t.fingerprint) }));

export const connectorInstallations = pgTable("connector_installations", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  tokenHash: text("token_hash").notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
  createdAt: now(),
}, (t) => ({ tokenIdx: uniqueIndex("connector_installations_token_idx").on(t.tokenHash) }));

export const connectorJobs = pgTable("connector_jobs", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  installationId: uuid("installation_id").notNull().references(() => connectorInstallations.id),
  decisionId: uuid("decision_id").notNull().references(() => decisions.id),
  decisionHash: text("decision_hash").notNull(),
  idempotencyKey: text("idempotency_key").notNull(),
  requestHash: text("request_hash").notNull(),
  payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
  status: text("status").default("pending").notNull(),
  result: jsonb("result").$type<Record<string, unknown>>(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  claimedAt: timestamp("claimed_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  createdAt: now(),
}, (t) => ({ keyIdx: uniqueIndex("connector_jobs_key_idx").on(t.organizationId, t.idempotencyKey), decisionIdx: uniqueIndex("connector_jobs_decision_idx").on(t.decisionId), queueIdx: index("connector_jobs_queue_idx").on(t.installationId, t.status), recentIdx: index("connector_jobs_org_recent_idx").on(t.organizationId, t.completedAt) }));

export const decisionMonitorChecks = pgTable("decision_monitor_checks", {
  decisionId: uuid("decision_id").primaryKey().references(() => decisions.id, { onDelete: "cascade" }),
  checkedAt: timestamp("checked_at", { withTimezone: true }).defaultNow().notNull(),
  leaseUntil: timestamp("lease_until", { withTimezone: true }).defaultNow().notNull(),
});

/** Reviewed freelancer invoices. Uploaded originals are never retained here. */
export const freelancerInvoices = pgTable("freelancer_invoices", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  invoiceNumber: text("invoice_number").notNull(),
  clientName: text("client_name").notNull(),
  clientCountry: text("client_country").notNull(),
  accountCountry: text("account_country").notNull(),
  currency: text("currency").notNull(),
  amount: numeric("amount", { precision: 20, scale: 4 }).notNull(),
  settlementCurrency: text("settlement_currency").notNull(),
  dueDate: text("due_date"),
  profile: text("profile").$type<"freelancer" | "sole_proprietor">().notNull(),
  purpose: text("purpose").$type<"services" | "goods">().notNull(),
  createdAt: now(),
}, (t) => ({
  numberIdx: uniqueIndex("freelancer_invoices_number_idx").on(t.organizationId, t.invoiceNumber),
  ownerIdx: uniqueIndex("freelancer_invoices_owner_idx").on(t.organizationId, t.id),
  recentIdx: index("freelancer_invoices_recent_idx").on(t.organizationId, t.createdAt),
}));

/**
 * The prices Railor showed for an invoice and which one the user picked: the
 * quote a later bank credit is judged against. Never edited once saved except
 * for the pick.
 */
export const freelancerRouteChecks = pgTable("freelancer_route_checks", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  invoiceId: uuid("invoice_id").notNull(),
  paymentMethod: text("payment_method").notNull(),
  /** Invoice-currency amount the quote covers: what was outstanding at the time. */
  amount: numeric("amount", { precision: 20, scale: 4 }).notNull(),
  currency: text("currency").notNull(),
  settlementCurrency: text("settlement_currency").notNull(),
  referenceRate: numeric("reference_rate", { precision: 20, scale: 8 }),
  referenceSource: text("reference_source"),
  candidates: jsonb("candidates").$type<Array<Record<string, unknown>>>().notNull(),
  chosenSlug: text("chosen_slug"),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: now(),
  chosenAt: timestamp("chosen_at", { withTimezone: true }),
}, (t) => ({
  invoiceFk: foreignKey({ columns: [t.organizationId, t.invoiceId], foreignColumns: [freelancerInvoices.organizationId, freelancerInvoices.id] }).onDelete("cascade"),
  invoiceIdx: index("freelancer_route_checks_invoice_idx").on(t.organizationId, t.invoiceId, t.createdAt),
}));

/** The last "where did the missing money go" investigation for an invoice, shown again without asking the model twice. */
export const freelancerSettlementAnalyses = pgTable("freelancer_settlement_analyses", {
  organizationId: uuid("organization_id").notNull(),
  invoiceId: uuid("invoice_id").notNull(),
  /** The credits it was run for; the report is stale once they change. */
  receiptKey: text("receipt_key").notNull(),
  report: jsonb("report").$type<Record<string, unknown>>().notNull(),
  createdAt: now(),
}, (t) => ({
  pk: primaryKey({ columns: [t.organizationId, t.invoiceId] }),
  invoiceFk: foreignKey({ columns: [t.organizationId, t.invoiceId], foreignColumns: [freelancerInvoices.organizationId, freelancerInvoices.id] }).onDelete("cascade"),
}));

/** User-confirmed allocations, distinct from provider-confirmed payment events. */
export const freelancerReceipts = pgTable("freelancer_receipts", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  invoiceId: uuid("invoice_id").notNull(),
  recordedBy: uuid("recorded_by").references(() => users.id, { onDelete: "set null" }),
  reference: text("reference").notNull(),
  providerName: text("provider_name").notNull(),
  sourceAmount: numeric("source_amount", { precision: 20, scale: 4 }).notNull(),
  sourceCurrency: text("source_currency").notNull(),
  settlementAmount: numeric("settlement_amount", { precision: 20, scale: 4 }).notNull(),
  settlementCurrency: text("settlement_currency").notNull(),
  receivedDate: text("received_date").notNull(),
  requestId: uuid("request_id").notNull(),
  /** The quote this credit was expected under, and the provider it was matched to. */
  routeCheckId: uuid("route_check_id").references(() => freelancerRouteChecks.id, { onDelete: "set null" }),
  quoteSlug: text("quote_slug"),
  /** Charges named on the credit advice or by the user, in the settlement currency. */
  deductions: jsonb("deductions").$type<Array<{ label: string; amount: string }>>().default([]).notNull(),
  /** Reference rates at the quote date and the credit date, from one source. */
  fx: jsonb("fx").$type<Record<string, unknown> | null>(),
  createdAt: now(),
}, (t) => ({
  invoiceFk: foreignKey({ columns: [t.organizationId, t.invoiceId], foreignColumns: [freelancerInvoices.organizationId, freelancerInvoices.id] }).onDelete("cascade"),
  referenceIdx: uniqueIndex("freelancer_receipts_reference_idx").on(t.organizationId, t.reference),
  retryIdx: uniqueIndex("freelancer_receipts_retry_idx").on(t.organizationId, t.requestId),
  invoiceIdx: index("freelancer_receipts_invoice_idx").on(t.organizationId, t.invoiceId),
}));

/* -------------------------------------------------------------------------- */
/* Wallet: prepaid Railor credit                                               */
/* -------------------------------------------------------------------------- */

export const WALLET_ENTRY_KINDS = ["signup_credit", "top_up", "promo_credit", "usage", "refund", "adjustment"] as const;
export type WalletEntryKind = (typeof WALLET_ENTRY_KINDS)[number];
export const WALLET_ENTRY_STATUSES = ["completed", "pending", "failed"] as const;
export type WalletEntryStatus = (typeof WALLET_ENTRY_STATUSES)[number];

/**
 * Append-only credit ledger, one per organization. The balance is always the
 * sum of completed entries — there is no mutable balance column. Amounts are
 * signed integer US cents. A database trigger rejects updates (except the
 * user_id → NULL that a deleted user's foreign key performs), so history can
 * only grow. `seq` gives a stable order when entries share a timestamp.
 */
export const walletEntries = pgTable(
  "wallet_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    seq: bigint("seq", { mode: "number" }).generatedAlwaysAsIdentity().notNull(),
    organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    /** Who caused the entry (signed-in member, or null for system entries). */
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    kind: text("kind").$type<WalletEntryKind>().notNull(),
    status: text("status").$type<WalletEntryStatus>().default("completed").notNull(),
    amountCents: integer("amount_cents").notNull(),
    currency: text("currency").default("USD").notNull(),
    label: text("label").notNull(),
    /** Promo code, metered action or payment reference. */
    reference: text("reference"),
    /** Unique per organization: retries and races collapse to one entry. */
    idempotencyKey: text("idempotency_key").notNull(),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().default({}).notNull(),
    createdAt: now(),
  },
  (t) => ({
    idempotencyIdx: uniqueIndex("wallet_entries_idempotency_idx").on(t.organizationId, t.idempotencyKey),
    signupOrgIdx: uniqueIndex("wallet_entries_signup_org_idx").on(t.organizationId).where(sql`kind = 'signup_credit'`),
    signupUserIdx: uniqueIndex("wallet_entries_signup_user_idx").on(t.userId).where(sql`kind = 'signup_credit'`),
    historyIdx: index("wallet_entries_history_idx").on(t.organizationId, t.createdAt, t.seq),
    kindCheck: check("wallet_entries_kind_check", sql`kind in ('signup_credit','top_up','promo_credit','usage','refund','adjustment')`),
    statusCheck: check("wallet_entries_status_check", sql`status in ('completed','pending','failed')`),
    currencyCheck: check("wallet_entries_currency_check", sql`currency = 'USD'`),
    signCheck: check(
      "wallet_entries_sign_check",
      sql`amount_cents <> 0 and (kind = 'adjustment' or (kind = 'usage' and amount_cents < 0) or (kind <> 'usage' and amount_cents > 0))`,
    ),
  }),
);

/** Codes a workspace can redeem once for credit. Redemptions are wallet entries. */
export const walletPromoCodes = pgTable(
  "wallet_promo_codes",
  {
    code: text("code").primaryKey(),
    amountCents: integer("amount_cents").notNull(),
    label: text("label").notNull(),
    maxRedemptions: integer("max_redemptions"),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    active: boolean("active").default(true).notNull(),
    createdAt: now(),
  },
  (t) => ({
    codeCheck: check("wallet_promo_codes_code_check", sql`code = upper(code) and code ~ '^[A-Z0-9-]{3,32}$'`),
    amountCheck: check("wallet_promo_codes_amount_check", sql`amount_cents > 0`),
  }),
);

/** Per-workspace wallet preferences. Auto-reload is off until a member turns it on. */
export const walletSettings = pgTable("wallet_settings", {
  organizationId: uuid("organization_id").primaryKey().references(() => organizations.id, { onDelete: "cascade" }),
  autoReloadEnabled: boolean("auto_reload_enabled").default(false).notNull(),
  autoReloadThresholdCents: integer("auto_reload_threshold_cents").default(500).notNull(),
  autoReloadAmountCents: integer("auto_reload_amount_cents").default(2000).notNull(),
  updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
  updatedAt: updated(),
});

/* -------------------------------------------------------------------------- */
/* Billing: card (Dodo Payments) and USDC (ArcPay) checkouts                  */
/* -------------------------------------------------------------------------- */

// "dodo" stays allowed for rows written before cards moved to Creem.
export const BILLING_PROVIDERS = ["creem", "dodo", "arcpay"] as const;
export type BillingProvider = (typeof BILLING_PROVIDERS)[number];
export const BILLING_PURPOSES = ["plan", "top_up"] as const;
export type BillingPurpose = (typeof BILLING_PURPOSES)[number];
export type BillingPlan = "plus" | "freelancer" | "pro" | "business" | "scale";
export type BillingCheckoutStatus = "pending" | "paid" | "failed";

/**
 * One row per checkout Railor opened. It turns "paid" only after Railor reads
 * the payment back from the provider, through a conditional update, so a
 * webhook and a status poll racing each other credit the workspace once.
 */
export const billingCheckouts = pgTable(
  "billing_checkouts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    provider: text("provider").$type<BillingProvider>().notNull(),
    purpose: text("purpose").$type<BillingPurpose>().notNull(),
    plan: text("plan").$type<BillingPlan>(),
    currency: text("currency").$type<"USD" | "INR">().default("USD").notNull(),
    trial: boolean("trial").default(false).notNull(),
    /** Plan amount in minor units of the currency, or wallet top-up in USD cents. */
    amountCents: integer("amount_cents").notNull(),
    status: text("status").$type<BillingCheckoutStatus>().default("pending").notNull(),
    testMode: boolean("test_mode").default(false).notNull(),
    /** Dodo checkout session id (cks_…) or ArcPay payment id. */
    providerSessionId: text("provider_session_id"),
    providerPaymentId: text("provider_payment_id"),
    providerSubscriptionId: text("provider_subscription_id"),
    /** The discount code applied, if any, and what the person is charged after it (null = the full amount). */
    discountCodeId: uuid("discount_code_id"),
    chargeCents: integer("charge_cents"),
    checkoutUrl: text("checkout_url"),
    failureReason: text("failure_reason"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
    createdAt: now(),
    updatedAt: updated(),
  },
  (t) => ({
    trialUserIdx: uniqueIndex("billing_trial_user").on(t.userId).where(sql`trial and status <> 'failed'`),
    trialOrgIdx: uniqueIndex("billing_trial_org").on(t.organizationId).where(sql`trial and status <> 'failed'`),
    sessionIdx: uniqueIndex("billing_checkouts_session_idx").on(t.provider, t.providerSessionId).where(sql`provider_session_id is not null`),
    orgIdx: index("billing_checkouts_org_idx").on(t.organizationId, t.createdAt),
    trialCheck: check("billing_trial_check", sql`not trial or (provider = 'dodo' and purpose = 'plan' and plan in ('plus','freelancer'))`),
    currencyCheck: check("billing_checkouts_currency_check", sql`currency = 'USD' or (currency = 'INR' and provider = 'dodo' and purpose = 'plan' and plan in ('plus','freelancer'))`),
    providerCheck: check("billing_checkouts_provider_check", sql`provider in ('creem','dodo','arcpay')`),
    purposeCheck: check("billing_checkouts_purpose_check", sql`purpose in ('plan','top_up')`),
    planCheck: check("billing_checkouts_plan_check", sql`(purpose = 'plan') = (plan is not null) and (plan is null or plan in ('plus','freelancer','pro','business','scale'))`),
    statusCheck: check("billing_checkouts_status_check", sql`status in ('pending','paid','failed')`),
    amountCheck: check("billing_checkouts_amount_check", sql`amount_cents > 0`),
  }),
);

/** A workspace's card subscription as the provider last reported it. */
export const billingSubscriptions = pgTable(
  "billing_subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    provider: text("provider").$type<"creem" | "dodo">().notNull(),
    providerSubscriptionId: text("provider_subscription_id").notNull(),
    providerCustomerId: text("provider_customer_id"),
    plan: text("plan").$type<BillingPlan>().notNull(),
    currency: text("currency").$type<"USD" | "INR">().default("USD").notNull(),
    trialEndsAt: timestamp("trial_ends_at", { withTimezone: true }),
    /** The provider's word: active, on_hold, cancelled, expired, failed… */
    status: text("status").notNull(),
    currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
    cancelAtPeriodEnd: boolean("cancel_at_period_end").default(false).notNull(),
    testMode: boolean("test_mode").default(false).notNull(),
    createdAt: now(),
    updatedAt: updated(),
  },
  (t) => ({
    providerIdx: uniqueIndex("billing_subscriptions_provider_idx").on(t.provider, t.providerSubscriptionId),
    orgIdx: index("billing_subscriptions_org_idx").on(t.organizationId, t.updatedAt),
    currencyCheck: check("billing_subscriptions_currency_check", sql`currency = 'USD' or (currency = 'INR' and provider = 'dodo' and plan in ('plus','freelancer'))`),
    providerCheck: check("billing_subscriptions_provider_check", sql`provider in ('creem','dodo')`),
    planCheck: check("billing_subscriptions_plan_check", sql`plan in ('plus','freelancer','pro','business','scale')`),
  }),
);

/** Scheduled public observations only. One immutable check per route and UTC slot. */
export const pricingWindows = pgTable("pricing_windows", {
  id: uuid("id").primaryKey().defaultRandom(),
  routeKey: text("route_key").notNull(),
  slot: timestamp("slot",{withTimezone:true}).notNull(),
  capturedAt: timestamp("captured_at",{withTimezone:true}).notNull(),
  payload: jsonb("payload").notNull(),
  signals: jsonb("signals").notNull(),
}, t=>({
  slotKey: uniqueIndex("pricing_windows_route_slot").on(t.routeKey,t.slot),
  clock: index("pricing_windows_clock").on(t.slot),
  captured: index("pricing_windows_captured").on(t.capturedAt),
}));

/** Company costs and volume are scoped to approved workspaces. */
export const pricingPortfolios = pgTable("pricing_portfolios", {
  organizationId: uuid("organization_id").primaryKey().references(()=>organizations.id,{onDelete:"cascade"}),
  revision: integer("revision").notNull(),
  editorId: uuid("editor_id").notNull(),
  confirmedAt: timestamp("confirmed_at",{withTimezone:true}).defaultNow().notNull(),
  policies: jsonb("policies").notNull(),
},t=>({
  revisionCheck:check("pricing_portfolios_revision_check",sql`${t.revision} > 0`),
  policiesCheck:check("pricing_portfolios_policies_check",sql`jsonb_typeof(${t.policies}) = 'array' AND jsonb_array_length(${t.policies}) <= 150`),
}));

export const pricingTrials = pgTable("pricing_trials", {
  id: uuid("id").primaryKey().defaultRandom(),
  organizationId: uuid("organization_id").notNull().references(()=>organizations.id,{onDelete:"cascade"}),
  authorId: uuid("author_id").notNull(),
  captureId: uuid("capture_id").notNull().references(()=>pricingWindows.id),
  policyKey: text("policy_key").notNull(),
  startedAt: timestamp("started_at",{withTimezone:true}).defaultNow().notNull(),
  baseline: jsonb("baseline").notNull(),
  measurement: jsonb("measurement"),
  measuredAt: timestamp("measured_at",{withTimezone:true}),
  measuredBy: uuid("measured_by"),
},t=>({
  history:index("pricing_trials_history").on(t.organizationId,t.startedAt,t.id),
  single:unique("pricing_trials_capture_policy").on(t.organizationId,t.captureId,t.policyKey),
  measured:check("pricing_trials_measured",sql`
    (${t.measurement} IS NULL AND ${t.measuredAt} IS NULL AND ${t.measuredBy} IS NULL)
    OR (${t.measurement} IS NOT NULL AND ${t.measuredAt} IS NOT NULL AND ${t.measuredBy} IS NOT NULL
      AND ${t.measuredAt} >= ${t.startedAt} + interval '720 hours')`),
}));

/** Explicit workspace submissions only. A completed review cannot be re-opened by the app. */
export const pricingReviews = pgTable("pricing_reviews", {
  id: uuid("id").primaryKey(),
  organizationId: uuid("organization_id").notNull().references(()=>organizations.id,{onDelete:"cascade"}),
  authorId: uuid("author_id").notNull(),
  captureId: uuid("capture_id").notNull().references(()=>pricingWindows.id),
  submittedAt: timestamp("submitted_at",{withTimezone:true}).defaultNow().notNull(),
  provider: text("provider").notNull(),
  action: text("action").notNull(),
  rationale: text("rationale").notNull(),
  assumptions: jsonb("assumptions").notNull(),
  summary: jsonb("summary").notNull(),
  reviewerId: uuid("reviewer_id"),
  outcome: text("outcome"),
  reviewedAt: timestamp("reviewed_at",{withTimezone:true}),
  comment: text("comment"),
}, t=>({
  queue:index("pricing_reviews_queue").on(t.organizationId,t.submittedAt,t.id),
  separation:check("pricing_reviews_separation",sql`
    (${t.reviewerId} IS NULL AND ${t.outcome} IS NULL AND ${t.reviewedAt} IS NULL AND ${t.comment} IS NULL)
    OR (${t.reviewerId} IS NOT NULL AND ${t.reviewerId} <> ${t.authorId} AND ${t.reviewedAt} IS NOT NULL
      AND ${t.comment} IS NOT NULL AND ${t.outcome} IS NOT NULL AND ${t.outcome} IN ('Approved','Declined'))`),
}));

/** Daily reservation bounds Exa spend even when scheduler invocations overlap. */
export const pricingSourceRuns = pgTable("pricing_source_runs", {
  day: text("day").primaryKey(),
  startedAt: timestamp("started_at",{withTimezone:true}).defaultNow().notNull(),
  requested: integer("requested").notNull(),
});

export const pricingSourceReads = pgTable("pricing_source_reads", {
  id: uuid("id").primaryKey().defaultRandom(),
  day: text("day").notNull().references(()=>pricingSourceRuns.day),
  url: text("url").notNull(),
  checkedAt: timestamp("checked_at",{withTimezone:true}).notNull(),
  reading: jsonb("reading").notNull(),
}, t=>({
  once: uniqueIndex("pricing_source_once").on(t.day,t.url),
  history: index("pricing_source_history").on(t.url,t.checkedAt),
}));

/** One recorded quote per provider, corridor, amount and UTC day, as Railor priced it. */
export const quoteSnapshots = pgTable(
  "quote_snapshots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    observedOn: date("observed_on").notNull(),
    sourceCurrency: text("source_currency").notNull(),
    destinationCurrency: text("destination_currency").notNull(),
    amount: numeric("amount", { precision: 18, scale: 2 }).notNull(),
    /** The customer profile the price was checked for: personal, freelancer or business. */
    profile: text("profile").default("personal").notNull(),
    providerSlug: text("provider_slug").notNull(),
    providerName: text("provider_name").notNull(),
    category: text("category"),
    basis: text("basis").notNull(),
    rate: numeric("rate", { precision: 24, scale: 10 }),
    fee: numeric("fee", { precision: 18, scale: 2 }),
    feeCurrency: text("fee_currency"),
    recipientAmount: numeric("recipient_amount", { precision: 20, scale: 2 }).notNull(),
    midMarketRate: numeric("mid_market_rate", { precision: 24, scale: 10 }),
    sourceUrl: text("source_url"),
    observedAt: timestamp("observed_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    dayIdx: uniqueIndex("quote_snapshots_day_idx").on(t.sourceCurrency, t.destinationCurrency, t.amount, t.profile, t.providerSlug, t.observedOn),
    pairIdx: index("quote_snapshots_pair_idx").on(t.sourceCurrency, t.destinationCurrency, t.profile, t.observedOn),
  }),
);

export type ProviderOfferKind = "fee_free" | "better_rate" | "bonus" | "other";
/** An offer a provider publishes, entered by an operator with the provider's page as its source. */
export const providerOffers = pgTable(
  "provider_offers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    providerSlug: text("provider_slug").notNull(),
    kind: text("kind").$type<ProviderOfferKind>().notNull(),
    headline: text("headline").notNull(),
    terms: text("terms").notNull(),
    sourceUrl: text("source_url").notNull(),
    sourceCurrency: text("source_currency"),
    destinationCurrency: text("destination_currency"),
    profiles: text("profiles").array(),
    newCustomersOnly: boolean("new_customers_only").default(true).notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    active: boolean("active").default(true).notNull(),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: now(),
    updatedAt: updated(),
  },
  (t) => ({ providerIdx: index("provider_offers_provider_idx").on(t.providerSlug, t.active) }),
);

export type DiscountKind = "percent" | "amount";
export type DiscountAppliesTo = "plan" | "top_up" | "any";
/** A discount code for Railor's own plans and top-ups. */
export const discountCodes = pgTable(
  "discount_codes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull(),
    description: text("description"),
    kind: text("kind").$type<DiscountKind>().notNull(),
    percentBps: integer("percent_bps"),
    amountOffCents: integer("amount_off_cents"),
    appliesTo: text("applies_to").$type<DiscountAppliesTo>().default("plan").notNull(),
    plans: text("plans").array(),
    cycles: integer("cycles").default(1).notNull(),
    maxRedemptions: integer("max_redemptions"),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    active: boolean("active").default(true).notNull(),
    dodoDiscountId: text("dodo_discount_id"),
    creemDiscountId: text("creem_discount_id"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: now(),
    updatedAt: updated(),
  },
  (t) => ({ codeIdx: uniqueIndex("discount_codes_code_idx").on(t.code) }),
);

export const discountRedemptions = pgTable(
  "discount_redemptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    discountCodeId: uuid("discount_code_id").notNull().references(() => discountCodes.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    checkoutId: uuid("checkout_id").notNull().references(() => billingCheckouts.id, { onDelete: "cascade" }),
    discountCents: integer("discount_cents").notNull(),
    createdAt: now(),
  },
  (t) => ({
    checkoutIdx: uniqueIndex("discount_redemptions_checkout_idx").on(t.checkoutId),
    codeIdx: index("discount_redemptions_code_idx").on(t.discountCodeId, t.organizationId),
  }),
);

export type QuoteSnapshot = typeof quoteSnapshots.$inferSelect;
export type ProviderOffer = typeof providerOffers.$inferSelect;
export type DiscountCode = typeof discountCodes.$inferSelect;

export type BillingCheckout = typeof billingCheckouts.$inferSelect;
export type BillingSubscription = typeof billingSubscriptions.$inferSelect;

export const schemaVersion = sql`3`;

/** Paid placement is confirmed by an operator and applies to one direction of a currency pair. */
export const providerPromotions = pgTable("provider_promotions", {
  id: uuid("id").defaultRandom().primaryKey(),
  providerSlug: text("provider_slug").notNull().references(() => providers.slug, { onDelete: "cascade" }),
  sourceCurrency: text("source_currency").notNull(),
  destinationCurrency: text("destination_currency").notNull(),
  paymentReference: text("payment_reference").notNull().unique(),
  paidUsdCents: integer("paid_usd_cents").notNull(),
  confirmedBy: uuid("confirmed_by").references(() => users.id, { onDelete: "set null" }),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }).defaultNow().notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
}, (t) => [
  index("provider_promotions_pair_idx").on(t.sourceCurrency, t.destinationCurrency, t.endsAt),
  check("provider_promotions_paid_usd_cents_check", sql`${t.paidUsdCents} > 0`),
  check("provider_promotions_ends_at_check", sql`${t.endsAt} > ${t.confirmedAt}`),
  check("provider_promotions_distinct_currencies", sql`${t.sourceCurrency} <> ${t.destinationCurrency}`),
  check("provider_promotions_reference_present", sql`length(btrim(${t.paymentReference})) > 0`),
]);

/**
 * An application (ChatGPT, Claude, an agent) that asks to use a workspace's
 * Railor tools on someone's behalf: OAuth 2.1 for the MCP endpoint. Clients
 * register themselves (RFC 7591) or are named by a metadata document URL.
 */
export const oauthClients = pgTable("oauth_clients", {
  /** `rlc_…` for a registered client, or the https URL of its metadata document. */
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  redirectUris: text("redirect_uris").array().notNull(),
  source: text("source").$type<"registered" | "metadata_document">().notNull(),
  createdAt: now(),
});

/** A one-time authorization code: stored hashed, valid for minutes, bound to the PKCE challenge. */
export const oauthCodes = pgTable(
  "oauth_codes",
  {
    codeHash: text("code_hash").primaryKey(),
    clientId: text("client_id").notNull().references(() => oauthClients.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    /** The workspace's identity key for this client: where usage is metered and where access is revoked. */
    apiKeyId: uuid("api_key_id").notNull().references(() => apiKeys.id, { onDelete: "cascade" }),
    redirectUri: text("redirect_uri").notNull(),
    codeChallenge: text("code_challenge").notNull(),
    scope: text("scope").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    createdAt: now(),
  },
  (t) => ({ expiryIdx: index("oauth_codes_expiry_idx").on(t.expiresAt) }),
);

/** Access and refresh tokens (hashed). Revoking the identity key, or the row, ends the grant. */
export const oauthTokens = pgTable(
  "oauth_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accessHash: text("access_hash").notNull(),
    refreshHash: text("refresh_hash").notNull(),
    clientId: text("client_id").notNull().references(() => oauthClients.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    apiKeyId: uuid("api_key_id").notNull().references(() => apiKeys.id, { onDelete: "cascade" }),
    scope: text("scope").notNull(),
    accessExpiresAt: timestamp("access_expires_at", { withTimezone: true }).notNull(),
    refreshExpiresAt: timestamp("refresh_expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: now(),
  },
  (t) => ({
    accessIdx: uniqueIndex("oauth_tokens_access_idx").on(t.accessHash),
    refreshIdx: uniqueIndex("oauth_tokens_refresh_idx").on(t.refreshHash),
    keyIdx: index("oauth_tokens_key_idx").on(t.apiKeyId),
  }),
);

/**
 * Provider news alerts: regulatory action, outages, shutdowns, licence and fee
 * changes found in the news. The news scan only ever writes drafts; an operator
 * approves one before it shows beside a provider's price. Scope (currencies,
 * countries) works like the hand-written compliance rules in @railor/core.
 */
export const providerAlerts = pgTable("provider_alerts", {
  id: uuid("id").primaryKey().defaultRandom(),
  providerSlug: text("provider_slug").notNull(),
  providerName: text("provider_name").notNull(),
  /** draft (found, unreviewed) · live (shown) · dismissed (not shown, kept for dedupe) · resolved (was live, over). */
  status: text("status").default("draft").notNull(),
  severity: text("severity").notNull(),
  kind: text("kind").notNull(),
  label: text("label").notNull(),
  title: text("title").notNull(),
  regime: text("regime").notNull(),
  detail: text("detail").notNull(),
  extra: text("extra"),
  currencies: jsonb("currencies").$type<string[]>().default([]).notNull(),
  countries: jsonb("countries").$type<string[]>().default([]).notNull(),
  sourceLabel: text("source_label").notNull(),
  sourceUrl: text("source_url").notNull(),
  sources: jsonb("sources").$type<Array<{ title: string; url: string; publisher: string | null; publishedAt: string | null; quote: string | null }>>().default([]).notNull(),
  /** Same provider, same kind of event, same ISO week: one alert, many sources. */
  fingerprint: text("fingerprint").notNull(),
  /** 0–100, the triage model's confidence that the articles describe this event. */
  confidence: integer("confidence").default(0).notNull(),
  eventDate: date("event_date"),
  foundAt: timestamp("found_at", { withTimezone: true }).defaultNow().notNull(),
  reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "set null" }),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  updatedAt: updated(),
}, (t) => ({
  fingerprintIdx: uniqueIndex("provider_alerts_fingerprint_idx").on(t.fingerprint),
  liveIdx: index("provider_alerts_status_idx").on(t.status, t.providerSlug),
  statusCheck: check("provider_alerts_status_check", sql`status in ('draft','live','dismissed','resolved')`),
  severityCheck: check("provider_alerts_severity_check", sql`severity in ('alert','caution')`),
  kindCheck: check("provider_alerts_kind_check", sql`kind in ('regulatory_action','outage','shutdown','license','fee_change','other')`),
}));

/** Every article the news scan has read, so a story is triaged (and paid for) once. */
export const providerNewsItems = pgTable("provider_news_items", {
  url: text("url").primaryKey(),
  title: text("title").notNull(),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  providerSlug: text("provider_slug"),
  alertId: uuid("alert_id").references(() => providerAlerts.id, { onDelete: "set null" }),
  relevant: boolean("relevant").default(false).notNull(),
  seenAt: timestamp("seen_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({ seenIdx: index("provider_news_items_seen_idx").on(t.seenAt) }));

/* -------------------------------------------------------------------------- */
/* Agent memory: every checked answer, what people said about it, and the     */
/* sourced facts it taught the agents.                                         */
/* -------------------------------------------------------------------------- */

export type AgentProductName = "metabolic" | "sunday";
export type AgentVote = "up" | "down";

/** One finished answer from Metabolic or Sunday. Its id is the request id the browser already holds. */
export const agentAnswers = pgTable(
  "agent_answers",
  {
    id: uuid("id").primaryKey(),
    organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    product: text("product").$type<AgentProductName>().notNull(),
    mode: text("mode").notNull(),
    question: text("question").notNull(),
    headline: text("headline").notNull(),
    answer: jsonb("answer").notNull(),
    /** Learnings the agent was given before it answered. */
    usedLearningIds: uuid("used_learning_ids").array().default(sql`'{}'::uuid[]`).notNull(),
    vote: text("vote").$type<AgentVote>(),
    /** The person marked a figure or fact as wrong. */
    flaggedWrong: boolean("flagged_wrong").default(false).notNull(),
    feedbackNote: text("feedback_note"),
    feedbackAt: timestamp("feedback_at", { withTimezone: true }),
    costUsd: numeric("cost_usd", { precision: 10, scale: 4 }),
    seconds: numeric("seconds", { precision: 8, scale: 1 }),
    createdAt: now(),
  },
  (t) => ({
    orgIdx: index("agent_answers_org_idx").on(t.organizationId, t.createdAt),
    feedbackIdx: index("agent_answers_feedback_idx").on(t.flaggedWrong, t.vote, t.createdAt),
    productCheck: check("agent_answers_product_check", sql`${t.product} in ('metabolic','sunday')`),
    voteCheck: check("agent_answers_vote_check", sql`${t.vote} is null or ${t.vote} in ('up','down')`),
  }),
);

export type AgentLearningStatus = "active" | "rejected";

/**
 * A sourced fact a checked answer established (a KYC time, a limit, a fee change, an enforcement
 * action), kept with the source text that proves it. Later questions on the same topic get it as
 * evidence, and its figures are still checked against that source text. Only public sources
 * (official pages and news) are kept, never the question or anything private to a workspace.
 */
export const agentLearnings = pgTable(
  "agent_learnings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** sha256 of the normalised statement, so the same fact found again is confirmed, not duplicated. */
    statementHash: text("statement_hash").notNull(),
    statement: text("statement").notNull(),
    /** Lower-case topic words: providers, currencies, rules. Retrieval matches on these. */
    keys: text("keys").array().default(sql`'{}'::text[]`).notNull(),
    sourceKind: text("source_kind").notNull(),
    sourceTitle: text("source_title").notNull(),
    sourceUrl: text("source_url"),
    sourceObservedAt: text("source_observed_at"),
    /** The source text the statement was checked against. Figures are re-checked against this. */
    excerpt: text("excerpt").notNull(),
    originAnswerId: uuid("origin_answer_id").references(() => agentAnswers.id, { onDelete: "set null" }),
    status: text("status").$type<AgentLearningStatus>().default("active").notNull(),
    /** Answers that established or confirmed it, minus answers marked wrong while using it. */
    confirmations: integer("confirmations").default(1).notNull(),
    timesUsed: integer("times_used").default(0).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    lastConfirmedAt: timestamp("last_confirmed_at", { withTimezone: true }).defaultNow().notNull(),
    createdAt: now(),
  },
  (t) => ({
    hashIdx: uniqueIndex("agent_learnings_hash_idx").on(t.statementHash),
    statusIdx: index("agent_learnings_status_idx").on(t.status, t.expiresAt),
    statusCheck: check("agent_learnings_status_check", sql`${t.status} in ('active','rejected')`),
  }),
);

/** What a company asked Sunday to keep an eye on: itself, its rivals, and the corridors it sells. */
/** One payout partner a company uses on a corridor, and what it charges. */
export interface SundayPartner {
  from: string;
  to: string;
  name: string;
  /** Percentage fee, in basis points of the amount sent. */
  feeBps: number;
  /** Markup on the mid-market rate, in basis points. */
  fxMarkupBps: number;
  /** Flat fee per transfer, in the sending currency. */
  fixedFee: number;
  /** Amount sent through this partner each month, in the sending currency. */
  monthlyVolume: number;
  /** Typical transfer size, in the sending currency. */
  typicalAmount: number;
}

export const sundayWatches = pgTable(
  "sunday_watches",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    companySlug: text("company_slug").notNull(),
    companyName: text("company_name").notNull(),
    rivals: text("rivals").array().default(sql`'{}'::text[]`).notNull(),
    corridors: jsonb("corridors").$type<Array<{ from: string; to: string }>>().default([]).notNull(),
    profile: text("profile").default("business").notNull(),
    /** Smallest move, in basis points of the recipient amount, worth telling them about. */
    thresholdBps: integer("threshold_bps").default(10).notNull(),
    emailEnabled: boolean("email_enabled").default(true).notNull(),
    /** What the company pays its own payout partners, so Sunday can show what switching would save. */
    partners: jsonb("partners").$type<SundayPartner[]>().default([]).notNull(),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    lastRunOn: date("last_run_on"),
    createdAt: now(),
    updatedAt: updated(),
  },
  (t) => ({ orgIdx: uniqueIndex("sunday_watches_org_idx").on(t.organizationId) }),
);

export type SundayAlertKind = "price_move" | "new_leader" | "rank_change";

/** Something Sunday noticed in the daily prices and told the company about. */
export const sundayAlerts = pgTable(
  "sunday_alerts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    watchId: uuid("watch_id").notNull().references(() => sundayWatches.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
    observedOn: date("observed_on").notNull(),
    previousOn: date("previous_on").notNull(),
    kind: text("kind").$type<SundayAlertKind>().notNull(),
    providerSlug: text("provider_slug").notNull(),
    providerName: text("provider_name").notNull(),
    corridor: text("corridor").notNull(),
    amount: numeric("amount", { precision: 18, scale: 2 }).notNull(),
    beforeAmount: numeric("before_amount", { precision: 20, scale: 2 }),
    afterAmount: numeric("after_amount", { precision: 20, scale: 2 }),
    deltaBps: integer("delta_bps"),
    headline: text("headline").notNull(),
    detail: text("detail").notNull(),
    readAt: timestamp("read_at", { withTimezone: true }),
    emailedAt: timestamp("emailed_at", { withTimezone: true }),
    createdAt: now(),
  },
  (t) => ({
    uniqueIdx: uniqueIndex("sunday_alerts_unique_idx").on(t.watchId, t.observedOn, t.kind, t.providerSlug, t.corridor, t.amount),
    orgIdx: index("sunday_alerts_org_idx").on(t.organizationId, t.createdAt),
    kindCheck: check("sunday_alerts_kind_check", sql`${t.kind} in ('price_move','new_leader','rank_change')`),
  }),
);

export type AgentAnswerRow = typeof agentAnswers.$inferSelect;
export type AgentLearning = typeof agentLearnings.$inferSelect;
export type SundayWatch = typeof sundayWatches.$inferSelect;
export type SundayAlert = typeof sundayAlerts.$inferSelect;
