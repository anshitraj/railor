import { Snippet } from "../../../../components/docs/snippet";
import { DocsHeader } from "../../../../components/docs/docs-header";
import { Step } from "../../../../components/docs/guide";
import { BENEFICIARIES_UNAVAILABLE_MESSAGE } from "../../../../lib/product-features";
import { pageMetadata, siteOrigin } from "../../../../lib/seo";

export const metadata = pageMetadata({
  markdown: true,
  title: "Payment Lifecycle & Policy Controls",
  description: "Understand payment routing states, approval gates, idempotency and multi-provider execution guardrails in Railor.",
  path: "/docs/payments",
});
export const dynamic = "force-dynamic";

const STATES: Array<[string, string]> = [
  ["requires_approval", "The policy requires an independent approval."],
  ["ready", "The policy allows the route. The payment has not been submitted."],
  ["blocked", "Policy denied it, or no eligible provider can execute it. The reason is on the payment."],
  ["submitting", "Railor is calling the provider right now."],
  ["awaiting_funds", "The provider accepted it and is waiting for the source funds (deposit instructions on the payment)."],
  ["processing", "The provider has it and is moving the money."],
  ["completed", "The provider reports the payout settled."],
  ["failed", "Every provider tried said no — definitively. The last rejection is on the payment."],
  ["returned", "It settled and then came back (the beneficiary bank returned it)."],
  ["unknown", "A provider call timed out or errored ambiguously. Railor never re-sends this elsewhere; reconciliation asks the provider (replaying the same idempotency key) until it knows."],
  ["cancelled", "Cancelled before any provider had it."],
];

const PRICE_BASES: Array<[string, string]> = [
  ["exact", "A live quote from your own connected account (Wise, Airwallex) — the price you'd actually pay."],
  ["live_public", "A live quote anyone can get from the provider's API (Wise's public quote). Your account's price can differ."],
  ["published", "The provider's published fee schedule, applied at the displayed reference rate, with its plan conditions, review date and source link. It is not an executable quote."],
  ["market_estimate", "Consumer prices Wise's comparison feed collected from other providers' public sites, dated. Opt in with include_market."],
];

const SCENARIOS: Array<[string, string]> = [
  [".13", "Rejected: insufficient funds — retryable, so routing falls back to the next provider"],
  [".66", "Rejected: compliance — never retried elsewhere"],
  [".55", "Accepted, awaiting funds, then processing, then completed"],
  [".77", "Completed, then returned by the beneficiary bank"],
  [".99", "Outcome unknown (simulated timeout), resolved by reconciliation"],
  ["other", "Processing, then completed about 20 seconds later"],
];


