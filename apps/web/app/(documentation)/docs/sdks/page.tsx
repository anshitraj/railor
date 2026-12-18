import { TechnologyLogo } from "@railor/ui";
import { DocsHeader } from "../../../../components/docs/docs-header";
import { Step } from "../../../../components/docs/guide";
import { Screen } from "../../../../components/docs/screens";
import { Snippet, LinkedExamples } from "../../../../components/docs/snippet";
import { pageMetadata, siteOrigin } from "../../../../lib/seo";

export const metadata = pageMetadata({
  markdown: true,
  title: "TypeScript & Python SDKs",
  description: "Official typed TypeScript and Python clients for Railor's corridor search, provider eligibility, price comparison and webhooks.",
  path: "/docs/sdks",
});
export const dynamic = "force-dynamic";

const METHODS: Array<[string, string, string]> = [
  ["prices.check(params)", "prices.check(**params)", "POST /v1/prices"],
  ["corridors.search(params)", "corridors.search(**params)", "POST /v1/corridors/search"],
  ["eligibility.check(params)", "eligibility.check(**params)", "POST /v1/eligibility"],
  ["providers.list(params)", "providers.list(product=, country=)", "GET /v1/providers"],
  ["providers.retrieve(slug)", "providers.retrieve(slug)", "GET /v1/providers/{id}"],
  ["compare({ providers })", "compare(providers)", "POST /v1/compare"],
  ["capabilities.list(params) · listAll()", "capabilities.list(...) · list_all()", "GET /v1/capabilities"],
  ["changes.list(params)", "changes.list(limit=, provider=, since=)", "GET /v1/changes"],
  ["watchlists.list/create/retrieve/update/delete/alerts", "watchlists.*", "/v1/watchlists"],
  ["decisions.create/retrieve/revalidate/events/evidence", "decisions.create/retrieve/revalidate/events/evidence", "/v1/decisions"],
  ["policies.list/create/retrieve/createVersion/activate", "policies.list/create/retrieve/create_version/activate", "/v1/policies"],
];


export default function SdkDocs() {
  const base = siteOrigin();
  return <>
    <DocsHeader eyebrow="Developers" title="Railor SDKs" badge={<span className="manual-beta">Beta</span>}>
      Check a payment route in TypeScript or Python. Both clients use the same Railor API and return the same provider verdicts.
    </DocsHeader>
    <LinkedExamples>
      <Step n={1} title="Install the client" id="install">
        <p>Choose a language. These packages are available from the Railor source repository. If you don’t have access to the code, use the <a href="/docs/quickstart">REST quickstart</a>.</p>
        <Snippet variants={[
          { label: "TypeScript", language: "bash", code: `# In a Railor workspace app
pnpm add @railor/sdk --workspace` },
          { label: "Python", language: "bash", code: `# At the repository root
python -m pip install -e packages/sdk-python` },
        ]} caption="Use Node.js 18 or later for TypeScript, or Python 3.9 or later." />
      </Step>
      <Step n={2} title="Set your API key" id="key">
        <p>Open <a href="/app/developers">Developers → API keys</a>. Save the key on your server as <code>RAILOR_API_KEY</code>. Both clients read this environment variable automatically.</p>
        <Screen name="keys">If a key already exists, use your saved copy. <a className="manual-link" href="/docs/keys">Read the key setup guide</a>.</Screen>
      </Step>
      <Step n={3} title="Run a search" id="quick-start">
        <p>Check which providers can serve an Indian business paying with USDC when the recipient needs AED in the United Arab Emirates.</p>
        <Snippet variants={[
          {language: "ts", label:"TypeScript", code: `import { Railor } from "@railor/sdk"

const railor = new Railor({ baseUrl: "${base}" })
const result = await railor.corridors.search({
  entityCountry: "IN",
  destinationCountry: "AE",
  sourceAsset: "USDC",
  destinationCurrency: "AED",
})
console.log(result.providers_checked, result.counts)` },
          {language: "python", label:"Python", code: `from railor import Railor

with Railor(base_url="${base}") as railor:
    result = railor.corridors.search(
        entity_country="IN",
        destination_country="AE",
        source_asset="USDC",
        destination_currency="AED",
    )
    print(result["providers_checked"], result["counts"])` },
        ]} />
        <p>Check the provider count and compare the verdicts with the <a href="/docs/quickstart#read-the-result">REST example</a>. If results differ, check the workspace, country codes and field names. Use a provider’s slug to identify it across searches.</p>
      </Step>
    </LinkedExamples>
    <Step title="Method reference" id="methods">
      <p>Use camelCase for TypeScript arguments and snake_case for Python. Both clients return the API’s snake_case response fields.</p>
      <div className="manual-methods" tabIndex={0} role="region" aria-label="SDK method comparison">
        <table>
          <thead><tr>
            <th><span><TechnologyLogo name="TypeScript" size={18} />TypeScript</span></th>
            <th><span><TechnologyLogo name="Python" size={18} />Python</span></th>
            <th>Endpoint</th>
          </tr></thead>
          <tbody>{METHODS.map(row => <tr key={row[2]}>{row.map((text, i) => <td key={i}>{text.replaceAll("/", i === 2 ? "/" : " / ")}</td>)}</tr>)}</tbody>
        </table>
      </div>
      <details className="manual-more">
        <summary>Build from source, read all pages and handle errors</summary>
        <p>From the repository root, run <code>pnpm --filter @railor/sdk build</code> to build the TypeScript package.</p>
        <p>Use <code>for await</code> with <code>capabilities.listAll()</code> in TypeScript or a <code>for</code> loop with <code>capabilities.list_all()</code> in Python. Both fetch the next page as you iterate.</p>
        <p><code>RailorConnectionError</code> indicates a network or timeout problem. For <code>RailorAPIError</code>, check the <a href="/docs/api#errors">status and code</a>. Keep the request ID for support. The field is <code>requestId</code> in TypeScript and <code>request_id</code> in Python.</p>
      </details>
    </Step>
  </>;
}
