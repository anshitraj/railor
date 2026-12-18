import { DocsHeader } from "../../../../components/docs/docs-header";
import { Step, Go } from "../../../../components/docs/guide";
import { Screen } from "../../../../components/docs/screens";
import { pageMetadata } from "../../../../lib/seo";

export const metadata = pageMetadata({
  markdown: true,
  title: "Check provider eligibility",
  description: "Find out whether a provider can serve your company and the recipient on a particular payment route, also called a corridor.",
  path: "/docs/guides",
});

export default function Guide() {
  return <>
    <DocsHeader eyebrow="Using Railor" title="Check provider eligibility">
      Find out whether a provider can serve your company and the recipient on a particular payment route, also called a corridor.
    </DocsHeader>
    <Step n={1} id="evaluate-a-corridor" title="Describe the route">
      <p>Open <a href="/app/corridors">Why this route</a>. Choose the country where the company is registered and the type of customer. Set the destination country, the asset you pay with and the currency the recipient needs.</p>
      <Screen name="corridors" eager>With India and USDC selected, the destination and payout currency still say Any. Choose both to narrow the search.</Screen>
      <p>For example, an Indian business paying a supplier in the UAE in dirhams should choose United Arab Emirates and AED. Use <strong>More filters</strong> if a particular network or payout method matters.</p>
    </Step>
    <Step n={2} id="read-a-verdict" title="Read the verdict">
      <p>Review unavailable results first. Check whether the reason is a country restriction, a payout method such as SWIFT or a missing document. The <a href="/docs/quickstart#read-the-result">API</a> returns one of four verdicts.</p>
      <dl className="manual-terms">
        <div><dt>Supported</dt><dd>The published information covers the route. Check the provider’s terms for your account.</dd></div>
        <div><dt>Additional requirements</dt><dd>One or more conditions still apply. Look for missing documents or a required account type.</dd></div>
        <div><dt>Unavailable</dt><dd>A provider rule blocks the route. Check which country, asset or method caused it.</dd></div>
        <div><dt>Unknown</dt><dd>There is too little evidence to decide. Ask the provider before relying on the route.</dd></div>
      </dl>
    </Step>
    <Step n={3} id="evidence" title="Verify the evidence">
      <p>Open the source and check its verification date. A high confidence score may still describe an older policy. Confirm any outstanding business verification (KYB) requirements with the provider.</p>
      <p>If your workspace has a KYB profile, use <code>POST /v1/eligibility</code> to compare the documents already recorded with the provider’s requirements.</p>
      <p>Use <strong>Save route</strong> to revisit the search or <strong>Watch for changes</strong> to follow provider updates. For an exchange-rate target, use a <a href="/docs/saved#alerts">rate alert</a>.</p>
      <Go href="/app/corridors">Check a route</Go>
    </Step>
  </>;
}
