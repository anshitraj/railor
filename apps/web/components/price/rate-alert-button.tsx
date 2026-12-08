"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { BellPlus, BellRing, Loader2, Lock, Mail, X } from "lucide-react";
import { removePriceAlert, setPriceAlert } from "../../app/app/prices/actions";
import type { SavedPair } from "../../lib/saved-pairs";
import type { RateAlertSummary } from "../../lib/rate-alerts";
import { PLAN_PRICES, allowedFrequencies, type AlertFrequency, type Plan } from "../../lib/plans";
import { describeAlert, formatTargetRate } from "../../lib/rate-alert-label";
import { RailorBrand } from "../brand";
import { toast } from "../toast";
import { AlertChannels } from "./alert-channels";
import { track } from "../../lib/telemetry/track";
import styles from "./rate-alert.module.css";

const EASE = [0.23, 1, 0.32, 1] as const;

function Switch({ checked, onChange, label, disabled, locked }: { checked: boolean; onChange: (value: boolean) => void; label: string; disabled?: boolean; locked?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} className={styles.switch} data-on={checked || undefined} data-locked={locked || undefined} onClick={() => onChange(!checked)}>
      <span aria-hidden />
    </button>
  );
}

/**
 * Email me updates for this pair, in a glass dialog: where the email goes, then
 * three switches: Daily updates (paid plans only, disabled on Free), Weekly
 * updates (available to everyone), and Threshold updates (emails once when the
 * best price reaches a rate you choose, also on Telegram or WhatsApp). A pair
 * that isn't saved yet is saved first (ensurePair).
 */
