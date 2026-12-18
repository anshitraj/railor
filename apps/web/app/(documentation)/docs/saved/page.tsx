import { DocsHeader } from "../../../../components/docs/docs-header";
import { Step, Go } from "../../../../components/docs/guide";
import { Screen } from "../../../../components/docs/screens";
import { pageMetadata } from "../../../../lib/seo";

export const metadata = pageMetadata({
  markdown: true,
  title: "Saved routes and alerts",
  description: "Keep a currency pair on your watchlist and get an email when the rate reaches a target.",
  path: "/docs/saved",
});

export default function Guide() {
  return <>
    <DocsHeader eyebrow="Using Railor" title="Saved routes and alerts">
      Keep a currency pair on your watchlist and get an email when the rate reaches a target.
    </DocsHeader>
    <Step n={1} id="save" title="Save a currency pair">
      <p>Sign in and open <a href="/app/saved">Saved routes</a>. Under <strong>Popular corridors</strong>, choose <strong>Save</strong> on a pair. Use <strong>Custom pair</strong> to compare another route.</p>
      <Screen name="saved" eager>The example shows the sending currency first. Check the amount beneath each pair before saving.</Screen>
    </Step>
    <Step n={2} id="watch" title="Check the latest price">
      <p>Find your pair in the list. <strong>Compare</strong> runs a fresh comparison. The mid-market rate shown here is a benchmark. Provider fees can change the final payout.</p>
      <Screen name="watch" />
    </Step>
    <Step n={3} id="alerts" title="Set a rate alert">
      <div className="manual-pair">
        <Screen name="alerts" />
        <div>
          <p>Choose <strong>Updates</strong> on the saved row. Check the email address at the top of the window.</p>
          <p>Choose <strong>Weekly updates</strong> for a regular summary or <strong>Threshold updates</strong> to enter a target. For USD to INR, enter the rupees you want for one dollar.</p>
          <p>Select <strong>Turn on updates</strong>. A threshold alert fires once when the best price reaches your rate. Daily updates depend on your plan and may use wallet credit.</p>
        </div>
      </div>
      <p>To stop emails and keep the route, choose <strong>Unsubscribe</strong> on the saved row.</p>
      <Go href="/app/saved">Open saved routes</Go>
    </Step>
  </>;
}
