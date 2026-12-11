import Link from "next/link";
import { SectionLabel } from "@railor/ui";
import { pageMetadata } from "../../../../lib/seo";

export const metadata = pageMetadata({
  title: "Refund Policy",
  description: "When Railor refunds wallet credit and paid plans, and how to ask.",
  path: "/legal/refunds",
});

const SECTIONS: Array<[string, string[]]> = [
  [
    "Wallet credit",
    [
      "Money you added to your wallet and have not spent can be refunded within 14 days of that top-up.",
      "Credit already spent on answers, API requests or alerts is not refunded. Free credit, such as signup or promo credit, has no cash value.",
    ],
  ],
  [
    "Answers that fail",
    ["If a Sunday or Metabolic answer is not delivered, its charge goes back to your wallet by itself."],
  ],
  [
    "Paid plans",
    [
      "You can cancel renewal at any time under Manage plan. You keep the plan until the end of the period you paid for.",
      "We do not refund part of a month.",
    ],
  ],
  [
    "Charged twice or by mistake",
    ["A payment taken twice, or for something you did not buy, is refunded in full."],
  ],
  [
    "Getting your money",
    [
      "Send us the date and amount of the payment, using the email on your account.",
      "A refund goes back to the card or UPI account you paid from, through Dodo Payments, and can take several business days to show.",
      "Nothing here limits the rights the law where you live gives you.",
    ],
  ],
];

const link = "font-semibold text-[var(--color-orange-deep)] underline underline-offset-2";

export default function RefundPolicyPage() {
  return (
    <article className="flex max-w-3xl flex-col gap-8">
      <div className="flex flex-col gap-3">
        <SectionLabel>Legal</SectionLabel>
        <h1 className="text-[26px] font-semibold leading-tight tracking-tight sm:text-[34px]">Refund Policy</h1>
        <p className="text-[14px] leading-relaxed text-[var(--color-muted)]">What can be refunded, and how to ask.</p>
      </div>
      {SECTIONS.map(([title, paragraphs]) => (
        <section key={title} className="flex flex-col gap-2.5">
          <h2 className="text-[18px] font-semibold">{title}</h2>
          {paragraphs.map((p) => (
            <p key={p.slice(0, 32)} className="text-[14.5px] leading-relaxed text-[var(--color-muted)]">{p}</p>
          ))}
        </section>
      ))}
      <p className="text-[14.5px]">
        <Link href="/contact?topic=payments" className={link}>Ask for a refund</Link>
      </p>
      <p className="text-[13px] text-[var(--color-muted)]">
        See also the <Link href="/legal/terms" className={link}>Terms of Service</Link> and <Link href="/legal/privacy" className={link}>Privacy Policy</Link>.
      </p>
    </article>
  );
}
