import "server-only";
import { z } from "zod";
import {
  CustomerContext,
  loadChangeFeed,
  loadProviderBySlug,
  loadProviderSummaries,
  loadReferenceData,
  searchCorridors,
} from "@railor/core";
import { CorridorQuery } from "@railor/types";
import { camelQuery } from "./api-auth";
import { runPriceCheck } from "./pricing";
import { camelTop } from "./v1";
import { indiaExchangeQuotes } from "./india-exchange-quotes";
import { stablecoinCashOutQuote } from "./stablecoin-cash-out-quotes";
import { NETWORKS, isCashOutCurrency, networksFor, stablecoinRoutes, type Network, type Stablecoin } from "./stablecoin-routes";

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

export const RAILOR_TOOLS = [
  {
    name: "compare_prices",
    description:
      "Compare what arrives through each provider for an amount, e.g. USD 1,700 to INR. Each row says what kind of number it is (exact account quote, live public quote, published fee schedule or market estimate), what it costs against the mid-market rate, what is still unknown, and its source.",
    inputSchema: {
      type: "object",
      required: ["source_currency", "destination_currency", "amount"],
      properties: {
        source_currency: { type: "string", description: "ISO 4217, e.g. USD" },
        destination_currency: { type: "string", description: "ISO 4217, e.g. INR" },
        amount: { type: "number", description: "Amount in the source currency" },
        destination_country: { type: "string", description: "ISO 3166-1 alpha-2, when the currency is used in several countries" },
        include_market: { type: "boolean", description: "Also include dated consumer price observations" },
        context: CONTEXT_SCHEMA,
      },
    },
  },
  {
    name: "stablecoin_offramps",
    description:
      "Ways to turn USDT or USDC on a given network into money in a bank: Indian exchanges with live sell prices after their published fees and 1% TDS, plus collection and issuer routes. Railor never treats a stablecoin as 1 USD.",
    inputSchema: {
      type: "object",
      required: ["asset", "network", "amount"],
      properties: {
        asset: { type: "string", enum: ["USDT", "USDC"] },
        network: { type: "string", description: `One of: ${Object.keys(NETWORKS).join(", ")}` },
        amount: { type: "number", description: "Amount of the stablecoin" },
        destination: { type: "string", description: "Bank currency, default INR" },
      },
    },
  },
  {
    name: "search_corridors",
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
    description: "Compare 2–4 providers across coverage, products, requirements and freshness.",
    inputSchema: {
      type: "object",
      required: ["providers"],
      properties: { providers: { type: "array", items: { type: "string" } } },
    },
  },
  {
    name: "get_provider_capabilities",
    description: "Full normalized capability set for one provider, with evidence per claim.",
    inputSchema: {
      type: "object",
      required: ["provider"],
      properties: { provider: { type: "string" } },
    },
  },
  {
    name: "get_provider_changes",
    description: "Detected changes for a provider, newest first, with review status.",
    inputSchema: {
      type: "object",
      properties: { provider: { type: "string" }, limit: { type: "number" } },
    },
  },
  {
    name: "get_kyb_requirements",
    description: "Normalized KYC/KYB requirements a provider publishes for onboarding.",
    inputSchema: {
      type: "object",
      required: ["provider"],
      properties: { provider: { type: "string" }, entity_country: { type: "string" } },
    },
  },
  {
    name: "get_supported_countries",
    description: "Countries indexed by Railor, with the providers that reach them.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "get_supported_currencies",
    description: "Fiat currencies and stablecoins indexed by Railor.",
    inputSchema: { type: "object", properties: {} },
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
  context: z.record(z.string(), z.unknown()).optional(),
});

/** A tool answer an agent should treat as an error (isError: true) rather than data. */
export class ToolError extends Error {}

