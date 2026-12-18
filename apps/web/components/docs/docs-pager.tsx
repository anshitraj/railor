"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { DOCS_PAGES } from "./docs-nav";

export function DocsPager() {
  const path = usePathname();
  const index = DOCS_PAGES.findIndex(page => page.href === path);
  if (index < 1) return null;
  const prev = DOCS_PAGES[index - 1];
  const next = DOCS_PAGES[index + 1];
  return <nav className="manual-pager" aria-label="More documentation">
    {prev && <Link href={prev.href}><small><ArrowLeft size={14} /> Previous</small>{prev.label}</Link>}
    {next && <Link href={next.href}><small>Next <ArrowRight size={14} /></small>{next.label}</Link>}
  </nav>;
}
