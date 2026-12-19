import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { ComparisonWidget } from "../../../components/fx/widget";
import { toolGroups } from "../../../lib/public-tool-catalog";
import { pageMetadata } from "../../../lib/seo";
import s from "../../../components/marketing/tools/tools.module.css";

export const metadata = pageMetadata({
  title: "International payment tools and calculators",
  description: "Compare transfers, check a quote, explore currency charts and preview payment widgets without signing in.",
  path: "/tools",
});

export default function ToolsPage() {
  return <>
    <section className={s.hero}>
      <div className={s.copy}>
        <span className={s.eyebrow}>Railor tools</span>
        <h1>What will <em>arrive?</em></h1>
        <p>Try the currency converter, compare provider fees or check a payout. You can start without an account.</p>
        <div className={s.actions}>
          <Link className={s.primary} href="/prices">Compare transfers <ArrowRight size={17}/></Link>
          <a className={s.secondary} href="#all-tools">Browse all tools</a>
        </div>
      </div>
      <div className={s.preview}>
        <ComparisonWidget config={{ layout: "calculator", from: "USD", to: "EUR", amount: 1000, profile: "personal", theme: "light" }}/>
      </div>
    </section>
    <div id="all-tools" className={s.directory}>
      {toolGroups.map(group => <section key={group.title}>
        <h2>{group.title}</h2>
        <ul>{group.links.map(([href, label, detail]) => <li key={href}>
          <Link href={href}><strong>{label}</strong><span>{detail}</span><ArrowUpRight size={20} aria-hidden /></Link>
        </li>)}</ul>
      </section>)}
    </div>
  </>;
}
