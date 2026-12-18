import Link from "next/link";
import { ChevronRight } from "lucide-react";

export function DocsHeader({ eyebrow, title, badge, children }: {
  eyebrow: string; title: React.ReactNode; badge?: React.ReactNode; children?: React.ReactNode;
}) {
  return (
    <header className="manual-title">
      <div><Link href="/docs">Docs</Link><ChevronRight size={14} />{eyebrow}</div>
      <h1>{title}{badge}</h1>
      {children && <p>{children}</p>}
    </header>
  );
}
