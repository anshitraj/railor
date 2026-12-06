import Link from "next/link";
import { ArrowRight, Bot, BadgeCheck, ListChecks, Sparkles } from "lucide-react";
import type { ComingSoonFeature } from "../../lib/coming-soon";
import { AGENT_NAME } from "../../lib/agent/brand";
import { RailorMark } from "../brand";
import styles from "./coming-soon.module.css";

const COPY: Record<ComingSoonFeature, { title: string; line: string; icon: typeof Bot; points: string[] }> = {
  ask: {
    title: `Ask ${AGENT_NAME} is coming soon`,
    line: "Research cross-border corridors with live Railor pricing and verified sources. We’re finishing internal testing before opening it.",
    icon: Sparkles,
    points: ["Live Railor payout math", "Verified provider & forum sources", "Direct links to compare rates"],
  },
  sunday: {
    title: "Sunday is coming soon",
    line: "Competitive intelligence for fintechs: who leads on price, who changed fees, who launched or got flagged on your corridors.",
    icon: Sparkles,
    points: ["Price leader per corridor and amount", "Fee and FX-margin changes over time", "Launches, enforcement and complaints"],
  },
  agent: {
    title: "The Railor agent is coming soon",
    line: "Describe a payment in plain words and let Railor find the route. We’re still building it, so it isn’t open yet.",
    icon: Bot,
    points: ["Ask in your own words", "Gets a route, with the sources", "Checks it against your rules"],
  },
  rules: {
    title: "Company rules are coming soon",
    line: "Set limits, allowed providers and who signs off on large payments. We’re still building it, so it isn’t open yet.",
    icon: ListChecks,
    points: ["Spending limits per payment", "Providers you allow", "A second person for large amounts"],
  },
  approvals: {
    title: "Approvals are coming soon",
    line: "Payments that need a teammate’s sign-off will wait here. We’re still building it, so it isn’t open yet.",
    icon: BadgeCheck,
    points: ["One queue for everything waiting", "Approve or decline in a click", "A record of who decided"],
  },
};

/** Shown in place of a feature that isn't open yet: a frosted card with the Railor mark, and a way back to what works. */
export function ComingSoon({ feature }: { feature: ComingSoonFeature }) {
  const { title, line, icon: Icon, points } = COPY[feature];
  return (
    <div className="product-page">
      <section className={styles.stage} aria-labelledby="coming-soon-title">
        <span className={styles.orb} data-tone="a" aria-hidden />
        <span className={styles.orb} data-tone="b" aria-hidden />
        <div className={styles.card}>
          <div className={styles.mark} aria-hidden>
            <RailorMark size={46} />
            <span className={styles.badgeIcon}><Icon size={17} /></span>
          </div>
          <span className={styles.pill}><i aria-hidden />Coming soon</span>
          <h1 id="coming-soon-title">{title}</h1>
          <p>{line}</p>
          <ul>{points.map((point) => <li key={point}>{point}</li>)}</ul>
          <div className={styles.actions}>
            <Link href="/app/prices" className={`${styles.primary} press`}>Compare a transfer <ArrowRight size={16} aria-hidden /></Link>
            <Link href="/app" className={`${styles.ghost} press`}>Back to home</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