export async function callRailorTool(name: RailorToolName, args: Record<string, unknown>, ctx: { organizationId: string | null }) {
  switch (name) {
    case "compare_prices": {
      const parsed = PriceArgs.safeParse(camelTop(args));
      if (!parsed.success) throw new ToolError(parsed.error.issues[0]?.message ?? "Check the arguments.");
      const { context: rawContext, ...rest } = parsed.data;
      const context = rawContext ? CustomerContext.safeParse(camelTop(rawContext)) : null;
      if (context && !context.success) throw new ToolError(`context: ${context.error.issues[0]?.message ?? "check the fields"}`);
      if (rest.sourceCurrency === rest.destinationCurrency) throw new ToolError("Pick two different currencies.");
      const result = await runPriceCheck(ctx.organizationId, { ...rest, ...(context?.success ? { context: context.data } : {}) });
      return {
        source_currency: result.input.sourceCurrency,
        destination_currency: result.input.destinationCurrency,
        amount: result.input.amount,
        destination_country: result.input.destinationCountry ?? null,
        scope: context?.success ? "profile_specific" : "unscoped_reference",
        reference: result.reference ? { rate: result.reference.rate, source: result.reference.source, observed_at: result.reference.observedAt } : null,
        prices: result.rows.map((r) => ({
          provider: r.providerSlug,
          provider_name: r.providerName,
          product: r.product?.label ?? null,
          basis: r.basis,
          recipient_amount: r.recipientAmount,
          fee_amount: r.feeAmount,
          fee_currency: r.feeCurrency,
          rate: r.rate,
          total_cost_pct: r.totalCostPct,
          cost_complete: !r.partial,
          missing: r.missing ?? [],
          side: r.side ?? null,
          tax_included: r.taxNote ?? r.taxIncluded ?? null,
          receipt: r.receipt ?? null,
          eligibility: r.profileAssessment?.status ?? null,
          delivery: r.delivery,
          observed_at: r.observedAt || null,
          source: r.source,
        })),
        unavailable: result.unavailable.map((u) => ({ provider: u.providerSlug, provider_name: u.providerName, reason: u.reason })),
        generated_at: result.generatedAt,
      };
    }

    case "stablecoin_offramps": {
      const asset = String(args.asset ?? "").toUpperCase();
      const network = String(args.network ?? "").toLowerCase();
      const amount = Number(args.amount);
      const destination = String(args.destination ?? "INR").toUpperCase();
      if (asset !== "USDT" && asset !== "USDC") throw new ToolError("asset must be USDT or USDC.");
      if (!Object.hasOwn(NETWORKS, network)) throw new ToolError(`network must be one of: ${Object.keys(NETWORKS).join(", ")}.`);
      if (!networksFor(asset as Stablecoin).includes(network as Network)) throw new ToolError(`${asset} isn't issued on ${network}. Try: ${networksFor(asset as Stablecoin).join(", ")}.`);
      if (!(amount > 0) || amount > 10_000_000) throw new ToolError("amount must be above zero.");
      if (destination !== "INR" && !isCashOutCurrency(destination)) throw new ToolError("destination must be INR or a supported bank currency.");
      const routes = stablecoinRoutes(asset as Stablecoin, network as Network, destination as Parameters<typeof stablecoinRoutes>[2], amount);
      if (destination === "INR") {
        const { quotes, reference } = await indiaExchangeQuotes(asset as Stablecoin, network as Network, amount);
        return { asset, network, amount, destination, reference, exchanges: quotes, other_routes: routes };
      }
      return { asset, network, amount, destination, cash_out: await stablecoinCashOutQuote(asset as Stablecoin, network as Network, destination as Parameters<typeof stablecoinCashOutQuote>[2], amount), other_routes: routes };
    }

    case "search_corridors": {
      const query = CorridorQuery.parse(camelQuery(args));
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
      const slug = String(args.provider ?? "");
      const query = CorridorQuery.parse(camelQuery(args));
      const result = await searchCorridors(query);
      const match = result.results.find((r) => r.provider.slug === slug);
      if (!match) {
        if (!(await loadProviderBySlug(slug))) throw new ToolError(`No provider "${slug}" in Railor. Use search_providers to find its slug.`);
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
      let providers = await loadProviderSummaries();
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
          is_demo_dataset: p.isDemo,
        })),
      };
    }

    case "compare_providers": {
      const slugs = (args.providers as string[]).slice(0, 4);
      const rows = await Promise.all(slugs.map((slug) => loadProviderBySlug(slug)));
      return {
        providers: rows.filter(Boolean).map((row) => ({
          slug: row!.provider.slug,
          name: row!.provider.name,
          products: row!.products.map((p) => p.product),
          entity_countries_supported: [
            ...new Set(
              row!.facets
                .filter((f) => f.capability.entityCountry && f.capability.availability === "supported")
                .map((f) => f.capability.entityCountry),
            ),
          ],
          destinations: [
            ...new Set(
              row!.facets
                .filter((f) => f.capability.destinationCountry)
                .map((f) => `${f.capability.destinationCountry}:${f.capability.destinationCurrency}`),
            ),
          ],
          requirements: row!.requirements.map((r) => r.key),
          has_api: row!.provider.hasApi,
          has_sandbox: row!.provider.hasSandbox,
          verified_at: row!.provider.lastVerifiedAt?.toISOString() ?? null,
        })),
      };
    }

    case "get_provider_capabilities": {
      const row = await loadProviderBySlug(String(args.provider ?? ""));
      if (!row) throw new ToolError(`No provider "${String(args.provider ?? "")}" in Railor. Use search_providers to find its slug.`);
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
        providerSlugs: args.provider ? [String(args.provider)] : undefined,
        limit: Number(args.limit ?? 20),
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
      const row = await loadProviderBySlug(String(args.provider ?? ""));
      if (!row) throw new ToolError(`No provider "${String(args.provider ?? "")}" in Railor. Use search_providers to find its slug.`);
      const entity = args.entity_country ? String(args.entity_country) : null;
      return {
        provider: row.provider.slug,
        requirements: row.requirements
          .filter((r) => !entity || !r.entityCountry || r.entityCountry === entity)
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
      const { countries } = await loadReferenceData();
      return { countries: countries.map((c) => ({ code: c.code, name: c.name, region: c.region })) };
    }

    case "get_supported_currencies": {
      const { currencies, assets } = await loadReferenceData();
      return {
        fiat: currencies.map((c) => ({ code: c.code, name: c.name })),
        stablecoins: assets.map((a) => ({ symbol: a.symbol, name: a.name, pegged_to: a.peggedTo })),
      };
    }

    default:
      throw new ToolError("Unknown tool.");
  }
}
