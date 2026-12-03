import { NextResponse } from "next/server";
import { kycFor, type KycProfile } from "@railor/core";
import { consumeLimit, requestIdentity } from "../../../lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SLUG_RE = /^[a-z0-9][a-z0-9:_-]{0,63}$/i;
const COUNTRY_RE = /^[A-Z]{2}$/;
const PROFILES = new Set<KycProfile>(["personal", "freelancer", "sole_proprietor", "business"]);

/**
 * Returns first-party published KYC documents and approval turnaround for a
 * single provider slug, profile, country and direction. Kept behind a tiny
 * server endpoint so client comparison drawers don't bundle the full 400+
 * provider KYC directory.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const slug = params.get("slug")?.trim() ?? "";
  const rawProfile = (params.get("profile")?.trim() || "personal") as KycProfile;
  const country = (params.get("country")?.trim() || "IN").toUpperCase();
  const direction = params.get("direction")?.trim() || "receive";

  if (
    !SLUG_RE.test(slug) ||
    !PROFILES.has(rawProfile) ||
    !COUNTRY_RE.test(country) ||
    (direction !== "send" && direction !== "receive")
  ) {
    return NextResponse.json(
      { error: "Provide a valid provider slug, profile, 2-letter country code and direction." },
      { status: 400 },
    );
  }

  const allowed = await consumeLimit("kyc", requestIdentity(request), 120, 60_000);
  if (!allowed) {
    return NextResponse.json({ error: "Too many KYC lookups. Try again in a minute." }, { status: 429 });
  }

  const kyc = kycFor(slug, { profile: rawProfile, country, direction });
  return NextResponse.json(
    { kyc },
    { headers: { "Cache-Control": "private, max-age=300" } },
  );
}
