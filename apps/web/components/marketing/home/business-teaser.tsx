import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { MetabolicLogo } from "../../app/ask/metabolic-visuals";
import { SundayLogo } from "../../app/ask/agent-identity";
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
            <p className={home.lead}>Price payments and payroll, audit what arrived, then let Metabolic research and Sunday watch the market for you.</p>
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
              <strong>Metabolic<br /><em>Coming soon</em></strong>
              <i data-anim="rise" style={{ animationDelay: ".25s" }} />
            </div>
            <div className={business.column} data-tone="sunday">
              <span className={business.mark}><SundayLogo size={40} /></span>
              <strong>Sunday<br /><em>Invite only</em></strong>
              <i data-anim="rise" style={{ animationDelay: ".5s" }} />
            </div>
          </LoopOnView>
        </div>
      </div>
    </section>
  );
}
