import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Telegram and WhatsApp: connecting an account and sending a message. A channel
 * exists only once its keys are set, so nothing is offered that can't be sent.
 *
 * Telegram needs TELEGRAM_BOT_TOKEN (from @BotFather). WhatsApp needs
 * WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_APP_SECRET and
 * WHATSAPP_VERIFY_TOKEN (from Meta), and an approved template for alerts.
 */
export type Channel = "telegram" | "whatsapp";
export const CHANNELS: readonly Channel[] = ["telegram", "whatsapp"];
export const CHANNEL_NAME: Record<Channel, string> = { telegram: "Telegram", whatsapp: "WhatsApp" };

/** "gone": the person blocked Railor or the account no longer exists, so stop sending there. */
export type Delivery = "sent" | "gone" | "failed";

const GRAPH = "https://graph.facebook.com/v26.0";
const LINK_MINUTES = 30;
const env = (name: string) => process.env[name]?.trim() ?? "";

function whatsappConfig() {
  const token = env("WHATSAPP_ACCESS_TOKEN");
  const phoneId = env("WHATSAPP_PHONE_NUMBER_ID");
  const appSecret = env("WHATSAPP_APP_SECRET");
  const verifyToken = env("WHATSAPP_VERIFY_TOKEN");
  if (!token || !phoneId || !appSecret || !verifyToken) return null;
  return { token, phoneId, appSecret, verifyToken, template: env("WHATSAPP_TEMPLATE") || "rate_target_reached", language: env("WHATSAPP_TEMPLATE_LANGUAGE") || "en" };
}

export function channelConfigured(channel: Channel): boolean {
  return channel === "telegram" ? Boolean(env("TELEGRAM_BOT_TOKEN")) : whatsappConfig() !== null;
}

const hmac = (key: string, data: string | Buffer) => createHmac("sha256", key).update(data).digest();

function same(a: string | null | undefined, b: string): boolean {
  const left = Buffer.from(a ?? "");
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/* ─────────────────────────────── connect links ───────────────────────────── */

const linkKey = (channel: Channel) => (channel === "telegram" ? env("TELEGRAM_BOT_TOKEN") : env("WHATSAPP_APP_SECRET"));
const signature = (channel: Channel, key: string, payload: Buffer) => hmac(key, Buffer.concat([Buffer.from(`railor-link:${channel}:`), payload])).subarray(0, 16);

/**
 * A short-lived, signed note of which account asked to connect. It travels
 * through the chat app and back, so nothing needs storing: 48 characters, all
 * safe in a Telegram start link.
 */
export function createLinkToken(channel: Channel, userId: string, now = Date.now()): string | null {
  const key = linkKey(channel);
  const id = Buffer.from(userId.replaceAll("-", ""), "hex");
  if (!key || id.length !== 16) return null;
  const expires = Buffer.alloc(4);
  expires.writeUInt32BE(Math.floor(now / 1000) + LINK_MINUTES * 60);
  const payload = Buffer.concat([id, expires]);
  return Buffer.concat([payload, signature(channel, key, payload)]).toString("base64url");
}

/** The account a token was made for, or null when it is forged, for another channel, or too old. */
export function readLinkToken(channel: Channel, token: string, now = Date.now()): string | null {
  const key = linkKey(channel);
  if (!key || !/^[A-Za-z0-9_-]{48}$/.test(token)) return null;
  const bytes = Buffer.from(token, "base64url");
  const payload = bytes.subarray(0, 20);
  if (!timingSafeEqual(bytes.subarray(20), signature(channel, key, payload))) return null;
  if (payload.readUInt32BE(16) * 1000 < now) return null;
  return payload.subarray(0, 16).toString("hex").replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}

/* ───────────────────────────────── Telegram ──────────────────────────────── */

async function telegram(method: string, body: Record<string, unknown>): Promise<{ ok: boolean; result?: unknown; error_code?: number; description?: string }> {
  const response = await fetch(`https://api.telegram.org/bot${env("TELEGRAM_BOT_TOKEN")}/${method}`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(10_000), cache: "no-store",
  });
  return response.json();
}

export const telegramWebhookSecret = () => hmac(env("TELEGRAM_BOT_TOKEN"), "railor-telegram-webhook").toString("hex");
export const telegramRequestAllowed = (header: string | null) => channelConfigured("telegram") && same(header, telegramWebhookSecret());

let telegramReady: Promise<string> | null = null;

/**
 * The bot's username, after pointing the bot at this site. Done once per server
 * the first time someone asks to connect, so setting the token is the whole setup.
 */
