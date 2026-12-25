import Link from "next/link";
import { BandVideo } from "../motion/band-video";
import { ArrowRight, Bot, Code2, Package } from "lucide-react";
import { DeveloperDemo } from "./developer-demo";
import { HomeAssistants } from "./home-assistants";
import styles from "./home.module.css";

export function DevelopersSection() {
  return (
    <section className={`${styles.section} ${styles.sectionAlt}`} aria-labelledby="dev-title">
      <div className={styles.container}>
        <div className={styles.dev}>
          <div>
            <p className={styles.eyebrow}>For developers</p>
            <h2 id="dev-title" className={styles.title}>The same prices, by API.</h2>
            <ul className={styles.devList}>
              <li><span><Code2 size={15} aria-hidden /></span>REST API with a free test key</li>
              <li><span><Package size={15} aria-hidden /></span>Node.js and Python SDKs</li>
              <li><span><Bot size={15} aria-hidden /></span>MCP server for Claude, Cursor and Codex</li>
            </ul>
            <div className={styles.devActions}>
              <Link href={`/login?intent=start&next=${encodeURIComponent("/app/developers")}`} className={`${styles.btn} ${styles.btnPrimary} press`}>Get an API key<ArrowRight size={17} aria-hidden /></Link>
              <Link href="/docs" className={`${styles.btn} ${styles.btnSecondary} press`}>Read the docs</Link>
            </div>
          </div>
          <div className={styles.devCode}>
            <DeveloperDemo />
          </div>
        </div>
      </div>
    </section>
  );
}

const FAQS = [
  { q: "What is Railor?", a: <>Railor helps you compare international money transfers. Enter an amount and two currencies to see fees, exchange rates, delivery times and what your recipient could get. <Link href="/company">About Railor</Link>.</> },
  { q: "Is Railor free?", a: <>Yes. You can compare transfers for free. The provider you choose may charge fees. <Link href="/pricing">See Railor plans</Link>.</> },
  { q: "Does Railor send or hold my money?", a: <>No. You complete the transfer directly with the provider. Check the final rate, fees and payout on its website before you pay.</> },
  { q: "Where do the rates come from, and how current are they?", a: <>Railor uses live quotes, published fees and dated estimates. Check the source and timestamp beside each price to see when it was collected. <Link href="/docs/pricing#sources">How prices work</Link>.</> },
  { q: "Can I compare payroll costs across countries?", a: <>Yes. Teams with business access can upload a spreadsheet or payslips and compare the cost and local payout for each employee. <Link href="/business#payroll">Explore payroll pricing</Link>.</> },
];

export function FaqSection() {
  return (
    <section className={`${styles.section} ${styles.sectionAlt}`} aria-labelledby="faq-title">
      <div className={styles.container}>
        <div className={styles.faq}>
          <div>
            <p className={styles.eyebrow}>FAQ</p>
            <h2 id="faq-title" className={styles.title}>Questions, answered.</h2>
          </div>
          <div className={styles.faqList}>
            {FAQS.map((item) => (
              <details key={item.q} className={styles.faqItem}>
                <summary>{item.q}<span className={styles.faqIcon} aria-hidden /></summary>
                <p className={styles.faqAnswer}>{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export function FinalCta() {
  return (
    <section className={styles.section} aria-labelledby="final-title">
      <div className={styles.container}>
        <div className={styles.final}>
          <BandVideo name="night-corridors" opacity={0.62} />
          <div className={styles.finalBody}>
            <h2 id="final-title">Check before you send.</h2>
            <div className={styles.finalActions}>
              <Link href="/#calculator" className={`${styles.finalPrimary} press`}>Compare prices now<ArrowRight size={17} aria-hidden /></Link>
              <Link href="/login?intent=start" className={`${styles.finalSecondary} press`}>Create a free account</Link>
            </div>
          </div>
        </div>
        <HomeAssistants on="phone" />
      </div>
    </section>
  );
}
