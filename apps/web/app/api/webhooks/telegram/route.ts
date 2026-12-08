import { ensureMigrated } from "@railor/database";
import { connectChannel, forgetAddress } from "../../../../lib/message-channels";
import { readLinkToken, sendTelegram, telegramRequestAllowed } from "../../../../lib/messaging";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface Update {
  message?: { text?: string; chat?: { id?: number; type?: string } };
  my_chat_member?: { chat?: { id?: number }; new_chat_member?: { status?: string } };
}

/**
 * What people send the Railor bot. "/start <code>" connects the chat to the
 * account that made the code, "/stop" disconnects it. Only Telegram knows the
 * secret header. Anything handled answers 200, so Telegram doesn't repeat it.
 */
export async function POST(request: Request) {
  if (!telegramRequestAllowed(request.headers.get("x-telegram-bot-api-secret-token"))) return new Response("Forbidden", { status: 403 });
  const update = (await request.json().catch(() => ({}))) as Update;
  await ensureMigrated();

  const membership = update.my_chat_member;
  if (membership?.chat?.id !== undefined && membership.new_chat_member?.status === "kicked") {
    await forgetAddress("telegram", String(membership.chat.id));
    return Response.json({ ok: true });
  }

  const { text, chat } = update.message ?? {};
  // Rate alerts are personal: groups are ignored.
  if (chat?.id === undefined || chat.type !== "private" || !text) return Response.json({ ok: true });
  const id = String(chat.id);
  const [command, code] = text.trim().split(/\s+/);

  if (command === "/stop") {
    await forgetAddress("telegram", id);
    await sendTelegram(id, "Done. Railor won’t message you here.");
  } else if (command === "/start" && code) {
    const userId = readLinkToken("telegram", code);
    const account = userId ? await connectChannel(userId, "telegram", id) : null;
    await sendTelegram(id, account
      ? `Connected to Railor (${account}). When a rate you set arrives, you’ll hear it here. Send /stop to switch off.`
      : "That link has expired. In Railor, open your rate alert and press Connect Telegram again.");
  } else {
    await sendTelegram(id, "To get rate alerts here, open your rate alert in Railor and press Connect Telegram.");
  }
  return Response.json({ ok: true });
}
