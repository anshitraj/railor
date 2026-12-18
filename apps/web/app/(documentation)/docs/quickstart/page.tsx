import { DocsHeader } from "../../../../components/docs/docs-header";
import { Step } from "../../../../components/docs/guide";
import { Snippet } from "../../../../components/docs/snippet";
import { pageMetadata, siteOrigin } from "../../../../lib/seo";

export const metadata = pageMetadata({
  markdown: true,
  title: "API quickstart", path: "/docs/quickstart",
  description: "Compare prices without a key, then run a route eligibility search in cURL, TypeScript or Python.",
});

export default function Quickstart() {
  const base = siteOrigin();
  return <>
    <DocsHeader eyebrow="Get started" title="API quickstart">
      Start with a public price check. Then use an API key to see which providers support a specific route. Neither request moves money.
    </DocsHeader>
    <Step n={1} id="prices" title="Compare prices without a key">
      <p>Use a terminal to request estimates for sending 1,000 US dollars and receiving Indian rupees.</p>
      <Snippet variants={[{ language: "curl", label: "cURL", code: `curl "${base}/v1/prices?from=USD&to=INR&amount=1000"` }]} />
      <p>Look for <code>object</code> equal to <code>price_check</code>. The <code>data</code> array holds provider rows. Check <code>basis</code> and <code>cost_complete</code> before comparing payouts. Without a customer profile these are reference prices.</p>
    </Step>
    <Step n={2} id="search-for-providers" title="Search for providers">
      <p>Set <code>RAILOR_API_KEY</code> in your server environment using a <a href="/docs/keys">workspace key</a>. This example checks whether a business registered in India can pay with USDC and deliver AED to a recipient in the UAE.</p>
      <Snippet variants={[
        {language:"curl", label:"cURL", code: `curl "${base}/v1/corridors/search" \\
  -H "Authorization: Bearer $RAILOR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "entity_country": "IN",
    "destination_country": "AE",
    "asset": "USDC",
    "destination_currency": "AED",
    "customer_type": "business"
  }'`},
        {language:"ts", label:"TypeScript", code: `const response = await fetch("${base}/v1/corridors/search", {
  method: "POST",
  headers: {
    Authorization: "Bearer " + process.env.RAILOR_API_KEY,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    entity_country: "IN", destination_country: "AE",
    asset: "USDC", destination_currency: "AED",
    customer_type: "business",
  }),
})
if (!response.ok) throw new Error("HTTP " + response.status)
console.log((await response.json()).counts)`},
        {language:"python", label:"Python", code: `import os
import httpx

response = httpx.post(
    "${base}/v1/corridors/search",
    headers={"Authorization": "Bearer " + os.environ["RAILOR_API_KEY"]},
    json={
        "entity_country": "IN", "destination_country": "AE",
        "asset": "USDC", "destination_currency": "AED",
        "customer_type": "business",
    },
    timeout=30,
)
response.raise_for_status()
print(response.json()["counts"])`},
      ]} caption="TypeScript uses server-side fetch. The Python example requires httpx." />
    </Step>
    <Step n={3} id="read-the-result" title="Read the result">
      <p>Start with <code>providers_checked</code> and <code>counts</code>. In the example below, one provider was checked and its published terms cover the route.</p>
      <Snippet variants={[{language:"json", label:"Example response", code:`{
  "object": "corridor_search",
  "providers_checked": 1,
  "counts": {
    "supported": 1,
    "additional_requirements": 0,
    "unavailable": 0,
    "unknown": 0
  },
  "data": [{
    "provider": { "name": "Example Payments", "slug": "example" },
    "eligibility": "supported",
    "confidence": 0.95,
    "confidence_band": "verified",
    "last_verified_at": "2026-08-17T12:24:00Z",
    "reasons": [{
      "code": "all_checks_passed",
      "message": "Published terms cover this route."
    }],
    "outstanding_requirements": [],
    "evidence": [{
      "source_url": "https://example.com/coverage",
      "source_type": "official_docs",
      "last_verified_at": "2026-08-17T12:24:00Z",
      "confidence": 0.95
    }]
  }]
}` }]} caption="Illustrative response, shortened for clarity." />
      <p>For each result, check <code>reasons</code>, <code>outstanding_requirements</code>, <code>evidence</code> and <code>last_verified_at</code>. An unknown result means the evidence is incomplete. See <a href="/docs/guides">provider eligibility</a> or <a href="/docs/api#errors">troubleshoot a request</a>.</p>
    </Step>
  </>;
}
