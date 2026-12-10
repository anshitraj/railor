"use client";

import { useId } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { cn } from "@railor/ui";

type Direction = "send" | "receive";

// Getting paid comes first: most people on Railor are waiting for money from abroad.
const OPTIONS: Array<{ value: Direction; label: string; hint: string; icon: typeof ArrowUpRight }> = [
  { value: "receive", label: "Getting paid", hint: "Someone abroad pays you in India", icon: ArrowDownLeft },
  { value: "send", label: "Paying abroad", hint: "You pay someone in another country", icon: ArrowUpRight },
];

/**
 * The question the page is answering, as a switch: getting paid, or paying someone abroad.
 * The two lists are different (collection accounts when getting paid, transfer apps and banks when paying),
 * so the choice is shown and made with one click rather than guessed from the account or location.
 * The line beside it says the chosen side in plain words, so nobody has to hover to find out.
 */
export function DirectionSwitch({
  value,
  onChange,
  disabled = false,
  destinationLabel,
}: {
  value: Direction;
  onChange: (value: Direction) => void;
  disabled?: boolean;
  destinationLabel?: string;
}) {
  const reduce = useReducedMotion();
  const hintId = useId();
  const hint = value === "receive"
    ? `Someone abroad pays you in ${destinationLabel ?? "India"}`
    : OPTIONS.find((option) => option.value === value)?.hint;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
      <div role="group" aria-label="Are you getting paid or paying abroad" aria-describedby={hintId} className="relative inline-grid shrink-0 grid-cols-2 rounded-full border border-[var(--color-line)] bg-[var(--color-canvas)] p-0.5 shadow-[inset_0_1px_2px_rgb(21_19_16/.06)] sm:p-[3px]">
        {OPTIONS.map((option) => {
          const active = value === option.value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              disabled={disabled}
              onClick={() => { if (!active) onChange(option.value); }}
              className={cn("relative z-10 inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-full px-3 py-1.5 text-[12px] font-semibold transition-colors duration-200 sm:py-2 sm:text-[13px]", active ? "text-white" : "text-[var(--color-muted)] hover:text-[var(--color-ink)]")}
            >
              {active ? <motion.span layoutId="direction-switch-thumb" aria-hidden className="absolute inset-0 -z-10 rounded-full bg-[var(--color-ink)] shadow-[0_6px_14px_-6px_rgb(21_19_16/.6)]" transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 520, damping: 36 }} /> : null}
              <motion.span aria-hidden className="inline-flex" animate={reduce ? undefined : { rotate: active ? 0 : -12, scale: active ? 1.08 : 1 }} transition={{ duration: 0.2 }}><option.icon size={14} strokeWidth={2.4} /></motion.span>
              {option.label}
            </button>
          );
        })}
      </div>
      <p id={hintId} className="text-[11.5px] leading-snug text-[var(--color-muted)] sm:text-[12px]">{hint}</p>
    </div>
  );
}
