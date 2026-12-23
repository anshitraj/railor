import { DocsHeader } from "../../../../components/docs/docs-header";
import { EndpointDirectory, type Operation } from "../../../../components/docs/endpoint-directory";
import { Step } from "../../../../components/docs/guide";
import { Snippet } from "../../../../components/docs/snippet";
import { openApiDocument } from "../../../../lib/openapi";
import { API_TIERS } from "../../../../lib/plans";
import { pageMetadata, siteOrigin } from "../../../../lib/seo";

export const metadata = pageMetadata({
  markdown: true,
  title: "API reference",
  description: "Explore Railor REST requests, parameters, rate limits, authentication and error codes.",
  path: "/docs/api",
});

// Keep parameter names and examples in sync with the public machine-readable schema.
function operations() {
  const paths = openApiDocument().paths;
  return Object.entries(paths).flatMap(([path, entry]) =>
    Object.entries(entry).flatMap(([method, value]) => {
      if (!["get", "post", "patch", "delete"].includes(method)) return [];
      const op = value as Operation;
      const shared = "parameters" in entry ? entry.parameters : [];
      return [{ method: method.toUpperCase(), path, op: { ...op, parameters: [...shared, ...(op.parameters ?? [])] } }];
    }));
}

export default function ApiDocs() {
  const base = siteOrigin();
  return <>
    <DocsHeader eyebrow="Developers" title="API reference">
      Railor returns JSON over HTTPS. Public comparisons work without a key. Use a workspace key for private data and route eligibility checks.
    </DocsHeader>
    <Step title="Authentication" id="authentication">
      <p>Try the public request first. To check your workspace limits, set <code>RAILOR_API_KEY</code> on your server and switch to the second example. <a href="/docs/keys">Find your API key</a>.</p>
      <Snippet variants={[
        { label: "Public", language: "curl", code: `curl "${base}/v1/prices?from=USD&to=INR&amount=1000"` },
        { label: "With API key", language: "curl", code: `curl "${base}/v1/usage" \\
  -H "Authorization: Bearer $RAILOR_API_KEY"` },
      ]} />
    </Step>
    <Step title="Endpoints" id="endpoints">
      <p>Expand a method to see its inputs and success response. An asterisk marks a required field. <a href="/openapi.json">Open the OpenAPI 3.1 schema</a>.</p>
      <EndpointDirectory endpoints={operations()} />
      <details className="manual-more">
        <summary>Policies, decisions and payments</summary>
        <p><code>GET /v1/policies</code> lists workspace policies. <code>POST /v1/policies</code> creates a policy. Activate a version before evaluating a payment intent with <code>POST /v1/decisions</code>.</p>
        <p><code>GET /v1/decisions</code> returns previous decisions. See <a href="/docs/payments">payment availability and states</a> for payout restrictions.</p>
      </details>
    </Step>
    <Step title="Pricing intelligence" id="intelligence">
      <p>Business and Enterprise keys can request daily public quotes for an exact amount. Choose 7, 30 or 90 days and a business, freelancer or personal profile.</p>
      <Snippet variants={[{ label: "cURL", language: "curl", code: `curl "${base}/v1/prices/intelligence?from=GBP&to=EUR&amount=1000&days=30" \\
  -H "Authorization: Bearer $RAILOR_API_KEY"` }]} />
      <p>Check <code>covered_days</code> before comparing providers. A missing day means there was no usable observation for that amount. <code>mean_gap_bps</code> measures the average gap to mid-market. <code>days_highest</code> includes ties and counts only days with a competitor using the same price source.</p>
      <p>Use <code>basis=live_public</code> for public quotes or <code>basis=published</code> for fee schedules. The default includes both. For each provider and day, a public quote takes precedence over a fee estimate. The <code>benchmarks</code> array keeps the sources separate. Check <code>observed_on</code> and <code>comparable_days</code> before using the median or leaders.</p>
      <p><code>largest_cost_move</code> compares consecutive days with at least two matched providers. A positive change means the payout fell relative to mid-market. When both quotes reconcile, <code>components.fee_bps</code> and <code>components.fx_bps</code> show how fees and FX margin contributed to the change. A missing split means Railor could not verify the breakdown. One basis point is 0.01 percentage points.</p>
    </Step>
    <Step title="Intraday delivery" id="intraday">
      <p>For a daily JSON file, replace <code>hours</code> with <code>day=YYYY-MM-DD</code> for a completed UTC day. Compare <code>delivered_checks</code> with <code>scheduled_checks</code>. A check can contain a subset of the providers captured.</p>
      <p>Verify <code>captures_sha256</code> against SHA-256 of the UTF-8 bytes of <code>JSON.stringify(response.captures)</code> in the original order. This checks the captures only. Delivery depends on current permissions, so a later download can differ.</p>
      <p><code>GET /v1/prices/intraday?from=USD&amp;to=INR&amp;amount=1000&amp;profile=personal&amp;hours=24</code></p>
      <p>Business and Enterprise keys can retrieve scheduled outbound observations for approved sources and products. Request 24, 72 or 168 UTC hours. A 404 means no deliverable data for this request. Unscheduled combinations return 400.</p>
      <p>Deduplicate captures by <code>id</code>. Compare the same countries, profile, amount, pay-in, payout and offer within a single capture. The UTC slot identifies the job. Each quote has its own observation time. Skip rows with a reason when comparing. Unmarked offers may still have eligibility conditions. Missing observations stay empty.</p>
    </Step>
    <Step title="Rate limits" id="limits">
      <p>Read <code>RateLimit-Remaining</code> and <code>X-RateLimit-Remaining-Day</code> to check the remaining allowance. The public limit applies per network address.</p>
      <dl className="manual-terms">
        {([
          ["Public", API_TIERS.anonymous], ["Shared assistant traffic", API_TIERS.agent],
          ["Free and Personal", API_TIERS.free], ["Business", API_TIERS.business], ["Enterprise", API_TIERS.enterprise],
        ] as const).map(([name, tier]) => <div key={name}><dt>{name}</dt><dd>{tier.perMinute.toLocaleString("en-US")} / minute · {name === "Enterprise" ? "custom daily limit" : tier.perDay.toLocaleString("en-US") + " / day"}</dd></div>)}
      </dl>
    </Step>
    <Step title="Errors" id="errors">
      <Snippet variants={[{language: "json", label: "Example response", code: `{
  "object": "error",
  "error": {
    "code": "invalid_api_key",
    "message": "That API key is not valid."
  }
}` }]} />
      <dl className="manual-terms">
        <div><dt>400 · Invalid request</dt><dd>For <code>invalid_request</code>, check required fields, currency codes and the amount.</dd></div>
        <div><dt>401 · Authorization</dt><dd>For <code>missing_api_key</code>, add the bearer header. For <code>invalid_api_key</code>, check that the key is active.</dd></div>
        <div><dt>402 · Balance</dt><dd>For <code>insufficient_balance</code>, check the workspace balance before retrying a paid action.</dd></div>
        <div><dt>403 · Restricted</dt><dd>Check plan and permissions. See <a href="/docs/payments">payment availability</a> for <code>beneficiaries_disabled</code>.</dd></div>
        <div><dt>404 · Missing resource</dt><dd>Check the slug for <code>provider_not_found</code>. For <code>watchlist_not_found</code> or <code>target_not_found</code>, confirm the ID and workspace.</dd></div>
        <div><dt>429 · Rate limited</dt><dd>For <code>quota_exceeded</code>, wait for the interval in <code>Retry-After</code>. For <code>daily_limit_reached</code>, check daily usage and wait for the reset.</dd></div>
      </dl>
      <p>A successful search can still have no matches. Check <code>providers_checked</code>, then read each <a href="/docs/guides#read-a-verdict">eligibility verdict</a> before changing the request.</p>
    </Step>
  </>;
}
