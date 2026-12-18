import styles from "./price-check.module.css";

// The curves are decorative and never depend on a quote.
const curves = Array.from({ length: 30 }, (_, i) =>
  `M0 ${72 + i * .65} C90 ${90 - i * 4}, 105 ${-70 + i * 7}, 185 ${50 + i} S255 ${90 - i * 4}, 310 ${8 + i * 2.4}`
).join(" ");

export function PayoutWave() {
  return (
    <svg aria-hidden="true" className={styles.payoutWave} viewBox="0 0 300 100" preserveAspectRatio="none">
      <path d={curves} />
    </svg>
  );
}
