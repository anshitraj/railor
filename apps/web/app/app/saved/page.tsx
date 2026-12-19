import { canEditFxMonitor } from "../../../lib/workspace-profile";
import { redirect } from "next/navigation";
import { fxTicker, TICKER_PAIRS } from "@railor/core";
import { getSession } from "../../../lib/auth";
import { getEntitlement } from "../../../lib/entitlements";
import { listSavedPairsWithAlerts } from "../../../lib/rate-alerts";
import { SavedRoutesWorkspace, type SuggestedCorridor } from "../../../components/app/saved-routes-workspace";

export const dynamic = "force-dynamic";
export const metadata = { title: "Saved routes" };

const BASE_CORRIDORS: SuggestedCorridor[] = [
  { from: "USD", to: "EUR", amount: 1000, label: "US to Europe" },
  { from: "USD", to: "MXN", amount: 1000, label: "US to Mexico" },
  { from: "USD", to: "INR", amount: 1000, label: "US to India" },
  { from: "GBP", to: "EUR", amount: 1000, label: "UK to Europe" },
  { from: "USD", to: "GBP", amount: 1000, label: "US to UK" },
  { from: "USD", to: "PHP", amount: 1000, label: "US to Philippines" },
  { from: "GBP", to: "USD", amount: 1000, label: "UK to US" },
  { from: "GBP", to: "INR", amount: 1000, label: "UK to India" },
  { from: "GBP", to: "NGN", amount: 1000, label: "UK to Nigeria" },
  { from: "AED", to: "INR", amount: 5000, label: "UAE to India" },
  { from: "AED", to: "PKR", amount: 5000, label: "UAE to Pakistan" },
  { from: "AED", to: "PHP", amount: 5000, label: "UAE to Philippines" },
  { from: "AED", to: "GBP", amount: 5000, label: "UAE to UK" },
  { from: "EUR", to: "USD", amount: 1000, label: "Europe to US" },
  { from: "EUR", to: "GBP", amount: 1000, label: "Europe to UK" },
  { from: "EUR", to: "INR", amount: 1000, label: "Europe to India" },
  { from: "EUR", to: "MAD", amount: 1000, label: "Europe to Morocco" },
  { from: "CAD", to: "USD", amount: 1000, label: "Canada to US" },
  { from: "CAD", to: "INR", amount: 1000, label: "Canada to India" },
  { from: "CAD", to: "PHP", amount: 1000, label: "Canada to Philippines" },
  { from: "CAD", to: "EUR", amount: 1000, label: "Canada to Europe" },
  { from: "AUD", to: "USD", amount: 1000, label: "Australia to US" },
  { from: "AUD", to: "GBP", amount: 1000, label: "Australia to UK" },
  { from: "AUD", to: "PHP", amount: 1000, label: "Australia to Philippines" },
  { from: "AUD", to: "INR", amount: 1000, label: "Australia to India" },
  { from: "SGD", to: "MYR", amount: 1000, label: "Singapore to Malaysia" },
  { from: "SGD", to: "PHP", amount: 1000, label: "Singapore to Philippines" },
  { from: "SGD", to: "IDR", amount: 1000, label: "Singapore to Indonesia" },
  { from: "SGD", to: "INR", amount: 1000, label: "Singapore to India" },
];

const EU_PRIORITY: Array<[string, string]> = [["EUR", "USD"], ["EUR", "GBP"], ["EUR", "INR"], ["EUR", "MAD"]];

const COUNTRY_PRIORITY: Record<string, Array<[string, string]>> = {
  US: [["USD", "MXN"], ["USD", "EUR"], ["USD", "INR"], ["USD", "PHP"], ["USD", "GBP"]],
  GB: [["GBP", "EUR"], ["GBP", "USD"], ["GBP", "INR"], ["GBP", "NGN"]],
  AE: [["AED", "INR"], ["AED", "PKR"], ["AED", "PHP"], ["AED", "GBP"]],
  CA: [["CAD", "USD"], ["CAD", "INR"], ["CAD", "PHP"], ["CAD", "EUR"]],
  AU: [["AUD", "USD"], ["AUD", "GBP"], ["AUD", "PHP"], ["AUD", "INR"]],
  SG: [["SGD", "MYR"], ["SGD", "PHP"], ["SGD", "IDR"], ["SGD", "INR"]],
  DE: EU_PRIORITY,
  FR: EU_PRIORITY,
  NL: EU_PRIORITY,
  ES: EU_PRIORITY,
  IT: EU_PRIORITY,
  IE: EU_PRIORITY,
  EU: EU_PRIORITY,
  IN: [["USD", "INR"], ["GBP", "INR"], ["EUR", "INR"], ["AED", "INR"]],
};

function orderSuggestions(country: string | null): SuggestedCorridor[] {
  const priority = COUNTRY_PRIORITY[country?.trim().toUpperCase() ?? ""] ?? [];
  if (!priority.length) return BASE_CORRIDORS.slice(0, 6);
  const rank = (c: SuggestedCorridor) => {
    const idx = priority.findIndex(([f, t]) => f === c.from && t === c.to);
    return idx >= 0 ? idx : 100;
  };
  return [...BASE_CORRIDORS].sort((a, b) => rank(a) - rank(b)).slice(0, 6);
}

/** Everything saved from Transfer, one tap from a fresh comparison. */
export default async function SavedPage() {
  const session = await getSession();
  if (!session?.organization) redirect("/login");
  const org = session.organization;
  const [pairs, entitlement] = await Promise.all([
    listSavedPairsWithAlerts(org.id, session.user.id, canEditFxMonitor(org, session.role)).catch(() => []),
    getEntitlement(org.id),
  ]);

  const suggestedCorridors = orderSuggestions(org.entityCountry);
  // Batch visible routes in one pass. Keep the existing limit on custom saved pairs.
  const standard = new Set(TICKER_PAIRS.map(([from, to]) => from + ":" + to));
  const requested = new Map<string, [string, string]>();
  let custom = 0;
  for (const { from, to } of [...pairs, ...suggestedCorridors]) {
    const key = from + ":" + to;
    if (requested.has(key)) continue;
    if (!standard.has(key)) {
      if (custom >= 8) continue;
      custom++;
    }
    requested.set(key, [from, to]);
  }
  const rates = fxTicker([...requested.values()])
    .then(rows => Object.fromEntries(rows.map(row => [row.from + ":" + row.to, row.rate])))
    .catch(() => ({}));

  return (
    <SavedRoutesWorkspace
      initialPairs={pairs}
      plan={entitlement.plan}
      limits={{
        savedPairs: entitlement.limits.savedPairs,
        rateAlerts: entitlement.limits.rateAlerts,
      }}
      email={session.user.email}
      pendingRates={rates}
      suggestedCorridors={suggestedCorridors}
    />
  );
}
