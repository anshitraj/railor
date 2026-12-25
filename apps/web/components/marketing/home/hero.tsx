import { COUNTRY_PAGE_COUNT } from "../../../lib/coverage-counts";
import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ProviderLogo } from "../../app/provider-logo";
import { HeroVideo } from "./hero-video";
import styles from "./hero.module.css";

const BADGE_LOGOS = [
  ["wise", "Wise"],
  ["remitly", "Remitly"],
  ["revolut", "Revolut"],
  ["western-union", "Western Union"],
] as const;

/**
 * Full-bleed cinema hero with the live translucent glass QuickQuote calculator
 * floating beside the headline so the background film visibly glows through it.
 * On desktop the sticky 320px runway clips smoothly into a rounded cinema card;
 * on mobile it stacks cleanly with the calculator immediately playable above the fold.
 */
export function HomeHero({
  providerCount,
  calculator,
}: {
  providerCount: number;
  calculator: ReactNode;
}) {
  return (
    <section className={styles.hero} aria-labelledby="home-title" data-home-hero>
      <div className={styles.stage}>
        <div className={styles.film} data-settle>
          <HeroVideo />
          <div className={styles.content}>
            <div className={styles.copy} data-settle>
              <Link href="/providers" className={`${styles.badge} press`}>
                <span className={styles.logoStack} aria-hidden="true">
                  {BADGE_LOGOS.map(([slug, name]) => (
                    <ProviderLogo key={slug} slug={slug} name={name} size={20} loading="eager" />
                  ))}
                </span>
                <span>
                  <strong className="md:hidden">{providerCount > 0 ? `${providerCount.toLocaleString("en-US")} providers worldwide` : "Global catalog"}</strong>
                  <span className={styles.badgeExtra}><strong>{providerCount > 0 ? `${providerCount.toLocaleString("en-US")}+ providers` : "Every provider"}</strong> · free to compare</span>
                </span>
                <ArrowRight size={13} aria-hidden />
              </Link>

              <h1 id="home-title" className={styles.title}>
                <span className={styles.titleLine}>Compare transfers</span>{" "}
                <span>with Railor.</span>{" "}
                <span className={styles.titleSub}>Skyscanner for global transfers with pricing intelligence.</span>
              </h1>

              <p className={styles.lead}>
                Compare international money transfers across banks, apps and stablecoin providers. {Math.floor(COUNTRY_PAGE_COUNT / 100) * 100}+ countries{providerCount > 0 ? ` and ${providerCount.toLocaleString("en-US")}+ providers` : ""}.
              </p>

              <div className={styles.actions}>
                <Link href="/prices" className={`${styles.primary} press`}>
                  Compare prices
                  <ArrowRight size={17} aria-hidden />
                </Link>
                <Link href="/coverage" className={`${styles.secondary} press`}>
                  Explore corridors
                </Link>
              </div>
            </div>

            <div id="calculator" className={styles.calcStage} data-settle>
              {calculator}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
