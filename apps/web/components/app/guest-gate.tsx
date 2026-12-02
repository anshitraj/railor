"use client";

import Link from "next/link";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Lock, X } from "lucide-react";
import { useModalFocus } from "@railor/ui";
import { RailorMark } from "../brand";
import styles from "./guest-gate.module.css";

export interface GateTarget { href: string; label: string }

/** Where "sign in to continue" leads: the sign-up window, returning to the page they asked for. */
export const signUpHref = (next: string) => `/login?intent=start&next=${encodeURIComponent(next)}`;

/** Shown when a visitor without an account opens a workspace page: a see-through sheet over the page. */
export function GuestGate({ target, onClose }: { target: GateTarget | null; onClose: () => void }) {
  const reduce = useReducedMotion();
  const panel = useModalFocus<HTMLDivElement>(target !== null, onClose);
  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {target ? (
        <motion.div key="layer" className={styles.layer} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.14 } }} transition={{ duration: 0.18 }}>
          <button type="button" className={styles.backdrop} aria-label="Close" tabIndex={-1} onClick={onClose} />
          <motion.div ref={panel} role="dialog" aria-modal="true" aria-labelledby="guest-gate-title" tabIndex={-1} className={styles.dialog}
            initial={reduce ? false : { opacity: 0, y: 16, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.98, transition: { duration: 0.12 } }} transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}>
            <button type="button" className={styles.close} aria-label="Close" onClick={onClose}><X size={16} aria-hidden /></button>
            <span className={styles.mark}><RailorMark size={30} /><i><Lock size={12} aria-hidden /></i></span>
            <h2 id="guest-gate-title">Sign in to continue</h2>
            <p>{target.label} is part of your free Railor workspace. Sign in or create an account to open it.</p>
            <Link href={signUpHref(target.href)} className={styles.primary}>Sign in</Link>
            <button type="button" className={styles.later} onClick={onClose}>Not now</button>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
