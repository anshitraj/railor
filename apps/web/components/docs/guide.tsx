import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

export function Step({ n, title, id, children }: { n?: number; title: string; id: string; children: React.ReactNode }) {
  return <section className="manual-step">
    <h2 id={id} data-toc={title}>{n && <span aria-hidden>{n}</span>}{title}</h2>
    {children}
  </section>;
}
export function Go({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link href={href} className="manual-action" prefetch={false}>{children}<ArrowUpRight size={16} /></Link>;
}
