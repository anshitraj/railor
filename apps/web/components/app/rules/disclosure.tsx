"use client";

import { useId, useState } from "react";
import { Button } from "@railor/ui";
import { ChevronDown } from "lucide-react";
import { Panel } from "./panel";
import styles from "./rules.module.css";

/** A button that slides a section open beneath it. `before` shares the button's row. */
export function Disclosure({ label, before, variant = "secondary", children }: { label: React.ReactNode; before?: React.ReactNode; variant?: "primary" | "secondary"; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div>
      <div className={styles.toolbar}>
        {before}
        <Button type="button" variant={variant} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
          {label}<ChevronDown size={16} aria-hidden className={styles.turn} data-open={open} />
        </Button>
      </div>
      <Panel open={open} id={id}><div className={styles.disclosed}>{children}</div></Panel>
    </div>
  );
}
