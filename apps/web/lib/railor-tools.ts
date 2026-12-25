import "server-only";
import { z } from "zod";
import {
  COUNTRY_TERMS,
  CustomerContext,
  complianceFor,
  isActionableCompleteQuote as isActionableCompleteQuoteCore,
  kycFor,
  loadChangeFeed,
  loadProviderBySlug,
  loadProviderInputs,
  loadProviderSummaries,
  loadReferenceData,
  searchCorridors,
  type ComplianceRoute,
  type PriceCheckResult,
  type PriceRow,
  type QuoteCompletenessInput,
} from "@railor/core";
import { CorridorQuery } from "@railor/types";
import { camelQuery } from "./api-auth";
import { runPriceCheck } from "./pricing";
import { priceStatus, providerIdentity } from "./price-display";
import { comparisonView, currentReference } from "./price-view";
import { calculatorReference } from "./comparison-options";
import { comparisonProviderSlug } from "./comparison-provider";
import { publicConversionRate } from "./public-conversion";
import { deliveryDuration, providerDelivery } from "./delivery-window";
import { CURRENCY_HOME_COUNTRY } from "./price-destination";
import { extractTransferLimits } from "./format-provider-facts";
import { providerFacts } from "./provider-facts";
import { camelTop } from "./v1";
import { indiaExchangeQuotes } from "./india-exchange-quotes";
import { stablecoinCashOutQuote } from "./stablecoin-cash-out-quotes";
import { liveEurcSwapQuote, liveStablecoinSwapQuote } from "./stablecoin-swap-quotes";
import { NETWORKS, TOKENS, isExchangeCashOutCurrency, networksFor, stablecoinRoutes, type Network, type Stablecoin } from "./stablecoin-routes";
import { safeLoadLiveAlerts } from "./agent/knowledge";
import { providerPrice } from "./provider-price";
import { hideDemoProvider } from "./demo-providers";

/** A provider as outside agents may see it: the seeded demo providers are synthetic, so in production they read as unknown. */
async function loadPublicProvider(slug: string) {
  const row = await loadProviderBySlug(slug);
  return row && !hideDemoProvider(row.provider.isDemo) ? row : null;
}

/**
 * Railor's read-only tools: what the MCP server offers to outside agents and
 * what Railor's own agent calls. Every result carries its source and when it
 * was observed, so an agent can tell a sourced fact from a guess.
 */

const CONTEXT_SCHEMA = {
  type: "object",
  description: "Who receives or sends. Without it prices are unscoped references, not eligible products.",
  properties: {
    profile: { type: "string", enum: ["business", "freelancer", "sole_proprietor", "personal"] },
    country: { type: "string", description: "ISO 3166-1 alpha-2 of the account holder, e.g. IN" },
    direction: { type: "string", enum: ["send", "receive"] },
    purpose: { type: "string", enum: ["services", "goods", "salary", "personal"] },
    payment_method: { type: "string", enum: ["local_bank", "wire", "card", "transfer_service"], description: "How the payer funds it, when receiving" },
  },
  required: ["profile", "country", "direction", "purpose"],
} as const;

/**
 * Every tool only reads: none sends, saves or moves anything. The annotations say so, which lets
 * Claude run them without asking each time (its connector directory requires a title and hint on each).
 */
