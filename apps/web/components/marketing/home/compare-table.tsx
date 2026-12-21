import Link from "next/link";
import {
  ArrowRight, BellRing, Braces, FileText, Route, SearchCheck, Send, Users, Zap, type LucideIcon,
} from "lucide-react";
import home from "./home.module.css";
import styles from "./compare-table.module.css";

type Mark = "yes" | "part" | "no" | "soon";

const MARK_LABEL: Record<Mark, string> = { yes: "Yes", part: "Partly", no: "No", soon: "Coming soon" };

/**
 * Railor's headline features, one mark per column in header order:
 * Railor, AI chatbots, Google, Monito, MoneyTransfers.com. Only payouts is not
 * open yet. Marks for Monito and MoneyTransfers.com follow their own public
 * pages, read 8 December 2026: recheck them before editing. (Monito: 200+
 * providers in all, 15 for USD to INR, cheapest and fastest picks, rate alerts, a
 * ChatGPT app but no public developer API, and it is not a money transfer company.)
 */
const ROWS: { icon: LucideIcon; label: string; detail: string; marks: [Mark, Mark, Mark, Mark, Mark] }[] = [
  { icon: Zap, label: "Live pricing", detail: "Your exact amount, today’s rate", marks: ["yes", "part", "yes", "yes", "yes"] },
  { icon: Route, label: "Smart routing", detail: "Cheapest or fastest way for your case", marks: ["yes", "part", "no", "yes", "yes"] },
  { icon: FileText, label: "Invoice routing", detail: "Best way to get paid from abroad", marks: ["yes", "part", "no", "no", "no"] },
  { icon: BellRing, label: "Rate alerts", detail: "Daily, weekly or smart, by email", marks: ["yes", "no", "no", "yes", "yes"] },
  { icon: Braces, label: "API and MCP", detail: "Prices inside your app or AI tool", marks: ["yes", "no", "no", "part", "part"] },
  { icon: Users, label: "Payroll pricing and audit", detail: "A whole file priced, then checked", marks: ["yes", "no", "no", "no", "no"] },
  { icon: SearchCheck, label: "Missing money check", detail: "Why less arrived than quoted", marks: ["yes", "part", "no", "no", "no"] },
  { icon: Send, label: "Payouts", detail: "Send with the provider you pick", marks: ["soon", "no", "no", "no", "no"] },
];

/** Drawn as one 24px SVG each, so yes, partly and no share a size, weight and centre. */
function MarkIcon({ mark }: { mark: Mark }) {
  if (mark === "soon") {
    return <span className={styles.soon}>Soon<span className={styles.srOnly}> (coming soon)</span></span>;
  }
  return (
    <span className={styles.mark} data-mark={mark}>
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden>
        {mark === "yes" ? (
          <>
            <circle cx="12" cy="12" r="11" className={styles.fill} />
            <path d="M7.2 12.4 10.4 15.6 16.8 8.8" className={styles.glyph} />
          </>
        ) : mark === "part" ? (
          <>
            <circle cx="12" cy="12" r="10.25" className={styles.ring} />
            <path d="M12 1.75a10.25 10.25 0 0 0 0 20.5Z" className={styles.fill} />
          </>
        ) : (
          <>
            <circle cx="12" cy="12" r="10.25" className={styles.ring} />
            <path d="M8.5 8.5 15.5 15.5M15.5 8.5 8.5 15.5" className={styles.cross} />
          </>
        )}
      </svg>
      <span className={styles.srOnly}>{MARK_LABEL[mark]}</span>
    </span>
  );
}

/** Railor next to the places people usually ask, including the one thing it does not do yet. */
export function HowRailorCompares() {
  return (
    <section className={`${home.section} ${styles.section}`} aria-labelledby="compare-table-title">
      <div className={home.container}>
        <div className={styles.head} data-home-reveal>
          <div>
            <h2 id="compare-table-title" className={styles.title}>Railor vs competitors.</h2>
          </div>
          <Link href="/prices" className={home.textLink}>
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
                      <img loading="lazy" decoding="async" src="/brand/railor-r.png" alt="" />
                    </span>
                    Railor
                  </span>
                </th>
                <th scope="col">
                  <span className={styles.brand}>
                    <span className={styles.logos} aria-hidden>
                      {/* eslint-disable-next-line @next/next/no-img-element -- local official technology mark */}
                      <img loading="lazy" decoding="async" src="/brand/technology/claude.svg" alt="" />
                      {/* eslint-disable-next-line @next/next/no-img-element -- local official technology mark */}
                      <img loading="lazy" decoding="async" src="/brand/technology/chatgpt.svg" alt="" />
                    </span>
                    <span className={styles.name}>AI chatbots</span>
                  </span>
                </th>
                <th scope="col">
                  <span className={styles.brand}>
                    <span className={styles.logos} aria-hidden>
                      {/* eslint-disable-next-line @next/next/no-img-element -- local official technology mark */}
                      <img loading="lazy" decoding="async" src="/brand/technology/google.png" alt="" />
                    </span>
                    <span className={styles.name}>Google</span>
                  </span>
                </th>
                <th scope="col">
                  <span className={styles.brand}>
                    <span className={styles.logos} aria-hidden>
                      <b className={styles.letter}>M</b>
                    </span>
                    <span className={styles.name}>Monito</span>
                  </span>
                </th>
                <th scope="col">
                  <span className={styles.brand}>
                    <span className={styles.logos} aria-hidden>
                      {/* eslint-disable-next-line @next/next/no-img-element -- local MoneyTransfers.com mark */}
                      <img loading="lazy" decoding="async" src="/brand/compare/moneytransfers.svg" alt="" />
                    </span>
                    <span className={styles.name}>Money<wbr />Transfers</span>
                  </span>
                </th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map(({ icon: Icon, label, detail, marks }) => (
                <tr key={label}>
                  <th scope="row">
                    <span className={styles.feature}>
                      <Icon size={18} strokeWidth={1.7} aria-hidden />
                      <span>
                        <strong>{label}</strong>
                        <small>{detail}</small>
                      </span>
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
            {(["yes", "part", "no"] as Mark[]).map((mark) => (
              <li key={mark}><MarkIcon mark={mark} />{MARK_LABEL[mark]}</li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
