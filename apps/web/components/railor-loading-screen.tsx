"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { currencyFlagCode, Flag } from "@railor/ui";
import { RailorLogo, RailorMark } from "./brand";
import { ProviderLogo } from "./app/provider-logo";
import styles from "./railor-loading-screen.module.css";

const ORBIT = [
  { slug: "wise", name: "Wise" },
  { slug: "airwallex", name: "Airwallex" },
  { slug: "payoneer", name: "Payoneer" },
  { slug: "remitly", name: "Remitly" },
  { slug: "instarem", name: "Instarem" },
  { slug: "ofx", name: "OFX" },
] as const;

const DEFAULT_STEPS = [
  "Reading live rates",
  "Checking provider fees",
  "Matching payout rails",
  "Ranking best options",
] as const;

export interface RailorLoadingScreenProps {
  variant?: "overlay" | "inline" | "page";
  compact?: boolean;
  title?: string;
  steps?: readonly string[];
  currencies?: readonly string[];
  showOrbiters?: boolean;
  /** "dark" for night-themed surfaces such as the globe: a smoked-glass card and the white wordmark. */
  tone?: "light" | "dark";
  className?: string;
}

export function RailorLoadingScreen({
  variant = "inline",
  compact = false,
  title = "Loading Railor",
  steps = DEFAULT_STEPS,
  currencies = [],
  showOrbiters = true,
  tone = "light",
  className,
}: RailorLoadingScreenProps) {
  const reduce = useReducedMotion();
  const [step, setStep] = useState(0);

  useEffect(() => {
    setStep(0);
    if (steps.length <= 1) return;
    const timer = window.setInterval(
      () => setStep((current) => (current + 1 < steps.length ? current + 1 : 0)),
      1600,
    );
    return () => window.clearInterval(timer);
  }, [steps]);

  const uniqueCurrencies = useMemo(
    () => Array.from(new Set(currencies.map((code) => code.trim().toUpperCase()).filter(Boolean))).slice(0, 8),
    [currencies],
  );

  const activeStep = steps[Math.min(step, steps.length - 1)] ?? "";
  const containerClass = [
    variant === "overlay" ? styles.overlay : variant === "page" ? styles.page : styles.inline,
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <motion.div
      className={containerClass}
      role="status"
      aria-live="polite"
      initial={reduce ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={reduce ? undefined : { opacity: 0 }}
      transition={{ duration: 0.2 }}
    >
      <div className={styles.card} data-compact={compact || undefined} data-tone={tone === "dark" ? "dark" : undefined}>
        <div
          className={styles.orbit}
          data-reduce={reduce || undefined}
          data-no-orbiters={!showOrbiters || undefined}
          aria-hidden="true"
        >
          <span className={styles.ring} />
          <span className={styles.ring} data-outer />
          <span className={styles.core}>
            <RailorMark size={compact ? 30 : 40} />
          </span>
          {showOrbiters ? (
            <span className={styles.orbiters}>
              {ORBIT.map((provider, index) => (
                <span
                  key={provider.slug}
                  className={styles.orbiter}
                  style={{ ["--i" as string]: index, ["--n" as string]: ORBIT.length }}
                >
                  <span className={styles.orbiterInner}>
                    <ProviderLogo
                      slug={provider.slug}
                      name={provider.name}
                      size={compact ? 22 : 28}
                      loading="eager"
                    />
                  </span>
                </span>
              ))}
            </span>
          ) : null}
        </div>

        <div className={styles.logoRow}>
          <RailorLogo height={compact ? 19 : 23} priority tone={tone === "dark" ? "light" : "dark"} />
        </div>

        <strong className={styles.title}>{title}</strong>

        {activeStep ? (
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={activeStep}
              className={styles.step}
              initial={reduce ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduce ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.22 }}
            >
              {activeStep}
            </motion.span>
          </AnimatePresence>
        ) : null}

        <span className={styles.progress} data-reduce={reduce || undefined} aria-hidden="true">
          <i />
        </span>

        {uniqueCurrencies.length > 0 ? (
          <span className={styles.currencies}>
            {uniqueCurrencies.map((code) => {
              const flag = currencyFlagCode(code);
              return (
                <span key={code}>
                  {flag ? <Flag code={flag} size={14} round /> : null}
                  {code}
                </span>
              );
            })}
          </span>
        ) : null}
      </div>
    </motion.div>
  );
}
