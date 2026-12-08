import "server-only";
import { eq } from "drizzle-orm";
import { getDb, sharedComparisons } from "@railor/database";
import { buildComparison } from "./compare";
import { buildRouteComparison } from "./route-comparison";
import { addRouteComparisonResearch } from "./route-comparison-research";
import { RouteComparisonRequest } from "./route-comparison-model";
import { routeCard, tableCard } from "./shared-comparison-summary";
import type { MatchupCardInput } from "./matchup-card";

/** What the share card of a saved /compare/[id] link says. */
export async function loadSharedComparisonCard(id: string): Promise<MatchupCardInput | null> {
  const [shared] = await (await getDb()).select().from(sharedComparisons).where(eq(sharedComparisons.id, id)).limit(1);
  if (!shared) return null;
  const route = RouteComparisonRequest.safeParse(shared.query.routeComparison);
  if (!route.success) return tableCard(await buildComparison(shared.providerSlugs));
  const documented = await buildRouteComparison(route.data);
  if (!documented) return null;
  return routeCard(await addRouteComparisonResearch(documented, "read").catch(() => documented));
}
