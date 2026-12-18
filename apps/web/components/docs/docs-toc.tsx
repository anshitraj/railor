"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Check, ChevronDown, Link2, List } from "lucide-react";

interface Heading {
  id: string;
  label: string;
}

const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/** Sticky "On this page" rail. Reads the article's h2s, so no page has to opt in. */
export function DocsToc({ articleId }: { articleId: string }) {
  const pathname = usePathname();
  const [items, setItems] = useState<Heading[]>([]);
  const [active, setActive] = useState("");
  const [expanded, setExpanded] = useState(false);

  // Collect headings (and give any that lack an id one) whenever the page changes.
  useEffect(() => {
    setExpanded(false);
    const article = document.getElementById(articleId);
    if (!article) return;

    const scan = () => {
      const seen = new Set<string>();
      const next = Array.from(article.querySelectorAll<HTMLElement>("h2")).map((heading) => {
        const label = heading.dataset.toc ?? heading.textContent?.trim() ?? "";
        const base = heading.id || heading.closest("section")?.id || slug(label) || "section";
        let id = base;
        for (let n = 2; seen.has(id); n++) id = `${base}-${n}`;
        seen.add(id);
        if (!document.getElementById(id)) heading.id = id;
        return { id, label };
      });
      setItems((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    };

    let frame = 0;
    const observer = new MutationObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(scan);
    });
    scan();
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
    observer.observe(article, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [articleId, pathname]);

  // Highlight the last heading that has scrolled past the sticky nav.
  useEffect(() => {
    const headings = items
      .map((item) => document.getElementById(item.id))
      .filter((el): el is HTMLElement => el !== null);
    if (headings.length === 0) return;

    let frame = 0;
    const update = () => {
      frame = 0;
      let current = headings[0]!.id;
      for (const heading of headings) {
        if (heading.getBoundingClientRect().top <= 128) current = heading.id;
      }
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      if (atBottom) current = headings[headings.length - 1]!.id;
      setActive(current);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [items]);

  const [feedback, setFeedback] = useState("");
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(location.href.split("#")[0] + (active ? "#" + active : ""));
      setFeedback("Link copied");
    } catch { setFeedback("Copy unavailable"); }
    window.setTimeout(() => setFeedback(""), 1800);
  }
  if (pathname === "/docs" || items.length < 2) return null;
  return <nav aria-label="On this page" className="manual-outline" data-expanded={expanded} onKeyDown={e => { if (e.key === "Escape") setExpanded(false); }}>
    <button type="button" className="manual-jump" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
      <List size={15} />On this page<ChevronDown size={15} />
    </button>
    <p><List size={16} />On this page</p>
    <ul className="border-l border-[var(--color-line)]">
      {items.map(item => <li key={item.id}>
        <a href={"#" + item.id} onClick={() => setExpanded(false)} aria-current={item.id === active ? "location" : undefined}>{item.label}</a>
      </li>)}
    </ul>
    <button type="button" onClick={copyLink} aria-live="polite">
      {feedback === "Link copied" ? <Check size={15} /> : <Link2 size={15} />}
      {feedback || "Copy section link"}
    </button>
  </nav>;
}
