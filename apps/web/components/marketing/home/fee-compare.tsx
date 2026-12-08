import { Landmark } from "lucide-react";
import { ProviderLogo } from "../../app/provider-logo";
import styles from "./fee-compare.module.css";

/** The invoice every figure below is for. */
export const EXAMPLE_INVOICE_USD = 5000;

type FeeRow = { slug: string | null; name: string; basis: string; fee: number | null };

/** The names the chatbot gives in the comparison below it. */
export const KNOWN_NAMES: FeeRow[] = [
  { slug: "paypal", name: "PayPal", basis: "4.4% + $0.30, then 3% on conversion", fee: 220.3 },
  { slug: "wise", name: "Wise", basis: "1.6% + $1.46, plus GST", fee: 94.34 },
  { slug: null, name: "Bank wire", basis: "Set by your bank", fee: null },
];

/** India-focused providers Railor also prices. */
export const ALSO_CHECKED: FeeRow[] = [
  { slug: "dashx", name: "DashX", basis: "0.35%, no GST on the fee", fee: 17.5 },
  { slug: "payglocal", name: "PayGlocal", basis: "$18 + GST", fee: 21.24 },
  { slug: "infinity", name: "Infinity", basis: "0.50%, GST included", fee: 25 },
];

const usd = (value: number) => `$${value.toFixed(2)}`;

function Column({ label, title, rows, railor = false }: { label: string; title: string; rows: FeeRow[]; railor?: boolean }) {
  return (
    <div className={styles.column} data-railor={railor || undefined}>
      <header className={styles.columnHead}>
        <span className={styles.marks} aria-hidden>
          {railor ? (
            <span className={styles.railorMark}>
              {/* eslint-disable-next-line @next/next/no-img-element -- local Railor brand mark */}
              <img src="/brand/railor-r.png" alt="" />
            </span>
          ) : (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element -- local official technology mark */}
              <img src="/brand/technology/claude.svg" alt="" />
              {/* eslint-disable-next-line @next/next/no-img-element -- local official technology mark */}
              <img src="/brand/technology/chatgpt.svg" alt="" />
            </>
          )}
        </span>
        <div>
          <p className={styles.label}>{label}</p>
          <h3>{title}</h3>
        </div>
      </header>
      <ul>
        {rows.map((row, index) => (
          <li key={row.name}>
            {row.slug ? (
              <ProviderLogo slug={row.slug} name={row.name} size={32} />
            ) : (
              <span className={styles.bank} aria-hidden><Landmark size={17} /></span>
            )}
            <span className={styles.who}>
              <strong>
                {row.name}
                {railor && index === 0 ? <em>Lowest here</em> : null}
              </strong>
              <small>{row.basis}</small>
            </span>
            <span className={styles.fee} data-unknown={row.fee === null || undefined}>
              {row.fee === null ? "Varies" : usd(row.fee)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Same invoice, two lists: the names a chat gives, and the ones it can miss. */
export function FeeCompare() {
  const lowest = ALSO_CHECKED[0]!.fee!;
  const [paypal, wise] = KNOWN_NAMES;
  return (
    <div className={styles.card}>
      <p className={styles.caption}>
        Fee to receive a <strong>${EXAMPLE_INVOICE_USD.toLocaleString("en-US")}</strong> freelance invoice in India
      </p>
      <div className={styles.columns}>
        <Column label="Ask a chatbot" title="The names everyone knows" rows={KNOWN_NAMES} />
        <Column label="Ask Railor" title="Also the ones a chat can miss" rows={ALSO_CHECKED} railor />
      </div>
      <p className={styles.bottom}>
        On this invoice DashX’s fee is <strong>{usd(wise!.fee! - lowest)} less than Wise</strong> and{" "}
        {usd(paypal!.fee! - lowest)} less than PayPal.
      </p>
    </div>
  );
}
