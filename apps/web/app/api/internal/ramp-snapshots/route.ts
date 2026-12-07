import { NextResponse } from "next/server";
import { ensureMigrated } from "@railor/database";
import { cronGuard } from "../../../../lib/cron";
import { recordRampSnapshots } from "../../../../lib/stablecoin-ramps";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Daily: what selling USDT and USDC for INR, MXN and PHP pays on public exchange books, at three sizes. */
export async function POST(request: Request) {
  const denied = cronGuard(request);
  if (denied) return denied;
  await ensureMigrated();
  const { recorded, failed } = await recordRampSnapshots();
  console.log(JSON.stringify({ event: "ramp_snapshots_recorded", recorded, failed }));
  return NextResponse.json({ ok: true, recorded, failed });
}

export { POST as GET };
