"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Check, ChevronDown, Copy, Download, Send, Sparkles, X } from "lucide-react";
import { requestWhiteLabel } from "../../app/app/developers/widget/actions";
import { designs, widgetPrompt, widgetSkill, type WidgetConfig } from "../../lib/comparison-widget";
import type { ContactState } from "../../app/(public)/contact/actions";
import s from "./fx.module.css";
import w from "./widget-install.module.css";

export type WidgetContact = { name: string; email: string; company: string; domain: string };

function MarkdownMark() {
  return <svg width="22" height="16" viewBox="0 0 28 20" fill="none" aria-hidden>
    <rect x="1" y="1" width="26" height="18" rx="3" stroke="currentColor" strokeWidth="2"/>
    <path d="M4 15V5h3l3 4 3-4h3v10h-3V9l-3 4-3-4v6zm14-5h2V5h3v5h2l-3.5 5z" fill="currentColor"/>
  </svg>;
}

function WhiteLabel({ config, contact }: { config: WidgetConfig; contact: WidgetContact }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState(false);
  const [state, setState] = useState<ContactState>({ sent: false });
  const [reply, setReply] = useState("");
  async function submit(form: FormData) {
    setPending(true);
    setReply(String(form.get("email")));
    try { setState(await requestWhiteLabel(config, form)); }
    catch { setState({ sent: false, error: "We couldn’t send your request. Please try again." }); }
    finally { setPending(false); }
  }
  return <>
    <aside className={w.offer}>
      <span className={w.swatches} aria-hidden><i/><i/><i/></span>
      <div><h3>Want a white-label widget for your app?</h3>
        <p>Talk to us about a custom version with your logo and colors.</p></div>
      <button type="button" onClick={() => { if (state.sent) setState({ sent:false }); dialog.current?.showModal(); }}>
        Contact us <ArrowUpRight size={16}/>
      </button>
    </aside>
    <dialog className={w.dialog} ref={dialog} aria-labelledby="widget-contact-title">
      <div className={w.dialogTop}>
        <h2 id="widget-contact-title">{state.sent ? "Request sent" : "White-label widget"}</h2>
        <button type="button" aria-label="Close" onClick={() => dialog.current?.close()}><X size={19}/></button>
      </div>
      {state.sent ? <div className={w.success} role="status">
        <p>Thanks for getting in touch. We’ll reply to {reply}.</p>
        <button type="button" className={s.primary} onClick={() => dialog.current?.close()}>Done</button>
      </div> :
        <form className={w.form} onSubmit={event => {
          event.preventDefault();
          if (!pending) void submit(new FormData(event.currentTarget));
        }}>
          <p>Tell us how you’d like the widget to look and work in your app.</p>
          <div className={w.summary}>
            <strong>{designs[config.layout].name} · {config.theme} theme</strong>
            <span>{config.amount.toLocaleString("en-US")} {config.from} → {config.to} · {config.profile}</span>
          </div>
          <fieldset disabled={pending}>
            <label>Name<input name="name" autoComplete="name" maxLength={80} defaultValue={contact.name} required/></label>
            <label>Work email<input name="email" type="email" autoComplete="email" maxLength={200} defaultValue={contact.email} required/></label>
            <label>Company<input name="company" autoComplete="organization" maxLength={160} defaultValue={contact.company} required/></label>
            <label>App or website<input name="domain" placeholder="example.com" maxLength={250} defaultValue={contact.domain}/></label>
            <label className={w.comments}>Comments (optional)
              <textarea name="comments" maxLength={3000} rows={4} placeholder="Which pages, brand colors, or features should we consider?"/>
            </label>
            <input type="text" name="website" hidden tabIndex={-1} autoComplete="off"/>
          </fieldset>
          {state.error && <div role="alert">{state.error}{state.fallback && <> Email <a href={"mailto:" + state.fallback}>{state.fallback}</a>.</>}</div>}
          <button className={s.primary} type="submit" disabled={pending}><Send size={16}/>{pending ? "Sending…" : "Send request"}</button>
        </form>}
    </dialog>
  </>;
}

export function WidgetInstall({ origin, config, id, contact }: {
  origin: string; config: WidgetConfig; id?: string; contact: WidgetContact;
}) {
  const [skill, setSkill] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState("");
  const [manual, setManual] = useState("");
  const field = useRef<HTMLDivElement>(null);
  const text = skill ? widgetSkill(origin, config, id) : widgetPrompt(origin, config, id);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(""), 2200);
    return () => clearTimeout(timer);
  }, [copied]);
  function selectFormat(next: boolean) {
    setSkill(next);
    setExpanded(false);
    setCopied("");
    setManual("");
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
      setManual("");
    } catch {
      setExpanded(true);
      setManual(text);
      requestAnimationFrame(() => {
        const content = field.current;
        if (content) {
          content.focus();
          window.getSelection()?.selectAllChildren(content);
        }
      });
    }
  }
  return <section className={w.install} aria-label="Add to your app">
    <div className={w.top}>
      <h2>Add to your app</h2>
      <div className={w.formats} role="group" aria-label="Integration format">
        <button type="button" aria-pressed={!skill} onClick={() => selectFormat(false)}><Sparkles size={16}/>AI prompt</button>
        <button type="button" aria-pressed={skill} onClick={() => selectFormat(true)}><MarkdownMark/>SKILL.md</button>
      </div>
    </div>
    <div className={w.body}>
      <div className={w.method}>
        {skill ? <>
          <span className={w.file}><MarkdownMark/></span>
          <div><strong>Install the Railor skill</strong>
            <p>Save the file in <code>.agents/skills/railor-comparison-widget/</code> in your project.</p></div>
        </> : <>
          <div className={w.logos} aria-hidden>
            {["codex.png","claude.svg","cursor.svg"].map(icon =>
              <span key={icon}><img src={"/brand/technology/" + icon} alt="" width={21} height={21}/></span>)}
          </div>
          <div><strong>Use your coding assistant</strong>
            <p>Paste the prompt into Codex, Claude Code or Cursor.</p></div>
        </>}
      </div>
      <div className={w.document}>
        <div className={w.content} data-skill={skill} ref={field} tabIndex={-1} id="railor-install-text" aria-label={skill ? "Skill contents" : "Integration prompt"}>
          {expanded ? text : skill ? "SKILL.md · Railor " + designs[config.layout].name + " widget" : text.split("\n\n")[0]}
        </div>
        <div className={w.tools}>
          <button type="button" aria-controls="railor-install-text" aria-expanded={expanded} className={w.expand} onClick={() => setExpanded(!expanded)}>
            {expanded ? "Show less" : skill ? "Preview file" : "View full prompt"} <ChevronDown size={15}/>
          </button>
          <div className={w.actions}>
            <button type="button" className={skill ? w.secondary : w.copy} onClick={copy}>
              {copied === text ? <><Check size={16}/>Copied</> : <><Copy size={15}/>{skill ? "Copy" : "Copy prompt"}</>}
            </button>
            {skill && <a className={w.copy} href={"data:text/markdown;charset=utf-8," + encodeURIComponent(text)} download="SKILL.md">
              <Download size={16}/>Download SKILL.md
            </a>}
          </div>
        </div>
      </div>
      <div className={w.status} role="status" data-live={!!id}>
        <span>{id ? "Published" : "Draft"}</span>
        {manual === text ? "Text selected. Copy it manually." : id
          ? "Your app will load this design directly from Railor."
          : "Publish first to include the exact widget URL. Draft instructions are for planning only."}
      </div>
    </div>
    <WhiteLabel contact={contact} config={config}/>
  </section>;
}