export function RateAlertButton({ pair, ensurePair, onChange, compact = false, disabled = false, plan, email, route, bestRate }: {
  pair: SavedPair | null;
  ensurePair?: () => Promise<SavedPair | null>;
  onChange: (pairId: string, alert: RateAlertSummary | undefined) => void;
  compact?: boolean;
  disabled?: boolean;
  /** The workspace's plan, used to gate daily updates (also enforced server-side). */
  plan?: Plan;
  /** The signed-in account's address, shown as where the emails go. */
  email?: string | null;
  /** The pair, for a transfer that isn't saved yet. */
  route?: { from: string; to: string };
  /** The best rate right now (destination per 1 unit sent), to suggest a target and show what to beat. */
  bestRate?: number | null;
}) {
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const first = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const alert = pair?.alert;
  const from = pair?.from ?? route?.from ?? "";
  const to = pair?.to ?? route?.to ?? "";
  const hasDaily = plan ? allowedFrequencies(plan).includes("daily") : false;
  const [digestMode, setDigestMode] = useState<AlertFrequency | null>(hasDaily ? "daily" : "weekly");
  const [target, setTarget] = useState(false);
  const [rateText, setRateText] = useState("");
  const [error, setError] = useState("");
  // The dialog is drawn into <body>, which only exists in the browser: wait until mounted so server rendering never touches it.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // Each time the dialog opens it starts from what is saved, or from the best available cadence for a new alert.
  useEffect(() => {
    if (!open) return;
    if (alert) {
      const savedDigest = alert.digest ? alert.frequency : null;
      setDigestMode(savedDigest === "daily" && !hasDaily ? null : savedDigest);
    } else {
      setDigestMode(hasDaily ? "daily" : "weekly");
    }
    setTarget(Boolean(alert?.targetRate));
    setRateText(alert?.targetRate ? String(alert.targetRate) : "");
    setError("");
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", close);
    const frame = requestAnimationFrame(() => first.current?.focus());
    return () => { document.removeEventListener("keydown", close); cancelAnimationFrame(frame); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset on open only, not on every alert refresh
  }, [open]);

  const toggleDaily = (value: boolean) => {
    if (!hasDaily) return;
    setDigestMode(value ? "daily" : null);
    setError("");
  };

  const toggleWeekly = (value: boolean) => {
    setDigestMode(value ? "weekly" : null);
    setError("");
  };

  const toggleTarget = (value: boolean) => {
    setTarget(value);
    setError("");
    if (value && !rateText && bestRate) setRateText((Math.round(bestRate * 1.005 * 100) / 100).toString());
  };

  const remove = () => start(async () => {
    if (!pair) return;
    const result = await removePriceAlert(pair.id);
    if (!result.ok) { toast.error("Couldn’t turn updates off", "Try again in a moment."); return; }
    onChange(pair.id, undefined);
    setOpen(false);
    toast.success("Updates are off", "No more rate emails for this transfer.");
  });

  const save = () => start(async () => {
    setError("");
    const selectedFrequency: AlertFrequency | null = digestMode === "daily" && !hasDaily ? null : digestMode;
    const rate = target ? Number(rateText) : null;
    if (!selectedFrequency && !target) {
      if (alert) { remove(); return; }
      setError("Turn on updates, a threshold alert, or both.");
      return;
    }
    if (rate !== null && !(rate > 0)) { setError("Enter the rate you want."); return; }
    const saved = pair ?? (await ensurePair?.()) ?? null;
    if (!saved) return;
    const result = await setPriceAlert(saved.id, selectedFrequency, rate);
    if (!result.ok) { setError(result.error); return; }
    onChange(saved.id, result.alert);
    track("alert_created", { frequency: selectedFrequency ?? "none", target: rate !== null });
    setOpen(false);
    toast.success("Updates are on", `${describeAlert(result.alert)} for ${saved.from} → ${saved.to}.`);
  });

  const label = alert ? describeAlert(alert) : compact ? "Updates" : "Email me updates";
  const pairText = from && to ? `${from} → ${to}` : "this transfer";
  const dailyOn = hasDaily && digestMode === "daily";
  const weeklyOn = digestMode === "weekly";
  return (
    <div className={styles.root}>
      <button type="button" className={`${styles.trigger} press`} data-on={alert ? "" : undefined} data-compact={compact || undefined}
        disabled={disabled || pending} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
        {pending ? <Loader2 size={14} className={styles.spin} aria-hidden /> : alert ? <BellRing size={14} aria-hidden /> : <BellPlus size={14} aria-hidden />}
        {label}
      </button>
      {mounted ? createPortal(
        <AnimatePresence>
          {open ? (
            <motion.div key="layer" className={styles.layer} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.14 } }} transition={{ duration: 0.18 }}>
              <button type="button" className={styles.backdrop} aria-label="Close" tabIndex={-1} onClick={() => setOpen(false)} />
              <motion.div role="dialog" aria-modal="true" aria-labelledby={titleId} className={styles.dialog}
                initial={reduce ? false : { opacity: 0, y: 14, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.98, transition: { duration: 0.12 } }} transition={{ duration: 0.22, ease: EASE }}>
                <button type="button" className={styles.close} aria-label="Close" ref={first} onClick={() => setOpen(false)}><X size={16} aria-hidden /></button>
                <div className={styles.brand}><RailorBrand size={30} /></div>
                <p id={titleId} className={styles.title}>{alert ? "Your rate updates" : "Get rate updates"}</p>

                {email ? (
                  <div className={styles.emailRow}>
                    <Mail size={16} aria-hidden />
                    <span><small>Updates go to</small><strong>{email}</strong></span>
                  </div>
                ) : null}

                <div className={styles.options}>
                  <div className={styles.option} data-locked={!hasDaily || undefined}>
                    <span className={styles.optionText}>
                      <span className={styles.optionTitle}>
                        <strong>Daily updates</strong>
                        <span className={styles.proBadge}>
                          {!hasDaily ? <Lock size={10} aria-hidden /> : null}
                          {PLAN_PRICES.plus.name}
                        </span>
                      </span>
                      <small>Get daily notifications about the {pairText} exchange rate</small>
                      {hasDaily ? (
                        <small className={styles.optionHint}>Each daily email uses $0.01 of your Railor credit.</small>
                      ) : (
                        <small className={styles.optionHint}>
                          Premium feature on {PLAN_PRICES.plus.name} (${PLAN_PRICES.plus.monthlyUsd}/mo) and above.
                          <Link href="/app/upgrade" className={styles.upgradeLink} onClick={() => setOpen(false)}>Upgrade</Link>
                        </small>
                      )}
                    </span>
                    <Switch checked={dailyOn} onChange={toggleDaily} label={`Daily updates (${PLAN_PRICES.plus.name})`} disabled={pending || !hasDaily} locked={!hasDaily} />
                  </div>

                  <div className={styles.option}>
                    <span className={styles.optionText}>
                      <strong>Weekly updates</strong>
                      <small>Get weekly notifications about the {pairText} exchange rate</small>
                    </span>
                    <Switch checked={weeklyOn} onChange={toggleWeekly} label="Weekly updates" disabled={pending} />
                  </div>

                  <div className={styles.option} data-open={target || undefined}>
                    <span className={styles.optionText}>
                      <strong>Threshold updates</strong>
                      <small>Get a notification when {pairText} hits a desired rate</small>
                    </span>
                    <Switch checked={target} onChange={toggleTarget} label="Threshold updates" disabled={pending} />
                  </div>
                  {target ? (
                    <label className={styles.rateField}>
                      <span>Notify me when 1 {from || "unit"} arrives as</span>
                      <span className={styles.rateInput}>
                        <input type="number" inputMode="decimal" min="0" step="any" value={rateText} placeholder={bestRate ? formatTargetRate(bestRate * 1.01) : "Rate"}
                          onChange={(event) => { setRateText(event.target.value); setError(""); }} aria-describedby={`${titleId}-rate`} />
                        <b>{to}</b>
                      </span>
                      <small id={`${titleId}-rate`}>{bestRate ? `Best rate right now: ${formatTargetRate(bestRate)} ${to}. ` : ""}We tell you once, when the best price reaches your rate.</small>
                    </label>
                  ) : null}
                  {target ? <AlertChannels onNavigate={() => setOpen(false)} /> : null}
                </div>

                {error ? <p className={styles.error} role="alert">{error}</p> : null}
                <button type="button" className={`${styles.save} press`} disabled={pending} onClick={save}>
                  {pending ? <><Loader2 size={15} className={styles.spin} aria-hidden />Saving…</> : alert ? "Save changes" : "Turn on updates"}
                </button>
                {alert ? <button type="button" className={styles.remove} disabled={pending} onClick={remove}><X size={13} aria-hidden />Turn everything off</button> : null}
              </motion.div>
            </motion.div>
          ) : null}
        </AnimatePresence>,
        document.body,
      ) : null}
    </div>
  );
}
