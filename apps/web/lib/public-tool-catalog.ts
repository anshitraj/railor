import { toolPaths } from "./public-tools";

export const previews = {
  "fx-widget": {
    name: "FX widget library",
    title: "Add exchange rates to your site.",
    description: "Choose a chart, converter or payout comparison. Try it with your own currencies and see exactly what visitors will see.",
    workspace: "/app/developers/widget", action: "Use this widget",
    note: "Preview every design free. Publishing requires a Business workspace and an owner or admin.",
  },
  "fx-monitor": {
    name: "FX monitor", title: "Watch a currency pair.",
    description: "Choose a payment amount and explore daily market rates. Change the date range to see how much the same payment was worth over time.",
    workspace: "/app/fx", action: "Open FX monitor",
    note: "Approved business workspaces can save routes, monitor payouts and set alerts.",
  },
  "pricing-intelligence": {
    name: "Pricing intelligence", title: "See the gap between providers.",
    description: "Compare business payouts for the same transfer. Each gap shows how much less a provider would deliver than the highest estimate shown.",
    workspace: "/app/intelligence", action: "Explore pricing history",
    note: "Sign in to research historical prices. Some data requires business approval.",
  },
  payroll: {
    name: "Payroll pricing", title: "Estimate a payroll run.",
    description: "Enter the amount you send per person and the number of people paid on this route. Compare estimated payouts for equal transfers.",
    workspace: "/app/payroll", action: "Open payroll pricing",
    note: "File imports and payroll connections stay in your business workspace.",
  },
  "payment-audit": {
    name: "Payment audit", title: "Did the full payment arrive?",
    description: "Enter the expected payout and the amount credited in the same currency. Check the difference before reviewing a bank statement.",
    workspace: "/app/audit", action: "Open payment audit",
    note: "This check runs in your browser. Sign in to your business workspace to reconcile a statement.",
  },
  "transfer-check": {
    name: "Transfer check", title: "Check a transfer quote.",
    description: "Enter your total including fees and the amount the recipient was quoted. See how it compares with other payouts for the same route.",
    workspace: "/app/freelancer", action: "Upload an invoice or screenshot",
    note: "You can check figures here. Sign in to upload documents or save invoices.",
  },
  "rate-alerts": {
    name: "Rate alerts", title: "Choose a rate to watch.",
    description: "Explore the recent exchange rate and see what your transfer would be worth at a target rate. Sign in to set up notifications for this pair.",
    workspace: "/app/saved", action: "Set up rate alerts",
    note: "The chart shows market rates before fees. Provider alerts use the payout after fees. Confirm your target and frequency after sign-in.",
  },
} as const;

export type PreviewSlug = keyof typeof previews;

export function isPreviewSlug(slug: string): slug is PreviewSlug {
  return Object.hasOwn(previews, slug);
}

export const toolGroups = [
  {
    title: "Transfers",
    links: [
      ["/prices", "Compare transfers", "Check fees, exchange rates and delivery times."],
      [toolPaths["/app/compare"], "Compare providers", "Compare two payouts side by side."],
      [toolPaths["/app/freelancer"], previews["transfer-check"].name, "Check a quote against other offers."],
      [toolPaths["/app/saved"], previews["rate-alerts"].name, "See what a target rate means for your payment."],
      ["/prices?mode=stablecoin", "Stablecoins", "Explore supported networks and currencies."],
    ],
  },
  {
    title: "Business",
    links: [
      [toolPaths["/app/fx"], previews["fx-monitor"].name, "Inspect daily rates for any currency pair."],
      [toolPaths["/app/intelligence"], previews["pricing-intelligence"].name, "Rank providers by payout and compare gaps."],
      ["/prices?mode=gateways", "Gateway fees", "Estimate fees for accepting a customer payment."],
      ["/tools/compare?type=gateways", "Compare gateways", "Compare published rates, methods and settlement."],
      [toolPaths["/app/payroll"], previews.payroll.name, "Estimate the cost of paying a team."],
      [toolPaths["/app/audit"], previews["payment-audit"].name, "Check a bank credit against an expected payout."],
    ],
  },
  {
    title: "Coverage and integrations",
    links: [
      [toolPaths["/app/developers/widget"], previews["fx-widget"].name, "Preview a widget for your website."],
      [toolPaths["/app/map"], "Route map", "Explore providers by city and country."],
      ["/providers", "Providers", "Find services for personal and business payments."],
      ["/coverage", "Country coverage", "Check payout and onboarding coverage."],
      ["/changes", "Change feed", "Review updates to provider capabilities."],
      ["/docs/quickstart", "API quickstart", "Build a comparison into your product."],
    ],
  },
] as const;
