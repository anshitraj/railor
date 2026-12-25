import { NextResponse } from "next/server";
import { publicConversionRate } from "../../../../lib/public-conversion";
import { consumeLimit, requestIdentity } from "../../../../lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CODE = /^[A-Z]{3}$/;

/** GET /api/prices/rate?from=USD&to=INR — the mid-market rate for one pair, for the gateway calculator. */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  if (!CODE.test(from) || !CODE.test(to) || from === to) return NextResponse.json({ error: "invalid_pair" }, { status: 400 });
  if (!(await consumeLimit("fx-rate", requestIdentity(request), 60, 60_000))) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const rate = await publicConversionRate(from, to);
  if (rate) return NextResponse.json(rate);
  return NextResponse.json({ error: "rate_unavailable" }, { status: 503 });
}
