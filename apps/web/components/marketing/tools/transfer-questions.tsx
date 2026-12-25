import Link from "next/link";
import { ArrowUpRight, ChevronDown } from "lucide-react";
import { faqJsonLd } from "../../../lib/seo-schema";
import type { TransferQuestion } from "../../../lib/transfer-questions";
import { JsonLd } from "../../seo/json-ld";

export function TransferQuestions({ title, questions, structured = true }: {
  title: string;
  questions: TransferQuestion[];
  structured?: boolean;
}) {
  return <section aria-labelledby="transfer-questions" className="mx-auto mt-10 w-full max-w-[960px] px-3 pb-5 sm:px-6">
    {structured && <JsonLd data={faqJsonLd(questions)} />}
    <h2 id="transfer-questions" className="mb-4 font-display text-[clamp(1.4rem,3vw,1.85rem)] font-semibold tracking-tight">{title}</h2>
    {questions.map(({ q, a, action }) => (
      <details key={q} className="group border-t border-[var(--color-line)] last:border-b">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-[15px] font-semibold [&::-webkit-details-marker]:hidden">
          {q}<ChevronDown size={18} aria-hidden className="shrink-0 group-open:rotate-180"/>
        </summary>
        <p className="max-w-[70ch] text-[15px] leading-relaxed text-[var(--color-ink-soft)]">{a}</p>
        <Link href={action.href} prefetch={false} className="mb-3 mt-1 inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-[var(--color-orange-deep)] hover:underline">
          {action.label} <ArrowUpRight size={15} aria-hidden />
        </Link>
      </details>
    ))}
  </section>;
}