export const RAILOR_TOOLS = [
  {
    name: "compare_prices",
    title: "Compare transfer prices",
    annotations: { title: "Compare transfer prices", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    description:
      "Compare what arrives through each provider for an amount, e.g. USD 1,700 to INR. Returns live & published quotes with exact fee breakdown, BPS cost vs mid-market, shortfall vs #1, funding rails, first-transfer offer flags, KYC approval times, active regulatory/FEMA alerts, and corridor coverage.",
    inputSchema: {
      type: "object",
      required: ["source_currency", "destination_currency", "amount"],
      properties: {
        source_currency: { type: "string", description: "ISO 4217, e.g. USD" },
        destination_currency: { type: "string", description: "ISO 4217, e.g. INR" },
        amount: { type: "number", description: "Amount in the source currency" },
        destination_country: { type: "string", description: "ISO 3166-1 alpha-2, when the currency is used in several countries" },
        include_market: { type: "boolean", description: "Also include dated consumer price observations" },
        fresh: { type: "boolean", description: "Bypass short-lived TTL caches and fetch live quotes directly from providers" },
        context: CONTEXT_SCHEMA,
      },
    },
  },
  {
    name: "stablecoin_offramps",
    title: "Stablecoin cash-out and swap routes",
    annotations: { title: "Stablecoin cash-out and swap routes", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    description:
      "Ways to turn USDT, USDC, or EURC on a given network into money in a bank (INR, EUR, USD, GBP, etc.) OR swap between USDC/USDT/EURC via live DEX quotes (Jupiter on Solana, KyberSwap on Ethereum/Base/Avalanche, including EURC→USDC and USDC→EURC): Indian exchanges with live sell prices after published fees and 1% TDS, compliance/ED alerts, plus collection and issuer routes. Railor never treats a stablecoin as 1 USD.",
    inputSchema: {
      type: "object",
      required: ["asset", "network", "amount"],
      properties: {
        asset: { type: "string", enum: ["USDT", "USDC", "EURC"] },
        network: { type: "string", description: `One of: ${Object.keys(NETWORKS).join(", ")}` },
        amount: { type: "number", description: "Amount of the stablecoin" },
        destination: { type: "string", description: "Bank currency (INR, EUR, USD, GBP, etc.) or swap token (EURC, USDC, USDT); default INR" },
      },
    },
  },
  {
    name: "check_provider_price",
    title: "Check one provider's price",
    annotations: { title: "Check one provider's price", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    description:
      "What arrives through one named provider for one amount, with its fee, rate and source. No ranking and no other providers; use compare_prices to compare several.",
    inputSchema: {
      type: "object",
      required: ["provider", "source_currency", "destination_currency", "amount"],
      properties: {
        provider: { type: "string", description: "Provider slug, e.g. wise" },
        source_currency: { type: "string", description: "ISO 4217, e.g. USD" },
        destination_currency: { type: "string", description: "ISO 4217, e.g. INR" },
        amount: { type: "number", description: "Amount in the source currency" },
        destination_country: { type: "string", description: "ISO 3166-1 alpha-2, when the currency is used in several countries" },
        fresh: { type: "boolean", description: "Bypass short-lived TTL caches and fetch live quotes directly from providers" },
        context: CONTEXT_SCHEMA,
      },
    },
  },
  {
    name: "search_corridors",
    title: "Search payment corridors",
    annotations: { title: "Search payment corridors", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    description:
      "Evaluate every mapped provider against a corridor (entity jurisdiction, asset, network, destination country/currency, rail). Returns a verdict, reason, confidence and evidence per provider.",
    inputSchema: {
      type: "object",
      properties: {
        entity_country: { type: "string", description: "ISO 3166-1 alpha-2 of the incorporating jurisdiction" },
        customer_type: { type: "string", enum: ["business", "individual"] },
        asset: { type: "string", description: "Stablecoin symbol, e.g. USDC" },
        network: { type: "string", description: "Blockchain slug, e.g. base" },
        destination_country: { type: "string" },
        destination_currency: { type: "string" },
        payment_method: { type: "string" },
        amount: { type: "number" },
      },
    },
  },
  {
    name: "check_eligibility",
    title: "Check provider eligibility",
    annotations: { title: "Check provider eligibility", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    description:
      "Check whether one named provider can serve a corridor, and explain precisely why or why not.",
    inputSchema: {
      type: "object",
      required: ["provider"],
      properties: {
        provider: { type: "string", description: "Provider slug" },
        entity_country: { type: "string" },
        customer_type: { type: "string" },
        asset: { type: "string" },
        network: { type: "string" },
        destination_country: { type: "string" },
        destination_currency: { type: "string" },
      },
    },
  },
  {
    name: "search_providers",
    title: "Search providers",
    annotations: { title: "Search providers", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    description: "List mapped providers, optionally filtered by product, asset or network.",
    inputSchema: {
      type: "object",
      properties: {
        product: { type: "string" },
        asset: { type: "string" },
        network: { type: "string" },
      },
    },
  },
  {
    name: "compare_providers",
    title: "Compare providers",
    annotations: { title: "Compare providers", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    description: "Compare up to four named payment providers by coverage, products and account requirements. Supply both currencies for published limits and delivery times. For the highest payout after fees, use compare_prices.",
    inputSchema: {
      type: "object",
      required: ["providers"],
      properties: {
        providers: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 4, description: "Provider names or slugs, e.g. Wise and Western Union" },
        source_currency: { type: "string", description: "Currency sent. Supply both currencies for published delivery times and limits." },
        destination_currency: { type: "string", description: "Currency received" },
      },
    },
  },
  {
    name: "get_provider_capabilities",
    title: "Get provider capabilities",
    annotations: { title: "Get provider capabilities", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    description: "Full normalized capability set for one provider, with evidence per claim.",
    inputSchema: {
      type: "object",
      required: ["provider"],
      properties: { provider: { type: "string" } },
    },
  },
  {
    name: "get_provider_changes",
    title: "Get provider changes",
    annotations: { title: "Get provider changes", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    description: "Reviewed changes and edited provider pages, newest first. Changes still awaiting review are left out.",
    inputSchema: {
      type: "object",
      properties: { provider: { type: "string" }, limit: { type: "number" } },
    },
  },
  {
    name: "get_kyb_requirements",
    title: "Get KYC/KYB requirements",
    annotations: { title: "Get KYC/KYB requirements", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    description: "Normalized KYC/KYB onboarding documents, exact approval times, and disclosed verification partners a provider publishes.",
    inputSchema: {
      type: "object",
      required: ["provider"],
      properties: {
        provider: { type: "string" },
        entity_country: { type: "string" },
        profile: { type: "string", enum: ["personal", "freelancer", "sole_proprietor", "business"] },
        direction: { type: "string", enum: ["send", "receive"] },
      },
    },
  },
  {
    name: "get_supported_countries",
    title: "List supported countries",
    annotations: { title: "List supported countries", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    description: "Countries indexed by Railor, with their default currency, verified domestic payment rails (named_rails), and the providers that reach them.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "get_supported_currencies",
    title: "List supported currencies",
    annotations: { title: "List supported currencies", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    description: "Fiat currencies and stablecoins indexed by Railor.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "convert_currency",
    title: "Check a currency conversion",
    annotations: { title: "Check a currency conversion", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    description: "Convert fiat currency at a sourced reference rate before fees. For example, how much is £500 in euros? Omit the amount to check one unit. For a provider payout after fees, use compare_prices.",
    inputSchema: {
      type: "object",
      required: ["source_currency", "destination_currency"],
      properties: {
        source_currency: { type: "string", description: "Three-letter currency code for the starting amount, e.g. GBP" },
        destination_currency: { type: "string", description: "Three-letter currency code for the result, e.g. EUR" },
        amount: { type: "number", description: "Amount in the source currency", default: 1, maximum: 10_000_000 },
      },
    },
  },
] as const;

export type RailorToolName = (typeof RAILOR_TOOLS)[number]["name"];
export const isRailorTool = (name: unknown): name is RailorToolName => RAILOR_TOOLS.some((t) => t.name === name);

const PriceArgs = z.object({
  sourceCurrency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "source_currency must be a 3-letter code"),
  destinationCurrency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "destination_currency must be a 3-letter code"),
  destinationCountry: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/).optional(),
  amount: z.coerce.number().positive("amount must be above zero").max(10_000_000),
  includeMarket: z.boolean().optional(),
  fresh: z.boolean().optional(),
  context: z.record(z.string(), z.unknown()).optional(),
});

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * True when a quote carries an actionable all-in payout (live fee + live rate +
 * live recipient amount, or a complete published/exact quote). Delegates to the
 * shared `@railor/core` completeness rule so MCP, API, and UI agree.
 */
export function isActionableCompleteQuote(r: QuoteCompletenessInput): boolean {
  return isActionableCompleteQuoteCore(r);
}

/** A tool answer an agent should treat as an error (isError: true) rather than data. */
export class ToolError extends Error {}

const snakeName = (name: string) => name.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);

/** Reads a corridor from tool arguments, naming the field to correct. */
function corridorArgs(args: Record<string, unknown>) {
  const upper = (value: unknown) => typeof value === "string" ? value.trim().toUpperCase() : value;
  const query = camelQuery(args);
  for (const field of ["entityCountry", "destinationCountry", "destinationCurrency", "sourceAsset"]) {
    if (query[field] !== undefined) query[field] = upper(query[field]);
  }
  const parsed = CorridorQuery.safeParse(query);
  if (parsed.success) return parsed.data;
  const issue = parsed.error.issues[0];
  const field = String(issue?.path[0] ?? "");
  // The tools call these two by shorter names than the query they fill.
  const shown = { sourceAsset: "asset", sourceNetwork: "network" }[field] ?? snakeName(field);
  throw new ToolError(`${shown || "arguments"}: ${issue?.message ?? "check the value"}`);
}

function providerArg(args: Record<string, unknown>) {
  const slug = typeof args.provider === "string" ? args.provider.trim().toLowerCase() : "";
  if (!slug) throw new ToolError("provider is required, e.g. wise. Use search_providers to find a slug.");
  return slug;
}

// A provider's general guide can include examples and caps for unrelated currencies.
function routeLimits(lines: string[], route: { from: string; to: string; amount?: number }) {
  const summary = extractTransferLimits(lines, route);
  const applies = (point: typeof summary.min) =>
    !point?.currency || point.currency === route.from || point.currency === route.to;
  return {
    min: applies(summary.min) ? summary.min : null,
    max: applies(summary.max) ? summary.max : null,
    status: applies(summary.min) && applies(summary.max) ? summary.status : null,
  };
}

/** Published terms can exist before the capability directory has a profile.
 * A timing or limit from a guide never proves eligibility or route support. */
function providerGuide(slug: string, route?: { from: string; to: string }) {
  const facts = route && providerFacts(slug, route);
  const limit = route && facts?.limits?.lines.length ? routeLimits(facts.limits.lines, route) : null;
  const delivery = deliveryDuration(facts?.delivery?.label) ?? null;
  const sources = [
    ...(limit?.min || limit?.max ? facts?.limits?.sources ?? [] : []),
    ...(delivery ? facts?.delivery?.sources ?? [] : []),
  ].filter(source => source.url.startsWith("https://"));
  return {
    delivery,
    ...(sources.length ? {
      reviewed_at: facts?.reviewedAt,
      sources: [...new Map(sources.map(source => [source.url, source])).values()],
    } : {}),
    transfer_limits: limit && (limit.min || limit.max) ? {
      min: limit.min?.formatted ?? null,
      max: limit.max ? limit.max.formatted + (limit.max.qualifier ? " " + limit.max.qualifier : "") : null,
    } : null,
  };
}

function priceArgs(args: Record<string, unknown>) {
  const parsed = PriceArgs.safeParse(camelTop(args));
  if (!parsed.success) throw new ToolError(parsed.error.issues[0]?.message ?? "Check the arguments.");
  const { context: rawContext, ...rest } = parsed.data;
  const context = rawContext ? CustomerContext.safeParse(camelTop(rawContext)) : null;
  if (context && !context.success) throw new ToolError(`context: ${context.error.issues[0]?.message ?? "check the fields"}`);
  if (rest.sourceCurrency === rest.destinationCurrency) throw new ToolError("Pick two different currencies.");
  return { rest, context };
}

/** Whether a comparison tool really returned a price; one that returned none is not billed. */
export function returnedPrice(result: unknown): boolean {
  const r = result as {
    prices?: { recipient_amount: number | null }[];
    dex_swap?: unknown;
    dex_eurc_swap?: unknown;
    bridge_dex_swap?: unknown;
    exchanges?: { status: string }[];
    cash_out?: { quote?: unknown; venues?: { quote?: unknown }[] };
  };
  return Boolean(
    r.prices?.some((price) => price.recipient_amount !== null) ||
    r.dex_swap ||
    r.dex_eurc_swap ||
    r.bridge_dex_swap ||
    r.exchanges?.some((quote) => quote.status === "priced") ||
    r.cash_out?.quote ||
    r.cash_out?.venues?.some((venue) => venue.quote),
  );
}

/** A fee table and the FX rate used with it have different dates. */
function fxEvidence(row: PriceRow) {
  const rate = row.rateSource;
  return rate ? { rate_source: { label: rate.label, url: rate.url, observed_at: rate.observedAt } } : {};
}

function sourcedSchedule(row: PriceRow, now: number) {
  // comparisonView already checks the age of the FX observation, requested
  // amount, currency pair and cost completeness. Only admit dated fee evidence.
  return row.basis === "published" && (row.profileAssessment?.status === "documented" || row.profileAssessment?.status === "unconfirmed") &&
    row.profileAssessment.priceApplicable === true && !!row.rateSource?.label &&
    row.rateSource.url?.startsWith("https://") && row.source?.url?.startsWith("https://") &&
    Date.parse(row.observedAt) <= now && isActionableCompleteQuote(row);
}

/**
 * A short answer in three lists that must not be mixed: quotes collected for this transfer, totals worked out
 * from a provider's published fees, and references that may not apply to this customer. Receiving into India is
 * priced almost entirely from published fees, so without them that comparison would come back empty.
 * Reuses the website's amount, freshness, promotion and profile checks.
 */
function compactPrices(result: PriceCheckResult, route: ComplianceRoute, alerts: Awaited<ReturnType<typeof safeLoadLiveAlerts>>) {
  const { input } = result;
  const now = Date.now();
  const { ranked, quotes } = comparisonView(result, now);
  const seen = new Set<string>();
  const QUOTED: readonly PriceRow["basis"][] = ["live_public", "exact"];
  function take(rows: PriceRow[], reference: boolean, bases = QUOTED) {
    return rows.flatMap(row => {
      const id = providerIdentity(row.providerSlug);
      if (seen.has(id) || !bases.includes(row.basis)) return [];
      if (row.basis === "published" && (reference || !sourcedSchedule(row, now))) return [];
      if (!row.source?.label || (!row.feeCurrency && (!reference || row.feeAmount != null)) ||
          row.rate == null || !Number.isFinite(row.rate) || row.rate <= 0) return [];
      const compliance = complianceFor(row.providerSlug, route, alerts);
      if (compliance?.status === "alert") return [];
      seen.add(id);
      const status = priceStatus(row);
      return [{
        provider: row.providerSlug,
        provider_name: row.providerName,
        product: row.product?.label,
        basis: row.basis,
        recipient_amount: row.recipientAmount,
        fee_amount: row.feeAmount,
        fee_currency: row.feeCurrency,
        rate: row.rate,
        ...fxEvidence(row),
        ...(row.basis === "published" && { estimate: true, fee_schedule_verified_at: row.observedAt }),
        delivery: deliveryDuration(providerDelivery(row)) ?? null,
        ...(reference && { missing: row.missing ?? [], costs_confirmed: false }),
        pay_in: row.observedMethods?.payIn ?? row.fundingLabel ?? null,
        pay_out: row.observedMethods?.payOut ?? null,
        eligibility: row.profileAssessment?.status ?? null,
        needs_confirmation: reference || row.profileAssessment?.status !== "documented",
        price_status: reference ? {
          kind: "confirm", label: "Public reference",
          reason: input.context ? status.reason : "No customer profile supplied. Confirm eligibility and the final payout.",
        } : status,
        caution: compliance?.status === "caution" ? compliance.title : undefined,
        source: row.source,
        observed_at: row.observedAt,
        expires_at: row.expiresAt ?? null,
      }];
    });
  }
  const applicable = input.context ? ranked.filter(row => row.profileAssessment?.priceApplicable) : [];
  const prices = take(applicable, false);
  const published = take(applicable, false, ["published"]);
  const references = take((input.context
    ? quotes.filter(row => calculatorReference(row, input, now))
    : ranked.filter(row => row.basis === "live_public")
  ).sort((a, b) => a.providerName.localeCompare(b.providerName)), true);
  const benchmark = currentReference(result.reference, now);
  const limits = result.unavailable?.filter(item => item.amountLimit)
    .map(item => ({ provider: item.providerSlug, limit: item.amountLimit, reason: item.reason }));
  return {
    view: "compact",
    ...(limits?.length ? { amount_limits: limits } : {}),
    reference: benchmark ? { rate: benchmark.rate, mid_market_value: round2(input.amount * benchmark.rate),
      source: benchmark.source, source_url: benchmark.sourceUrl, observed_at: benchmark.observedAt,
      published_on: benchmark.publishedOn, before_fees: true } : null,
    source_currency: input.sourceCurrency,
    destination_currency: input.destinationCurrency,
    destination_country: input.destinationCountry ?? null,
    amount: input.amount,
    scope: input.context ? "profile_specific" : "unscoped_reference",
    prices: prices.slice(0, 8),
    published_prices: published.slice(0, 8),
    references: references.slice(0, 8),
    total_prices: prices.length,
    total_published_prices: published.length,
    total_references: references.length,
    ...(prices.length + published.length + references.length ? {} : {
      note: "Railor has no complete price for this customer and transfer. Use view=full for partial prices and what each one is missing.",
    }),
    generated_at: result.generatedAt,
  };
}

export async function callRailorTool(name: RailorToolName, args: Record<string, unknown>, ctx: { organizationId: string | null; paidWork?: boolean }) {
  switch (name) {
    case "convert_currency": {
      const parsed = PriceArgs.pick({ sourceCurrency: true, destinationCurrency: true })
        .extend({ amount: z.number().positive().max(10_000_000).default(1) }).safeParse(camelTop(args));
      if (!parsed.success) throw new ToolError("Use two fiat currency codes and a positive amount up to 10 million.");
      const { sourceCurrency: from, destinationCurrency: to, amount } = parsed.data;
      if (from === to || !Object.hasOwn(CURRENCY_HOME_COUNTRY, from) || !Object.hasOwn(CURRENCY_HOME_COUNTRY, to)) {
        throw new ToolError("Pick two different supported fiat currencies.");
      }
      const benchmark = await publicConversionRate(from, to);
      if (!benchmark) throw new ToolError("No current currency reference is available for this pair.");
      return {
        source_currency: from, destination_currency: to, amount, rate: benchmark.rate,
        converted_amount: Number((amount * benchmark.rate).toPrecision(12)), before_fees: true,
        source: benchmark.source, source_url: benchmark.sourceUrl, observed_at: benchmark.observedAt,
        published_on: benchmark.publishedOn ?? null, basis: benchmark.publishedOn ? "daily_reference" : "mid_market",
      };
    }
    case "check_provider_price": {
      const provider = String(args.provider ?? "").trim().toLowerCase();
      if (!provider) throw new ToolError("provider is required, e.g. wise.");
      const { rest, context } = priceArgs(args);
      const { fresh, ...priceInput } = rest;
      const input = { ...priceInput, ...(context?.success ? { context: context.data } : {}) };
      return fresh ? providerPrice(ctx.organizationId, provider, input, { fresh: true }) : providerPrice(ctx.organizationId, provider, input);
    }

    case "compare_prices": {
      if (args.view !== undefined && args.view !== "full" && args.view !== "compact") {
        throw new ToolError("view must be compact or full.");
      }
      const { rest, context } = priceArgs(args);
      const { fresh, ...priceInput } = rest;
      const opts = { paidWork: ctx.paidWork ?? true, ...(fresh && { fresh }), ...(args.view === "compact" && { compact: true }) };
      const [result, liveAlerts] = await Promise.all([
        runPriceCheck(ctx.organizationId, { ...priceInput, ...(context?.success ? { context: context.data } : {}) }, opts),
        safeLoadLiveAlerts(),
      ]);
      const now = Date.now();
      const benchmark = currentReference(result.reference, now);
      const midMarketValue = benchmark ? round2(result.input.amount * benchmark.rate) : null;
      const complianceRoute: ComplianceRoute = {
        from: result.input.sourceCurrency,
        to: result.input.destinationCurrency,
        ...(context?.success && context.data.direction === "send" ? { sourceCountry: context.data.country } : {}),
        ...(result.input.destinationCountry ? { destinationCountry: result.input.destinationCountry } : {}),
      };
      if (args.view === "compact") return compactPrices(result, complianceRoute, liveAlerts);

      const view = comparisonView(result, now);
      const invalid = new Set([...view.stale, ...view.conflicted, ...view.mismatched]);
      const comparable = new Set<PriceRow>(view.ranked);
      const rawPrices = result.rows.filter(row => !invalid.has(row)).map((r) => {
        const compliance = complianceFor(r.providerSlug, complianceRoute, liveAlerts);
        const facts = providerFacts(r.providerSlug, {
          from: result.input.sourceCurrency,
          to: result.input.destinationCurrency,
        });
        const extractedLimits = facts?.limits?.lines.length
          ? routeLimits(facts.limits.lines, {
              from: result.input.sourceCurrency,
              to: result.input.destinationCurrency,
              amount: result.input.amount,
            })
          : null;
        const status = r.basis === "published" && !sourcedSchedule(r, now) && !r.partial
          ? { kind: "confirm" as const, label: "Confirm at provider", reason: "A documented fee and current exchange rate are required for this account." }
          : priceStatus(r);
        const costComplete = isActionableCompleteQuote(r);
        // Never emit synthetic 0 bps / 0% cost on partial published schedules illustrated at mid-market!
        const isPartialMidMarketRef = r.basis === "published" && !costComplete;
        const costAmountDest =
          !isPartialMidMarketRef && midMarketValue !== null && r.recipientAmount !== null
            ? round2(midMarketValue - r.recipientAmount)
            : null;
        const exactBps =
          isPartialMidMarketRef
            ? null
            : midMarketValue !== null && midMarketValue > 0 && r.recipientAmount !== null
              ? round2(((midMarketValue - r.recipientAmount) / midMarketValue) * 10_000)
              : r.totalCostPct !== null
                ? round2(r.totalCostPct * 100)
                : null;
        const exactTotalCostPct =
          isPartialMidMarketRef
            ? null
            : r.totalCostPct !== null
              ? r.totalCostPct
              : exactBps !== null
                ? round2(exactBps / 100)
                : null;
        const feePctOfSend =
          r.feeAmount !== null &&
          r.feeCurrency?.toUpperCase() === result.input.sourceCurrency &&
          result.input.amount > 0
            ? Math.round((r.feeAmount / result.input.amount) * 100_000) / 1_000
            : null;
        return {
          provider: r.providerSlug,
          provider_name: r.providerName,
          product: r.product?.label ?? null,
          basis: r.basis,
          recipient_amount: r.recipientAmount,
          fee_amount: r.feeAmount,
          fee_currency: r.feeCurrency,
          fee_pct_of_send: feePctOfSend,
          fee_breakdown: r.feeBreakdown ?? null,
          rate: r.rate,
          total_cost_pct: exactTotalCostPct,
          bps: exactBps,
          cost_amount_destination: costAmountDest,
          shortfall_vs_best: r.shortfall ?? null,
          cost_complete: costComplete,
          needs_confirmation: status.kind === "confirm" || (!comparable.has(r) && status.kind !== "offer"),
          price_status: status,
          missing: r.missing ?? [],
          side: r.side ?? null,
          funding: r.fundingLabel ?? (r.paymentMethods?.length ? r.paymentMethods.join(", ") : null),
          is_first_transfer_offer: Boolean(r.publicOffer),
          offer_terms: r.publicOffer
            ? `${r.publicOffer.kind} (${r.publicOffer.fundingMethod} → ${r.publicOffer.payoutMethod})`
            : null,
          sender_country_restriction: r.senderCountry ?? null,
          tax_included: r.taxNote ?? r.taxIncluded ?? null,
          tax_detail: facts?.tax?.lines?.[0] ?? null,
          receipt: r.receipt ?? null,
          paperwork: facts?.paperwork?.lines?.[0] ?? null,
          limits: facts?.limits?.lines?.length ? facts.limits.lines.join(" ") : null,
          transfer_limits: extractedLimits && (extractedLimits.min || extractedLimits.max)
            ? {
                min: extractedLimits.min?.formatted ?? null,
                max: extractedLimits.max
                  ? `${extractedLimits.max.formatted}${extractedLimits.max.qualifier ? ` ${extractedLimits.max.qualifier}` : ""}`
                  : null,
                status: extractedLimits.status,
              }
            : null,
          eligibility: r.profileAssessment?.status ?? null,
          eligibility_note: r.profileAssessment?.reasons?.[0] ?? null,
          kyc: r.profileAssessment?.kyc
            ? {
                approval_time: r.profileAssessment.kyc.approvalTime?.label ?? null,
                verified_by: r.profileAssessment.kyc.verifiedBy ?? [],
                documents_count: r.profileAssessment.kyc.documents.length,
                documents: r.profileAssessment.kyc.documents.slice(0, 4),
              }
            : null,
          compliance: compliance
            ? { status: compliance.status, label: compliance.label, title: compliance.title, detail: compliance.status === "alert" ? compliance.detail : undefined }
            : null,
          delivery: deliveryDuration(providerDelivery(r) ?? facts?.delivery?.label) ?? null,
          ...fxEvidence(r),
          ...(r.basis === "published" && { estimate: true, fee_schedule_verified_at: r.observedAt }),
          delivery_detail: facts?.delivery?.detail ?? null,
          notes: r.notes.slice(0, 3),
          observed_at: r.observedAt || null,
          source: r.source,
        };
      });

      // A calculator can disclose every fee without confirming that its
      // business product applies. Preserve the evidence but exclude its rank.
      // Multiple products for one company do not count as competing providers.
      // Preserve every valid product below, but rank each provider only once.
      const identities = new Set<string>();
      const nonPromoComplete = rawPrices
        .filter(p => p.cost_complete && !p.needs_confirmation && p.price_status.kind === "comparable" &&
          p.basis !== "market_estimate" && p.recipient_amount !== null && p.compliance?.status !== "alert")
        .sort((a, b) => (b.recipient_amount ?? 0) - (a.recipient_amount ?? 0) || a.provider_name.localeCompare(b.provider_name))
        .filter(p => {
          const id = providerIdentity(p.provider);
          if (identities.has(id)) return false;
          identities.add(id);
          return true;
        });
      const bestNonPromo = nonPromoComplete[0] ?? null;
      const runnerUp = nonPromoComplete[1] ?? null;
      const bestSummary = bestNonPromo ? {
        provider: bestNonPromo.provider, provider_name: bestNonPromo.provider_name,
        basis: bestNonPromo.basis, recipient_amount: bestNonPromo.recipient_amount, bps: bestNonPromo.bps,
      } : null;
      const nonPromoRanks = new Map(nonPromoComplete.map((p, idx) => [p, idx + 1]));
      const rawSubject = typeof args.subject_provider === "string" ? args.subject_provider.trim() : "";
      const normKey = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
      const subjectNeedle = normKey(rawSubject);
      const subjectRow = subjectNeedle
        ? nonPromoComplete.find(p => normKey(p.provider) === subjectNeedle || normKey(p.provider_name) === subjectNeedle)
        : null;

      const prices = rawPrices
        .map((p) => {
          const rankNonPromo = nonPromoRanks.get(p) ?? null;
          const shortfall = rankNonPromo && bestNonPromo?.recipient_amount != null && p.recipient_amount !== null
            ? round2(Math.max(0, bestNonPromo.recipient_amount - p.recipient_amount)) : null;
          const bpsGap = rankNonPromo && bestNonPromo?.bps != null && p.bps !== null
            ? round2(p.bps - bestNonPromo.bps) : null;
          const aheadOfRunnerUp = p === bestNonPromo && runnerUp?.recipient_amount != null && p.recipient_amount != null
            ? round2(p.recipient_amount - runnerUp.recipient_amount) : null;
          const deltaVsSubjectAmt =
            rankNonPromo && subjectRow && subjectRow.recipient_amount !== null && p.recipient_amount !== null && p.provider !== subjectRow.provider
              ? round2(p.recipient_amount - subjectRow.recipient_amount)
              : null;
          const deltaVsSubjectBps =
            rankNonPromo && subjectRow && subjectRow.bps !== null && p.bps !== null && p.provider !== subjectRow.provider
              ? round2(subjectRow.bps - p.bps)
              : null;
          return {
            ...p,
            shortfall_vs_best: shortfall,
            rank_non_promo: rankNonPromo,
            shortfall_vs_best_non_promo: shortfall,
            bps_vs_best_non_promo: bpsGap,
            shortfall_vs_best_direct: shortfall,
            bps_vs_best_direct: bpsGap,
            ...(aheadOfRunnerUp !== null ? { ahead_of_runner_up_amount: aheadOfRunnerUp } : {}),
            ...(deltaVsSubjectAmt !== null
              ? {
                  delta_vs_subject_amount: deltaVsSubjectAmt,
                  abs_delta_vs_subject_amount: round2(Math.abs(deltaVsSubjectAmt)),
                }
              : {}),
            ...(deltaVsSubjectBps !== null
              ? {
                  delta_vs_subject_bps: deltaVsSubjectBps,
                  abs_delta_vs_subject_bps: round2(Math.abs(deltaVsSubjectBps)),
                }
              : {}),
          };
        })
        .sort((a, b) => {
          // Order: complete compliant direct > complete compliant market_estimate > live rate-only > partial published > ineligible/null
          const rankTier = (x: typeof rawPrices[number]) => {
            if (x.recipient_amount === null || x.eligibility === "not_supported") return 5;
            if (x.compliance?.status === "alert") return 4;
            if (x.cost_complete && !x.needs_confirmation && x.basis !== "market_estimate") return x.price_status.kind === "offer" ? 1 : 0;
            if (x.cost_complete && x.basis === "market_estimate") return 2;
            if (x.basis === "live_public") return 3;
            return 4;
          };
          return rankTier(a) - rankTier(b) || (b.recipient_amount ?? 0) - (a.recipient_amount ?? 0);
        });

      const excludedPromos = rawPrices
        .filter((p) => p.is_first_transfer_offer)
        .map((p) => ({ provider: p.provider, provider_name: p.provider_name, recipient_amount: p.recipient_amount, offer_terms: p.offer_terms }));
      const excludedPartial = rawPrices
        .filter((p) => !p.cost_complete)
        .map((p) => ({ provider: p.provider, provider_name: p.provider_name, missing: p.missing }));

      return {
        source_currency: result.input.sourceCurrency,
        destination_currency: result.input.destinationCurrency,
        amount: result.input.amount,
        destination_country: result.input.destinationCountry ?? null,
        scope: context?.success ? "profile_specific" : "unscoped_reference",
        reference: benchmark
          ? {
              rate: benchmark.rate,
              mid_market_value: midMarketValue,
              source: benchmark.source,
              source_url: benchmark.sourceUrl,
              observed_at: benchmark.observedAt,
              published_on: benchmark.publishedOn,
              before_fees: true,
            }
          : null,
        benchmarks: {
          best_non_promo: bestSummary,
          best_direct_non_promo: bestSummary,
          ...(subjectRow
            ? {
                subject_standing: {
                  provider: subjectRow.provider,
                  provider_name: subjectRow.provider_name,
                  rank_non_promo: nonPromoRanks.get(subjectRow) ?? null,
                  recipient_amount: subjectRow.recipient_amount,
                  bps: subjectRow.bps,
                  gap_to_best_direct_amount:
                    bestNonPromo?.recipient_amount != null && subjectRow.recipient_amount != null
                      ? round2(bestNonPromo.recipient_amount - subjectRow.recipient_amount)
                      : null,
                  gap_to_best_direct_bps:
                    bestNonPromo?.bps != null && subjectRow.bps != null ? round2(subjectRow.bps - bestNonPromo.bps) : null,
                },
              }
            : {}),
          excluded_first_transfer_promos: excludedPromos,
          excluded_partial_references: excludedPartial,
        },
        prices,
        promotions: result.promotions?.offers?.slice(0, 5) ?? [],
        unavailable: result.unavailable.slice(0, 15).map((u) => ({ provider: u.providerSlug, provider_name: u.providerName, reason: u.reason })),
        market_coverage_highlights: (result.marketCoverage?.providers ?? [])
          .filter((m) => m.routeMatch || m.feeHighlight)
          .slice(0, 10)
          .map((m) => ({
            provider: m.providerSlug,
            name: m.providerName,
            category: m.category,
            route_match: Boolean(m.routeMatch),
            fee_highlight: m.feeHighlight ?? null,
            status: m.pricingStatus?.label ?? null,
          })),
        generated_at: result.generatedAt,
      };
    }

    case "stablecoin_offramps": {
      const asset = String(args.asset ?? "").toUpperCase();
      const network = String(args.network ?? "").toLowerCase();
      const amount = Number(args.amount);
      const destination = String(args.destination ?? (asset === "EURC" ? "USDC" : "INR")).toUpperCase();
      if (asset !== "USDT" && asset !== "USDC" && asset !== "EURC") throw new ToolError("asset must be USDT, USDC, or EURC.");
      if (!Object.hasOwn(NETWORKS, network)) throw new ToolError(`network must be one of: ${Object.keys(NETWORKS).join(", ")}.`);
      if (!(amount > 0) || amount > 10_000_000) throw new ToolError("amount must be above zero.");

      const issuedNetworks = asset === "EURC"
        ? (Object.keys(TOKENS.EURC.addresses) as Network[])
        : networksFor(asset as Stablecoin);
      if (!issuedNetworks.includes(network as Network)) {
        throw new ToolError(`${asset} isn't issued on ${network}. Try: ${issuedNetworks.join(", ")}.`);
      }

      // Live DEX stablecoin-to-stablecoin swap (USDC/USDT/EURC -> USDC/USDT; EURC -> EURC rejected)
      if (destination === "USDC" || destination === "USDT" || (asset === "EURC" && destination === "EURC")) {
        if (asset === destination) throw new ToolError(`Cannot swap ${asset} to ${destination}; choose a different destination token or bank currency.`);
        const targetToken = destination as "USDC" | "USDT";
        const swapQuote = await liveStablecoinSwapQuote(asset, targetToken, network as Network, amount).catch(() => null);
        return {
          asset,
          network,
          amount,
          destination: targetToken,
          dex_swap: swapQuote,
          note: swapQuote
            ? `Live ${swapQuote.dex} DEX swap quote on ${network}: ${amount} ${asset} → ${swapQuote.outAmount} ${targetToken} (effective rate ${swapQuote.effectiveRate}, price impact ${swapQuote.priceImpactPct ?? "unknown"}%). Never assume 1:1 parity.`
            : `No live ${asset} → ${targetToken} DEX liquidity route returned on ${network} right now.`,
        };
      }

      if (destination !== "INR" && destination !== "EURC" && !isExchangeCashOutCurrency(destination)) {
        throw new ToolError("destination must be INR, EURC, USDC, USDT, or a supported bank currency (EUR, USD, GBP, CAD, AUD, CHF, JPY, SGD, BRL, MXN, PHP, COP, NGN, ZAR, etc.).");
      }

      const enrichIndiaQuotes = (
        quotes: Awaited<ReturnType<typeof indiaExchangeQuotes>>["quotes"],
        alerts: Awaited<ReturnType<typeof safeLoadLiveAlerts>>,
      ) => {
        const withCompliance = quotes.map((q) => {
          const compliance = complianceFor(q.slug, { to: "INR", destinationCountry: "IN" }, alerts);
          const facts = providerFacts(q.slug, { from: asset, to: "INR" });
          const lim = facts?.limits?.lines.length
            ? routeLimits(facts.limits.lines, { from: asset, to: "INR", amount })
            : null;
          return {
            ...q,
            transfer_limits: lim && (lim.min || lim.max)
              ? {
                  min: lim.min?.formatted ?? null,
                  max: lim.max ? `${lim.max.formatted}${lim.max.qualifier ? ` ${lim.max.qualifier}` : ""}` : null,
                  status: lim.status,
                }
              : null,
            compliance: compliance
              ? { status: compliance.status, label: compliance.label, title: compliance.title, detail: compliance.status === "alert" ? compliance.detail : undefined }
              : null,
          };
        });
        const compliantPriced = withCompliance.filter(
          (q) => q.status === "priced" && q.breakdown && q.compliance?.status !== "alert",
        );
        const bestInBank = compliantPriced[0]?.breakdown?.inBank ?? null;
        const runnerUpInBank = compliantPriced[1]?.breakdown?.inBank ?? null;
        return withCompliance.map((q) => {
          const inBank = q.status === "priced" && q.breakdown ? q.breakdown.inBank : null;
          const isAlert = q.compliance?.status === "alert";
          return {
            ...q,
            shortfall_vs_best_inr: bestInBank !== null && inBank !== null ? round2(Math.max(0, bestInBank - inBank)) : null,
            ahead_of_runner_up_inr:
              !isAlert && bestInBank !== null && runnerUpInBank !== null && inBank === bestInBank
                ? round2(bestInBank - runnerUpInBank)
                : null,
          };
        });
      };

      const enrichCashOut = (
        cashOut: Awaited<ReturnType<typeof stablecoinCashOutQuote>>,
        dest: string,
        alerts: Awaited<ReturnType<typeof safeLoadLiveAlerts>>,
      ) => {
        const destCountry = dest === "EUR" ? undefined : CURRENCY_HOME_COUNTRY[dest];
        const venuesWithCompliance = (cashOut.venues ?? []).map((v) => {
          const compliance = complianceFor(
            v.slug,
            { to: dest, ...(destCountry ? { destinationCountry: destCountry } : {}) },
            alerts,
          );
          const facts = providerFacts(v.slug, { from: asset, to: dest });
          const limLines = [
            ...(v.minimum ? [`Minimum order ${v.minimum}.`] : []),
            ...(facts?.limits?.lines ?? []),
          ];
          const lim = limLines.length
            ? routeLimits(limLines, { from: asset, to: dest, amount })
            : null;
          return {
            ...v,
            transfer_limits: lim && (lim.min || lim.max)
              ? {
                  min: lim.min?.formatted ?? null,
                  max: lim.max ? `${lim.max.formatted}${lim.max.qualifier ? ` ${lim.max.qualifier}` : ""}` : null,
                  status: lim.status,
                }
              : null,
            compliance: compliance
              ? { status: compliance.status, label: compliance.label, title: compliance.title, detail: compliance.status === "alert" ? compliance.detail : undefined }
              : null,
          };
        });
        const compliantPriced = venuesWithCompliance.filter(
          (v) => v.quote !== null && v.compliance?.status !== "alert",
        );
        const bestVenue = compliantPriced[0] ?? null;
        const bestPayout = bestVenue?.quote?.payout ?? null;
        const runnerUpPayout = compliantPriced[1]?.quote?.payout ?? null;
        const enrichedVenues = venuesWithCompliance.map((v) => {
          if (!v.quote) return v;
          const totalFee = round2(v.quote.tradingFee + v.quote.withdrawalFee);
          const isAlert = v.compliance?.status === "alert";
          return {
            ...v,
            quote: {
              ...v.quote,
              totalFee,
            },
            total_fee_fiat: totalFee,
            shortfall_vs_best_fiat: bestPayout !== null ? round2(Math.max(0, bestPayout - v.quote.payout)) : null,
            ahead_of_runner_up_fiat:
              !isAlert && bestPayout !== null && runnerUpPayout !== null && v.quote.payout === bestPayout
                ? round2(bestPayout - runnerUpPayout)
                : null,
          };
        });
        const topQuote = bestVenue?.quote ?? (!venuesWithCompliance.length ? cashOut.quote : null);
        return {
          ...cashOut,
          quote: topQuote
            ? { ...topQuote, totalFee: round2(topQuote.tradingFee + topQuote.withdrawalFee) }
            : null,
          venues: enrichedVenues,
        };
      };

      // EURC -> fiat bank currency (e.g. EURC -> EUR, USD, GBP, INR):
      // Never force destination to "USDC"; surface Circle Mint (for EUR) plus live 2-hop EURC -> USDC -> fiat when available.
      if (asset === "EURC") {
        const [liveAlerts, bridgeSwap] = await Promise.all([
          safeLoadLiveAlerts(),
          liveStablecoinSwapQuote("EURC", "USDC", network as Network, amount).catch(() => null),
        ]);
        const issuerRedemption = destination === "EUR"
          ? {
              id: "circle-mint-eurc",
              provider: "Circle",
              slug: "circle",
              title: "Circle Mint EURC redemption",
              delivers: "EUR to a qualifying business bank account via SEPA / wire",
              price: "Price on request",
              priceNote: "Circle Mint redeems EURC directly for EUR for qualifying institutional accounts (KYB required). Railor never assumes retail 1:1 parity.",
              sourceUrl: "https://www.circle.com/circle-mint",
            }
          : null;

        let cashOut: ReturnType<typeof enrichCashOut> | null = null;
        let inrData: { reference: Awaited<ReturnType<typeof indiaExchangeQuotes>>["reference"]; exchanges: ReturnType<typeof enrichIndiaQuotes> } | null = null;
        if (bridgeSwap && bridgeSwap.outAmount > 0 && networksFor("USDC").includes(network as Network)) {
          if (destination === "INR") {
            const { quotes, reference } = await indiaExchangeQuotes("USDC", network as Network, bridgeSwap.outAmount);
            inrData = { reference, exchanges: enrichIndiaQuotes(quotes, liveAlerts) };
          } else if (isExchangeCashOutCurrency(destination)) {
            const rawCashOut = await stablecoinCashOutQuote(
              "USDC",
              network as Network,
              destination as Parameters<typeof stablecoinCashOutQuote>[2],
              bridgeSwap.outAmount,
            );
            cashOut = enrichCashOut(rawCashOut, destination, liveAlerts);
          }
        }
        return {
          asset,
          network,
          amount,
          destination,
          ...(issuerRedemption ? { issuer_redemption: issuerRedemption } : {}),
          bridge_dex_swap: bridgeSwap,
          ...(cashOut ? { cash_out: cashOut } : {}),
          ...(inrData ? { reference: inrData.reference, exchanges: inrData.exchanges } : {}),
          note: destination === "EUR"
            ? (bridgeSwap && cashOut?.quote
                ? `EURC can be redeemed for EUR directly via Circle Mint (qualifying institutions) or routed via ${bridgeSwap.dex} (${amount} EURC → ${bridgeSwap.outAmount} USDC) and cashed out to EUR on live exchange order books. Never assume 1:1 parity.`
                : "EURC can be redeemed for EUR directly via Circle Mint (qualifying institutions). No live 2-hop EURC → USDC → EUR order-book quote returned on this network right now.")
            : (bridgeSwap
                ? `Routed via live ${bridgeSwap.dex} DEX swap (${amount} EURC → ${bridgeSwap.outAmount} USDC) into ${destination} cash-out venues. Never assume 1:1 parity.`
                : `No live EURC → USDC bridge DEX swap returned on ${network} to price a ${destination} cash-out right now.`),
        };
      }

      const routes = stablecoinRoutes(
        asset as Stablecoin,
        network as Network,
        destination as Parameters<typeof stablecoinRoutes>[2],
        amount,
      );
      const wantDex = destination === "EURC" || destination === "EUR" || ["solana", "ethereum", "base", "avalanche"].includes(network);
      const [liveAlerts, dexEurcSwap] = await Promise.all([
        safeLoadLiveAlerts(),
        wantDex ? liveEurcSwapQuote(asset as Stablecoin, network as Network, amount).catch(() => null) : Promise.resolve(null),
      ]);

      if (destination === "EURC") {
        return { asset, network, amount, destination, dex_eurc_swap: dexEurcSwap, other_routes: routes };
      }

      if (destination === "INR") {
        const { quotes, reference } = await indiaExchangeQuotes(asset as Stablecoin, network as Network, amount);
        return {
          asset,
          network,
          amount,
          destination,
          reference,
          exchanges: enrichIndiaQuotes(quotes, liveAlerts),
          other_routes: routes,
          ...(dexEurcSwap ? { dex_eurc_swap: dexEurcSwap } : {}),
        };
      }

      const cashOut = await stablecoinCashOutQuote(
        asset as Stablecoin,
        network as Network,
        destination as Parameters<typeof stablecoinCashOutQuote>[2],
        amount,
      );
      return {
        asset,
        network,
        amount,
        destination,
        cash_out: enrichCashOut(cashOut, destination, liveAlerts),
        other_routes: routes,
        ...(dexEurcSwap ? { dex_eurc_swap: dexEurcSwap } : {}),
      };
    }

    case "search_corridors": {
      const query = corridorArgs(args);
      const result = await searchCorridors(query);
      return {
        query,
        providers_checked: result.providersChecked,
        counts: result.counts,
        results: result.results.map((r) => ({
          provider: r.provider.slug,
          name: r.provider.name,
          eligibility: r.eligibility,
          reason: r.reasons[0]?.message ?? null,
          also_true: r.reasons.flatMap((x) => x.alsoTrue),
          would_change: r.reasons.flatMap((x) => x.wouldChange),
          confidence: r.confidence,
          verified_at: r.lastVerifiedAt?.toISOString() ?? null,
          source: r.evidence[0]?.sourceUrl ?? null,
          source_type: r.evidence[0]?.sourceType ?? null,
        })),
      };
    }

    case "check_eligibility": {
      const slug = providerArg(args);
      const query = corridorArgs(args);
      const result = await searchCorridors(query);
      const match = result.results.find((r) => r.provider.slug === slug);
      if (!match) {
        if (!(await loadPublicProvider(slug))) throw new ToolError(`No provider "${slug}" in Railor. Use search_providers to find its slug.`);
        return { provider: slug, eligibility: "unknown", reason: "Railor has no mapped capability for this provider on this corridor." };
      }
      return {
        provider: slug,
        eligibility: match.eligibility,
        reasons: match.reasons,
        confidence: match.confidence,
        verified_at: match.lastVerifiedAt?.toISOString() ?? null,
        evidence: match.evidence.map((e) => ({
          source: e.sourceUrl,
          source_type: e.sourceType,
          verified_at: e.lastVerifiedAt,
          confidence: e.confidence,
        })),
      };
    }

    case "search_providers": {
      let providers = (await loadProviderSummaries()).filter((p) => !hideDemoProvider(p.isDemo));
      if (args.product) providers = providers.filter((p) => p.products.includes(String(args.product)));
      if (args.asset) providers = providers.filter((p) => p.assets.includes(String(args.asset)));
      if (args.network) providers = providers.filter((p) => p.networks.includes(String(args.network)));
      return {
        providers: providers.map((p) => ({
          slug: p.slug,
          name: p.name,
          category: p.category,
          products: p.products,
          assets: p.assets,
          networks: p.networks,
          verified_at: p.lastVerifiedAt?.toISOString() ?? null,
        })),
      };
    }

    case "compare_providers": {
      const requested = z.array(z.string()).min(1).max(4).safeParse(args.providers);
      if (!requested.success) throw new ToolError("Supply providers as a list of one to four names or slugs.");
      const slugs = [...new Set(requested.data.map(value => {
        const slug = comparisonProviderSlug(value);
        if (!slug) throw new ToolError("Use a provider name or slug, e.g. Western Union.");
        return slug;
      }))];
      const routeArgs = PriceArgs.pick({ sourceCurrency: true, destinationCurrency: true }).partial().safeParse(camelTop(args));
      if (!routeArgs.success) throw new ToolError("Use three-letter currency codes.");
      const { sourceCurrency: from, destinationCurrency: to } = routeArgs.data;
      if (!!from !== !!to || (from && from === to)) throw new ToolError("Supply both currencies or omit both.");
      const route = from && to ? { from, to } : undefined;
      const rows = await Promise.all(slugs.map((slug) => loadPublicProvider(slug)));
      const mapped = slugs.map((slug, i) => {
        const row = rows[i];
        const guide = providerGuide(slug, route);
        if (!row) {
          const name = guide.sources?.[0]?.label.split(" · ")[0]?.trim();
          if (!name) return null;
          return {
            slug, name, ...guide, profile_available: false,
            note: "Published provider guide only. Route support, account requirements and the final payout are unknown.",
          };
        }
        const supported = row.facets.filter(f => f.capability.availability === "supported");
        return {
          slug: row.provider.slug,
          name: row.provider.name,
          profile_available: true,
          products: row.products.map(p => p.product),
          entity_countries_supported: [...new Set(supported.flatMap(({ capability }) =>
            capability.entityCountry ? [capability.entityCountry] : []))],
          destinations: [...new Set(supported.flatMap(({ capability }) =>
            capability.destinationCountry && capability.destinationCurrency
              ? [capability.destinationCountry + ":" + capability.destinationCurrency] : []))],
          requirements: row.requirements.map(r => r.key),
          ...guide,
          has_api: row.provider.hasApi,
          has_sandbox: row.provider.hasSandbox,
          verified_at: row.provider.lastVerifiedAt?.toISOString() ?? null,
        };
      });
      const notFound = slugs.filter((_, i) => !mapped[i]);
      return {
        ...(route ? { source_currency: route.from, destination_currency: route.to } : {}),
        ...(notFound.length
          ? { not_found: notFound, note: "No profile or applicable guide was found. Try search_providers for names or compare_prices for a transfer amount." }
          : {}),
        providers: mapped.filter(Boolean),
      };
    }

    case "get_provider_capabilities": {
      const slug = providerArg(args);
      const row = await loadPublicProvider(slug);
      if (!row) throw new ToolError(`No provider "${slug}" in Railor. Use search_providers to find its slug.`);
      return {
        provider: row.provider.slug,
        capabilities: row.facets.map((f) => ({
          product: f.capability.product,
          entity_country: f.capability.entityCountry,
          customer_type: f.capability.customerType,
          asset: f.capability.sourceAsset,
          network: f.capability.sourceNetwork,
          destination_country: f.capability.destinationCountry,
          destination_currency: f.capability.destinationCurrency,
          payment_method: f.capability.paymentMethod,
          availability: f.capability.availability,
          note: f.capability.note,
          verified_at: f.capability.lastVerifiedAt?.toISOString() ?? null,
          source: f.evidence?.sourceUrl ?? null,
          confidence: f.evidence ? Number(f.evidence.confidence) : null,
        })),
      };
    }

    case "get_provider_changes": {
      const feed = await loadChangeFeed({
        providerSlugs: args.provider ? [providerArg(args)] : undefined,
        limit: Math.min(Math.max(Math.trunc(Number(args.limit ?? 20)) || 20, 1), 100),
        publishedOnly: true,
        excludeDemo: hideDemoProvider(true),
      });
      return {
        changes: feed.map(({ change, providerSlug }) => ({
          provider: providerSlug,
          kind: change.kind,
          field: change.field,
          previous_value: change.previousValue,
          current_value: change.currentValue,
          summary: change.summary,
          detected_at: change.detectedAt.toISOString(),
          confidence: Number(change.confidence),
          review_status: change.reviewStatus,
        })),
      };
    }

    case "get_kyb_requirements": {
      const slug = providerArg(args);
      const entity = args.entity_country ? String(args.entity_country).toUpperCase() : "IN";
      const profile = (typeof args.profile === "string" && ["personal", "freelancer", "sole_proprietor", "business"].includes(args.profile)
        ? args.profile
        : "business") as CustomerContext["profile"];
      const direction = (args.direction === "receive" ? "receive" : "send") as CustomerContext["direction"];

      const [row, publishedKyc] = await Promise.all([
        loadPublicProvider(slug).catch(() => null),
        Promise.resolve(kycFor(slug, { profile, country: entity, direction })),
      ]);
      if (!row && !publishedKyc) {
        throw new ToolError(`No provider "${slug}" in Railor. Use search_providers to find its slug.`);
      }
      return {
        provider: row?.provider.slug ?? slug,
        published_kyc: publishedKyc
          ? {
              applies_to: publishedKyc.appliesTo,
              country: publishedKyc.country ?? entity,
              match: publishedKyc.match,
              scope: publishedKyc.scope,
              approval_time: publishedKyc.approvalTime?.label ?? null,
              approval_detail: publishedKyc.approvalTime?.detail ?? null,
              verified_by: publishedKyc.verifiedBy ?? [],
              documents: publishedKyc.documents,
              documents_note: publishedKyc.documentsNote ?? null,
              source_url: publishedKyc.documentsUrl,
              reviewed_at: publishedKyc.reviewedAt,
            }
          : null,
        requirements: (row?.requirements ?? [])
          .filter((r) => !args.entity_country || !r.entityCountry || r.entityCountry === entity)
          .map((r) => ({
            key: r.key,
            label: r.label,
            kind: r.kind,
            mandatory: r.mandatory,
            note: r.note,
            entity_country: r.entityCountry,
            verified_at: r.lastVerifiedAt?.toISOString() ?? null,
          })),
      };
    }

    case "get_supported_countries": {
      const [{ countries, namedRails }, inputs] = await Promise.all([loadReferenceData(), loadProviderInputs()]);
      const reach = new Map<string, Set<string>>();
      for (const provider of inputs) {
        if (provider.isDemo) continue;
        for (const facet of provider.facets) {
          if (!facet.destinationCountry || (facet.availability !== "supported" && facet.availability !== "partial")) continue;
          if (!reach.has(facet.destinationCountry)) reach.set(facet.destinationCountry, new Set());
          reach.get(facet.destinationCountry)!.add(provider.slug);
        }
      }
      const hasRails = Array.isArray(namedRails) && namedRails.length > 0;
      const railsByCountry = new Map<string, Array<{ code: string; name: string; category: string }>>();
      for (const rail of namedRails ?? []) {
        const list = railsByCountry.get(rail.countryCode) ?? [];
        list.push({ code: rail.code, name: rail.name, category: rail.category });
        railsByCountry.set(rail.countryCode, list);
      }
      const defaultCcyByCode = new Map(COUNTRY_TERMS.map((term) => [term.code, term.defaultCurrency]));
      return {
        countries: countries.map((c) => {
          const providers = [...(reach.get(c.code) ?? [])].sort();
          return {
            code: c.code,
            name: c.name,
            region: c.region,
            provider_count: providers.length,
            providers,
            ...(hasRails
              ? {
                  default_currency: defaultCcyByCode.get(c.code) ?? null,
                  named_rails: railsByCountry.get(c.code) ?? [],
                }
              : {}),
          };
        }),
      };
    }

    case "get_supported_currencies": {
      const { currencies, assets } = await loadReferenceData();
      return {
        fiat: currencies.map((c) => ({ code: c.code, name: c.name })),
        stablecoins: assets.filter((a) => a.peggedTo).map((a) => ({ symbol: a.symbol, name: a.name, pegged_to: a.peggedTo })),
        // Indexed but not pegged to a currency (BTC, tokenised gold, yield-bearing tokens).
        other_assets: assets.filter((a) => !a.peggedTo).map((a) => ({ symbol: a.symbol, name: a.name })),
      };
    }

    default:
      throw new ToolError("Unknown tool.");
  }
}
