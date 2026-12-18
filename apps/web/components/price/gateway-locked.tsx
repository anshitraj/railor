import Link from "next/link";
import { Lock } from "lucide-react";
import { PriceModeTabs } from "../app/price-panels";
import { GATEWAYS } from "../../lib/gateways";
import styles from "./gateway-compare.module.css";

// The guest view only needs the public list of names, rendered on the server.
export function GatewayLocked({ basePath = "/prices" }: { basePath?: string }) {
  const names = [...new Set(GATEWAYS.map((gateway) => gateway.name))];
  return (
    <section className={styles.locked} aria-label="Payment gateway comparison">
      <PriceModeTabs mode="gateways" base={basePath} />
      <Lock size={22} aria-hidden />
      <h2>Compare what payment gateways charge you</h2>
      <p>UPI, cards, mobile money and bank payments, with fees and settlement times for {names.join(", ")}.</p>
      <Link href="/login?next=%2Fapp%2Fprices%3Fmode%3Dgateways">Sign in to see the fees</Link>
    </section>
  );
}
