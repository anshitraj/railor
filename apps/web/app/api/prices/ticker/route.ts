import { NextResponse } from "next/server";
import { fxTicker } from "@railor/core";
import { PRESET_COMPARISONS } from "../../../../lib/compare-presets";
import { consumeLimit, requestIdentity } from "../../../../lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/prices/ticker — mid-market rates for the FX ticker, shared across viewers: the CDN answers repeats for 5 minutes without running this. */
export async function GET(request: Request) {
  if (!(await consumeLimit("fx-ticker", requestIdentity(request), 20, 60_000))) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }
  // The advanced comparison board uses a different fixed set of pairs.
  const pairs = new URL(request.url).searchParams.get("set") === "compare"
    ? PRESET_COMPARISONS.map(({ from, to }): [string, string] => [from, to])
    : undefined;
  return NextResponse.json({ rates: await fxTicker(pairs), source: "Wise public rate (mid-market)" }, { headers: { "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=600" } });
}
