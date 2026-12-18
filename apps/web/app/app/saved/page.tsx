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
  { from: "USD", to: "INR", amount: 1000, label: "US to India" },
  { from: "GBP", to: "INR", amount: 1000, label: "UK to India" },
  { from: "EUR", to: "INR", amount: 1000, label: "Europe to India" },
  { from: "AED", to: "INR", amount: 5000, label: "UAE to India" },
  { from: "USD", to: "EUR", amount: 1000, label: "US to Europe" },
  { from: "USD", to: "GBP", amount: 1000, label: "US to UK" },
  { from: "USD", to: "PHP", amount: 1000, label: "US to Philippines" },
  { from: "USD", to: "MXN", amount: 1000, label: "US to Mexico" },
];

const COUNTRY_PRIORITY: Record<string, Array<[string, string]>> = {
  US: [["USD", "INR"], ["USD", "EUR"], ["USD", "GBP"], ["USD", "MXN"]],
  GB: [["GBP", "INR"], ["USD", "GBP"], ["EUR", "INR"], ["USD", "INR"]],
  AE: [["AED", "INR"], ["USD", "INR"], ["GBP", "INR"], ["USD", "EUR"]],
  IN: [["USD", "INR"], ["GBP", "INR"], ["EUR", "INR"], ["AED", "INR"]],
};

function orderSuggestions(country: string | null): SuggestedCorridor[] {
  const priority = COUNTRY_PRIORITY[country ?? ""] ?? [];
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
