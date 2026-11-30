import { NextResponse } from "next/server";
import { ensureMigrated } from "@railor/database";
import { cronGuard } from "../../../../lib/cron";
import { scanProviderNews } from "../../../../lib/provider-news";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Provider news scan: searches the last day's news for raids, investigations,
 * outages, shutdowns, licence and fee changes at payment providers, saves new
 * findings as DRAFT alerts and emails the operators. Called every 12 hours by
 * Railor's own server (deploy/vps/provider-news.sh), with Bearer CRON_SECRET.
 * Never publishes: an operator approves each alert at /admin/alerts.
 */
export async function POST(request: Request) {
  const denied = cronGuard(request);
  if (denied) return denied;
  await ensureMigrated();
  const run = await scanProviderNews();
  console.log(JSON.stringify({ event: "provider_news_scanned", status: run.status, articles: run.articles, newArticles: run.newArticles, created: run.created.length, merged: run.merged, expired: run.expired, emailed: run.emailed, errors: run.errors.length }));
  return NextResponse.json({ ok: run.status === "ok", ...run }, { status: run.status === "ok" ? 200 : 503 });
}

export { POST as GET };