export default function PaymentsDocs() {
  const base = siteOrigin();
  return (<>
    <DocsHeader eyebrow="Using Railor" title="Payments">
      Look up an existing payment, interpret its status and verify updates from your provider.
    </DocsHeader>
    <aside className="manual-note">
      <strong>Current availability</strong>
      {BENEFICIARIES_UNAVAILABLE_MESSAGE} Creating or submitting a payment returns <code>403 beneficiaries_disabled</code>. Existing history, cancellation and reconciliation remain available.
    </aside>
    <Step title="Find a payment" id="quickstart">
      <p>Use the same workspace and key mode that created the payment. A test key can only read test payments. Set <code>PAYMENT_ID</code> to the ID from the history response to see its attempts and events.</p>
      <Snippet variants={[
        {language:"curl",label:"History",code:`curl "${base}/v1/payments?limit=10" \\
  -H "Authorization: Bearer $RAILOR_API_KEY"`},
        {language:"curl",label:"One payment",code:`curl "${base}/v1/payments/$PAYMENT_ID" \\
  -H "Authorization: Bearer $RAILOR_API_KEY"`},
      ]} />
      <p><strong>If a request times out,</strong> keep the original payment reference and idempotency key. If the status is <code>unknown</code>, wait for reconciliation. A new payment could pay the same invoice twice.</p>
    </Step>
    <Step title="Test mode and live mode" id="test-mode-and-live-mode">
      <p>Test payments use a connected sandbox or the simulator. Live payments require an approved workspace, an authorized production connection, provider approval and an enabled deployment. The provider holds the funds.</p>
      <details className="manual-more">
        <summary>How to read older payment integrations</summary>
        <p>The creation and submission steps below are currently disabled. Use this reference to trace an existing payment.</p>
        <ol className="manual-list">
          <li><code>POST /v1/beneficiaries</code> saved the recipient’s name, type, country, currency, payout method and bank details. The SDK method is <code>beneficiaries.create</code>.</li>
          <li><code>POST /v1/payments</code> linked the beneficiary ID to an intent with the source country, asset, network, destination country, currency and amount. The SDK could preview a route with <code>routes.plan</code> before <code>payments.create</code>.</li>
          <li>Creation evaluated the policy and prepared a route. Repeating a creation request with the same <code>Idempotency-Key</code> returned the original record. Submission was a separate call to <code>POST /v1/payments/{'{id}'}/submit</code> or <code>payments.submit</code>.</li>
        </ol>
      </details>
    </Step>
      <section className="manual-step">
        <h2 id="payment-states">Payment states</h2>
        <dl className="flex flex-col divide-y divide-[var(--color-line)] overflow-hidden rounded-[var(--radius-card)] border border-[var(--color-line)] bg-white">
          {STATES.map(([state, meaning]) => (
            <div key={state} className="grid gap-1 px-4 py-2.5 sm:grid-cols-[178px_1fr]">
              <dt className="font-mono text-sm font-semibold">{state}</dt>
              <dd>{meaning}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="manual-step">
        <h2 id="routing">Routing</h2>
        <p>
          Check <code>GET /v1/connections</code> first. Test keys check sandbox accounts and live keys check production accounts.
          A status of <code>unavailable</code> means Railor could not complete a check. These checks count toward <code>not_connected</code> and can be retried.
        </p>
        <p>
          Preview a route with <code>POST /v1/routes</code>. Each candidate lists <code>missing_dimensions</code> so you can see which factors lack evidence.
          A zero score is a measured result. A missing score has no weight in the ranking.
        </p>
        <p>
          Eligibility and your policy are gates — a provider that doesn&apos;t pass is excluded with its reason. The rest are scored on health 25 · reliability 25 · cost 20 · speed 15 · limits 10 · preference 5 (or the Cheapest / Fastest / Most reliable presets). A dimension with no real data drops out and lowers the reported confidence rather than being guessed. On a definitive rejection Railor tries the next provider; on an ambiguous one it never does. <code>POST /v1/routes</code> shows the plan without creating anything.
        </p>
      </section>

      <section className="manual-step">
        <h2 id="price-check">Price check</h2>
        <p>
          <code>POST /v1/prices</code> (and <strong>Price check</strong> in the app) answers “send X, how much arrives, through whom?”. Each row carries its <code>basis</code>, because the numbers are not equally strong:
        </p>
        <dl className="flex flex-col divide-y divide-[var(--color-line)] overflow-hidden rounded-[var(--radius-card)] border border-[var(--color-line)] bg-white">
          {PRICE_BASES.map(([basis, meaning]) => (
            <div key={basis} className="grid gap-1 px-4 py-2.5 sm:grid-cols-[178px_1fr]">
              <dt className="font-mono text-sm font-semibold">{basis}</dt>
              <dd>{meaning}</dd>
            </div>
          ))}
        </dl>
        <p>
          Rows are ranked by <code>recipient_amount</code>. A quote missing a cost component (Airwallex&apos;s FX quote has no transfer fee in it) is marked <code>cost_complete: false</code> and listed after complete ones; market estimates are listed last and never counted as the best price.
        </p>
        <p>Supply <code>context</code> with <code>profile</code> (business, freelancer, sole_proprietor or personal), the account holder&apos;s two-letter <code>country</code>, <code>direction</code> (send or receive) and <code>purpose</code> (services, goods, salary or personal). This uses the same profile checks as the website. An older request without context remains an unscoped reference and receives no best-price claim.</p>
        <Snippet variants={[{ language: "json", label: "Request body", code: `{
  "source_currency": "USD", "destination_currency": "INR", "amount": 1000,
  "include_market": true,
  "context": { "profile": "personal", "country": "IN", "direction": "receive", "purpose": "personal" }
}` }]} />
        <p>Responses retain <code>profile_assessment</code>, <code>public_comparison</code> and <code>public_offer</code> metadata. Use <code>comparable</code> to identify complete estimates that fit the documented profile; consumer observations and conditional offers never become universal cheapest-price claims. Source time and expiry still apply. <code>profile_assessment.kyc</code> carries the identity-check documents the provider publishes and how long its own pages say approval takes (<code>approval_time</code> is <code>null</code> when the provider publishes none), each with its source page and review date.</p>
      </section>

      <section className="manual-step">
        <h2 id="sandbox-scenarios">Sandbox scenarios</h2>
        <p>These scenarios describe the simulator for test mode when there is no sandbox connection. New submissions are currently disabled. The cents in the payment amount determine the outcome.</p>
        <dl className="grid gap-2 sm:grid-cols-2">
          {SCENARIOS.map(([cents, story]) => (
            <div key={cents} className="flex gap-3 rounded-xl border border-[var(--color-line)] bg-white px-3 py-2 text-[15px]">
              <dt className="w-12 shrink-0 font-mono font-semibold">{cents}</dt>
              <dd className="text-[var(--color-muted)]">{story}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="manual-step">
        <h2 id="webhooks">Webhooks</h2>
        <p>
          Register a URL with <code>POST /v1/webhook_endpoints</code>. Check the signature on the original request body before processing an event.
        </p>
        <Snippet
          variants={[
            {
              language: "ts",
              label: "Node.js",
              code: `import { createHmac, timingSafeEqual } from "node:crypto"

export function verifyRailor(secret: string, header: string, rawBody: string) {
  const parts = Object.fromEntries(header.split(",").map((kv) => kv.split("=")))
  const t = Number(parts.t)
  if (!Number.isSafeInteger(t) || Math.abs(Date.now() / 1000 - t) > 300) return false   // stale → reject
  if (!/^[a-f0-9]{64}$/.test(parts.v1 ?? "")) return false
  const expected = createHmac("sha256", secret).update(\`\${t}.\${rawBody}\`).digest("hex")
  return expected.length === parts.v1?.length &&
    timingSafeEqual(Buffer.from(expected), Buffer.from(parts.v1))
}

// header: request.headers["railor-signature"]  →  "t=1790000000,v1=5f2…"`,
            },
          ]}
          caption="Events: payment.created, payment.requires_approval, payment.ready, payment.blocked, payment.submitted, payment.awaiting_funds, payment.processing, payment.completed, payment.failed, payment.returned, payment.cancelled, payment.unknown."
        />
      </section>
    </>
  );
}
