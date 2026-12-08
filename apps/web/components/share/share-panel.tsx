"use client";

import { useState } from "react";
import { Check, Copy, Download, Share2 } from "lucide-react";
import styles from "./share-panel.module.css";

/**
 * Sends a comparison to someone: the link (which previews as the Railor card),
 * the card itself, or the phone's own share sheet.
 */
export function SharePanel({ path, title }: { path: string; title: string }) {
  const [note, setNote] = useState("");
  const card = `${path}/opengraph-image`;
  const link = () => new URL(path, window.location.origin).href;
  const message = `${title}, compared on Railor`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(link());
      setNote("Link copied.");
    } catch {
      setNote(`Copy this link: ${link()}`);
    }
  }

  async function shareSheet() {
    if (!navigator.share) return copy();
    try {
      // Sending the picture itself is what chat apps show best, where the phone allows it.
      const blob = await fetch(card).then((response) => (response.ok ? response.blob() : null)).catch(() => null);
      const files = blob ? [new File([blob], "railor-comparison.png", { type: "image/png" })] : [];
      if (files.length && navigator.canShare?.({ files })) await navigator.share({ files, title: message, text: `${message}: ${link()}` });
      else await navigator.share({ title: message, text: message, url: link() });
    } catch {
      // Closing the share sheet is not an error.
    }
  }

  const open = (base: string) => window.open(base, "_blank", "noopener,noreferrer");

  return (
    <section className={styles.panel} aria-label="Share this comparison">
      {/* eslint-disable-next-line @next/next/no-img-element -- generated per comparison, already sized */}
      <img className={styles.card} src={card} alt={`Share card: ${title}`} width={1200} height={630} loading="lazy" />
      <div className={styles.actions}>
        <button type="button" className={styles.primary} onClick={() => void copy()}>
          {note === "Link copied." ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />} Copy link
        </button>
        <button type="button" onClick={() => void shareSheet()}><Share2 size={16} aria-hidden /> Share</button>
        <button type="button" onClick={() => open(`https://wa.me/?text=${encodeURIComponent(`${message}: ${link()}`)}`)}>WhatsApp</button>
        <button type="button" onClick={() => open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(message)}&url=${encodeURIComponent(link())}`)}>X</button>
        <button type="button" onClick={() => open(`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(link())}`)}>LinkedIn</button>
        <a href={card} download="railor-comparison.png"><Download size={16} aria-hidden /> Download card</a>
      </div>
      {note ? <p className={styles.note} role="status">{note}</p> : null}
    </section>
  );
}
