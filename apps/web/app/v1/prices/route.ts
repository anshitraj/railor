import { complianceFor, isActionableCompleteQuote, type ComplianceRoute } from "@railor/core";
import { ApiError, snake, type PublicApiContext } from "../../../lib/api-auth";
import { CURRENCY_HOME_COUNTRY } from "../../../lib/price-destination";
import { runPriceCheck } from "../../../lib/pricing";
import { PriceBody } from "../../../lib/provider-price";
import { ageSeconds, providerLink, summarizePrices } from "../../../lib/price-summary";
import { siteOrigin } from "../../../lib/seo";
import { camelTop, jsonBody, v1Route } from "../../../lib/v1";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const round2 = (value: number) => Math.round(value * 100) / 100;

function inferContextCountry(
  direction: string | undefined,
  sourceCurrency: string | undefined,
  destinationCurrency: string | undefined,
  destinationCountry: string | undefined,
): string | undefined {
  if (direction === "receive") {
    const dest = destinationCountry?.trim().toUpperCase();
    if (dest) return dest;
    const dstCcy = destinationCurrency?.trim().toUpperCase();
    return dstCcy ? CURRENCY_HOME_COUNTRY[dstCcy] : undefined;
  }
  const srcCcy = sourceCurrency?.trim().toUpperCase();
  return srcCcy ? CURRENCY_HOME_COUNTRY[srcCcy] : undefined;
}

/**
 * POST /v1/prices — { source_currency, destination_currency, amount, destination_country?, include_market?, context? }.
 * GET /v1/prices?from=USD&to=INR&amount=1000[&country=IN&profile=personal&sender_country=US] — the same, for agents and browsers.
 *
 * Free, with or without a key (a key raises the speed limits). Every row says where its number came
 * from (`basis`: exact | live_public | published | market_estimate); rows are ranked by recipient_amount,
 * incomplete-cost rows after complete ones. `summary` names the best complete everyday price in one sentence,
 * and `link` on each row is the provider's page for this transfer.
 */
export const POST = v1Route("/v1/prices", "POST", async (context, request) => {
  const raw = camelTop(await jsonBody(request));
  if (raw.context && typeof raw.context === "object" && !Array.isArray(raw.context)) {
    const ctx = camelTop(raw.context as Record<string, unknown>);
    const rawCountry = typeof ctx.country === "string" ? ctx.country.trim() : "";
    if (!rawCountry && typeof ctx.profile === "string" && typeof ctx.direction === "string" && typeof ctx.purpose === "string") {
      const inferred = inferContextCountry(
        ctx.direction,
        typeof raw.sourceCurrency === "string" ? raw.sourceCurrency : undefined,
        typeof raw.destinationCurrency === "string" ? raw.destinationCurrency : undefined,
        typeof raw.destinationCountry === "string" ? raw.destinationCountry : undefined,
      );
      if (inferred) ctx.country = inferred;
    }
    raw.context = ctx;
  }
  return priceCheck(context, PriceBody.parse(raw));
}, { anonymous: true });

export const GET = v1Route("/v1/prices", "GET", async (context, request) => {
  const query = new URL(request.url).searchParams;
  const pick = (...names: string[]) => names.map((name) => query.get(name)).find((value) => value !== null && value !== "") ?? undefined;
  const sourceCurrency = pick("from", "source_currency");
  const destinationCurrency = pick("to", "destination_currency");
  const destinationCountry = pick("country", "destination_country");
  const profile = pick("profile");
  const senderCountry = pick("sender_country", "country_of_sender");
  const direction = pick("direction") ?? "send";
  const paymentMethod = pick("payment_method");
  const resolvedCountry =
    senderCountry?.trim().toUpperCase() ||
    inferContextCountry(direction, sourceCurrency, destinationCurrency, destinationCountry) ||
    "";
  return priceCheck(context, PriceBody.parse({
    sourceCurrency,
    destinationCurrency,
    amount: pick("amount"),
    destinationCountry,
    ...(pick("include_market") ? { includeMarket: pick("include_market") === "true" } : {}),
    ...(profile ? { context: {
      profile,
      country: resolvedCountry,
      direction,
      purpose: pick("purpose") ?? (profile === "personal" ? "personal" : "services"),
      ...(paymentMethod ? { paymentMethod } : {}),
    } } : {}),
  }));
}, { anonymous: true });

type PriceInput = ReturnType<typeof PriceBody.parse>;

