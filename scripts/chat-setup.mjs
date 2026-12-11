#!/usr/bin/env node
/**
 * Checks the Telegram and WhatsApp keys with their owners, and with --publish gives them to the live
 * Cloud Run service. Either channel can be set up on its own.
 *
 *   node scripts/chat-setup.mjs --env-file E:\Railor\.env --publish
 *
 * Telegram: TELEGRAM_BOT_TOKEN (from @BotFather). Nothing else: the site points the bot at itself.
 * WhatsApp: WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_APP_SECRET (from Meta).
 * The verify token is made here if you have none. No key is ever printed.
 */
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { publish, readEnvFile } from "./cloud-run.mjs";

const SITE = "https://www.railor.xyz";
const WHATSAPP = ["WHATSAPP_ACCESS_TOKEN", "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_APP_SECRET"];
/** Meta approves the wording once. The six values arrive in the order lib/message-channels.ts sends them. */
export const TEMPLATE_BODY = "Your rate arrived: {{1}} is now {{2}}.\n{{3}} delivers {{4}} for {{5}}.\nCompare all prices: {{6}}\nReply STOP to switch these off.";

/** Which channels have keys, each one verified. Returns what to publish. */
export async function check(values, { fetcher = fetch, log = console.log } = {}) {
  const secrets = {};
  const plain = {};

  const telegram = values.TELEGRAM_BOT_TOKEN?.trim();
  if (telegram) {
    const body = await (await fetcher(`https://api.telegram.org/bot${telegram}/getMe`)).json();
    if (!body.ok) throw new Error("Telegram did not accept TELEGRAM_BOT_TOKEN. Copy it again from @BotFather.");
    log(`Telegram  ok, bot @${body.result.username}`);
    secrets.TELEGRAM_BOT_TOKEN = telegram;
  }

  if (WHATSAPP.some((name) => values[name]?.trim())) {
    const missing = WHATSAPP.filter((name) => !values[name]?.trim());
    if (missing.length) throw new Error(`WhatsApp also needs ${missing.join(" and ")}.`);
    const phoneId = values.WHATSAPP_PHONE_NUMBER_ID.trim();
    if (!/^\d+$/.test(phoneId)) throw new Error("WHATSAPP_PHONE_NUMBER_ID is the numeric ID Meta shows, not the phone number.");
    const response = await fetcher(`https://graph.facebook.com/v26.0/${phoneId}?fields=display_phone_number`, { headers: { authorization: `Bearer ${values.WHATSAPP_ACCESS_TOKEN.trim()}` } });
    const body = await response.json();
    if (!response.ok || !body.display_phone_number) throw new Error(`Meta did not accept the WhatsApp keys: ${body.error?.message ?? response.status}`);
    log(`WhatsApp  ok, number ${body.display_phone_number}`);
    secrets.WHATSAPP_ACCESS_TOKEN = values.WHATSAPP_ACCESS_TOKEN.trim();
    secrets.WHATSAPP_APP_SECRET = values.WHATSAPP_APP_SECRET.trim();
    secrets.WHATSAPP_VERIFY_TOKEN = values.WHATSAPP_VERIFY_TOKEN?.trim() || randomBytes(24).toString("hex");
    plain.WHATSAPP_PHONE_NUMBER_ID = phoneId;
    for (const name of ["WHATSAPP_TEMPLATE", "WHATSAPP_TEMPLATE_LANGUAGE"]) if (values[name]?.trim()) plain[name] = values[name].trim();
  }

  if (!Object.keys(secrets).length) throw new Error("No chat keys found. Add TELEGRAM_BOT_TOKEN, or the WHATSAPP_ keys, to the env file.");
  return { secrets, plain };
}

async function main() {
  const args = process.argv.slice(2);
  const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  const envFile = path.resolve(option("--env-file") ?? ".env");
  const kept = path.join(path.dirname(envFile), ".env.chat.local");
  // The verify token made on an earlier run is reused, so what was typed into Meta stays right.
  const values = { ...readEnvFile(kept), ...readEnvFile(envFile) };
  const settings = await check(values);

  const verifyToken = settings.secrets.WHATSAPP_VERIFY_TOKEN;
  if (verifyToken) writeFileSync(kept, `WHATSAPP_VERIFY_TOKEN=${verifyToken}\n`);

  if (args.includes("--publish")) {
    publish(settings);
    console.log("Published to Cloud Run.");
  } else console.log("Keys check out. Run again with --publish to switch them on.");

  if (verifyToken) {
    console.log(`\nTwo things left for WhatsApp, both in Meta's dashboard:
1. Webhook: callback URL ${SITE}/api/webhooks/whatsapp, verify token from ${kept}, subscribe to "messages".
2. Message template: name ${values.WHATSAPP_TEMPLATE || "rate_target_reached"}, category Utility, language ${values.WHATSAPP_TEMPLATE_LANGUAGE || "English (en)"}, body:\n\n${TEMPLATE_BODY}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
