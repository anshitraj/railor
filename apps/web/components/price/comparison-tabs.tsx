"use client";

import { useId, type ReactNode } from "react";
import layout from "../app/price-check.module.css";

export function ComparisonTabs<T extends string>({ tabs, tab, setTab, label, className = "", children }: {
  tabs: readonly T[];
  tab: T;
  setTab: (tab: T) => void;
  label: string;
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  return <>
    <div className={layout.detailTabs} role="tablist" aria-label={label} onKeyDown={event => {
      const index = tabs.indexOf(tab);
      const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1
        : event.key === "ArrowLeft" ? (index + tabs.length - 1) % tabs.length
        : event.key === "ArrowRight" ? (index + 1) % tabs.length : null;
      if (next === null) return;
      event.preventDefault();
      setTab(tabs[next]!);
      event.currentTarget.querySelectorAll("button")[next]?.focus();
    }}>
      {tabs.map((label, index) => (
        <button key={label} type="button" role="tab" id={`${id}-${index}`}
          aria-controls={`${id}-content`} aria-selected={tab === label}
          tabIndex={tab === label ? 0 : -1} onClick={() => setTab(label)}>
          <span>{label}</span>
          {tab === label && <span className={layout.detailTabIndicator} />}
        </button>
      ))}
    </div>
    <div role="tabpanel" id={`${id}-content`} aria-labelledby={`${id}-${tabs.indexOf(tab)}`}
      className={`${layout.detailContent} ${className}`} tabIndex={0}>
      {children}
    </div>
  </>;
}