async function priceCheck(context: PublicApiContext, input: PriceInput) {
  if (input.sourceCurrency.toUpperCase() === input.destinationCurrency.toUpperCase()) throw new ApiError(400, "invalid_request", "Pick two different currencies.");
  // Google-grounded verification of each row is paid work: Business and Enterprise only.
  const result = await runPriceCheck(context.organizationId, input, { paidWork: context.verifiedChecks });
  const origin = siteOrigin();
  const transfer = { from: result.input.sourceCurrency, to: result.input.destinationCurrency, amount: result.input.amount };
  const page = new URLSearchParams({ from: transfer.from, to: transfer.to, amount: String(transfer.amount) });
  const now = Date.now();
  const summary = summarizePrices(result.rows, result.input, origin);
  const midMarketValue = result.reference ? round2(result.input.amount * result.reference.rate) : null;
  const complianceRoute: ComplianceRoute = {
    from: result.input.sourceCurrency,
    to: result.input.destinationCurrency,
    ...(result.input.context?.direction === "send" ? { sourceCountry: result.input.context.country } : {}),
    ...(result.input.destinationCountry ? { destinationCountry: result.input.destinationCountry } : {}),
  };
  return {
    body: {
      object: "price_check",
      source_currency: result.input.sourceCurrency,
      destination_currency: result.input.destinationCurrency,
      amount: result.input.amount,
      destination_country: result.input.destinationCountry ?? null,
      context: result.input.context ?? null,
      comparison_scope: input.context ? "profile_specific" : "unscoped_reference",
      warnings: input.context ? [] : ["No customer context supplied. Prices are unscoped references; supply context.profile, country, direction and purpose to compare eligible products."],
      summary,
      reference: result.reference ? { rate: result.reference.rate, source: result.reference.source, observed_at: result.reference.observedAt } : null,
      data: result.rows.map((r) => {
        const costComplete = isActionableCompleteQuote(r);
        const compliance = complianceFor(r.providerSlug, complianceRoute);
        const comparable = Boolean(
          input.context &&
          costComplete &&
          r.basis !== "market_estimate" &&
          !r.publicOffer &&
          compliance?.status !== "alert",
        );
        const isPartialMidMarketRef = r.basis === "published" && !costComplete;
        const bps =
          costComplete && !isPartialMidMarketRef && midMarketValue !== null && midMarketValue > 0 && r.recipientAmount !== null
            ? round2(((midMarketValue - r.recipientAmount) / midMarketValue) * 10_000)
            : costComplete && !isPartialMidMarketRef && typeof r.totalCostPct === "number" && Number.isFinite(r.totalCostPct)
              ? round2(r.totalCostPct * 100)
              : null;
        const totalCostPct =
          isPartialMidMarketRef
            ? null
            : typeof r.totalCostPct === "number" && Number.isFinite(r.totalCostPct)
              ? r.totalCostPct
              : bps !== null
                ? round2(bps / 100)
                : null;
        const shortfallVsBest = input.context
          ? (r.shortfall ?? (comparable && summary.best && typeof r.recipientAmount === "number"
              ? round2(Math.max(0, summary.best.recipient_amount - r.recipientAmount))
              : null))
          : null;
        return {
          provider: r.providerSlug,
          provider_name: r.providerName,
          basis: r.basis,
          recipient_amount: r.recipientAmount,
          fee_amount: r.feeAmount,
          fee_currency: r.feeCurrency,
          fee_breakdown: r.feeBreakdown ?? null,
          rate: r.rate,
          rate_source: r.rateSource ? snake(r.rateSource) : null,
          total_cost_pct: totalCostPct,
          bps,
          cost_complete: costComplete,
          comparable,
          shortfall_vs_best: shortfallVsBest,
          compliance: compliance
            ? {
                status: compliance.status,
                label: compliance.label,
                title: compliance.title,
                regime: compliance.regime,
                detail: compliance.detail,
                ...(compliance.extra ? { extra: compliance.extra } : {}),
                source_label: compliance.sourceLabel,
                source_url: compliance.sourceUrl,
                updated_at: compliance.updatedAt,
              }
            : null,
          profile_assessment: r.profileAssessment ? snake({ ...r.profileAssessment }) : null,
          public_comparison: r.publicComparison ? snake(r.publicComparison) : null,
          public_offer: r.publicOffer ? snake(r.publicOffer) : null,
          side: r.side ?? null,
          delivery: r.delivery,
          observed_at: r.observedAt,
          age_seconds: ageSeconds(r.observedAt, now),
          expires_at: r.expiresAt ?? null,
          source: r.source,
          link: providerLink(origin, r.providerSlug, transfer),
          notes: r.notes,
        };
      }),
      unavailable: result.unavailable.map((u) => ({ provider: u.providerSlug, provider_name: u.providerName, reason: u.reason, connectable: Boolean(u.connectable) })),
      verified_checks: context.verifiedChecks,
      attribution: { text: "Prices by Railor", url: `${origin}/app/prices?${page}` },
      generated_at: result.generatedAt,
    },
  };
}
