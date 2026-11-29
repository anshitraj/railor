import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import styles from "./developer-portal.module.css";

export function DeveloperHeading({ title, description, links = [["API reference", "/docs/api"], ["Docs", "/docs"]] }: {
  title: string; description: string; links?: Array<[label: string, href: string]>;
}) {
  return (
    <header className={styles.heading}>
      <div>
        <p className="product-eyebrow">Developers</p>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      <nav aria-label="Developer docs" className={styles.headLinks}>
        {links.map(([label, href]) => <Link key={href} href={href}>{label}<ArrowUpRight size={14} aria-hidden /></Link>)}
      </nav>
    </header>
  );
}
