import Link from "next/link";
import { getSession } from "../../../lib/auth";
import { asContactTopic } from "../../../lib/contact";
import { pageMetadata } from "../../../lib/seo";
import { ContactForm } from "./contact-form";
import styles from "./contact.module.css";

export const metadata = pageMetadata({
  title: "Contact us",
  description: "Write to Railor about your account, a payment or refund, Business approval or an Enterprise plan.",
  path: "/contact",
});

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  const [{ topic }, session] = await Promise.all([searchParams, getSession().catch(() => null)]);
  return (
    <div className={styles.page}>
      <header>
        <h1>Contact us</h1>
        <p>A person reads every message. Money back? See the <Link href="/legal/refunds" className="font-semibold underline underline-offset-2">refund policy</Link>.</p>
      </header>
      <ContactForm topic={asContactTopic(topic)} email={session?.user.email ?? ""} name={session?.user.name ?? ""} />
    </div>
  );
}
