"use client";

import { createContext, useContext } from "react";
import Link from "next/link";
import { Coins, CreditCard, Landmark } from "lucide-react";
import { PendingLink } from "../app/pending-link";
import styles from "../app/price-check.module.css";

const modes = [
  ["bank", "Bank transfer", Landmark],
  ["stablecoin", "Stablecoins", Coins],
  ["gateways", "Gateways", CreditCard],
] as const;

export type PriceMode = typeof modes[number][0];
export const ModeNavigation = createContext<{
  open: (mode: PriceMode) => void;
  warm: (mode: PriceMode) => void;
  rememberBank: (url: string) => void;
} | null>(null);

export function PriceModeTabs({ mode, base }: { mode: PriceMode; base: string }) {
  const navigation = useContext(ModeNavigation);
  return (
    <nav className={styles.modeTabs} aria-label="What you are comparing">
      {modes.map(([key, title, Icon]) => {
        const href = key === "bank" ? base : base + "?mode=" + key;
        const warm = () => navigation?.warm(key);
        const contents = <><Icon size={14} aria-hidden />{title}</>;
        const current = mode === key ? "page" : undefined;
        if (!navigation) return <Link prefetch={key === "stablecoin" ? false : undefined} key={key} href={href} className="press" aria-current={current}>{contents}<PendingLink /></Link>;
        return <a data-local-mode="" key={key} href={href} className="press" aria-current={current}
          onPointerEnter={warm} onPointerDown={warm} onFocus={warm}
          onClick={event => {
            if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            if (!current) navigation.open(key);
          }}>{contents}</a>;
      })}
    </nav>
  );
}
