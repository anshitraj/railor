import Link from "next/link";
import { SIGNUP_CREDIT_CENTS } from "@railor/database";
import styles from "./signup-credit-bar.module.css";

/** The thin strip above the home page. The amount is the one signup actually grants. */
export function SignupCreditBar({ signedIn }: { signedIn: boolean }) {
  return (
    <p className={styles.bar}>
      Railor is giving ${SIGNUP_CREDIT_CENTS / 100} in wallet credit to every new signup.{" "}
      <Link href={signedIn ? "/app/wallet" : "/login?intent=start"}>{signedIn ? "open wallet" : "sign up"}</Link>
    </p>
  );
}
