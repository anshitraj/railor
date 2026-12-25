"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useState } from "react";
import { ComparisonWidget } from "../../fx/widget";
import { validRoute, type Route } from "../../../lib/fx-insights";
import s from "./tools.module.css";

export function Converter({ initial }: { initial: Route }) {
  const [route, setRoute] = useState(initial);
  const query = validRoute(route) ? new URLSearchParams({
    from: route.from, to: route.to, amount: String(route.amount), profile: "personal", direction: "send",
  }).toString() : null;
  return <section className={s.hero}>
    <div className={s.copy}>
      <span className={s.eyebrow}>Railor tools</span>
      <h1>Currency <em>converter</em></h1>
      <p>Enter an amount and choose two currencies. Switch providers to see how their rates and fees change the payout.</p>
      <div className={s.actions}>
        {query && <Link className={s.primary} prefetch={false} href={"/tools/compare?" + query}>Compare transfers <ArrowRight size={17} aria-hidden /></Link>}
        <Link className={s.secondary} href="/tools/fx-monitor">View rate history</Link>
      </div>
    </div>
    <div className={s.preview}>
      <ComparisonWidget onChange={setRoute} config={{ layout: "calculator", ...route, profile: "personal", theme: "light" }} />
    </div>
  </section>;
}
