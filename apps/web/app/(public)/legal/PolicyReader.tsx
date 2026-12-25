"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, ChevronDown, Printer } from "lucide-react";
import styles from "./reader.module.css";

type Policy = {
  title: string;
  summary: string;
  sections: { id: string; title: string; paragraphs: string[] }[];
};

const labels = { privacy: "Privacy", terms: "Terms", refunds: "Refunds" };

function Illustration({ kind }: { kind: keyof typeof labels }) {
  return <svg className={styles.art} viewBox="0 0 260 180" fill="none" aria-hidden="true">
    <ellipse cx="128" cy="156" rx="98" ry="7" fill="currentColor" opacity=".09"/>
    <g stroke="currentColor" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
      <path d="M36 112C-12 64 77 5 166 29S289 129 205 134" strokeDasharray="3 8" opacity=".4"/>
      <rect x="76" y="27" width="97" height="121" rx="9" transform="rotate(-13 124 87)" fill="var(--orange)"/>
      <g transform="rotate(7 139 88)">
        <path fill="var(--sheet)" d="M99 19h62l28 28v91q0 10-10 10H99q-9 0-9-10V29q0-10 9-10Z"/>
        <path d="M161 19v22q0 6 6 6h22" fill="var(--peach)"/>
        <path d="M108 48h30" strokeWidth="6" stroke="var(--orange)"/>
        <path d="M108 68h61m-61 14h42m-42 14h58m-58 14h33" opacity=".65"/>
      </g>
      <circle cx="185" cy="122" r="37" fill="var(--wine)"/>
      <g stroke="var(--sheet)" strokeWidth="4">
        {kind === "privacy" ? <><rect x="170" y="118" width="30" height="23" rx="5"/><path d="M175 118v-7a10 10 0 0 1 20 0v7m-10 10v4"/></> :
          kind === "terms" ? <path d="m167 122 12 12 24-26"/> :
          <path d="m175 102-11 11 11 11m-11-11h26a13 13 0 1 1 0 26h-10"/>}
      </g>
      <path d="M41 32v20m-10-10h20m162 13v12m-6-6h12" stroke="var(--orange)" strokeWidth="4"/>
    </g>
  </svg>;
}

export default function PolicyReader({ kind, policy }: { kind: keyof typeof labels; policy: Policy }) {
  const { title, summary, sections } = policy;
  const [active, setActive] = useState(sections[0]?.id);
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const headings = sections.map(s => document.getElementById(s.id));
    const update = () => {
      const bottom = window.scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
      const heading = bottom ? headings.at(-1) : headings.filter(h => h && h.getBoundingClientRect().top <= 160).pop();
      setActive(heading?.id ?? sections[0]?.id);
    };

    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {

      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [sections, title]);

  const contents = <nav aria-label="On this page">
    {sections.map(({ id, title }, index) =>
      <a key={id} href={"#" + id} aria-current={active === id ? "location" : undefined}
        onClick={() => { if (menu.current) menu.current.open = false; }}>
        <span>{String(index + 1).padStart(2, "0")}</span>{title}
      </a>
    )}
  </nav>;

  return <article id="policy" className={styles.reader}>
    <nav aria-label="Legal documents" className={styles.tabs}>
      {Object.entries(labels).map(([slug, label]) =>
        <a key={slug} href={"/legal/" + slug} aria-current={kind === slug ? "page" : undefined}>{label}</a>
      )}
    </nav>
    <div className={styles.intro}>
      <div>
        <strong>Railor / Legal</strong>
        <h1>{title}</h1>
        <p>{summary}</p>
        <div className={styles.tools}><time dateTime={kind === "privacy" ? "2026-12-25" : "2026-12-16"}>Last updated December {kind === "privacy" ? 25 : 16}, 2026</time>
          <button type="button" onClick={() => window.print()}><Printer size={16}/> Print or save PDF</button>
        </div>
      </div>
      <Illustration kind={kind}/>
    </div>
    <details ref={menu} className={styles.mobile}>
      <summary>On this page <ChevronDown size={18}/></summary>{contents}
    </details>
    <div className={styles.layout}>
      <aside className={styles.side}><strong>On this page</strong>{contents}</aside>
      <div className={styles.body}>
        {sections.map(({id, title, paragraphs}, index) =>
          <section key={id}>
            <h2 id={id} tabIndex={-1}><span>{String(index + 1).padStart(2, "0")}</span>{title}</h2>
            {paragraphs.map((paragraph, n) => <p key={n}>
              {paragraph.split(/([\w.+-]+@railor\.xyz)/g).map((part, j) =>
                j % 2 ? <a key={j} href={"mailto:" + part}>{part}</a> : part)}
            </p>)}
          </section>
        )}
        <p>{kind === "refunds"
          ? <a href="/contact?topic=payments">Contact Railor about a payment</a>
          : <a href="/company/trust">How Railor checks provider information</a>}</p>
        <a className={styles.top} href="#policy"><ArrowUp size={16}/> Back to top</a>
      </div>
    </div>
  </article>;
}
