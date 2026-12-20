import Link from "next/link";
import { ArrowRight, ArrowUpRight, BriefcaseBusiness, Code2, Globe2, Landmark, Send } from "lucide-react";
import { remittanceProviderCatalog } from "@railor/core";
import { RailorMark } from "../../../components/brand";
import { JsonLd } from "../../../components/seo/json-ld";
import { aboutRailorJsonLd } from "../../../lib/seo-schema";
import { SOCIAL_LINKS } from "../../../lib/social";
import { pageMetadata } from "../../../lib/seo";
import { COUNTRY_PAGE_COUNT, CURRENCY_COUNT } from "../../../lib/coverage-counts";
import styles from "./company.module.css";

export const metadata = pageMetadata({
  title: "About Railor",
  description: `Railor compares international money transfers across ${COUNTRY_PAGE_COUNT} countries. See how it checks fees, exchange rates and the amount your recipient gets.`,
  path: "/company",
});

const tools = [
  { icon: Send, title: "Personal transfers", text: "Compare banks, transfer apps and stablecoin routes by payout and delivery time.", href: "/prices" },
  { icon: BriefcaseBusiness, title: "Invoices and payroll", text: "Check invoice payments, price a payroll sheet or match payouts to bank statements.", href: "/business" },
  { icon: Code2, title: "Developer tools", text: "Bring comparisons into an app or AI assistant with the API, SDKs and MCP server.", href: "/docs" },
];

export default function CompanyPage() {
  const stats = [
    [remittanceProviderCatalog().length.toLocaleString("en-US"), "Providers in the global catalog"],
    [COUNTRY_PAGE_COUNT, "Countries covered"],
    [CURRENCY_COUNT, "Payout currencies"],
  ];
  return (
    <article className={styles.page}>
      <JsonLd data={aboutRailorJsonLd()} />
      <header className={styles.header}>
        <div className={styles.identity}>
          <RailorMark size={62} />
          <div>
            <h1>Railor</h1>
            <p>International money transfer comparison</p>
          </div>
        </div>
        <Link className={styles.cta} href="/prices">Compare transfers <ArrowRight size={17} /></Link>
      </header>

      <div className={styles.grid}>
        <div className={styles.body}>
          <figure className={styles.feature}>
            <figcaption>Why we built Railor</figcaption>
            <h2>What actually arrives?</h2>
            <p>A transfer with a fee can still pay out more. Here’s what two different rates mean for the same £500.</p>
            <div className={styles.ticket}>
              <div className={styles.route}>
                <span>£500 GBP</span><ArrowRight size={16} /><span>EUR</span>
                <small>Example</small>
              </div>
              <div className={styles.offer}><span>£0 fee · €1.15 per £1</span>{" "}<strong>€575.00</strong></div>
              <div className={styles.offer}><span>£3 fee · €1.16 per £1</span>{" "}<strong>€576.52</strong></div>
              <div className={styles.saving}>The second option delivers <b>€1.52 more</b></div>
            </div>
          </figure>
          <section className={styles.story}>
            <h2>About Railor</h2>
            <p>Railor is a free tool for comparing international money transfers. We built it because a low fee can hide a poor exchange rate. Comparing the amount that lands in someone’s account makes that tradeoff easier to see.</p>
            <p>Enter an amount and two currencies. Railor shows available providers, delivery times and estimated payouts. Each price includes its source so you can distinguish a live quote from a published fee or a dated estimate.</p>
            <p>You complete the transfer with your chosen provider. Railor never holds or sends your money.</p>
            <Link href="/docs/pricing">How we calculate prices <ArrowRight size={15} /></Link>
          </section>
        </div>

        <aside className={styles.side} aria-label="Company information">
          <section className={styles.panel}>
            <h2>Company profile</h2>
            <dl className={styles.details}>
              <div><dt><Landmark />Sector</dt><dd>Fintech</dd></div>
              <div><dt><Globe2 />Website</dt><dd><a href="https://www.railor.xyz">railor.xyz <ArrowUpRight /></a></dd></div>
            </dl>
            <h3>Coverage</h3>
            <dl className={styles.stats}>
              {stats.map(([value, label]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
            </dl>
            <Link className={styles.inline} href="/coverage">Explore coverage <ArrowRight size={15} /></Link>
            <h3>Official profiles</h3>
            <div className={styles.profiles}>
              {Object.entries({ GitHub: SOCIAL_LINKS.github, LinkedIn: SOCIAL_LINKS.linkedin, X: SOCIAL_LINKS.x }).map(([name, url]) =>
                <a key={url} href={url}>{name}<ArrowUpRight size={14} /></a>)}
            </div>
          </section>
          <Link href="/company/trust" className={styles.trust}>How we verify our data <ArrowUpRight size={16} /></Link>
        </aside>
      </div>
      <section className={styles.tools}>
        <h2>What you can do with Railor</h2>
        <div>
          {tools.map(({ icon: Icon, title, text, href }) => (
            <Link key={href} href={href}>
              <Icon size={21} />
              <h3>{title} <ArrowUpRight size={16} /></h3>
              <p>{text}</p>
            </Link>
          ))}
        </div>
      </section>
      <footer className={styles.note}>
        Railor operates independently of the separate payments business at railor.eu.
        <Link href="/contact">Contact Railor <ArrowRight size={15} /></Link>
      </footer>
    </article>
  );
}
