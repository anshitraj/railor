import type { CSSProperties } from "react";
import { Check, FileCheck2, ShieldCheck, Sparkles, UserCheck, Users } from "lucide-react";
import styles from "./rules.module.css";

const order = (i: number) => ({ "--i": i }) as CSSProperties;

const BENEFITS = [
  { icon: ShieldCheck, title: "Stop costly mistakes", body: "Block routes that cost too much, take too long, or that Railor hasn't verified." },
  { icon: Users, title: "Two people on big payments", body: "Payments above an amount you choose wait for a teammate to approve." },
  { icon: FileCheck2, title: "A record of every check", body: "Each check is saved with its reasons, so you can show why a payment went the way it did." },
];

const STEPS = [
  { title: "Choose your rules", body: "Start from a template, then switch individual rules on or off." },
  { title: "Railor checks each payment", body: "A payment passes, gets blocked, or waits for approval. You always see which rule decided." },
  { title: "A teammate approves the big ones", body: "Large payments land in Needs review. An owner or admin approves or rejects them." },
];

/** Why company rules exist, shown until the workspace has its first rule set. */
export function RulesExplainer() {
  return (
    <>
      <section className={`${styles.why} ${styles.reveal}`} aria-labelledby="why-rules">
        <div>
          <span className={styles.kicker}><Sparkles size={13} aria-hidden />Why set company rules?</span>
          <h2 id="why-rules">Write your payment policy once. Railor follows it every time.</h2>
          <p className={styles.lead}>Without rules, getting a payment right depends on whoever is sending it. With rules, the limits are built in, so nobody has to remember them.</p>
          <div className={styles.benefits}>
            {BENEFITS.map(({ icon: Icon, title, body }, i) => (
              <div key={title} className={`${styles.benefit} ${styles.reveal}`} style={order(i + 2)}>
                <span className={styles.benefitIcon}><Icon size={19} aria-hidden /></span>
                <div><h3>{title}</h3><p>{body}</p></div>
              </div>
            ))}
          </div>
        </div>
        <div className={styles.demo} role="img" aria-label="Example: a 25,000 USD payment passes two rules and then waits for a teammate's approval.">
          <div className={styles.demoTop}>
            <div><strong>25,000 USD → AED</strong><span>Supplier payment</span></div>
            <span className={styles.demoTag}>Example</span>
          </div>
          {["Route is verified", "Fee is under 1%"].map((label, i) => (
            <div key={label} className={styles.demoRow} style={order(i)}>{label}<span className={styles.demoMark} style={order(i)}><Check size={13} strokeWidth={3} aria-hidden /></span></div>
          ))}
          <div className={styles.demoRow} style={order(2)}>Above 10,000<span className={styles.demoMark} data-tone="warn" style={order(2)}><UserCheck size={13} aria-hidden /></span></div>
          <div className={styles.demoResult}><UserCheck size={16} aria-hidden />Waiting for a teammate to approve</div>
        </div>
      </section>
      <section aria-labelledby="how-rules">
        <div className={styles.sectionHead}><h2 id="how-rules">How it works</h2></div>
        <ol className={styles.steps}>
          {STEPS.map(({ title, body }, i) => (
            <li key={title} className={`${styles.step} ${styles.reveal}`} style={order(i + 3)}>
              <span className={styles.stepNumber}>{i + 1}</span>
              <h3>{title}</h3>
              <p>{body}</p>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
