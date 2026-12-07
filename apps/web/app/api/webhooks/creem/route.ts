import { NextResponse } from "next/server";
import { creemConfig } from "../../../../lib/billing/config";
import { verifyCreemWebhook } from "../../../../lib/billing/creem";
import { handleCreemEvent } from "../../../../lib/billing/service";

export const dynamic = "force-dynamic";

/**
 * Creem events. The signature proves Creem sent it; what it says is then read
 * back from Creem's API before anything is credited. A failure answers 500 so
 * Creem retries.
 */
export async function POST(request: Request) {
  const config = creemConfig();
  if (!config?.webhookSecret) return NextResponse.json({ error: "not_configured" }, { status: 503 });
  const raw = await request.text();
  if (raw.length > 512_000) return NextResponse.json({ error: "too_large" }, { status: 413 });
  if (!verifyCreemWebhook(raw, request.headers.get("creem-signature"), config.webhookSecret)) return NextResponse.json({ error: "invalid_signature" }, { status: 401 });
  let event: unknown;
  try { event = JSON.parse(raw); } catch { return NextResponse.json({ error: "invalid_json" }, { status: 400 }); }
  try {
    await handleCreemEvent(event);
  } catch (error) {
    console.error("[billing] Creem webhook", error);
    return NextResponse.json({ error: "retry" }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}
