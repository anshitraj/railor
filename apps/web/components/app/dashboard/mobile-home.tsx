"use client";

import Link from "next/link";
import { ChartNoAxesColumn, Clock3, House, UserRound } from "lucide-react";
import { PendingLink } from "../pending-link";
import s from "./mobile-home.module.css";

export function HomeDock({ hidden }: { hidden: boolean }) {
  return <nav hidden={hidden} className={s.dock} aria-label="Workspace">
    <Link href="/app" aria-current="page"><House fill="currentColor" />Home</Link>
    <Link href="/app/prices" prefetch={false}><ChartNoAxesColumn />Prices<PendingLink /></Link>
    <Link href="/app/payments" prefetch={false}><Clock3 />History<PendingLink /></Link>
    <Link href="/app/settings" prefetch={false}><UserRound />Account<PendingLink /></Link>
  </nav>;
}
