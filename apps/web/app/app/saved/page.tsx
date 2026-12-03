import { redirect } from "next/navigation";
import { fxTicker, midMarketRate } from "@railor/core";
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
  const [pairs, entitlement, ticker] = await Promise.all([
    listSavedPairsWithAlerts(org.id, session.user.id).catch(() => []),
    getEntitlement(org.id),
    fxTicker().catch(() => []),
  ]);

  const liveRates: Record<string, number> = {};
  for (const item of ticker) {
    liveRates[`${item.from}:${item.to}`] = item.rate;
  }

  const missingPairs = Array.from(
    new Map(
      pairs
        .filter((pair) => liveRates[`${pair.from}:${pair.to}`] == null)
        .map((pair) => [`${pair.from}:${pair.to}`, [pair.from, pair.to] as const]),
    ).values(),
  ).slice(0, 8);

  if (missingPairs.length) {
    const extra = await Promise.all(
      missingPairs.map(([from, to]) => midMarketRate(from, to).catch(() => null)),
    );
    for (const item of extra) {
      if (item) liveRates[`${item.from}:${item.to}`] = item.rate;
    }
  }

  const suggestedCorridors = orderSuggestions(org.entityCountry);

  return (
    <SavedRoutesWorkspace
      initialPairs={pairs}
      plan={entitlement.plan}
      limits={{
        savedPairs: entitlement.limits.savedPairs,
        rateAlerts: entitlement.limits.rateAlerts,
      }}
      email={session.user.email}
      liveRates={liveRates}
      suggestedCorridors={suggestedCorridors}
    />
  );
}
