import Link from "next/link";
import { Building2, ArrowRight } from "lucide-react";
import styles from "./company-gate.module.css";

export function CompanyGate({ feature, next }: { feature: string; next?: string; contactEmail?: string }) {
  return <div className={styles.stage}>
    <section className={styles.card} aria-labelledby="company-gate-title">
      <div className={styles.iconTile} aria-hidden><Building2 size={24} /></div>
      <h1 id="company-gate-title" className={styles.title}>Sorry, you can’t view {feature.toLowerCase()}</h1>
      <p className={styles.lead}>Available with an approved business workspace, including on the free plan.</p>
      <div className={styles.actions}>
        <Link className={styles.primaryBtn} href={"/welcome?setup=business&next=" + encodeURIComponent(next ?? "/app/business")}>
          Create Business workspace <ArrowRight size={15} aria-hidden />
        </Link>
        <Link className={styles.ghostBtn} href="/app/business">Switch workspace</Link>
      </div>
    </section>
  </div>;
}
