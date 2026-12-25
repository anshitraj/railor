import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Card } from "@railor/ui";
import type { ReactNode } from "react";
import { PageHeader } from "../page-header";
import { JsonLd } from "../../seo/json-ld";
import type { SeoPage } from "../../../lib/seo-pages";
import { markdownPath } from "../../../lib/seo";
import { breadcrumbJsonLd, faqJsonLd, webPageJsonLd } from "../../../lib/seo-schema";

/** "Lead: rest of the sentence" renders the lead in bold; a plain sentence stays plain. */
function Item({ text }: { text: string }) {
  const split = text.indexOf(": ");
  if (split > 0 && split < 48) return <li><strong className="font-semibold text-[var(--color-ink)]">{text.slice(0, split)}.</strong> {text.slice(split + 2)}</li>;
  return <li>{text}</li>;
}

/**
 * One layout for every search landing page: crumbs, a single H1, the page's live
 * block, plain-text sections, visible FAQ (the same words are in the FAQ markup),
 * related links and a call to action. All copy comes from lib/seo-pages.ts.
 */
export function SeoLanding({ page, live, after }: { page: SeoPage; live?: ReactNode; after?: ReactNode }) {
  const updated = new Date(`${page.updated}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <article className="flex max-w-4xl flex-col gap-9">
      <JsonLd data={[
        webPageJsonLd({ name: page.h1, description: page.description, path: page.path, dateModified: page.updated }),
        breadcrumbJsonLd([{ name: "Railor", path: "/" }, { name: page.eyebrow, path: page.path }]),
        faqJsonLd(page.faq),
      ]} />
      <div>
        <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-2 text-[13px] text-[var(--color-muted)]">
          <Link href="/" className="hover:text-[var(--color-ink)]">Home</Link>
          <span aria-hidden>/</span>
          <span aria-current="page">{page.eyebrow}</span>
          <a href={markdownPath(page.path)} type="text/markdown" className="ml-auto underline underline-offset-4">Markdown</a>
        </nav>
        <PageHeader eyebrow={page.eyebrow} title={page.h1}>
          {page.intro.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
        </PageHeader>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Link href={page.cta.href} className="inline-flex h-12 items-center gap-2 rounded-full bg-[var(--color-orange)] px-6 text-[15px] font-bold text-white shadow-[0_10px_30px_-12px_rgba(233,90,44,.8)] transition hover:bg-[#d94c22]">
            {page.cta.label}<ArrowRight size={16} aria-hidden />
          </Link>
          <span className="text-[13px] text-[var(--color-muted)]">{page.cta.hint}</span>
        </div>
      </div>

      {live}

      {page.sections.map((section) => (
        <section key={section.id} id={section.id} aria-labelledby={`${section.id}-title`} className="scroll-mt-24">
          <h2 id={`${section.id}-title`} className="font-display text-[clamp(1.4rem,2.4vw,1.9rem)] font-semibold tracking-[-0.025em]">{section.heading}</h2>
          {section.paragraphs?.map((paragraph) => <p key={paragraph} className="mt-3 max-w-3xl text-[15.5px] leading-[1.65] text-[var(--color-ink-soft)]">{paragraph}</p>)}
          {section.items ? <ul className="mt-3 flex max-w-3xl list-disc flex-col gap-2 pl-5 text-[15.5px] leading-[1.6] text-[var(--color-ink-soft)] marker:text-[var(--color-orange)]">{section.items.map((item) => <Item key={item} text={item} />)}</ul> : null}
          {section.code ? <pre tabIndex={0} aria-label={section.heading} className="mt-3 max-w-3xl overflow-x-auto rounded-2xl border border-[var(--color-line)] bg-[var(--color-surface)] p-4 text-[13px] leading-[1.6]"><code>{section.code}</code></pre> : null}
        </section>
      ))}

      {after}

      <section aria-labelledby="faq-title" className="scroll-mt-24">
        <h2 id="faq-title" className="font-display text-[clamp(1.4rem,2.4vw,1.9rem)] font-semibold tracking-[-0.025em]">Frequently asked questions</h2>
        <div className="mt-4 flex flex-col gap-2">
          {page.faq.map((item) => (
            <details key={item.q} className="group rounded-2xl border border-[var(--color-line)] bg-[var(--color-surface)] px-4 py-3">
              <summary className="cursor-pointer list-none text-[15.5px] font-semibold">{item.q}</summary>
              <p className="mt-2 max-w-3xl text-[15px] leading-[1.65] text-[var(--color-ink-soft)]">{item.a}</p>
              {item.action && <Link prefetch={false} className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-[var(--color-orange-deep)] hover:underline"
                href={item.action.href}>{item.action.label}<ArrowRight size={15} aria-hidden /></Link>}
            </details>
          ))}
        </div>
      </section>

      <section aria-labelledby="related-title">
        <h2 id="related-title" className="font-display text-[clamp(1.2rem,2vw,1.5rem)] font-semibold tracking-[-0.02em]">Keep reading</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {page.related.map((link) => (
            <Link key={link.href} href={link.href} className="group block">
              <Card className="flex h-full flex-col gap-1 p-4 transition group-hover:border-[var(--color-ink)]">
                <strong className="text-[15px]">{link.label}</strong>
                <span className="text-[13.5px] text-[var(--color-muted)]">{link.note}</span>
              </Card>
            </Link>
          ))}
        </div>
      </section>

      <p className="border-t border-[var(--color-line)] pt-4 text-[12.5px] leading-relaxed text-[var(--color-muted)]">
        Content reviewed {updated}. Railor is a comparison platform, not a bank or a payment provider, and nothing here is financial, tax or legal advice. Live figures are labelled with their source and time and may change; confirm the final amount with the provider before you send money.
      </p>
    </article>
  );
}
