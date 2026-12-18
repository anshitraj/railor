"use client";

import Link from "next/link";
import { createPortal } from "react-dom";
import { Lock, X } from "lucide-react";
import { useModalFocus } from "@railor/ui";
import { RailorMark } from "../brand";
import styles from "./guest-gate.module.css";

export interface GateTarget { href: string; label: string }

/** Where "sign in to continue" leads: the sign-up window, returning to the page they asked for. */
export const signUpHref = (next: string) => `/login?intent=start&next=${encodeURIComponent(next)}`;

/** Shown when a visitor without an account opens a workspace page: a see-through sheet over the page. */
export function GuestGate({ target, onClose }: { target: GateTarget | null; onClose: () => void }) {
  const panel = useModalFocus<HTMLDivElement>(target !== null, onClose);
  if (typeof document === "undefined") return null;
  return createPortal(
    <>
      {target ? (
        <div key="layer" className={styles.layer}>
          <button type="button" className={styles.backdrop} aria-label="Close" tabIndex={-1} onClick={onClose} />
          <div ref={panel} role="dialog" aria-modal="true" aria-labelledby="guest-gate-title" tabIndex={-1} className={styles.dialog}>
            <button type="button" className={styles.close} aria-label="Close" onClick={onClose}><X size={16} aria-hidden /></button>
            <span className={styles.mark}><RailorMark size={30} /><i><Lock size={12} aria-hidden /></i></span>
            <h2 id="guest-gate-title">Sign in to continue</h2>
            <p>{target.label} is part of your free Railor workspace. Sign in or create an account to open it.</p>
            <Link href={signUpHref(target.href)} className={styles.primary}>Sign in</Link>
            <button type="button" className={styles.later} onClick={onClose}>Not now</button>
          </div>
        </div>
      ) : null}
    </>,
    document.body,
  );
}
