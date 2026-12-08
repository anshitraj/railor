import { z } from "zod";
import { ApiError } from "../../../../lib/api-auth";
import { PriceBody, providerPrice } from "../../../../lib/provider-price";
import { camelTop, jsonBody, v1Route } from "../../../../lib/v1";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const Body = PriceBody.omit({ includeMarket: true }).extend({ provider: z.string().trim().toLowerCase().regex(/^[a-z0-9:-]{1,80}$/, "Send `provider`: a provider slug.") });

/**
 * POST /v1/prices/provider — { provider, source_currency, destination_currency, amount, destination_country?, context? }.
 * Free (100 a day per account): one provider's price, without the comparison.
 */
export const POST = v1Route("/v1/prices/provider", "POST", async (context, request) => {
  const { provider, ...input } = Body.parse(camelTop(await jsonBody(request)));
  if (input.sourceCurrency === input.destinationCurrency) throw new ApiError(400, "invalid_request", "Pick two different currencies.");
  return { body: { object: "provider_price", ...await providerPrice(context.organizationId, provider, input) } };
}, { meter: "provider_check" });
