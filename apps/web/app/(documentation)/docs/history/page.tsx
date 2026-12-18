import { DocsHeader } from "../../../../components/docs/docs-header";
import { Step, Go } from "../../../../components/docs/guide";
import { Screen } from "../../../../components/docs/screens";
import { pageMetadata } from "../../../../lib/seo";

export const metadata = pageMetadata({
  markdown: true,
  title: "History and activity",
  description: "Reopen a recent comparison or check how often you searched, visited a provider or recorded a payment this week.",
  path: "/docs/history",
});

export default function Guide() {
  return <>
    <DocsHeader eyebrow="Using Railor" title="History and activity">
      Reopen a recent comparison or check how often you searched, visited a provider or recorded a payment this week.
    </DocsHeader>
    <Step n={1} id="history" title="Find a previous result">
      <p>Open <a href="/app/payments">History</a> to see your last ten results. Select <strong>Prices</strong>, <strong>Tools</strong> or <strong>Workspace</strong> to narrow the list. You can also enter a currency code in <strong>Find in history</strong>.</p>
      <Screen name="history" eager>Choose Resume or select a row to reopen the tool. Prices can change when you run a comparison again.</Screen>
      <p>Chat links and file summaries stay in this browser. To check a file again, reopen the tool and add the file. Use <a href="/docs/saved">Saved routes</a> to keep a currency pair handy.</p>
    </Step>
    <Step n={2} id="activity" title="Read the weekly chart">
      <p>Expand <strong>Activity and payments</strong> above the list. Each bar represents one day. Blue counts price checks, orange counts provider visits and green counts payments.</p>
      <Screen name="activity">In this example the user ran 51 checks, visited providers 14 times and made no payments.</Screen>
      <p><strong>Extra found</strong> compares the best payout with the median option. It measures a potential difference across checks. Your actual savings depend on the transfers you complete.</p>
    </Step>
    <Step n={3} id="breakdown" title="See what you checked">
      <p>Under <strong>Activity breakdown</strong>, switch between <strong>Routes</strong>, <strong>Providers</strong> and <strong>Payouts</strong>. To look up a payment status, use <strong>Recent payments</strong> and choose <strong>View all</strong>.</p>
      <Go href="/app/payments">Open history</Go>
    </Step>
  </>;
}
