"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Check, Minus, Plus, RotateCcw, SlidersHorizontal, Wallet, X } from "lucide-react";
import s from "./dashboard.module.css";

const labels = {
  activity: "Price checks",
  shortcuts: "Quick tools",
  saved: "Saved routes",
  tasks: "Next steps",
  payments: "Recent payments",
  history: "History",
  updates: "Provider changes",
  breakdown: "Activity breakdown",
  tools: "More tools",
};
type Widget = keyof typeof labels;
const widgets = Object.keys(labels) as Widget[];
const defaults: Widget[] = widgets.filter(id => id !== "tools");

function restore(key: string) {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    if (Array.isArray(value)) {
      const known = [...new Set(value.filter((id): id is Widget => widgets.includes(id)))];
      if (known.length) return known;
    }
  } catch { /* Blocked storage or a malformed preference. */ }
  return defaults;
}

export function WidgetBoard({ scope, wallet, refreshAt, children }: {
  scope: string;
  wallet: number | null;
  refreshAt: number;
  children: Record<Widget, ReactNode>;
}) {
  const router = useRouter();
  const key = "railor:widgets:v1:" + scope;
  const [layout, setLayout] = useState(defaults);
  const [draft, setDraft] = useState(defaults);
  const [temporary, setTemporary] = useState(false);
  const editor = useRef<HTMLDialogElement>(null);

  useEffect(() => { setLayout(restore(key)); }, [key]);
  useEffect(() => {
    // Refresh from the server at the next six-hour boundary, including after sleep.
    const refresh = () => {
      if (!document.hidden && Date.now() >= refreshAt) router.refresh();
    };
    const timer = window.setTimeout(refresh, Math.max(0, refreshAt - Date.now()) + 500);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [refreshAt, router]);

  function move(index: number, by: number) {
    const next = draft.slice();
    next.splice(index + by, 0, ...next.splice(index, 1));
    setDraft(next);
  }

  function save() {
    try {
      localStorage.setItem(key, JSON.stringify(draft));
      setTemporary(false);
    } catch { setTemporary(true); }
    setLayout(draft);
    editor.current?.close();
  }

  return <>
    <header className={s.head}>
      <h1>Dashboard</h1>
      <Link href="/app/wallet" className={s.pill} prefetch={false}>
        <Wallet size={17} aria-hidden /><span className="sr-only">Wallet </span>{wallet === null ? "Wallet" : "$" + (wallet / 100).toFixed(2)}
      </Link>
      <button type="button" className={s.pill} aria-haspopup="dialog" onClick={() => {
        setDraft(layout);
        editor.current?.showModal();
      }}><SlidersHorizontal size={16} aria-hidden />Customize</button>
    </header>
    {temporary && <p role="status" className={s.sub}>Storage is unavailable. This layout lasts until you leave the page.</p>}
    <div className={s.grid}>
      {layout.map(id => <div key={id} className={s.widget} data-widget={id}>{children[id]}</div>)}
    </div>
    <dialog className={s.editor} ref={editor} aria-labelledby="editor-title">
      <header>
        <h2 id="editor-title">Customize dashboard</h2>
        <button aria-label="Cancel" onClick={() => editor.current?.close()}><X /></button>
      </header>
      <div className={s.options}>
        <p className={s.sub}>Add, remove or reorder widgets for this workspace on this device.</p>
        <h3>On your dashboard</h3>
        <ol>
          {draft.map((id, i) => <li key={id}>
            <span>{labels[id]}</span>
            <button disabled={i === 0} aria-label={"Move " + labels[id] + " up"} onClick={() => move(i, -1)}><ArrowUp /></button>
            <button disabled={i === draft.length - 1} aria-label={"Move " + labels[id] + " down"} onClick={() => move(i, 1)}><ArrowDown /></button>
            <button disabled={draft.length === 1} aria-label={"Remove " + labels[id]} onClick={() => setDraft(draft.filter(w => w !== id))}><Minus /></button>
          </li>)}
        </ol>
        {draft.length < widgets.length && <>
          <h3>Add widgets</h3>
          <ul>
            {widgets.filter(id => !draft.includes(id)).map(id => <li key={id}>
              <span>{labels[id]}</span>
              <button aria-label={"Add " + labels[id]} onClick={() => setDraft([...draft, id])}><Plus /></button>
            </li>)}
          </ul>
        </>}
      </div>
      <footer>
        <button onClick={() => setDraft(defaults)}><RotateCcw />Reset</button>
        <button onClick={save}><Check />Save layout</button>
      </footer>
    </dialog>
  </>;
}
