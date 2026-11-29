"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { matchesPath } from "../../../lib/workspace-navigation";
import styles from "./rules.module.css";

const TABS = [["Rules", "/app/policies"], ["Needs review", "/app/approvals"], ["History", "/app/decisions"]] as const;

/** Rules, the review inbox and the check history are one place with three tabs. */
export function RulesNav({ pending }: { pending: number }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Rules and approvals" className={styles.subnav}>
      {TABS.map(([label, href]) => (
        <Link key={href} href={href} aria-current={matchesPath(pathname, href) ? "page" : undefined} className={styles.subtab}>
          {label}
          {href === "/app/approvals" && pending > 0 ? <span className={styles.count} aria-label={`${pending} waiting`}>{pending}</span> : null}
        </Link>
      ))}
    </nav>
  );
}
