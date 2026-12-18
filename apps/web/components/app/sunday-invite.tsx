"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, LockKeyhole, Sparkles } from "lucide-react";
import { RailorMark } from "../brand";
import styles from "./coming-soon.module.css";

/** What someone without a Sunday invite sees: what it is, and one click to ask for it. */
export function SundayInvite({ email }: { email: string }) {
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");

  const request = async () => {
    setState("sending");
    try {
      const response = await fetch("/api/notify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ feature: "sunday" }),
      });
      setState(response.ok ? "done" : "error");
    } catch {
      setState("error");
    }
  };

  return (
    <div className="product-page">
      <section className={styles.stage} aria-labelledby="sunday-invite-title">
        <span className={styles.orb} data-tone="a" aria-hidden />
        <span className={styles.orb} data-tone="b" aria-hidden />
        <div className={styles.card}>
          <div className={styles.mark} aria-hidden>
            <RailorMark size={46} />
            <span className={styles.badgeIcon}><LockKeyhole size={15} /></span>
          </div>
          <span className={styles.pill}><i aria-hidden />Invite only</span>
          <h1 id="sunday-invite-title">Sunday is invite only</h1>
          <p>The analyst for fintechs: who can partner with you, who could buy from you, what a launch needs, and where you stand on price.</p>
          <ul>
            <li>Price leader per corridor and amount</li>
            <li>Fee and FX-margin changes over time</li>
            <li>Launches, enforcement and complaints</li>
          </ul>
          <div className={styles.actions}>
            <button type="button" className={`${styles.primary} press`} onClick={() => void request()} disabled={state === "sending" || state === "done"}>
              {state === "done" ? <Check size={16} aria-hidden /> : <Sparkles size={16} aria-hidden />}
              {state === "done" ? "Request sent" : state === "sending" ? "Sending…" : "Request access"}
            </button>
            <Link href="/app/prices" className={`${styles.ghost} press`}>Convert currencies</Link>
          </div>
          <p role="status">
            {state === "error" ? "That didn’t send. Try again." : state === "done" ? `We’ll open it for ${email} when you’re invited.` : `Signed in as ${email}`}
          </p>
        </div>
      </section>
    </div>
  );
}
