import { NextResponse } from "next/server";
import { activeProviderPromotions } from "../../../../lib/provider-promotions";
import { consumeLimit, requestIdentity } from "../../../../lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  if (!/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to) || from === to) {
    return NextResponse.json({ promotions: [] }, { status: 400 });
  }
  const headers = { "Cache-Control": "no-store" };
  if (!await consumeLimit("promotions", requestIdentity(request), 60, 60_000)) return NextResponse.json({ promotions: [] }, { status: 429, headers });
  try {
    // Public and the same for everyone: the CDN answers repeats. The page drops an offer past its end time itself.
    return NextResponse.json({ promotions: await activeProviderPromotions(from, to) }, { headers: { "Cache-Control": "public, max-age=60, s-maxage=120" } });
  } catch {
    // Fail closed if the migration is still rolling out or the database is unavailable.
    return NextResponse.json({ promotions: [] }, { status: 503, headers });
  }
}
