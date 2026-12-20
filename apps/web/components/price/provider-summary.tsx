"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { CalendarDays, Store, Wallet, Receipt, ArrowDownToLine, ArrowRightLeft, CheckCircle2, ChevronDown, Info, Timer, TriangleAlert } from "lucide-react";
import { RichFactText, type ExtractedLimitsSummary } from "../../lib/format-provider-facts";
import s from "./provider-summary.module.css";

/** A single calculation for every screen size. Only narrow panels collapse the supporting rows. */
export function BreakdownDetails({ children, bank = false }: { children: ReactNode; bank?: boolean }) {
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  return (
    <div className={s.ledger}>
      <div id={id} className={s.calculation} data-expanded={expanded}>{children}</div>
      <button type="button" className={s.showDetails} aria-expanded={expanded} aria-controls={id}
        onClick={() => setExpanded(value => !value)}>
        <span>{bank ? "Taxes & bank charges" : "Fees & taxes"}</span>
        <strong>{expanded ? "Less" : "Details"} <ChevronDown size={15} aria-hidden /></strong>
      </button>
    </div>
  );
}

export function Explanation({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [open]);
  return (
    <span className={s.help} onMouseLeave={() => setOpen(false)}>
      <button type="button" aria-label={label} aria-expanded={open} aria-controls={id}
        onMouseEnter={() => setOpen(true)} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}
        onClick={() => setOpen(true)}><Info size={16} /></button>
      <span id={id} role="tooltip" hidden={!open}>{children}</span>
    </span>
  );
}

export function SummaryBanner({ title, value, art, children }: {
  title: string; value: string; art: "verification" | "fees" | "bank" | "stablecoin" | "stablecoin-history" | "stablecoin-fees" | "gateway" | null; children: ReactNode;
}) {
  const Icon = art === "verification" ? Timer : art === "stablecoin" ? Wallet
    : art === "stablecoin-history" ? CalendarDays : art === "stablecoin-fees" ? Receipt
    : art === "gateway" ? Store : ArrowDownToLine;
  return (
    <div className={s.banner} data-art={art}>
      <div>
        <span><Icon size={19} />{title}</span>
        <strong data-long={value.length > 12 || undefined}>{value}</strong>
        <div className={s.caption}>{children}</div>
      </div>
      {art && <img alt="" src={`/images/provider-details/${art}.webp`} width="540" height="360" />}
    </div>
  );
}

export function TransferLimits({ limits, fallbackProvider }: { limits?: ExtractedLimitsSummary | null; fallbackProvider?: string }) {
  if (!limits) return fallbackProvider ? (
    <section className={s.card}>
      <h3><ArrowRightLeft />Account-specific limits</h3>
      <p className={s.note}>Confirmed inside {fallbackProvider} before you fund.</p>
    </section>
  ) : null;
  const { min, max, status, chips, bullets } = limits;
  const warning = status === "below_min" ? "Below minimum" : status === "above_max" ? "Above maximum" : null;
  return (
    <section className={s.card} aria-label="Transfer limits">
      <div className={s.bar}>
        <h3><ArrowRightLeft />Transfer limits</h3>
        {status === "within" ? <span className={s.badge}><CheckCircle2 />Within limit</span>
          : warning ? <span className={s.badge} data-tone="high"><TriangleAlert />{warning}</span> : null}
      </div>
      <dl className={s.bounds}>
        <div><dt>Minimum</dt><dd>{min?.formatted ?? "No published min"}</dd>{min?.qualifier && <dd>{min.qualifier}</dd>}</div>
        <div><dt>Maximum</dt><dd>{max?.formatted ?? "No published max"}</dd>{max?.qualifier && <dd>{max.qualifier}</dd>}</div>
      </dl>
      {chips.map(c => <p className={s.note} key={c.label + c.value}>{c.label} <b>{c.value}</b></p>)}
      {bullets.length > 0 && <details className={s.notes}>
        <summary>{min || max ? "Bank and regulatory limits may apply." : "Provider limits"}</summary>
        {bullets.map(b => <p key={b}><RichFactText text={b} /></p>)}
      </details>}
    </section>
  );
}
