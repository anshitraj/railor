import { DocsHeader } from "../../../../components/docs/docs-header";
import { Step, Go } from "../../../../components/docs/guide";
import { Screen } from "../../../../components/docs/screens";
import { pageMetadata } from "../../../../lib/seo";

export const metadata = pageMetadata({
  markdown: true,
  title: "API keys and usage",
  description: "Connect a server to your workspace, then verify that Railor received your requests.",
  path: "/docs/keys",
});

export default function Guide() {
  return <>
    <DocsHeader eyebrow="Developers" title="API keys and usage">
      Connect a server to your workspace, then verify that Railor received your requests.
    </DocsHeader>
    <Step n={1} id="create" title="Find your API key">
      <p>Open <a href="/app/developers">Developers → API keys</a>. Workspace owners and admins can choose <strong>Create live key</strong> if there is no active key. If you only need to compare prices, start with the <a href="/docs/quickstart">public request</a>.</p>
      <Screen name="keys" eager>Example workspace before a key is created. No credentials are shown.</Screen>
      <aside className="manual-note"><strong>Save the key when it appears</strong>Keep it in your server’s secret store as <code>RAILOR_API_KEY</code>. Keep keys out of browser code, screenshots, chat and version control.</aside>
    </Step>
    <Step n={2} id="usage" title="Verify your first request">
      <p>Run the <a href="/docs/api#authentication">authenticated request</a>, then open <a href="/app/developers/usage">Usage</a>. Check the request count for today. If it stays at zero, confirm that the request included a key from this workspace.</p>
      <Screen name="usage">Usage before the first request. The error rate and response time appear once requests are recorded.</Screen>
      <p><strong>Slowest p95</strong> identifies the slowest endpoint by its 95th percentile response time. For that endpoint, roughly 95 in 100 requests finished within the displayed time.</p>
    </Step>
    <Step n={3} id="replace" title="Replace or revoke a key">
      <p>Replacing a live key stops requests that use the previous one. Identify the servers and assistants using it before you replace it. Update each one, then check Usage again. Revoke a key when you want to end access without issuing a replacement.</p>
      <Go href="/app/developers">Open API keys</Go>
    </Step>
  </>;
}
