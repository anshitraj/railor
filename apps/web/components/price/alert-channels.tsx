"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Check, Lock, Send, X } from "lucide-react";
import { loadAlertChannels, removeAlertChannel, type ChannelState } from "../../app/app/prices/channel-actions";
import { PLAN_PRICES } from "../../lib/plans";
import { toast } from "../toast";
import styles from "./alert-channels.module.css";

/**
 * "Also send it to Telegram / WhatsApp": one tap opens the chat app, and sending
 * the prepared message connects it. Shows nothing until a chat app is set up.
 */
export function AlertChannels({ onNavigate }: { onNavigate?: () => void }) {
  const [state, setState] = useState<{ allowed: boolean; channels: ChannelState[] } | null>(null);
  const load = useCallback(() => { loadAlertChannels().then(setState).catch(() => undefined); }, []);

  useEffect(() => {
    load();
    // Coming back from Telegram or WhatsApp: see whether it connected.
    window.addEventListener("focus", load);
    return () => window.removeEventListener("focus", load);
  }, [load]);

  if (!state?.channels.length) return null;
  const names = state.channels.map((item) => item.name).join(" and ");

  if (!state.allowed) {
    return (
      <p className={styles.locked}>
        <Lock size={13} aria-hidden />
        <span>Also on {names} with {PLAN_PRICES.plus.name} (${PLAN_PRICES.plus.monthlyUsd}/mo)</span>
        <Link href="/app/upgrade" onClick={onNavigate}>Upgrade</Link>
      </p>
    );
  }

  const remove = async (item: ChannelState) => {
    const result = await removeAlertChannel(item.channel).catch(() => ({ ok: false }));
    if (!result.ok) { toast.error(`Couldn’t disconnect ${item.name}`, "Try again in a moment."); return; }
    toast.success(`${item.name} disconnected`, "Rate targets still arrive by email.");
    load();
  };

  return (
    <div className={styles.row}>
      {state.channels.some((item) => item.channel === "whatsapp") ? <p className={styles.cost}>Each WhatsApp alert uses $0.01 of your Railor credit.</p> : null}
      {state.channels.map((item) =>
        item.connected ? (
          <span key={item.channel} className={styles.on}>
            <Check size={14} aria-hidden />{item.name}
            <button type="button" aria-label={`Disconnect ${item.name}`} title={`Disconnect ${item.name}`} onClick={() => void remove(item)}><X size={13} aria-hidden /></button>
          </span>
        ) : item.link ? (
          <a key={item.channel} className={styles.connect} href={item.link} target="_blank" rel="noopener noreferrer">
            <Send size={14} aria-hidden />Connect {item.name}
          </a>
        ) : (
          <button key={item.channel} type="button" className={styles.connect} onClick={() => { toast.error(`${item.name} can’t be reached`, "Try again in a moment."); load(); }}>
            <Send size={14} aria-hidden />Connect {item.name}
          </button>
        ),
      )}
    </div>
  );
}
