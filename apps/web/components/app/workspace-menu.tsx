"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { Building2, Check, ChevronsUpDown, Plus, UserRound, Loader2 } from "lucide-react";
import { openPersonalWorkspace, switchWorkspace } from "../../app/app/settings/actions";
import { isBusinessWorkspace, workspaceSlots, type WorkspaceOption } from "../../lib/workspace-profile";
import styles from "./workspace-sidebar.module.css";

function workspaceTitle(workspace: WorkspaceOption) {
  if (isBusinessWorkspace(workspace) || workspace.role !== "owner") return workspace.name;
  return workspace.building === "freelancer" ? "Personal · Freelancer" : "Personal";
}

export function WorkspaceMenu({ current, options, compact, onExpand }: {
  current: WorkspaceOption; options: WorkspaceOption[]; compact: boolean; onExpand: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const menu = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const { personal, business } = workspaceSlots(options);
  const Icon = isBusinessWorkspace(current) ? Building2 : UserRound;

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!menu.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  function choose(id?: string) {
    setError("");
    start(async () => {
      try {
        const result = id ? await switchWorkspace(id) : await openPersonalWorkspace();
        if (!result.ok) { setError(result.error); return; }
        // Drop client state, including any open forms and cached data from the previous workspace.
        window.location.assign(result.data ?? "/app/prices");
      } catch { setError("Couldn’t switch workspace. Try again."); }
    });
  }

  return <div ref={menu} className={styles.workspaceMenu}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
    onKeyDown={event => {
      if (event.key === "Escape" && open) { event.stopPropagation(); setOpen(false); trigger.current?.focus(); }
    }}>
    <button ref={trigger} type="button" aria-label={"Switch workspace, " + workspaceTitle(current)}
      className={styles.workspaceButton} aria-expanded={open} aria-controls={open ? "workspace-list" : undefined}
      onClick={() => { if (compact) onExpand(); setOpen(!open); }}>
      {pending ? <Loader2 size={16} className="animate-spin" /> : <Icon size={16} />}
      {!compact && <><span className={styles.linkLabel}>{workspaceTitle(current)}</span><ChevronsUpDown size={14} /></>}
    </button>
    {open && !compact && <div id="workspace-list" className={styles.workspaceList}>
      {options.map(item => {
        const Mark = isBusinessWorkspace(item) ? Building2 : UserRound;
        return <button key={item.id} type="button" disabled={pending} aria-current={item.id === current.id}
          onClick={() => item.id === current.id ? setOpen(false) : choose(item.id)}>
          <Mark size={15} />
          <span className={styles.linkLabel}>{workspaceTitle(item)}</span>
          {item.id === current.id && <Check size={15} />}
        </button>;
      })}
      {!personal && <button type="button" disabled={pending} onClick={() => choose()}><Plus size={15} />Personal workspace</button>}
      {!business && <Link href="/welcome?setup=business" prefetch={false}><Plus size={15} />Create Business workspace</Link>}
      {error && <p role="alert">{error}</p>}
    </div>}
  </div>;
}