export function telegramBot(origin: string): Promise<string> {
  telegramReady ??= (async () => {
    const me = await telegram("getMe", {});
    const username = (me.result as { username?: string } | undefined)?.username;
    if (!me.ok || !username) throw new Error("Telegram did not accept the bot token.");
    // Telegram only calls https; a local copy of the site must not take the bot over.
    if (origin.startsWith("https://")) {
      const hooked = await telegram("setWebhook", { url: `${origin}/api/webhooks/telegram`, secret_token: telegramWebhookSecret(), allowed_updates: ["message", "my_chat_member"] });
      if (!hooked.ok) throw new Error("Telegram did not accept the webhook.");
    }
    return username;
  })();
  telegramReady.catch(() => { telegramReady = null; });
  return telegramReady;
}

export async function sendTelegram(chatId: string, text: string, buttons: ReadonlyArray<{ label: string; url: string }> = []): Promise<Delivery> {
  try {
    // Telegram rejects the whole message for a button that isn't https.
    const keyboard = buttons.filter((button) => button.url.startsWith("https://")).map((button) => [{ text: button.label, url: button.url }]);
    const sent = await telegram("sendMessage", { chat_id: chatId, text, link_preview_options: { is_disabled: true }, ...(keyboard.length ? { reply_markup: { inline_keyboard: keyboard } } : {}) });
    if (sent.ok) return "sent";
    return sent.error_code === 403 || /chat not found/i.test(sent.description ?? "") ? "gone" : "failed";
  } catch {
    return "failed";
  }
}

/* ───────────────────────────────── WhatsApp ──────────────────────────────── */

export const whatsappVerifies = (token: string | null) => {
  const config = whatsappConfig();
  return config !== null && same(token, config.verifyToken);
};

/** Meta signs every webhook with the app secret over the exact bytes it sent. */
export function whatsappSigned(rawBody: string, header: string | null): boolean {
  const config = whatsappConfig();
  return config !== null && same(header, `sha256=${hmac(config.appSecret, rawBody).toString("hex")}`);
}

let businessNumber: Promise<string> | null = null;

/** The business number people message, in digits, for a wa.me link. */
export function whatsappNumber(): Promise<string> {
  businessNumber ??= (async () => {
    const config = whatsappConfig();
    if (!config) throw new Error("WhatsApp is not configured.");
    const response = await fetch(`${GRAPH}/${config.phoneId}?fields=display_phone_number`, { headers: { authorization: `Bearer ${config.token}` }, signal: AbortSignal.timeout(10_000), cache: "no-store" });
    const body = (await response.json()) as { display_phone_number?: string };
    const digits = body.display_phone_number?.replace(/\D/g, "");
    if (!response.ok || !digits) throw new Error("WhatsApp did not return the business number.");
    return digits;
  })();
  businessNumber.catch(() => { businessNumber = null; });
  return businessNumber;
}

async function whatsapp(address: string, message: Record<string, unknown>): Promise<Delivery> {
  const config = whatsappConfig();
  if (!config) return "failed";
  try {
    // People with a WhatsApp username may hide their number; their user id then goes in `recipient`.
    const to = /^\d+$/.test(address) ? { to: address } : { recipient: address };
    const response = await fetch(`${GRAPH}/${config.phoneId}/messages`, {
      method: "POST", headers: { authorization: `Bearer ${config.token}`, "content-type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", ...to, ...message }), signal: AbortSignal.timeout(10_000), cache: "no-store",
    });
    if (response.ok) return "sent";
    const body = (await response.json().catch(() => ({}))) as { error?: { code?: number } };
    console.error(JSON.stringify({ event: "whatsapp_send_failed", status: response.status, code: body.error?.code ?? null }));
    // 131026: the message can't be delivered to this account.
    return body.error?.code === 131026 ? "gone" : "failed";
  } catch {
    return "failed";
  }
}

/** Free-form text: WhatsApp allows it only within 24 hours of the person's own message. */
export const replyWhatsApp = (address: string, text: string) => whatsapp(address, { type: "text", text: { preview_url: false, body: text } });

/** The approved alert template, which may be sent at any time. Parameters can't hold line breaks. */
export function sendWhatsAppAlert(address: string, values: readonly string[]): Promise<Delivery> {
  const config = whatsappConfig();
  if (!config) return Promise.resolve("failed");
  const parameters = values.map((value) => ({ type: "text", text: value.replace(/\s+/g, " ").trim() }));
  return whatsapp(address, { type: "template", template: { name: config.template, language: { code: config.language }, components: [{ type: "body", parameters }] } });
}
