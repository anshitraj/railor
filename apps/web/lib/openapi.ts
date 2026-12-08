import { ChangeKind, CustomerType, PaymentMethod, ProductType, RankingPreset, ReceivingEndpointType } from "@railor/types";
import { COMPARISON_PRICE_USD, FREE_LOOKUPS_PER_DAY, FREE_PROVIDER_CHECKS_PER_DAY, PLAN_LIMITS } from "./plans";
import { SITE_NAME, absoluteUrl, siteOrigin } from "./seo";

/**
 * The OpenAPI 3.1 description of the REST API's price, provider, coverage and
 * monitoring endpoints, served at /openapi.json.
 *
 * Written from the handlers in app/v1, not from a wish list: a path belongs here
 * only when its route file exports that method (lib/agent-discovery.test.ts
 * checks this). Response fields are typed only where the handler fixes the type;
 * the rest are left open rather than guessed. Policy, decision and payment
 * endpoints are not described here.
 */

type Schema = Record<string, unknown>;

const str = (description?: string, extra: Schema = {}): Schema => ({ type: "string", ...(description ? { description } : {}), ...extra });
const list = (items: Schema): Schema => ({ type: "array", items });
const choice = (values: readonly string[], description?: string): Schema => str(description, { enum: [...values] });
const country = (description: string) => str(`${description} (ISO 3166-1 alpha-2, e.g. IN).`, { pattern: "^[A-Z]{2}$" });
const currency = (description: string) => str(`${description} (ISO 4217, e.g. INR).`, { pattern: "^[A-Z]{3}$" });
const object = (properties: Record<string, Schema>, required: string[] = [], description?: string): Schema => ({
  type: "object",
  ...(description ? { description } : {}),
  properties,
  ...(required.length ? { required } : {}),
});
const open = (description: string): Schema => ({ description });

const jsonBody = (schema: Schema, example?: unknown) => ({ required: true, content: { "application/json": { schema, ...(example ? { example } : {}) } } });
const json = (description: string, schema: Schema) => ({ description, content: { "application/json": { schema } } });
const query = (name: string, description: string, schema: Schema = { type: "string" }) => ({ name, in: "query", required: false, description, schema });
const pathParam = (name: string, description: string) => ({ name, in: "path", required: true, description, schema: { type: "string" } });

const ERRORS = {
  "400": { $ref: "#/components/responses/InvalidRequest" },
  "401": { $ref: "#/components/responses/Unauthorized" },
  "429": { $ref: "#/components/responses/TooManyRequests" },
};
const NOT_FOUND = { "404": { $ref: "#/components/responses/NotFound" } };

/** The corridor dimensions shared by search and eligibility, as they are spelled on the wire. */
const corridorProperties: Record<string, Schema> = {
  entity_country: country("Where the company asking is incorporated"),
  customer_type: choice(CustomerType.options, "Defaults to business."),
  source_country: country("Where the money starts"),
  source_currency: currency("Fiat funding currency"),
  source_endpoint_type: choice(ReceivingEndpointType.options),
  source_named_rail: str("Named inbound rail, e.g. SEPA, ACH, UPI or PIX."),
  asset: str("Stablecoin being sent, e.g. USDC."),
  network: str("Blockchain slug, e.g. base."),
  destination_country: country("Where the money arrives"),
  destination_currency: currency("Currency that arrives"),
  payment_method: choice(PaymentMethod.options),
  endpoint_type: choice(ReceivingEndpointType.options, "How the recipient holds the money."),
  named_rail: str("Named outbound rail, e.g. SEPA_INSTANT."),
  product: choice(ProductType.options),
  amount: { type: "number", exclusiveMinimum: 0 },
  amount_currency: currency("Currency of the amount"),
};

const priceRow = object({
  provider: str("Provider slug."),
  provider_name: str(),
  basis: choice(["exact", "live_public", "published", "market_estimate"], "What kind of number this is."),
  recipient_amount: open("What arrives. Rows are ranked by this; rows with incomplete cost follow complete ones."),
  fee_amount: open("Stated fee, or null when it is not known."),
  fee_currency: open("Currency of the fee."),
  rate: open("Exchange rate applied."),
  total_cost_pct: open("Cost against the mid-market rate, when it can be computed."),
  cost_complete: { type: "boolean", description: "False when part of the cost is unknown." },
  comparable: { type: "boolean", description: "True only for complete, documented, non-estimate rows when context was supplied." },
  observed_at: open("When the number was observed."),
  expires_at: open("When a quote expires, if it does."),
  source: open("Where the number came from."),
});

