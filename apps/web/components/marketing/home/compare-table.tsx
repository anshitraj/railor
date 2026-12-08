import Link from "next/link";
import {
  ArrowRight, Calculator, Check, FileCheck2, Landmark, Link2, ListOrdered, Mail, Send, Sparkles, X,
  type LucideIcon,
} from "lucide-react";
import home from "./home.module.css";
import styles from "./compare-table.module.css";

type Mark = "yes" | "part" | "no";

const MARK_LABEL: Record<Mark, string> = { yes: "Yes", part: "Partly", no: "No" };

/** One mark per column, in the order of the header: Railor, a chatbot, Google, your bank. */
const ROWS: { icon: LucideIcon; label: string; marks: [Mark, Mark, Mark, Mark] }[] = [
  { icon: Calculator, label: "Price for your exact amount", marks: ["yes", "part", "part", "part"] },
  { icon: ListOrdered, label: "Providers side by side", marks: ["yes", "part", "part", "no"] },
  { icon: Sparkles, label: "Newer India providers, like DashX", marks: ["yes", "part", "part", "no"] },
  { icon: Link2, label: "Source and check date on prices", marks: ["yes", "part", "part", "part"] },
  { icon: FileCheck2, label: "Documents each provider asks for", marks: ["yes", "part", "part", "part"] },
  { icon: Mail, label: "Rate updates by email", marks: ["yes", "part", "no", "part"] },
  { icon: Send, label: "Sends the money itself", marks: ["no", "no", "no", "yes"] },
];

function MarkIcon({ mark }: { mark: Mark }) {
  return (
    <span className={styles.mark} data-mark={mark}>
      {mark === "yes" ? <Check size={13} strokeWidth={3.4} aria-hidden /> : null}
      {mark === "no" ? <X size={13} strokeWidth={3} aria-hidden /> : null}
      <span className={styles.srOnly}>{MARK_LABEL[mark]}</span>
    </span>
  );
}

/** Railor next to the places people usually ask, including the one thing it does not do. */
export function HowRailorCompares() {
  return (
    <section className={`${home.section} ${styles.section}`} aria-labelledby="compare-table-title">
      <div className={home.container}>
        <div className={styles.head} data-home-reveal>
          <div>
            <h2 id="compare-table-title" className={styles.title}>How Railor compares.</h2>
            <p className={styles.lead}>Next to the places you already ask before sending money.</p>
          </div>
          <Link href="/app/prices" className={home.textLink}>
            Get started <ArrowRight size={16} aria-hidden />
          </Link>
        </div>

        <div data-home-reveal>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col"><span className={styles.srOnly}>What you get</span></th>
                <th scope="col" data-us>
                  <span className={styles.brand}>
                    <span className={styles.usLogo}>
                      {/* eslint-disable-next-line @next/next/no-img-element -- local Railor brand mark */}
                      <img src="/brand/railor-r.png" alt="" />
                    </span>
                    Railor
                  </span>
                </th>
                <th scope="col">
                  <span className={styles.brand}>
                    <span className={styles.logos} aria-hidden>
                      {/* eslint-disable-next-line @next/next/no-img-element -- local official technology mark */}
                      <img src="/brand/technology/claude.svg" alt="" />
                      {/* eslint-disable-next-line @next/next/no-img-element -- local official technology mark */}
                      <img src="/brand/technology/chatgpt.svg" alt="" />
                    </span>
                    <span className={styles.name}>AI chatbots</span>
                  </span>
                </th>
                <th scope="col">
                  <span className={styles.brand}>
                    <span className={styles.logos} aria-hidden>
                      {/* eslint-disable-next-line @next/next/no-img-element -- local official technology mark */}
                      <img src="/brand/technology/google.png" alt="" />
                    </span>
                    <span className={styles.name}>Google</span>
                  </span>
                </th>
                <th scope="col">
                  <span className={styles.brand}>
                    <span className={styles.logos} aria-hidden><Landmark size={20} /></span>
                    <span className={styles.name}>Your bank</span>
                  </span>
                </th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map(({ icon: Icon, label, marks }) => (
                <tr key={label}>
                  <th scope="row">
                    <span className={styles.feature}>
                      <Icon size={18} strokeWidth={1.7} aria-hidden />
                      {label}
                    </span>
                  </th>
                  {marks.map((mark, index) => (
                    <td key={index} data-us={index === 0 || undefined}><MarkIcon mark={mark} /></td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className={styles.foot}>
          <ul className={styles.legend} aria-hidden>
            {(Object.keys(MARK_LABEL) as Mark[]).map((mark) => (
              <li key={mark}><MarkIcon mark={mark} />{MARK_LABEL[mark]}</li>
            ))}
          </ul>
          <p>Our own reading, December 2026. “Partly” means only for some providers, only its own, or only if you ask the right way.</p>
        </div>
      </div>
    </section>
  );
}
