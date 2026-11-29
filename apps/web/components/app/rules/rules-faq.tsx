"use client";

import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Panel } from "./panel";
import styles from "./rules.module.css";

const QUESTIONS = [
  { q: "What are company rules?", a: "They are your payment policy, written once: which providers you trust, how much a transfer may cost, how fast it must arrive, and when a second person has to sign off. Railor checks every payment against them for you." },
  { q: "Do I need them?", a: "Not to look around. Comparing prices and exploring routes works without any rules. You need rules turned on to send a payment through Railor, because every payment is checked against them first. They help most once more than one person handles payments." },
  { q: "What happens when a payment breaks a rule?", a: "That route is blocked and Railor shows you which rule stopped it. If you let Railor choose the provider, it only chooses one that passes your rules. Nothing is sent." },
  { q: "How does approval work?", a: "You set an amount. A payment above it waits in Needs review until an owner or admin approves it. The person who asked can't approve their own payment. A request stays open for up to 24 hours. After approval the payment has to be sent within 15 minutes, or it needs to be checked and approved again." },
  { q: "Which currency is the approval amount in?", a: "The currency you pay with. 10,000 means 10,000 USD for a dollar payment and 10,000 INR for a rupee payment. Railor does not convert it, so choose an amount that fits your main currency." },
  { q: "Can I change the rules later?", a: "Yes, at any time. Every change is saved as a new version and older versions are kept, so you can go back. Payments that were already checked need to be checked again under the new rules." },
  { q: "Does a rule check move money?", a: "No. A check only tells you whether a payment is allowed, and why. Sending is always a separate step." },
  { q: "Who can change the rules?", a: "Owners and admins. Everyone else in the workspace can read them." },
];

export function RulesFaq() {
  const [open, setOpen] = useState<number | null>(0);
  const id = useId();
  return (
    <section aria-labelledby={`${id}-title`}>
      <div className={styles.sectionHead}><h2 id={`${id}-title`}>Common questions</h2></div>
      <div className={styles.faq}>
        {QUESTIONS.map(({ q, a }, i) => (
          <div key={q} className={styles.faqItem}>
            <h3>
              <button type="button" className={styles.faqButton} aria-expanded={open === i} aria-controls={`${id}-${i}`} data-press="off" onClick={() => setOpen(open === i ? null : i)}>
                {q}<ChevronDown size={18} aria-hidden />
              </button>
            </h3>
            <Panel open={open === i} id={`${id}-${i}`}><p className={styles.faqAnswer}>{a}</p></Panel>
          </div>
        ))}
      </div>
    </section>
  );
}
