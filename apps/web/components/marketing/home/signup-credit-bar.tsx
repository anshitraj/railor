import Link from "next/link";
import { SIGNUP_CREDIT_CENTS } from "@railor/database";
import styles from "./signup-credit-bar.module.css";

/** The thin strip above the home page. The amount is the one signup actually grants. */
export function SignupCreditBar({ signedIn }: { signedIn: boolean }) {
  const dollars = SIGNUP_CREDIT_CENTS / 100;
  const amount = `$${Number.isInteger(dollars) ? dollars : dollars.toFixed(2)} worth of credits`;
  return (
    <p className={styles.bar}>
      {/* Phones get the short line, so the link stays beside the text instead of dropping to a second row. */}
      <span className={styles.long}>Join Railor and get {amount} in your wallet. Basic Metabolic queries are free.</span>
      <span className={styles.short}>Get {amount}</span>
      <Link href={signedIn ? "/app/wallet" : "/login?intent=start"}>{signedIn ? "Open wallet" : "Sign up"}</Link>
    </p>
  );
}
