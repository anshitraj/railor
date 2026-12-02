"use client";

import { motion, useReducedMotion } from "motion/react";
import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { cn } from "@railor/ui";

type Direction = "send" | "receive";

const OPTIONS: Array<{ value: Direction; label: string; hint: string; icon: typeof ArrowUpRight }> = [
  { value: "send", label: "Send", hint: "I’m paying someone abroad", icon: ArrowUpRight },
  { value: "receive", label: "Receive", hint: "I’m getting paid in India", icon: ArrowDownLeft },
];

/**
 * The question the page is answering, as a switch: sending money abroad, or receiving it in India.
 * The two lists are different (transfer apps and banks when sending, collection accounts when receiving),
 * so the choice is shown and made with one click rather than guessed from the account or location.
 */
export function DirectionSwitch({ value, onChange, disabled = false }: { value: Direction; onChange: (value: Direction) => void; disabled?: boolean }) {
  const reduce = useReducedMotion();
  return (
    <div role="group" aria-label="Are you sending or receiving money" className="relative inline-grid shrink-0 grid-cols-2 rounded-full border border-[var(--color-line)] bg-[var(--color-canvas)] p-0.5 shadow-[inset_0_1px_2px_rgb(21_19_16/.06)] sm:p-[3px]">
      {OPTIONS.map((option) => {
        const active = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            title={option.hint}
            disabled={disabled}
            onClick={() => { if (!active) onChange(option.value); }}
            className={cn("relative z-10 inline-flex min-w-[78px] items-center justify-center gap-1 rounded-full px-3 py-1.5 text-[12px] font-semibold transition-colors duration-200 sm:min-w-[88px] sm:py-2 sm:text-[13px]", active ? "text-white" : "text-[var(--color-muted)] hover:text-[var(--color-ink)]")}
          >
            {active ? <motion.span layoutId="direction-switch-thumb" aria-hidden className="absolute inset-0 -z-10 rounded-full bg-[var(--color-ink)] shadow-[0_6px_14px_-6px_rgb(21_19_16/.6)]" transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 520, damping: 36 }} /> : null}
            <motion.span aria-hidden className="inline-flex" animate={reduce ? undefined : { rotate: active ? 0 : -12, scale: active ? 1.08 : 1 }} transition={{ duration: 0.2 }}><option.icon size={14} strokeWidth={2.4} /></motion.span>
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
