import Link from "next/link";
import { Mail } from "lucide-react";
import styles from "./help.module.css";

/** How to reach a person. */
export function HelpContact({ signedIn }: { signedIn: boolean }) {
  return (
    <section id="contact" className={styles.contact} aria-labelledby="contact-title">
      <span className={styles.contactIcon}><Mail size={20} aria-hidden /></span>
      <div>
        <h2 id="contact-title">Still need help?</h2>
        <p>Write to us and tell us the route, the amount and what you saw. {signedIn ? "We will reply to the email on your account." : "We reply by email."}</p>
      </div>
      <Link className={`${styles.contactButton} press`} href="/contact">Contact us</Link>
    </section>
  );
}