export function openApiDocument() {
  return {
    openapi: "3.1.0",
    info: {
      title: `${SITE_NAME} API`,
      version: "0.1.0",
      summary: "Compare what arrives, and check which providers can serve a route.",
      description: [
        "REST API (beta) for Railor's price comparison, provider coverage, eligibility and change monitoring.",
        "Railor is a comparison platform, not a bank or a payment provider. A missing value means unknown: Railor does not infer prices or capability.",
        `Authentication: send an API key as \`Authorization: Bearer rail_…\`. Create one under Developers after signing in. The Free plan includes ${PLAN_LIMITS.free.apiRequests} requests a month.`,
        `Pricing: one price comparison is one request; after the plan's requests it costs $${COMPARISON_PRICE_USD} from the wallet. A comparison that fails or returns no price is free. Provider and coverage lookups are free (${FREE_LOOKUPS_PER_DAY.toLocaleString("en-US")} a day), and so is checking one provider's price (${FREE_PROVIDER_CHECKS_PER_DAY} a day).`,
      ].join("\n\n"),
      contact: { name: SITE_NAME, url: absoluteUrl("/help") },
      termsOfService: absoluteUrl("/legal/terms"),
    },
    externalDocs: { description: "API reference", url: absoluteUrl("/docs/api") },
    servers: [{ url: siteOrigin() }],
    security: [{ apiKey: [] }],
    tags: [
      { name: "Prices", description: "What arrives through each provider." },
      { name: "Coverage", description: "Providers, capabilities and eligibility, with evidence." },
      { name: "Monitoring", description: "Detected changes and your monitors." },
    ],
    paths: {
      "/v1/prices": {
        post: {
          tags: ["Prices"],
          operationId: "comparePrices",
          summary: "Compare what arrives for an amount and a currency pair",
          requestBody: jsonBody(
            object(
              {
                source_currency: currency("Currency sent"),
                destination_currency: currency("Currency received. Must differ from source_currency"),
                amount: { type: "number", exclusiveMinimum: 0, maximum: 10_000_000, description: "Amount in the source currency." },
                destination_country: country("When the currency is used in several countries"),
                include_market: { type: "boolean", description: "Also include dated consumer price observations." },
                context: object(
                  {
                    profile: choice(["business", "freelancer", "sole_proprietor", "personal"]),
                    country: country("Country of the account holder"),
                    direction: choice(["send", "receive"]),
                    purpose: choice(["services", "goods", "salary", "personal"]),
                    paymentMethod: choice(["local_bank", "wire", "card", "transfer_service"], "How the payer funds it, when receiving."),
                  },
                  ["profile", "country", "direction", "purpose"],
                  "Who sends or receives. Without it prices are unscoped references, not eligible products.",
                ),
              },
              ["source_currency", "destination_currency", "amount"],
            ),
            { source_currency: "USD", destination_currency: "INR", amount: 1000 },
          ),
          responses: {
            "200": json(
              "A price check.",
              object({
                object: choice(["price_check"]),
                request_id: str(),
                source_currency: str(),
                destination_currency: str(),
                amount: { type: "number" },
                comparison_scope: choice(["profile_specific", "unscoped_reference"]),
                warnings: list({ type: "string" }),
                reference: open("Mid-market reference rate with its source and observed_at, or null."),
                data: list(priceRow),
                unavailable: list(object({ provider: str(), provider_name: str(), reason: open("Why there is no price."), connectable: { type: "boolean" } })),
                generated_at: open("When this answer was built."),
              }),
            ),
            "402": json("insufficient_balance: the plan's comparisons are used and the wallet is empty.", { $ref: "#/components/schemas/Error" }),
            ...ERRORS,
          },
        },
      },
      "/v1/prices/provider": {
        post: {
          tags: ["Prices"],
          operationId: "checkProviderPrice",
          summary: `One provider's price for an amount and a currency pair. Free, ${FREE_PROVIDER_CHECKS_PER_DAY} a day`,
          requestBody: jsonBody(
            object(
              {
                provider: str("Provider slug, e.g. wise."),
                source_currency: currency("Currency sent"),
                destination_currency: currency("Currency received. Must differ from source_currency"),
                amount: { type: "number", exclusiveMinimum: 0, maximum: 10_000_000, description: "Amount in the source currency." },
                destination_country: country("When the currency is used in several countries"),
                context: object({}, [], "Same fields as `context` on /v1/prices."),
              },
              ["provider", "source_currency", "destination_currency", "amount"],
            ),
            { provider: "wise", source_currency: "USD", destination_currency: "INR", amount: 1000 },
          ),
          responses: {
            "200": json(
              "One provider's price, or why there is none.",
              object({ object: choice(["provider_price"]), request_id: str(), provider: str(), price: open("The price with its basis and source, or null."), reason: open("Why there is no price."), generated_at: open("When this answer was built.") }),
            ),
            ...ERRORS,
          },
        },
      },
      "/v1/corridors/search": {
        post: {
          tags: ["Coverage"],
          operationId: "searchCorridors",
          summary: "Evaluate every mapped provider against a route",
          requestBody: jsonBody(
            object({
              ...corridorProperties,
              preset: choice(RankingPreset.options, "How to rank results."),
              fresh_discovery: { type: "boolean", description: "Also run fresh market discovery for this route." },
            }),
            { entity_country: "IN", destination_country: "AE", asset: "USDC", destination_currency: "AED", customer_type: "business" },
          ),
          responses: {
            "200": json("A verdict per provider with reasons, confidence and evidence.", object({ object: choice(["corridor_search"]), providers_checked: { type: "integer" }, counts: { type: "object" }, data: list({ type: "object" }) })),
            ...ERRORS,
          },
        },
      },
      "/v1/eligibility": {
        post: {
          tags: ["Coverage"],
          operationId: "checkEligibility",
          summary: "Check which onboarding requirements are met or outstanding, per provider",
          requestBody: jsonBody(
            object({
              ...corridorProperties,
              provider: str("Limit to one provider slug."),
              satisfied_requirements: { type: "array", items: { type: "string" }, description: "Requirement keys to treat as held, instead of the stored profile." },
            }),
          ),
          responses: {
            "200": json("Readiness per provider.", object({ object: choice(["eligibility_report"]), providers_checked: { type: "integer" }, counts: { type: "object" }, data: list({ type: "object" }) })),
            ...ERRORS,
            ...NOT_FOUND,
          },
        },
      },
      "/v1/providers": {
        get: {
          tags: ["Coverage"],
          operationId: "listProviders",
          summary: "List mapped providers",
          parameters: [query("product", "Filter by product.", choice(ProductType.options)), query("country", "Filter by headquarters country (ISO 3166-1 alpha-2).")],
          responses: { "200": json("Providers.", object({ object: choice(["list"]), data: list({ type: "object" }), has_more: { type: "boolean" } })), ...ERRORS },
        },
      },
      "/v1/providers/{id}": {
        get: {
          tags: ["Coverage"],
          operationId: "getProvider",
          summary: "One provider: products, coverage, requirements, sourced limits and fees, sources and recent changes",
          parameters: [pathParam("id", "Provider slug (the `slug` field of GET /v1/providers, not its `id`).")],
          responses: { "200": json("A provider.", object({ object: choice(["provider"]), id: str(), name: str() })), ...ERRORS, ...NOT_FOUND },
        },
      },
      "/v1/compare": {
        post: {
          tags: ["Coverage"],
          operationId: "compareProviders",
          summary: "Compare 2 to 4 providers on the same dimensions",
          requestBody: jsonBody(
            object({ providers: { type: "array", minItems: 2, maxItems: 4, items: { type: "string" }, description: "Provider slugs." }, only_differences: { type: "boolean" } }, ["providers"]),
          ),
          responses: { "200": json("A comparison.", object({ object: choice(["comparison"]), dimensions: list({ type: "string" }), providers: list({ type: "object" }) })), ...ERRORS, ...NOT_FOUND },
        },
      },
      "/v1/capabilities": {
        get: {
          tags: ["Coverage"],
          operationId: "listCapabilities",
          summary: "Capability rows with their evidence, cursor-paginated",
          parameters: [
            query("provider", "Provider slug."),
            query("product", "Product."),
            query("entity_country", "ISO 3166-1 alpha-2."),
            query("destination_country", "ISO 3166-1 alpha-2."),
            query("destination_currency", "ISO 4217."),
            query("asset", "Stablecoin symbol."),
            query("network", "Blockchain slug."),
            query("availability", "Availability.", choice(["supported", "partial", "unsupported", "unknown"])),
            query("limit", "Rows per page.", { type: "integer", minimum: 1, maximum: 200 }),
            query("starting_after", "Id of the last row of the previous page.", { type: "string", format: "uuid" }),
            query("include_demo", "Include demo-dataset rows.", choice(["true", "false"])),
          ],
          responses: { "200": json("Capability rows.", object({ object: choice(["list"]), has_more: { type: "boolean" }, data: list({ type: "object" }) })), ...ERRORS },
        },
      },
      "/v1/changes": {
        get: {
          tags: ["Monitoring"],
          operationId: "listChanges",
          summary: "Detected provider changes, newest first",
          parameters: [
            query("provider", "Provider slug."),
            query("since", "A duration such as 7d, 24h or 30m, or an ISO date."),
            query("limit", "Default 25.", { type: "integer", maximum: 100 }),
          ],
          responses: { "200": json("Change events.", object({ object: choice(["list"]), has_more: { type: "boolean" }, data: list({ type: "object" }) })), ...ERRORS },
        },
      },
      "/v1/sunday": {
        get: {
          tags: ["Monitoring"],
          operationId: "getSundayWatch",
          summary: "Your Sunday watch: standing on each corridor and send amount, payout-partner savings, latest alerts",
          responses: { "200": json("The watch.", object({ object: choice(["sunday_watch"]), standing: list({ type: "object" }), savings: list({ type: "object" }), alerts: list({ type: "object" }) })), ...ERRORS },
        },
      },
      "/v1/sunday/alerts": {
        get: {
          tags: ["Monitoring"],
          operationId: "listSundayAlerts",
          summary: "Price moves, lead changes and rank changes Sunday found, newest first",
          parameters: [
            query("since", "Only alerts observed on or after this date, YYYY-MM-DD."),
            query("limit", "Default 100.", { type: "integer", maximum: 200 }),
          ],
          responses: { "200": json("Sunday alerts.", object({ object: choice(["list"]), has_more: { type: "boolean" }, data: list({ type: "object" }) })), ...ERRORS },
        },
      },
      "/v1/watchlists": {
        get: {
          tags: ["Monitoring"],
          operationId: "listWatchlists",
          summary: "List your monitors with unread alert counts",
          responses: { "200": json("Monitors.", object({ object: choice(["list"]), data: list({ type: "object" }) })), ...ERRORS },
        },
        post: {
          tags: ["Monitoring"],
          operationId: "createWatchlist",
          summary: "Monitor a provider, corridor, country, asset or product (the same target twice returns the existing monitor)",
          requestBody: jsonBody(
            object(
              {
                target_type: choice(["provider", "corridor", "country", "asset", "product"]),
                target_id: str("Matches target_type: provider slug, saved corridor id, ISO 3166-1 alpha-2 country code, asset symbol or product.", { minLength: 1, maxLength: 120 }),
                label: str(undefined, { minLength: 1, maxLength: 160 }),
                kinds: list(choice(ChangeKind.options)),
                channel_email: { type: "boolean" },
                digest: choice(["instant", "daily", "weekly"]),
              },
              ["target_type", "target_id"],
            ),
          ),
          responses: { "200": json("The monitor already existed.", { type: "object" }), "201": json("Monitor created.", { type: "object" }), ...ERRORS },
        },
      },
      "/v1/watchlists/{id}": {
        parameters: [pathParam("id", "Monitor id.")],
        get: { tags: ["Monitoring"], operationId: "getWatchlist", summary: "One monitor and its recent alerts", responses: { "200": json("Monitor.", { type: "object" }), ...ERRORS, ...NOT_FOUND } },
        patch: {
          tags: ["Monitoring"],
          operationId: "updateWatchlist",
          summary: "Change a monitor (send at least one field; email alerts need the Personal plan or above)",
          requestBody: jsonBody(
            object({ label: str(undefined, { minLength: 1, maxLength: 160 }), kinds: list(choice(ChangeKind.options)), channel_email: { type: "boolean" }, digest: choice(["instant", "daily", "weekly"]) }),
          ),
          responses: { "200": json("Updated monitor.", { type: "object" }), "403": json("The plan does not include this.", { $ref: "#/components/schemas/Error" }), ...ERRORS, ...NOT_FOUND },
        },
        delete: { tags: ["Monitoring"], operationId: "deleteWatchlist", summary: "Remove a monitor", responses: { "200": json("Removed.", { type: "object" }), ...ERRORS, ...NOT_FOUND } },
      },
      "/v1/watchlists/{id}/alerts": {
        get: {
          tags: ["Monitoring"],
          operationId: "listWatchlistAlerts",
          summary: "What one monitor has raised, newest first",
          parameters: [pathParam("id", "Monitor id."), query("limit", "Default 25.", { type: "integer", maximum: 100 })],
          responses: { "200": json("Alerts.", object({ object: choice(["list"]), has_more: { type: "boolean" }, data: list({ type: "object" }) })), ...ERRORS, ...NOT_FOUND },
        },
      },
    },
    components: {
      securitySchemes: { apiKey: { type: "http", scheme: "bearer", description: "A Railor API key (rail_test_… or rail_live_…)." } },
      schemas: {
        Error: object({ object: choice(["error"]), request_id: str(), error: object({ code: str(), message: str() }, ["code", "message"]) }, ["object", "error"]),
      },
      responses: {
        InvalidRequest: json("A field is missing or malformed.", { $ref: "#/components/schemas/Error" }),
        Unauthorized: json("missing_api_key or invalid_api_key.", { $ref: "#/components/schemas/Error" }),
        NotFound: json("No such record for this workspace.", { $ref: "#/components/schemas/Error" }),
        TooManyRequests: json("rate_limited (short window), quota_exceeded (monthly allowance) or daily_limit_reached (free calls).", { $ref: "#/components/schemas/Error" }),
      },
    },
  };
}
