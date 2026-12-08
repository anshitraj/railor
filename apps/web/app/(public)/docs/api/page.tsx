import { Card, CodeSample, StageBadge } from "@railor/ui";
import { DocsHeader } from "../../../../components/docs/docs-header";
import { InlineCode } from "../../../../components/docs/inline-code";
import { getSession } from "../../../../lib/auth";
import { getOrgTestKey } from "../../../../lib/org";
import { COMPARISON_PRICE_USD, FREE_LOOKUPS_PER_DAY, FREE_PROVIDER_CHECKS_PER_DAY, PLAN_LIMITS } from "../../../../lib/plans";
import { pageMetadata } from "../../../../lib/seo";

export const metadata = pageMetadata({
  title: "API Reference",
  description: "REST endpoints for live currency corridor comparison, provider capability search, eligibility verification and change monitoring.",
  path: "/docs/api",
});
export const dynamic = "force-dynamic";

const ENDPOINTS: Array<{
  method: string;
  path: string;
  summary: string;
  stage: "live" | "beta" | "soon";
}> = [
  { method: "POST", path: "/v1/prices", summary: "What arrives through each provider for an amount and a currency pair, with where each number came from.", stage: "beta" },
  { method: "POST", path: "/v1/prices/provider", summary: `One named provider's price, without the comparison. Free, ${FREE_PROVIDER_CHECKS_PER_DAY} a day.`, stage: "beta" },
  { method: "POST", path: "/v1/corridors/search", summary: "Evaluate every provider against a corridor.", stage: "beta" },
  { method: "GET", path: "/v1/providers", summary: "List mapped providers, filterable by product or country.", stage: "beta" },
  { method: "GET", path: "/v1/providers/{id}", summary: "One provider by slug: products, coverage, requirements, verified limits and fees, sources and recent changes.", stage: "beta" },
  { method: "GET", path: "/v1/changes", summary: "Detected changes, newest first. Filter by provider, or since a duration (7d/24h) or ISO date.", stage: "beta" },
  { method: "POST", path: "/v1/eligibility", summary: "Readiness against your org's KYB profile: what is satisfied, what is outstanding, per provider.", stage: "beta" },
  { method: "GET", path: "/v1/watchlists", summary: "List monitors with unread alert counts.", stage: "beta" },
  { method: "POST", path: "/v1/watchlists", summary: "Arm a monitor on a provider, corridor, country, asset or product. Idempotent per target.", stage: "beta" },
  { method: "GET·PATCH·DELETE", path: "/v1/watchlists/{id}", summary: "Inspect, retune or disarm one monitor; GET includes recent alerts.", stage: "beta" },
  { method: "GET", path: "/v1/watchlists/{id}/alerts", summary: "What one monitor has raised, newest first.", stage: "beta" },
  { method: "POST", path: "/v1/compare", summary: "Like-for-like comparison of 2–4 providers. `only_differences: true` drops dimensions where they agree.", stage: "beta" },
  { method: "GET", path: "/v1/capabilities", summary: "Raw capability rows with evidence. Filter by provider, product, countries, currency, asset, network, availability; cursor-paginated with `starting_after`.", stage: "beta" },
  { method: "POST", path: "/v1/decisions", summary: "Evaluate a payment intent against an active policy. Recorded, hashed and revalidatable.", stage: "beta" },
  { method: "GET·POST", path: "/v1/policies", summary: "List or create policies; versions, simulation and activation live under /v1/policies/{id}.", stage: "beta" },
];

export default async function ApiDocs() {
  const session = await getSession();
  const key = session?.organization ? await getOrgTestKey(session.organization.id, session.role) : null;
  const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

  return (
    <>
      <DocsHeader eyebrow="Reference" title="Railor API">
        Stripe-shaped: bearer authentication, snake_case fields, <code>object</code> discriminators
        and an evidence envelope on every claim. Endpoints not yet built are listed as such rather
        than documented as if they exist.
      </DocsHeader>

      <section className="flex flex-col gap-3">
        <h2 className="text-[20px] font-semibold">Authentication</h2>
        <CodeSample
          apiKey={key ?? undefined}
          variants={[
            {
              language: "curl",
              label: "cURL",
              code: `curl ${base}/v1/providers \\
  -H "Authorization: Bearer RAILOR_API_KEY"`,
            },
          ]}
          caption="Live keys (rail_live_…) authenticate real requests, are shown once when created, and are stored hashed."
        />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-[20px] font-semibold">Endpoints</h2>
        <p className="text-[14px] text-[var(--color-ink-soft)]">
          Machine-readable: the <a className="underline underline-offset-2" href="/openapi.json">Railor OpenAPI 3.1 specification</a> covers
          the price, provider, coverage and monitoring endpoints.
        </p>
        <Card className="divide-y divide-[var(--color-line)] p-0">
          {ENDPOINTS.map((endpoint) => (
            <div key={`${endpoint.method} ${endpoint.path}`} className="flex flex-wrap items-center gap-3 p-4">
              <span
                className={`rounded-full px-2 py-0.5 text-[12.5px] font-medium ${
                  endpoint.method === "GET"
                    ? "bg-[var(--color-ok-bg)] text-[var(--color-ok)]"
                    : "bg-[var(--color-lavender)] text-[var(--color-purple)]"
                }`}
              >
                {endpoint.method}
              </span>
              <code className="text-[13px]">{endpoint.path}</code>
              <StageBadge stage={endpoint.stage} />
              <span className="w-full text-[13px] text-[var(--color-muted)] sm:w-auto sm:flex-1">
                <InlineCode>{endpoint.summary}</InlineCode>
              </span>
            </div>
          ))}
        </Card>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-[20px] font-semibold">What a call costs</h2>
        <Card className="divide-y divide-[var(--color-line)] p-0 text-[14px]">
          {[
            ["Price comparison, every provider", `$${COMPARISON_PRICE_USD} after your plan's requests (Free: ${PLAN_LIMITS.free.apiRequests} a month)`],
            ["One provider's price", `Free, ${FREE_PROVIDER_CHECKS_PER_DAY} a day`],
            ["Provider and coverage lookups", `Free, ${FREE_LOOKUPS_PER_DAY.toLocaleString("en-US")} a day`],
            ["A comparison that fails or finds no price", "Free"],
          ].map(([what, cost]) => (
            <div key={what} className="flex flex-wrap justify-between gap-2 p-4">
              <span>{what}</span>
              <span className="text-[var(--color-muted)]">{cost}</span>
            </div>
          ))}
        </Card>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-[20px] font-semibold">Errors</h2>
        <CodeSample
          variants={[
            {
              language: "json",
              label: "Error",
              code: `{
  "object": "error",
  "error": {
    "code": "invalid_api_key",
    "message": "That API key is not valid."
  }
}`,
            },
          ]}
          caption="401 missing_api_key · 401 invalid_api_key · 400 invalid_request · 404 provider_not_found · 404 watchlist_not_found · 404 target_not_found · 402 insufficient_balance · 429 quota_exceeded · 429 daily_limit_reached"
        />
      </section>
    </>
  );
}
