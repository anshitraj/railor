import { BeneficiaryType, ChangeKind, CustomerType, PaymentMethod, ProductType, RankingPreset, ReceivingEndpointType } from "@railor/types";
import { GATEWAY_MARKETS } from "./gateways";
import { API_TIERS } from "./plans";
import { SITE_NAME, absoluteUrl, siteOrigin } from "./seo";

/**
 * The OpenAPI 3.1 description of the REST API's price, provider, coverage and
 * monitoring endpoints, served at /openapi.json.
 *
 * Written from the handlers in app/v1, not from a wish list: a path belongs here
 * only when its route file exports that method (lib/agent-discovery.test.ts
 * checks this). Response fields are typed only where the handler fixes the type;
 * the rest are left open rather than guessed. Payment execution is excluded.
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
  fee_breakdown: open("Human-readable breakdown of fee components, or null."),
  rate: open("Exchange rate applied."),
  total_cost_pct: open("Cost against the mid-market rate, when it can be computed."),
  bps: open("Cost in basis points against the mid-market reference when the quote is complete, or null."),
  cost_complete: { type: "boolean", description: "True when the quote carries an actionable all-in payout (exact, complete live public calculator, or complete published schedule)." },
  comparable: { type: "boolean", description: "True for complete, non-estimate, non-promo, non-alerted rows when customer context was supplied." },
  compliance: open("Corridor regulatory status or active enforcement alert (status, label, title, regime, detail, source_label, source_url, updated_at), or null."),
  observed_at: open("When the number was observed."),
  expires_at: open("When a quote expires, if it does."),
  source: open("Where the number came from."),
  age_seconds: open("Seconds since the number was observed, or null."),
  link: open("Railor's hand-off to the provider's own page for this transfer, or null."),
});

const priceSummary = object({
  best: open("The best complete everyday price: provider, provider_name, recipient_amount, link. Null when none is complete."),
  lowest_fee: open("The lowest stated fee in the source currency among ranked rows, or null."),
  spread: open("How much more the best option delivers than the worst ranked one, in the destination currency, or null."),
  ranked_count: { type: "integer", description: "Rows the ranking used: complete, eligible, everyday prices. Welcome offers and estimates are left out." },
  text: str("One plain sentence an app or an agent can show as it is."),
});

/** Public endpoints: a key is optional. Without one, limits apply per network address. */
const OPTIONAL_KEY = [{}, { apiKey: [] }];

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
        `The API is free. Prices, gateways, coverage, providers, compare, capabilities and changes work with no key at ${API_TIERS.anonymous.perMinute} requests a minute and ${API_TIERS.anonymous.perDay} a day per network address. Requests from the addresses OpenAI (ChatGPT) and Anthropic (Claude) publish share an allowance of ${API_TIERS.agent.perMinute} a minute and ${API_TIERS.agent.perDay.toLocaleString("en-US")} a day per assistant.`,
        `Authentication: send a free API key as \`Authorization: Bearer rail_…\` (create one under Developers after signing in) for ${API_TIERS.free.perMinute} a minute and ${API_TIERS.free.perDay.toLocaleString("en-US")} a day. Business raises it to ${API_TIERS.business.perMinute} a minute and ${API_TIERS.business.perDay.toLocaleString("en-US")} a day and adds Google-verified price checks.`,
        "Every answer carries RateLimit-Limit, RateLimit-Remaining, RateLimit-Reset and X-RateLimit-Remaining-Day headers; a 429 carries Retry-After.",
        "Coverage: live and published prices for the providers Railor tracks, plus the World Bank Remittance Prices Worldwide survey (400 providers, quarterly) as a market reference.",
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
      { name: "Workspace", description: "Connection checks and route previews. Requires a workspace key." },
    ],
    paths: {
      "/v1/connections": {
        get: {
          tags: ["Workspace"], operationId: "checkConnections", summary: "Check workspace connections in the API key’s environment",
          description: "Test keys check sandbox connections. Live keys check production connections. Unavailable checks are included in the not_connected count.",
          responses: { ...ERRORS, "200": json("Connection checks", object({
            environment: choice(["sandbox", "production"]),
            data: list(object({ provider_slug: str(), provider_name: str(), connected: { type: "boolean" },
              status: choice(["connected", "not_connected", "unavailable"]), detail: str(), checked_at: str(undefined, { format: "date-time" }) })),
            counts: object({ connected: { type: "integer" }, not_connected: { type: "integer" }, unavailable: { type: "integer" } }),
          })) },
        },
      },
      "/v1/routes": {
        post: {
          tags: ["Workspace"], operationId: "previewPaymentRoute", summary: "Preview routing and policy checks without creating a payment",
          requestBody: jsonBody(object({
            provider: str("Optional provider slug", { pattern: "^[a-z0-9-]{1,100}$" }),
            source_entity_country: country("Sending entity"), source_entity_type: choice(CustomerType.options),
            source_asset: str(), source_network: str(), source_currency: currency("Source"),
            destination_country: country("Recipient"), destination_currency: currency("Destination"),
            beneficiary_type: choice(BeneficiaryType.options), endpoint_type: choice(ReceivingEndpointType.options),
            named_rail: str(), payment_method: choice(PaymentMethod.options), product: choice(ProductType.options),
            amount: { type: "number", exclusiveMinimum: 0 }, amount_currency: currency("Amount"), preference: choice(RankingPreset.options),
          }, ["source_entity_country", "destination_country", "amount"])),
          responses: { ...ERRORS, ...NOT_FOUND, "403": { description: "Access denied" },
            "200": json("Route preview", object({ policy_verdict: str(), outcome: str(), mode: choice(["test", "live"]),
              candidates: list(object({ provider: str(), name: str(), score: { type: "number" }, confidence: { type: "number" },
                missing_dimensions: list(str()), dimensions: open("Scores, weights and evidence for each routing factor.") })),
              excluded: list(object({ provider: str(), name: str(), reason: str() })),
            })) },
        },
      },
      "/v1/prices/intraday": {
        get: {
          tags: ["Prices"], operationId: "intradayPrices", summary: "Scheduled public quotes with customer-specific delivery rights",
          parameters: [
            { ...query("from", "Source currency", currency("Sent")), required: true },
            { ...query("to", "Destination currency", currency("Received")), required: true },
            { ...query("amount", "Scheduled send amount", {type:"number",exclusiveMinimum:0}), required: true },
            { ...query("profile", "Customer", choice(["personal","business"])), required: true },
            query("hours","Lookback in UTC hours, default 24",choice(["24","72","168"])),
            query("day","Completed UTC date for a daily JSON file. Omit hours.",{type:"string",format:"date"}),
          ],
          responses: { ...ERRORS, ...NOT_FOUND, "403": { description:"Business or Enterprise key required" },
            "200": json("Permitted intraday observations",object({captures:list(open("Immutable id, UTC slot and capture time, country pair, quotes by method and offer"))})) },
        },
      },
      "/v1/prices/intelligence": {
        get: {
          tags: ["Prices"], operationId: "priceIntelligence", summary: "Daily provider pricing benchmarks for Business and Enterprise keys",
          parameters: [
            { ...query("from", "Source currency", currency("Sent")), required: true },
            { ...query("to", "Destination currency", currency("Received")), required: true },
            { ...query("amount", "Exact source amount, up to two decimals", { type: "number", minimum: 1, maximum: 10000000 }), required: true },
            query("profile", "Defaults to business", choice(["business", "personal", "freelancer"])),
            query("days", "UTC days, default 30", choice(["7", "30", "90"])),
            query("basis", "Defaults to both", choice(["live_public", "published", "both"])),
          ],
          responses: { ...ERRORS, ...NOT_FOUND, "403": { description: "Business or Enterprise API key required" },
            "200": json("Historical public quotes, excluding market estimates and private settlement data", object({
              reference: open("Daily reference series and source URL"),
              benchmarks: list(open("One per observed basis, including observed_on, prior_date, comparable_days, full_peer_days, provider_count, matched_providers, median_payout, median_gap_bps, leaders, and largest_cost_move. The largest move includes change_bps and nullable components with fee_bps and fx_bps. Positive contributions increase cost relative to mid-market. FX includes rounding.")),
              covered_days: { type: "integer" }, providers: list(object({ slug: str(), mean_gap_bps: { type: ["number", "null"] },
                days_seen: { type: "integer" },
                days_highest: { type: "integer", description: "Days with the highest payout, including ties, among providers compared on the same basis." },
                days_compared: { type: "integer", description: "Days with a peer on the same basis. Combined provider summaries prefer a public quote over a published fee on the same day." },
                observations: list(open("UTC date, payout, fee, rate, basis, gap in bps and source URL")) })),
            })) },
        },
      },
      "/v1/prices": {
        post: {
          tags: ["Prices"],
          operationId: "comparePrices",
          summary: "Compare what arrives for an amount and a currency pair",
          security: OPTIONAL_KEY,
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
                summary: priceSummary,
                data: list(priceRow),
                unavailable: list(object({ provider: str(), provider_name: str(), reason: open("Why there is no price."), connectable: { type: "boolean" } })),
                verified_checks: { type: "boolean", description: "True when Google-grounded verification ran (Business and Enterprise)." },
                attribution: open("{ text, url }: cite this when you show the prices."),
                generated_at: open("When this answer was built."),
              }),
            ),
            ...ERRORS,
          },
        },
        get: {
          tags: ["Prices"],
          operationId: "comparePricesByQuery",
          summary: "Compare what arrives, with query parameters (no key needed)",
          security: OPTIONAL_KEY,
          parameters: [
            { name: "from", in: "query", required: true, schema: { type: "string", pattern: "^[A-Za-z]{3}$" }, description: "Currency sent, e.g. USD." },
            { name: "to", in: "query", required: true, schema: { type: "string", pattern: "^[A-Za-z]{3}$" }, description: "Currency received, e.g. INR." },
            { name: "amount", in: "query", required: true, schema: { type: "number", exclusiveMinimum: 0 }, description: "Amount in the source currency." },
            { name: "country", in: "query", schema: { type: "string", pattern: "^[A-Za-z]{2}$" }, description: "Destination country, when the currency is used in several." },
            { name: "profile", in: "query", schema: { type: "string", enum: ["personal", "freelancer", "sole_proprietor", "business"] }, description: "Who sends or receives. If sender_country is omitted, inferred from source currency (send) or destination country (receive)." },
            { name: "sender_country", in: "query", schema: { type: "string", pattern: "^[A-Za-z]{2}$" }, description: "Country of the account holder named by profile." },
            { name: "direction", in: "query", schema: { type: "string", enum: ["send", "receive"] }, description: "Default send." },
            { name: "purpose", in: "query", schema: { type: "string", enum: ["services", "goods", "salary", "personal"] } },
          ],
          responses: { "200": json("A price check, as POST returns it.", { type: "object" }), ...ERRORS },
        },
      },
      "/v1/gateways": {
        get: {
          tags: ["Prices"],
          operationId: "compareGateways",
          summary: "Compare payment gateway and Merchant of Record fees across 16 global markets",
          security: OPTIONAL_KEY,
          parameters: [
            query("market", "Merchant market code (defaults to US).", choice(Object.keys(GATEWAY_MARKETS))),
            query("paid", "Currency the customer pays in (defaults to the market's local currency).", currency("Payer currency")),
            query("amount", "Payment amount in the paid currency (defaults to 200).", { type: "number", exclusiveMinimum: 0, maximum: 10_000_000 }),
            query("method", "Payment method (defaults to the market's primary method for the paid currency).", choice(["upi", "mobile_money", "card", "bank", "international_card"])),
          ],
          responses: {
            "200": json(
              "Published gateway and Merchant of Record fee comparison.",
              object({
                object: choice(["gateway_comparison"]),
                request_id: str(),
                market: str(),
                currency: str(),
                paid: str(),
                amount: { type: "number" },
                method: str(),
                fx_rates: open("Live mid-market FX rates used when paid or USD differs from the merchant currency; never fabricated."),
                warnings: list({ type: "string" }),
                markets: list(open("Supported gateway markets with code, label, currency, methods and default_amounts.")),
                gateways: list(object({
                  id: str(),
                  name: str(),
                  kind: choice(["gateway", "merchant_of_record"]),
                  net: open("Net amount arriving to the merchant in the market's currency, or null."),
                  fee: open("Processing fee before tax, or null."),
                  tax: open("Tax charged on the fee, or null."),
                  complete: { type: "boolean", description: "True when every known fee and FX component is published and included." },
                  settlement: str("Headline settlement speed."),
                  limits: list({ type: "string" }),
                  tags: list(open("Compact summary tags (MoR vs Gateway, tax responsibility, FX gaps, payout fees).")),
                  kyc: open("Verified onboarding KYC/KYB requirements and source URL, or null."),
                  sources: list({ type: "string" }),
                })),
              }),
            ),
            ...ERRORS,
          },
        },
      },
      "/v1/coverage": {
        get: {
          tags: ["Coverage"],
          operationId: "getMarketCoverage",
          summary: "Verified payout and onboarding provider depth across all indexed markets",
          security: OPTIONAL_KEY,
          parameters: [
            query("region", "Filter by geographic region (case-insensitive, e.g. Europe, Asia, Africa)."),
            query("country", "Filter to one country.", country("Country code")),
          ],
          responses: {
            "200": json(
              "Market coverage summary.",
              object({
                object: choice(["market_coverage"]),
                request_id: str(),
                total_markets: { type: "integer" },
                well_served: { type: "integer", description: "Markets with 3 or more verified payout providers." },
                thin: { type: "integer", description: "Markets with 1 or 2 verified payout providers." },
                none_mapped: { type: "integer", description: "Markets with 0 verified payout providers." },
                regions: list({ type: "string" }),
                markets: list(object({
                  code: str(),
                  name: str(),
                  region: str(),
                  depth: choice(["well_served", "thin", "none_mapped"]),
                  payout_providers: { type: "integer" },
                  onboarding_providers: { type: "integer" },
                  currencies: list({ type: "string" }),
                })),
              }),
            ),
            ...ERRORS,
          },
        },
      },
      "/v1/usage": {
        get: {
          tags: ["Prices"],
          operationId: "getUsage",
          summary: "This key's API tier, limits and what is left",
          security: OPTIONAL_KEY,
          responses: { "200": json("Usage.", object({ object: choice(["usage"]), tier: str(), tier_name: str(), per_minute: { type: "integer" }, per_day: { type: "integer" }, remaining_minute: { type: "integer" }, remaining_day: { type: "integer" }, minute_resets_at: str(), day_resets_at: str(), verified_checks: { type: "boolean" } })), ...ERRORS },
        },
      },
      "/v1/prices/provider": {
        post: {
          tags: ["Prices"],
          operationId: "checkProviderPrice",
          security: OPTIONAL_KEY,
          summary: "One provider's price for an amount and a currency pair",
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
          security: OPTIONAL_KEY,
          summary: "List mapped providers",
          parameters: [query("product", "Filter by product.", choice(ProductType.options)), query("country", "Filter by headquarters country (ISO 3166-1 alpha-2).")],
          responses: { "200": json("Providers.", object({ object: choice(["list"]), data: list({ type: "object" }), has_more: { type: "boolean" } })), ...ERRORS },
        },
      },
      "/v1/providers/{id}": {
        get: {
          tags: ["Coverage"],
          operationId: "getProvider",
          security: OPTIONAL_KEY,
          summary: "One provider: products, coverage, requirements, sourced limits and fees, sources and recent changes",
          parameters: [pathParam("id", "Provider slug (the `slug` field of GET /v1/providers, not its `id`).")],
          responses: { "200": json("A provider.", object({ object: choice(["provider"]), id: str(), name: str() })), ...ERRORS, ...NOT_FOUND },
        },
      },
      "/v1/compare": {
        post: {
          tags: ["Coverage"],
          operationId: "compareProviders",
          security: OPTIONAL_KEY,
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
          security: OPTIONAL_KEY,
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
          security: OPTIONAL_KEY,
          summary: "Reviewed provider changes and edited provider pages, newest first",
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
