"use server";

import { requireSession } from "../../../lib/auth";
import { getEntitlement } from "../../../lib/entitlements";
import { connectedChannels, disconnectChannel } from "../../../lib/message-channels";
import { CHANNELS, CHANNEL_NAME, channelConfigured, createLinkToken, telegramBot, whatsappNumber, type Channel } from "../../../lib/messaging";
import { appOrigin } from "../../../lib/security";

export interface ChannelState {
  channel: Channel;
  name: string;
  connected: boolean;
  /** The chat link that connects it; null when connected, locked by the plan, or the chat app can't be reached. */
  link: string | null;
}

async function connectLink(channel: Channel, userId: string): Promise<string | null> {
  const token = createLinkToken(channel, userId);
  if (!token) return null;
  try {
    if (channel === "telegram") return `https://t.me/${await telegramBot(appOrigin().replace(/\/$/, ""))}?start=${token}`;
    return `https://wa.me/${await whatsappNumber()}?text=${encodeURIComponent(`Connect Railor ${token}`)}`;
  } catch (error) {
    console.error(JSON.stringify({ event: "channel_link_failed", channel, errorType: error instanceof Error ? error.name : "UnknownError" }));
    return null;
  }
}

/** The chat apps Railor can send to, and where this person stands with each. */
export async function loadAlertChannels(): Promise<{ allowed: boolean; channels: ChannelState[] }> {
  const session = await requireSession();
  const configured = CHANNELS.filter(channelConfigured);
  if (!configured.length || !session.organization) return { allowed: false, channels: [] };
  const [{ limits }, connected] = await Promise.all([getEntitlement(session.organization.id), connectedChannels(session.user.id)]);
  const channels = await Promise.all(configured.map(async (channel): Promise<ChannelState> => {
    const on = connected.some((item) => item.channel === channel);
    return { channel, name: CHANNEL_NAME[channel], connected: on, link: !on && limits.messageAlerts ? await connectLink(channel, session.user.id) : null };
  }));
  return { allowed: limits.messageAlerts, channels };
}

export async function removeAlertChannel(channel: Channel): Promise<{ ok: boolean }> {
  const session = await requireSession();
  if (!CHANNELS.includes(channel)) return { ok: false };
  await disconnectChannel(session.user.id, channel);
  return { ok: true };
}
