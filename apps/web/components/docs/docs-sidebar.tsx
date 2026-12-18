"use client";

import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowUpRight, ChevronRight, CornerDownLeft, Menu, Search, X } from "lucide-react";
import { RailorLogo } from "../brand";
import { DOCS_NAV, DOCS_PAGES, searchDocs } from "./docs-nav";

function Navigation({ close }: { close?: () => void }) {
  const path = usePathname();
  return <nav className="manual-nav" aria-label="Documentation">
    {DOCS_NAV.map(({label, links}) => <div key={label}>
      <p>{label}</p>
      {links.map(({label, href, icon: Icon}) => (
        <Link key={href} href={href} prefetch={false} onClick={close} aria-current={path === href ? "page" : undefined}>
          <Icon size={17} aria-hidden />{label}
          {!href.startsWith("/docs") && <ArrowUpRight size={14} aria-hidden />}
        </Link>
      ))}
    </div>)}
  </nav>;
}

function SearchDocs() {
  const router = useRouter();
  const modal = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [chosen, select] = useState(0);
  const results = searchDocs(query);
  const open = () => {
    setQuery("");
    select(0);
    modal.current?.showModal();
    modal.current?.querySelector("input")?.focus();
  };
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof Element && e.target.closest("input,textarea,select,[contenteditable=true],dialog")) return;
      if (e.key !== "/" && !((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k")) return;
      e.preventDefault();
      open();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    if (modal.current?.open) document.getElementById("result-" + chosen)?.scrollIntoView({block: "nearest"});
  }, [chosen, query]);

  return <>
    <button type="button" className="manual-search" aria-label="Search docs" aria-haspopup="dialog" onClick={open}>
      <Search size={17} /><span>Search documentation</span><kbd>Ctrl K</kbd>
    </button>
    <dialog className="manual-find" ref={modal} aria-label="Search documentation"
      onClick={e => { if (e.target === modal.current) modal.current.close(); }}>
      <div>
        <header><Search size={20} />
          <input role="combobox" aria-autocomplete="list" aria-controls="docs-results" aria-expanded="true"
            aria-activedescendant={results.length ? "result-" + chosen : undefined}
            aria-label="Search docs" placeholder="Search pages and sections" value={query}
            onChange={e => { setQuery(e.target.value); select(0); }}
            onKeyDown={e => {
              if (!results.length) return;
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                modal.current?.close();
                router.push(results[chosen]!.href);
                return;
              }
              if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
              e.preventDefault();
              select((chosen + results.length + (e.key === "ArrowUp" ? -1 : 1)) % results.length);
            }} />
          <button type="button" aria-label="Close search" onClick={() => modal.current?.close()}><X size={20} /></button>
        </header>
        <div role="listbox" aria-label="Search results" id="docs-results">
          {results.map(({label, hint, href, icon: Icon}, i) => <Link key={href} id={"result-" + i}
            role="option" aria-selected={chosen === i} href={href} prefetch={false} tabIndex={-1}
            onMouseMove={() => select(i)} onClick={() => modal.current?.close()}>
            <Icon size={19} /><span>{label}<small>{hint}</small></span>{i === chosen && <CornerDownLeft size={16} />}
          </Link>)}
        </div>
        {!results.length && <p role="status">No results. Try “API key”, “fees” or “alerts”.</p>}
      </div>
    </dialog>
  </>;
}

export function DocsShell({ signedIn, children, keyCard }: { signedIn: boolean; children: ReactNode; keyCard: ReactNode }) {
  const menu = useRef<HTMLDialogElement>(null);
  const path = usePathname();
  const page = DOCS_PAGES.find(p => p.href === path);
  const close = () => menu.current?.close();
  useEffect(() => { menu.current?.close(); }, [path]);
  return <div className="manual" data-overview={path === "/docs"}>
    <header className="manual-top">
      <div>
        <button className="manual-menu" type="button" aria-label="Open documentation menu" aria-haspopup="dialog" onClick={() => menu.current?.showModal()}><Menu size={21} /></button>
        <Link href="/" aria-label="Railor home"><RailorLogo height={31} priority /></Link>
        <Link href="/docs" className="manual-name">Docs</Link>
        <SearchDocs />
        <Link href="/docs/changelog" className="manual-changes">Changelog</Link>
        <Link className="manual-cta" href={signedIn ? "/app/prices" : "/login?intent=start"}>
          {signedIn ? "Open Railor" : "Sign in"}<ArrowUpRight size={16} />
        </Link>
      </div>
    </header>
    <dialog ref={menu} className="manual-drawer" aria-label="Documentation menu"
      onClick={event => { if (event.target === menu.current) close(); }}>
      <div>
        <header>{page?.label}<ChevronRight size={16} /><button type="button" aria-label="Close menu" onClick={close}><X size={21} /></button></header>
        <Navigation close={close} />
        {keyCard}
      </div>
    </dialog>
    <div className="manual-layout">
      <aside className="manual-side">
        <Navigation />
        {keyCard}
      </aside>
      {children}
    </div>
  </div>;
}
