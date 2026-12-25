import { NextResponse } from "next/server";
import { ensureMigrated } from "@railor/database";
import { monitorDecisions } from "@railor/core";
import { cronGuard } from "../../../../lib/cron";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Scheduler hook: rechecks recent payment decisions and flags those whose outcome has changed. */
export async function POST(request: Request) {
  const denied = cronGuard(request);
  if (denied) return denied;
  await ensureMigrated();
  return NextResponse.json(await monitorDecisions({ limit: 25 }));
}

// Cloud Scheduler calls this with GET and the same bearer secret (see deploy/web/crons.json).
export const GET = POST;
