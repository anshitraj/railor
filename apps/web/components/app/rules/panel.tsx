"use client";

import { useEffect, useState } from "react";
import styles from "./rules.module.css";

/** Content that slides open and closed. Once open it stops clipping, so pickers inside can drop below it. */
export function Panel({ open, id, children }: { open: boolean; id?: string; children: React.ReactNode }) {
  const [settled, setSettled] = useState(open);
  useEffect(() => {
    if (!open) { setSettled(false); return; }
    const timer = window.setTimeout(() => setSettled(true), 340);
    return () => window.clearTimeout(timer);
  }, [open]);
  return (
    <div id={id} className={styles.panel} data-open={open} inert={!open}>
      <div className={styles.panelInner} style={settled ? { overflow: "visible" } : undefined}>{children}</div>
    </div>
  );
}
