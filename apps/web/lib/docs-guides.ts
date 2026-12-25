// Public summaries for the Markdown library and discovery indexes.
export const docsGuides = [
  {
    path: "/docs/quickstart", title: "API quickstart",
    steps: [
      "Try GET /v1/prices?from=USD&to=INR&amount=1000 without a key. Check object=price_check, data, basis and cost_complete.",
      "For eligibility, POST /v1/corridors/search with Authorization: Bearer <API key> and Content-Type: application/json.",
      'Example body: {"entity_country":"IN","destination_country":"AE","asset":"USDC","destination_currency":"AED","customer_type":"business"}',
      "Read providers_checked and counts. Check eligibility, reasons, outstanding_requirements, evidence and last_verified_at.",
    ],
  },
  {
    path: "/docs/compare", title: "Compare a transfer",
    steps: [
      "Open Convert currencies. Choose the transfer method, profile and direction. Set the sending amount and both currencies.",
      "Under Prices, compare Highest payout, Fastest and Lowest fee. A lower fee may come with a different exchange rate.",
      "Select a provider to check the source, total cost, KYC, fees, limits and delivery time. Confirm final terms with the provider.",
    ],
  },
  {
    path: "/docs/saved", title: "Saved routes and alerts",
    steps: [
      "Open Saved routes. Save a popular pair or use Custom pair. Compare requests a fresh price.",
      "Select Updates, verify the email and choose a schedule or threshold. Enter the target in receiving units per sending unit, then select Turn on updates.",
      "Threshold alerts fire once. Daily updates depend on the plan and may use wallet credit. To keep the route and stop emails, select Unsubscribe.",
    ],
  },
  {
    path: "/docs/history", title: "History and activity",
    steps: [
      "Search the last ten results or filter by Prices, Tools or Workspace. Select a result to resume. File summaries and chat links stay in the browser.",
      "Expand Activity and payments to see seven days of price checks, provider visits and payments. Extra found measures a potential difference from the median option.",
      "Switch between Routes, Providers and Payouts in Activity breakdown. Open Recent payments to check payment status.",
    ],
  },
  {
    path: "/docs/guides", title: "Provider eligibility",
    steps: [
      "In Why this route, set the company's country, customer type, destination country, source asset and payout currency. Add network and payout filters if needed.",
      "supported means published information covers the route. additional_requirements means conditions remain. unavailable means a rule blocks it. unknown means evidence is incomplete.",
      "Check reasons, outstanding requirements, evidence links and verification dates. Confirm account-specific conditions with the provider.",
    ],
  },
  {
    path: "/docs/payments", title: "Payment states and reconciliation",
    steps: [
      "Creating and submitting payments are disabled (403 beneficiaries_disabled). Use existing records for status checks, cancellation where available and reconciliation.",
      "After a timeout, look up the existing payment before taking further action. Preserve payment identifiers and idempotency keys.",
      "Verify webhook signatures against the original request body. See the full page for the state table, routing, price fields, sandbox examples and webhook verification.",
    ],
  },
  {
    path: "/docs/keys", title: "API keys and usage",
    steps: [
      "Owners and admins can open Developers > API keys and create a live key when there is no active one. Store it server-side as RAILOR_API_KEY.",
      "Send Authorization: Bearer <API key> to GET /v1/usage. Confirm the request count in Developers > Usage. Keep keys out of prompts and client code.",
      "Replacing a key stops the previous one. Update each service and recheck Usage. Revoke to end access without issuing a replacement.",
    ],
  },
  {
    path: "/docs/sdks", title: "TypeScript and Python SDKs",
    steps: [
      "Install from the Railor repository. Use pnpm add @railor/sdk --workspace in the consuming package or python -m pip install -e packages/sdk-python from the root.",
      "Both clients read RAILOR_API_KEY. Use corridors.search with camelCase arguments in TypeScript and snake_case arguments in Python. Responses use snake_case.",
      "Compare providers_checked and counts against the same REST search, then identify providers by slug. See the full page for the method table.",
    ],
  },
  {
    path: "/docs/cli", title: "Command line",
    steps: [
      "In the repository, run pnpm install and pnpm cli --help. Set RAILOR_API_KEY in the environment. RAILOR_API_URL overrides the server.",
      "Try pnpm cli corridors search --entity IN --to AE --asset USDC --currency AED --json. Compare provider slugs and evidence dates.",
      "Use providers list, capabilities list, changes list --since 7d and watch list for read operations. Watch add and remove change the workspace.",
    ],
  },
  {
    path: "/docs/changelog", title: "Changelog",
    steps: [
      "18 December 2026: Convert currencies opens first. History contains weekly activity and recent payments.",
      "0.7.0 opens 7 days of recorded payouts through the standard MCP endpoint. 0.6.0 adds currency conversion before fees, provider guides and ten example questions. 0.5.0 adds a price history chart, published-fee totals in compact comparisons and provider links to MCP. 0.4.0 adds historical MCP pricing and Cursor and Gemini setup. 0.3.0: CLI and change feed date filters. 0.2.0: eligibility checks, watchlists and alerts. 0.1.0: provider search, evidence, API and MCP.",
    ],
  },
];
