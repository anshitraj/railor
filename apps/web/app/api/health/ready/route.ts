import { NextResponse } from "next/server";
import { ensureMigrated, getDb } from "@railor/database";
import { sql } from "drizzle-orm";
import { appOrigin } from "../../../../lib/security";
import { arcpayConfig, creemConfig, dodoConfig } from "../../../../lib/billing/config";
import { smtpConfigured } from "../../../../lib/mail";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  if (!process.env.CRON_SECRET || request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    appOrigin(); dodoConfig(); creemConfig(); arcpayConfig();
    if (process.env.NODE_ENV === "production" && (!process.env.DATABASE_URL || process.env.AUTH_EMAIL_TRANSPORT !== "smtp" || !smtpConfigured())) throw new Error("Production configuration incomplete");
    await ensureMigrated();
    await (await getDb()).execute(sql`select "key", window_start, "count", expires_at from public.rate_limit_buckets limit 0`);
    return NextResponse.json({ status: "ready" });
  } catch {
    return NextResponse.json({ status: "not_ready" }, { status: 503 });
  }
}
