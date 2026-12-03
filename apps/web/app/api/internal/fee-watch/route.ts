import { NextResponse } from "next/server";
import { runFeeWatch } from "@railor/core";
import { ensureMigrated } from "@railor/database";
import { cronGuard } from "../../../../lib/cron";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Daily check of the fee pages behind Railor's published prices (packages/core/src/fee-watch).
 * Does nothing until pages are registered on /admin/fees and a reader key is set. It stops before
 * the function's time limit and reports how many pages are still due.
 */
export async function POST(request: Request) {
  const denied = cronGuard(request);
  if (denied) return denied;
  await ensureMigrated();
  const summary = await runFeeWatch({ budgetMs: 230_000 });
  return NextResponse.json({ ok: true, ...summary });
}

// Vercel Cron only issues GET requests, with the same bearer secret.
export { POST as GET };
