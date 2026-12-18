"use client";

import { useLinkStatus } from "next/link";
import styles from "./mobile-navigation.module.css";

/** Keep the current screen usable while Next prepares the destination. */
export function PendingLink() {
  const { pending } = useLinkStatus();
  return pending ? <span data-workspace-pending="" className={styles.pending} role="status"><span className="sr-only">Loading page</span></span> : null;
}
