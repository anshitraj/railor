import { DocsHeader } from "../../../../components/docs/docs-header";
import { Step, Go } from "../../../../components/docs/guide";
import { Screen } from "../../../../components/docs/screens";
import { pageMetadata } from "../../../../lib/seo";

export const metadata = pageMetadata({
  markdown: true,
  title: "Compare a transfer",
  description: "Enter a transfer once and compare what the recipient would get after fees and currency conversion.",
  path: "/docs/compare",
});

export default function Guide() {
  return <>
    <DocsHeader eyebrow="Using Railor" title="Compare a transfer">
      Enter a transfer once and compare what the recipient would get after fees and currency conversion.
    </DocsHeader>
    <Step n={1} id="comparison" title="Set up the comparison">
      <p>Open <a href="/app/prices">Convert currencies</a> and select <strong>Bank transfer</strong>. Pick the profile and direction that match your transfer. For example, a business collecting an invoice would choose <strong>Business</strong> and <strong>Getting paid</strong>.</p>
      <Screen name="prices" eager>Example only. The client sends USD and the business receives INR. Actual rates and provider availability change.</Screen>
      <p>Enter the amount in the sending currency. Choose the receiving currency in the second field. Use the swap button if the currencies are reversed.</p>
    </Step>
    <Step n={2} id="results" title="Compare the results">
      <div className="manual-pair">
        <Screen name="results" />
        <div>
          <p>Under <strong>Prices</strong>, start with <strong>Highest payout</strong>. The difference below a lower payout shows how much less would arrive.</p>
          <p>Use <strong>Fastest</strong> for a deadline or <strong>Lowest fee</strong> to compare charges. A small fee can still come with a less favorable exchange rate.</p>
        </div>
      </div>
    </Step>
    <Step n={3} id="details" title="Check the provider">
      <p>Select a row to inspect the payout, delivery time and <a href="/docs/pricing#sources">price source</a>. Look under <strong>KYC</strong> for identity checks and <strong>Fees &amp; limits</strong> for restrictions.</p>
      <Screen name="details">The label beside the provider shows where the estimate comes from. Open the tabs below the payout to check what the provider requires.</Screen>
      <p className="manual-note">The provider button opens the provider’s website. Confirm the final amount and delivery terms there. Running a comparison moves no money.</p>
      <Go href="/app/prices">Compare prices</Go>
    </Step>
  </>;
}
