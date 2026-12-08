import { ensureMigrated } from "@railor/database";
import { connectChannel, forgetAddress } from "../../../../lib/message-channels";
import { readLinkToken, replyWhatsApp, whatsappSigned, whatsappVerifies } from "../../../../lib/messaging";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Meta calls this once when the webhook is added, and expects its challenge back. */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  if (params.get("hub.mode") !== "subscribe" || !whatsappVerifies(params.get("hub.verify_token"))) return new Response("Forbidden", { status: 403 });
  return new Response(params.get("hub.challenge") ?? "", { headers: { "content-type": "text/plain" } });
}

interface Message { from?: string; from_user_id?: string; text?: { body?: string } }
interface Payload { entry?: Array<{ changes?: Array<{ value?: { messages?: Message[] } }> }> }

/**
 * What people send Railor's WhatsApp number. "Connect Railor <code>" connects it
 * to the account that made the code, "stop" disconnects it. Every call must be
 * signed with the app secret.
 */
export async function POST(request: Request) {
  const raw = await request.text();
  if (!whatsappSigned(raw, request.headers.get("x-hub-signature-256"))) return new Response("Forbidden", { status: 403 });
  let payload: Payload;
  try { payload = JSON.parse(raw) as Payload; } catch { return new Response("Bad request", { status: 400 }); }
  await ensureMigrated();

  for (const message of (payload.entry ?? []).flatMap((entry) => entry.changes ?? []).flatMap((change) => change.value?.messages ?? [])) {
    // The phone number, or the business-scoped user id when the person's number is hidden.
    const address = message.from ?? message.from_user_id;
    const text = message.text?.body?.trim();
    if (!address || !text) continue;
    const code = /^connect railor\s+([A-Za-z0-9_-]{48})$/i.exec(text)?.[1];
    if (/^stop$/i.test(text)) {
      await forgetAddress("whatsapp", address);
      await replyWhatsApp(address, "Done. Railor won’t message you here.");
    } else if (code) {
      const userId = readLinkToken("whatsapp", code);
      const account = userId ? await connectChannel(userId, "whatsapp", address) : null;
      await replyWhatsApp(address, account
        ? `Connected to Railor (${account}). When a rate you set arrives, you’ll hear it here. Reply STOP to switch off.`
        : "That link has expired. In Railor, open your rate alert and press Connect WhatsApp again.");
    } else {
      await replyWhatsApp(address, "To get rate alerts here, open your rate alert in Railor and press Connect WhatsApp.");
    }
  }
  return Response.json({ ok: true });
}
