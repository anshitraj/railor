import styles from "./docs-visuals.module.css";

/** Every figure in these visuals is an illustration of the shape of an answer, never live data. */
function Illustration() {
  return <span className={styles.tag}>Illustration</span>;
}

/** The worked example from the cost formula, as bars: what mid-market would give, what arrives, the gap. */
export function BenchmarkIllustration() {
  return (
    <figure className={styles.bench}>
      <div className={styles.benchRow}><span>Mid-market · 1,000 USD × 100</span><i style={{ "--w": "100%" } as React.CSSProperties} data-tone="ink" /><b>₹100,000</b></div>
      <div className={styles.benchRow}><span>Arrives through the route</span><i style={{ "--w": "99.5%" } as React.CSSProperties} data-tone="orange" /><b>₹99,500</b></div>
      <div className={styles.benchGap}><span>Cost</span><strong>₹500</strong><span className={styles.equals}>=</span><strong>50 bps</strong><small>₹500 ÷ ₹100,000 × 10,000</small></div>
      <figcaption>Worked example with round numbers. <Illustration /></figcaption>
    </figure>
  );
}

const STATUSES = [
  { label: "Account quote", tone: "good", text: "A price from your connected provider account. Check the expiry and included fees." },
  { label: "Published estimate", tone: "info", text: "The provider’s published fees applied to your amount. Complete, but not locked." },
  { label: "Partial estimate", tone: "warn", text: "One or more costs are missing. Check these with the provider." },
  { label: "Market reference", tone: "muted", text: "A public or historical price that may differ from your own offer." },
];

/** The four data statuses every price carries. */
export function DataStatusLegend() {
  return (
    <div className={styles.statuses}>
      {STATUSES.map((status, index) => (
        <div key={status.label} className={styles.status} style={{ "--d": `${index * 0.06}s` } as React.CSSProperties}>
          <span className={styles.statusLabel}><i data-tone={status.tone} />{status.label}</span>
          <p>{status.text}</p>
        </div>
      ))}
    </div>
  );
}
