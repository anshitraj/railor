import "server-only";
import { and, eq, ne } from "drizzle-orm";
import { getDb, messageChannels, users } from "@railor/database";
import { channelConfigured, sendTelegram, sendWhatsAppAlert, type Channel } from "./messaging";
import { goHref } from "./provider-go";
import { formatMoney } from "./rate-alert-rules";
import { chargeWalletUsage, walletCovers } from "./wallet";

export async function connectedChannels(userId: string): Promise<Array<{ channel: Channel; address: string }>> {
  const db = await getDb();
  return db.select({ channel: messageChannels.channel, address: messageChannels.address }).from(messageChannels).where(eq(messageChannels.userId, userId));
}

/**
 * Remembers where to reach this account. A chat belongs to one account at a
 * time, so connecting it here takes it away from any other. Returns the
 * account's email, partly hidden, so the reply can say who was connected.
 */
export async function connectChannel(userId: string, channel: Channel, address: string): Promise<string | null> {
  const db = await getDb();
  const [user] = await db.select({ email: users.email }).from(users).where(eq(users.id, userId)).limit(1);
  if (!user) return null;
  await db.delete(messageChannels).where(and(eq(messageChannels.channel, channel), eq(messageChannels.address, address), ne(messageChannels.userId, userId)));
  await db.insert(messageChannels).values({ userId, channel, address })
    .onConflictDoUpdate({ target: [messageChannels.userId, messageChannels.channel], set: { address, connectedAt: new Date() } });
  const [name = "", domain = ""] = user.email.split("@");
  return `${name.slice(0, 2)}•••@${domain}`;
}

export async function disconnectChannel(userId: string, channel: Channel): Promise<void> {
  const db = await getDb();
  await db.delete(messageChannels).where(and(eq(messageChannels.userId, userId), eq(messageChannels.channel, channel)));
}

/** For "stop" sent from the chat itself, or a chat that blocked Railor. */
export async function forgetAddress(channel: Channel, address: string): Promise<void> {
  const db = await getDb();
  await db.delete(messageChannels).where(and(eq(messageChannels.channel, channel), eq(messageChannels.address, address)));
}

export interface TargetReached {
  from: string;
  to: string;
  amount: number;
  /** Destination currency per 1 unit sent, as the best price delivers it now. */
  rate: number;
  providerSlug: string;
  providerName: string;
  receives: number;
  origin: string;
  compareUrl: string;
}

const rateText = (rate: number) => rate.toLocaleString("en-US", { maximumFractionDigits: rate >= 10 ? 2 : 4 });

/** Pays for the chat messages that cost money. WhatsApp does; Telegram is free. */
export interface WhatsAppBilling {
  organizationId: string;
  /** Names this one alert, so it can never be charged twice. */
  key: string;
}

/**
 * Tells every chat this person connected that their rate arrived. A WhatsApp
 * message is sent only when the wallet covers it, and charged only once Meta
 * has accepted it.
 */
export async function sendTargetReached(userId: string, alert: TargetReached, billing: WhatsAppBilling): Promise<{ sent: number; failed: number; unpaid: number }> {
  const result = { sent: 0, failed: 0, unpaid: 0 };
  const pair = `${alert.from} to ${alert.to}`;
  const rate = rateText(alert.rate);
  const receives = formatMoney(alert.receives, alert.to);
  const sending = formatMoney(alert.amount, alert.from);
  const path = goHref(alert.providerSlug, { from: alert.from, to: alert.to, amount: alert.amount });
  for (const { channel, address } of await connectedChannels(userId)) {
    if (!channelConfigured(channel)) continue;
    if (channel === "whatsapp" && !(await walletCovers(billing.organizationId, "whatsapp_alert"))) {
      result.unpaid += 1;
      continue;
    }
    const delivery = channel === "telegram"
      ? await sendTelegram(address, `Your rate arrived: ${pair} is now ${rate}.\n${alert.providerName} delivers ${receives} for ${sending}.\n\nSend /stop to switch these off.`, [
          ...(path ? [{ label: `Send with ${alert.providerName}`, url: `${alert.origin}${path}` }] : []),
          { label: "Compare all prices", url: alert.compareUrl },
        ])
      // The order matches the {{1}}…{{6}} of the approved template.
      : await sendWhatsAppAlert(address, [pair, rate, alert.providerName, receives, sending, alert.compareUrl]);
    if (delivery === "sent") {
      result.sent += 1;
      if (channel === "whatsapp") await chargeWalletUsage(billing.organizationId, "whatsapp_alert", { idempotencyKey: billing.key, userId });
    } else result.failed += 1;
    if (delivery === "gone") await forgetAddress(channel, address);
  }
  return result;
}
