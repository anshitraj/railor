import Link from "next/link";
import { ArrowRight, ArrowUpRight, CheckCircle2, ChevronDown, ExternalLink } from "lucide-react";
import { linkForViewer } from "../../../lib/guides/destinations";
import type { Block, GuideContent, GuideSource } from "../../../lib/guides/content";
import { GuideVideo } from "./guide-video";
import styles from "./guides.module.css";

/**
 * Matches inline editorial tokens in strict safe order:
 * - **bold**
 * - *italic* (requires non-space edges so arithmetic like 1000 * 88 stays literal)
 * - `inline code` (for IFSC, SWIFT, IBAN, Form A2, OUR/SHA/BEN)
 * - [label](/internal-path) or [label](https://external-url)
 */
const TOKEN = /(\*\*[^*]+\*\*|\*[^*\s](?:[^*]*[^*\s])?\*|`[^`]+`|\[[^\]]+\]\((?:\/|https:\/\/)[^)\s]*\))/g;
const LINK = /^\[([^\]]+)\]\(((?:\/|https:\/\/)[^)\s]*)\)$/;

/** Safe inline typography renderer: **bold**, *italic*, `code`, and validated internal or https links. */
export function RichText({ text, signedIn }: { text: string; signedIn: boolean }) {
  return (
    <>
      {text.split(TOKEN).map((part, index) => {
        if (!part) return null;
        if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
          return <strong key={index}>{part.slice(2, -2)}</strong>;
        }
        if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
          return <em key={index}>{part.slice(1, -1)}</em>;
        }
        if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
          return <code key={index} className={styles.inlineCode}>{part.slice(1, -1)}</code>;
        }
        const link = LINK.exec(part);
        if (link) {
          const [, label, href] = link;
          if (href!.startsWith("https://")) {
            return (
              <a key={index} href={href} target="_blank" rel="noreferrer noopener" className={styles.extLink}>
                {label}
                <ArrowUpRight size={13} aria-hidden />
              </a>
            );
          }
          return <Link key={index} href={linkForViewer(href!, signedIn)}>{label}</Link>;
        }
        return part;
      })}
    </>
  );
}

function BlockView({ block, signedIn }: { block: Block; signedIn: boolean }) {
  if (block.type === "p") {
    return <p><RichText text={block.text} signedIn={signedIn} /></p>;
  }
  if (block.type === "list") {
    const Tag = block.ordered ? "ol" : "ul";
    return (
      <Tag>
        {block.items.map((item, idx) => (
          <li key={`${idx}-${item.slice(0, 24)}`}><RichText text={item} signedIn={signedIn} /></li>
        ))}
      </Tag>
    );
  }
  if (block.type === "callout") {
    return (
      <div className={styles.callout} data-tone={block.tone} role="note">
        <strong>{block.title}</strong>
        <p className={styles.calloutText}><RichText text={block.text} signedIn={signedIn} /></p>
      </div>
    );
  }
  if (block.type === "video") {
    return (
      <GuideVideo
        src={block.src}
        poster={block.poster}
        badge={block.badge}
        title={block.title}
        caption={block.caption}
        cta={block.cta ? { label: block.cta.label, href: linkForViewer(block.cta.href, signedIn) } : undefined}
      />
    );
  }
  if (block.type === "figure") {
    return (
      <figure className={styles.mediaCard}>
        <div className={styles.figureStage} data-aspect={block.aspect ?? "wide"}>
          {/* eslint-disable-next-line @next/next/no-img-element -- static editorial screenshot or specimen card */}
          <img
            src={block.src}
            alt={block.alt}
            loading="lazy"
            decoding="async"
          />
          {block.badge ? <span className={styles.mediaBadge}>{block.badge}</span> : null}
        </div>
        <figcaption className={styles.mediaFooter}>
          <div className={styles.mediaCaption}>
            <strong>{block.title}</strong>
            <span><RichText text={block.caption} signedIn={signedIn} /></span>
          </div>
        </figcaption>
      </figure>
    );
  }
  if (block.type === "steps") {
    return (
      <div className={styles.stepsCard}>
        {block.title ? <p className={styles.stepsTitle}>{block.title}</p> : null}
        <ol className={styles.stepsList}>
          {block.items.map((step, index) => (
            <li key={step.title} className={styles.stepItem}>
              <span className={styles.stepNum} aria-hidden>{String(index + 1).padStart(2, "0")}</span>
              <div className={styles.stepBody}>
                <strong className={styles.stepHeading}>{step.title}</strong>
                <p className={styles.stepText}><RichText text={step.text} signedIn={signedIn} /></p>
                {step.action ? (
                  <Link href={linkForViewer(step.action.href, signedIn)} className={`${styles.stepAction} press`}>
                    {step.action.label}
                    <ArrowRight size={14} aria-hidden />
                  </Link>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      </div>
    );
  }
  return (
    <div className={styles.tableWrap} tabIndex={0} role="region" aria-label={block.caption ?? "Comparison table"}>
      <table className={styles.table}>
        {block.caption ? <caption><RichText text={block.caption} signedIn={signedIn} /></caption> : null}
        <thead>
          <tr>
            {block.head.map((cell, index) => (
              <th key={index} scope="col">{cell}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {block.rows.map((row, rowIndex) => (
            <tr key={`${rowIndex}-${row[0] ?? ""}`}>
              {row.map((cell, index) => (
                <td key={index}><RichText text={cell} signedIn={signedIn} /></td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ArticleSections({
  content,
  signedIn,
  beforeSections,
}: {
  content: GuideContent;
  signedIn: boolean;
  beforeSections?: React.ReactNode;
}) {
  return (
    <div className={styles.prose}>
      <p className={styles.lede}><RichText text={content.intro} signedIn={signedIn} /></p>
      {content.takeaways && content.takeaways.length > 0 ? (
        <aside className={styles.takeaways} aria-label="Key takeaways">
          <p className={styles.takeawaysTitle}>Key takeaways</p>
          <ul>
            {content.takeaways.map((item, idx) => (
              <li key={idx}>
                <CheckCircle2 size={16} aria-hidden />
                <span><RichText text={item} signedIn={signedIn} /></span>
              </li>
            ))}
          </ul>
        </aside>
      ) : null}
      {beforeSections}
      {content.sections.map((section, sectionIndex) => (
        <section key={section.id} className={styles.chapter} aria-labelledby={section.id}>
          <span className={styles.chapterEyebrow}>
            {section.chapter ?? `Chapter ${String(sectionIndex + 1).padStart(2, "0")}`}
          </span>
          <h2 id={section.id}>{section.heading}</h2>
          {section.lead ? (
            <p className={styles.chapterLead}><RichText text={section.lead} signedIn={signedIn} /></p>
          ) : null}
          {section.blocks.map((block, index) => (
            <BlockView key={index} block={block} signedIn={signedIn} />
          ))}
        </section>
      ))}
    </div>
  );
}

export function ArticleFaq({ faq, signedIn }: { faq: GuideContent["faq"]; signedIn: boolean }) {
  return (
    <section className={styles.faq} aria-labelledby="faq-title">
      <h2 id="faq-title">Common questions</h2>
      {faq.map((item) => (
        <details key={item.q}>
          <summary>{item.q}<ChevronDown size={18} aria-hidden /></summary>
          <p><RichText text={item.a} signedIn={signedIn} /></p>
        </details>
      ))}
    </section>
  );
}

export function ArticleSources({ sources }: { sources?: GuideSource[] }) {
  if (!sources || sources.length === 0) return null;
  return (
    <section className={styles.sourcesBox} aria-labelledby="sources-title">
      <h2 id="sources-title">Official sources &amp; fee schedules checked</h2>
      <p className={styles.sourcesLead}>
        Every regulatory rule, bank fee schedule, and provider pricing model cited in this guide comes from published first-party pages or independent corridor benchmarks. Always confirm live rates in Railor before sending.
      </p>
      <ul className={styles.sourcesList}>
        {sources.map((source) => (
          <li key={source.url}>
            <a href={source.url} target="_blank" rel="noreferrer noopener">
              <span>{source.label}</span>
              <ExternalLink size={13} aria-hidden />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
