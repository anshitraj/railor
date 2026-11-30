import { NextResponse } from "next/server";
import { loadLiveProviderAlerts } from "@railor/core";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/provider-alerts — reviewed provider news alerts that are showing now
 * (an ED investigation, an outage, a shutdown), in the same shape as Railor's
 * hand-written compliance rules. Public: they are shown beside public prices.
 * Drafts are never returned. Cached briefly at the edge; approving an alert
 * shows within a few minutes.
 */
export async function GET() {
  try {
    const alerts = await loadLiveProviderAlerts();
    return NextResponse.json({ alerts }, { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } });
  } catch {
    // Before the provider_alerts migration is applied, or with the database down, prices still show with the built-in rules.
    return NextResponse.json({ alerts: [] }, { headers: { "Cache-Control": "public, s-maxage=60" } });
  }
}
