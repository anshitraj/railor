import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { MetabolicLogo } from "../../app/ask/metabolic-logo";
import { RailorMark } from "../../brand";
import business from "../business/business.module.css";
import { LoopOnView } from "./loop-on-view";
import home from "./home.module.css";

/** The home page's way into /business. */
export function BusinessTeaser() {
  return (
    <section className={home.section} aria-labelledby="business-teaser-title">
      <div className={home.container}>
        <div className={business.teaser} data-home-reveal>
          <div>
            <p className={home.eyebrow}>For businesses</p>
            <h2 id="business-teaser-title" className={home.title}>See how businesses can grow with Railor.</h2>
            <div className={business.actions}>
              <Link href="/business" className={`${home.btn} ${home.btnPrimary} press`}>See how businesses grow<ArrowRight size={17} aria-hidden /></Link>
            </div>
          </div>
          <LoopOnView className={`${business.scene} ${business.growth}`}>
            <div className={business.column} data-tone="railor">
              <span className={business.mark}><RailorMark size={40} /></span>
              <strong>Railor<br /><em>Open today</em></strong>
              <i data-anim="rise" />
            </div>
            <div className={business.column} data-tone="metabolic">
              <span className={business.mark}><MetabolicLogo size={40} /></span>
              <strong>Metabolic<br /><em>Basic is free</em></strong>
              <i data-anim="rise" style={{ animationDelay: ".25s" }} />
            </div>
          </LoopOnView>
        </div>
      </div>
    </section>
  );
}
