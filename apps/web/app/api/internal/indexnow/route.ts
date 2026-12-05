import { NextResponse } from "next/server";
import { cronGuard } from "../../../../lib/cron";
import { submitIndexNow } from "../../../../lib/indexnow";
import { absoluteUrl } from "../../../../lib/seo";
import { sitemapEntries } from "../../../sitemap";

export const dynamic = "force-dynamic";

function allIndexableUrls(): string[] {
  return [...sitemapEntries().map((entry) => entry.url), absoluteUrl("/llms.txt"), absoluteUrl("/llms-full.txt")];
}

/** Scheduled daily IndexNow ping for all sitemap, country, guide, and llms discovery URLs. */
export async function GET(request: Request) {
  const blocked = cronGuard(request);
  if (blocked) return blocked;

  const result = await submitIndexNow(allIndexableUrls());
  return NextResponse.json(result, { status: result.configured && !result.ok ? 502 : 200 });
}

/** Manual or deploy-hook IndexNow ping accepting an optional `{ urls: string[] }` list. */
export async function POST(request: Request) {
  const blocked = cronGuard(request);
  if (blocked) return blocked;

  const body = (await request.json().catch(() => ({}))) as { urls?: unknown };
  const requestedUrls = Array.isArray(body.urls)
    ? body.urls.filter((u): u is string => typeof u === "string" && u.trim().length > 0)
    : [];
  const targets = requestedUrls.length ? requestedUrls : allIndexableUrls();

  const result = await submitIndexNow(targets);
  return NextResponse.json(result, { status: result.configured && !result.ok ? 502 : 200 });
}
