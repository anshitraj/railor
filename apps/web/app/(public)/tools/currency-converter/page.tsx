import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ComparisonWidget } from "../../../../components/fx/widget";
import { pageMetadata } from "../../../../lib/seo";
import s from "../../../../components/marketing/tools/tools.module.css";

export const metadata = pageMetadata({
  title: "Currency converter with transfer fees",
  description: "Convert currencies and compare what a recipient could receive after provider fees.",
  path: "/tools/currency-converter",
});

export default function CurrencyConverter() {
  return <section className={s.hero}>
    <div className={s.copy}>
      <span className={s.eyebrow}>Railor tools</span>
      <h1>Currency <em>converter</em></h1>
      <p>Enter an amount and choose two currencies. Switch providers to see how their rates and fees change the payout.</p>
      <div className={s.actions}>
        <Link className={s.primary} href="/prices">Compare transfers <ArrowRight size={17} aria-hidden /></Link>
        <Link className={s.secondary} href="/tools/fx-monitor">View rate history</Link>
      </div>
    </div>
    <div className={s.preview}>
      <ComparisonWidget config={{ layout: "calculator", from: "USD", to: "EUR", amount: 1000, profile: "personal", theme: "light" }} />
    </div>
  </section>;
}
