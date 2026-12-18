"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { CheckCircle2, X } from "lucide-react";
import { reportDiscrepancy, type ReportResult } from "../../app/(public)/prices/discrepancy-actions";
import { discrepancyReasons, type DiscrepancyQuote } from "../../lib/price-discrepancy";
import styles from "./discrepancy-dialog.module.css";

export function DiscrepancyDialog({ quote, close }: { quote: DiscrepancyQuote; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [result, setResult] = useState<ReportResult>();
  const [pending, setPending] = useState(false);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  function dismiss() {
    // Close before React removes the dialog so the browser can restore keyboard focus.
    dialog.current?.close();
    close();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    setPending(true);
    setResult(undefined);
    try {
      setResult(await reportDiscrepancy(quote, String(form.get("reason")), String(form.get("correction"))));
    } catch {
      setResult({ sent: false, error: "We couldn’t send your report. Check your connection and try again." });
    } finally {
      setPending(false);
    }
  }

  return (
    <dialog ref={dialog} className={styles.dialog} onCancel={dismiss} aria-labelledby={id}>
      <header>
        <h2 id={id}>Report discrepancy</h2>
        <button type="button" aria-label="Close report" onClick={dismiss}><X size={19} aria-hidden /></button>
      </header>
      {result?.sent ? (
        <>
          <p className={styles.success} role="status"><CheckCircle2 size={18} aria-hidden />Thanks for letting us know. We’ll review this quote.</p>
          <button className={styles.submit} type="button" autoFocus onClick={dismiss}>Done</button>
        </>
      ) : (
        <form onSubmit={submit} aria-busy={pending}>
          <p className={styles.quote}>
            <strong>{quote.provider}</strong>
            {quote.amount.toLocaleString("en-US", { maximumFractionDigits: 6 })} {quote.from} → {quote.payout?.toLocaleString("en-US", { maximumFractionDigits: 6 })} {quote.to}
          </p>
          <label>What was different?
            <select name="reason" required defaultValue="" disabled={pending}>
              <option value="" disabled>Choose a reason</option>
              {discrepancyReasons.map(reason => <option key={reason}>{reason}</option>)}
            </select>
          </label>
          <label>What did the provider show?
            <textarea name="correction" required maxLength={500} rows={3} placeholder="For example, the provider quoted a $5 fee." aria-describedby={id + "-hint"} disabled={pending} />
          </label>
          <p id={id + "-hint"} className={styles.hint}>Your quote details are included. Leave out personal and bank information.</p>
          {result && <p className={styles.error} role="alert">{result.error} {result.fallback && <>You can also email <a href={`mailto:${result.fallback}`}>{result.fallback}</a>.</>}</p>}
          <button className={styles.submit} type="submit" disabled={pending}>{pending ? "Sending…" : "Send report"}</button>
        </form>
      )}
    </dialog>
  );
}
