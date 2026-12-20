import Link from "next/link";
import { Building2, ArrowRight } from "lucide-react";
import styles from "./company-gate.module.css";

export function WorkspaceExample({ payroll }: { payroll: boolean }) {
  return <details className="md:hidden my-5 rounded-xl border border-white/25 p-4 text-left text-sm" open>
    <summary className="min-h-11 cursor-pointer font-semibold">Example {payroll ? "payout comparison" : "payment audit"} · fictional data</summary>
    {payroll ? <>
      <p>Two payments of US$500 at an example rate of ₹80 per dollar.</p>
      <ul className="my-2 space-y-1">
        <li>Service A · $3 fee each · ₹39,760 per recipient</li>
        <li>Service B · $5 fee each · ₹39,600 per recipient</li>
      </ul>
      <p>Service A delivers ₹320 more across the batch.</p>
    </> : <>
      <p>Compare the payment report with the bank statement.</p>
      <ul className="my-2 space-y-1">
        <li>INV-01 · $500 due · $500 deposited · Matched</li>
        <li>INV-02 · $250 due · $240 deposited · $10 short</li>
      </ul>
      <p>Check the second payment for a fee or missing deposit.</p>
    </>}
  </details>;
}

export function CompanyGate({ feature, next }: { feature: string; next?: string; contactEmail?: string }) {
  const payroll = next === "/app/payroll";
  const audit = next === "/app/audit";
  return <div className={styles.stage}>
    <section className={styles.card} aria-labelledby="company-gate-title">
      <div className={styles.iconTile} aria-hidden><Building2 size={24} /></div>
      <h1 id="company-gate-title" className={styles.title}>{feature}</h1>
      <p className={styles.lead}>{payroll ? "Running a payroll batch requires an approved workspace and a plan with payroll." : "Available with an approved business workspace, including on the free plan."}</p>
      {(audit || payroll) && <WorkspaceExample payroll={payroll} />}
      <div className={styles.actions}>
        <Link className={styles.primaryBtn} href={"/welcome?setup=business&next=" + encodeURIComponent(next ?? "/app/business")}>
          Apply with a work email <ArrowRight size={15} aria-hidden />
        </Link>
        <Link className={styles.ghostBtn} href="/app/prices">Compare a transfer</Link>
      </div>
    </section>
  </div>;
}
