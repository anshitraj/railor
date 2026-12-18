import { DocsHeader } from "../../../../components/docs/docs-header";
import { Step } from "../../../../components/docs/guide";
import { Screen } from "../../../../components/docs/screens";
import { Snippet } from "../../../../components/docs/snippet";
import { pageMetadata } from "../../../../lib/seo";

export const metadata = pageMetadata({
  markdown: true,
  title: "CLI reference", path: "/docs/cli",
  description: "Use Railor from a terminal to search for providers, check routes and manage watchlists.",
});

export default function CliDocs() {
  return <>
    <DocsHeader eyebrow="Developers" title="Railor CLI" badge={<span className="manual-beta">Beta</span>}>
      Search a route from your terminal and inspect the result as a table or JSON. The CLI runs from the Railor repository.
    </DocsHeader>
    <Step n={1} title="Prepare your terminal" id="install-and-authenticate">
      <p>From the repository root, install the workspace dependencies and check the help output. Without a repository checkout, use <a href="/docs/quickstart">cURL</a>.</p>
      <Snippet variants={[{language:"bash",label:"Terminal",code:`pnpm install
pnpm cli --help`}]} />
      <p>Set <code>RAILOR_API_KEY</code> in your shell environment with a <a href="/docs/keys">workspace key</a>. Keep the key out of command history. Use <code>RAILOR_API_URL</code> to override the default Railor server.</p>
    </Step>
    <Step n={2} title="Run a command" id="commands">
      <p>Start with the route search. For other commands, replace the example slugs with values from <code>providers list</code>. Use an existing watchlist ID for alerts.</p>
      <Snippet variants={[
        {language:"bash", label:"Routes", code:`pnpm cli corridors search --entity IN --to AE --asset USDC --currency AED
pnpm cli corridors search --entity IN --to AE --asset USDC --preset cheapest --json`},
        {language:"bash", label:"Providers", code:`pnpm cli providers list --product payout
pnpm cli providers get wise
pnpm cli changes list --since 7d --json`},
        {language:"bash", label:"Compare", code:`pnpm cli compare wise airwallex --diff
pnpm cli capabilities list --to AE --asset USDC --availability supported`},
        {language:"bash", label:"Watchlists", code:`pnpm cli watch list
pnpm cli watch add --type provider --target wise
pnpm cli watch alerts "$WATCHLIST_ID"`},
        {language:"bash", label:"Eligibility", code:"pnpm cli eligibility --entity IN --to AE --asset USDC --currency AED"},
      ]} caption="The watch add command creates a monitor in your workspace." />
      <details className="manual-more">
        <summary>Page through results or stop a monitor</summary>
        <p>On <code>capabilities list</code>, use <code>--limit 25</code> to set the page size. Pass the last ID as <code>--after</code> on the next request and keep the filters unchanged.</p>
        <p>Use <code>pnpm cli watch list</code> to confirm the monitor ID. To stop that monitor, run <code>pnpm cli watch remove "$WATCHLIST_ID"</code> with its ID.</p>
      </details>
    </Step>
    <Step n={3} title="Verify the result" id="verify">
      <p>Add <code>--json</code> to a search to see the raw API response. Check provider slugs and evidence dates when comparing runs. You can check request totals under <a href="/app/developers/usage">Developers → Usage</a>.</p>
      <Screen name="usage">The Usage page combines requests from the CLI, applications and assistants using workspace keys.</Screen>
    </Step>
  </>;
}
