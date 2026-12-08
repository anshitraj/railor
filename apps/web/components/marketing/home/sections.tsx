import Link from "next/link";
import { BandVideo } from "../motion/band-video";
import { ArrowRight, Bot, Code2, Package } from "lucide-react";
import { DeveloperDemo } from "./developer-demo";
import styles from "./home.module.css";

export function DevelopersSection() {
  return (
    <section className={`${styles.section} ${styles.sectionAlt}`} aria-labelledby="dev-title">
      <div className={styles.container}>
        <div className={styles.dev}>
          <div>
            <p className={styles.eyebrow}>For developers</p>
            <h2 id="dev-title" className={styles.title}>The same prices, by API.</h2>
            <p className={styles.lead}>Get prices, fees, and the source behind each quote in one request.</p>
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

const FAQS: Array<{ q: string; a: React.ReactNode }> = [
  { q: "Is Railor free?", a: <>Yes. Prices are free to see with a free Railor account — no card needed. Your free account also includes up to 3 saved routes, a monitored route and 30 API requests a month.</> },
  { q: "Does Railor send the money?", a: <>No. Railor never holds your money — you send with the provider you choose, and Railor shows you which option is best and why.</> },
  { q: "Where do the prices come from?", a: <>Live public quotes from providers, their published fee schedules, and dated consumer estimates from comparison feeds. Each price is labelled with its source. <Link href="/docs/pricing#sources">Read how prices work</Link>.</> },
  { q: "How fresh are the prices?", a: <>The calculator refreshes every minute while you have it open, and every price shows when it was checked.</> },
  { q: "Why don’t I see a provider I know?", a: <>Some services only serve businesses, freelancers or certain countries. Railor hides prices your profile can’t use and tells you how many were hidden and why.</> },
  { q: "Can I use Railor from my own app or AI tool?", a: <>Yes. Create a free account to get a test API key. There are TypeScript and Python SDKs and an MCP server for AI tools. <Link href="/docs">See the docs</Link>.</> },
  { q: "What happens to my data?", a: <>Signing up needs only your email. What you save stays private to your account and is never sold. <Link href="/legal/privacy">Privacy policy</Link>.</> },
];

export function FaqSection() {
  return (
    <section className={`${styles.section} ${styles.sectionAlt}`} aria-labelledby="faq-title">
      <div className={styles.container}>
        <div className={styles.faq}>
          <div>
            <p className={styles.eyebrow}>FAQ</p>
            <h2 id="faq-title" className={styles.title}>Questions, answered.</h2>
            <p className={styles.lead}>Still unsure? Start comparing — it’s free and takes seconds.</p>
          </div>
          <div className={styles.faqList}>
            {FAQS.map((item, index) => (
              <details key={item.q} className={styles.faqItem} open={index === 0}>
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
            <p>Two currencies and an amount. Every provider, what arrives, and where each price comes from.</p>
            <div className={styles.finalActions}>
              <Link href="/#calculator" className={`${styles.finalPrimary} press`}>Compare prices now<ArrowRight size={17} aria-hidden /></Link>
              <Link href="/login?intent=start" className={`${styles.finalSecondary} press`}>Create a free account</Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
