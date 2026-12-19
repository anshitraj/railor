"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Check, CodeXml, Copy, Download, Send, Sparkles, X } from "lucide-react";
import { requestWhiteLabel } from "../../app/app/developers/widget/actions";
import Link from "next/link";
import { designs, widgetEmbed, widgetPrompt, widgetSkill, widgetSummary, type WidgetConfig } from "../../lib/comparison-widget";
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

export function WhiteLabel({ config, contact }: { config: WidgetConfig; contact: WidgetContact }) {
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
      <div><h3>Need a custom widget?</h3>
        <p>Talk to us about a different layout or a tailored integration.</p></div>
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
            <strong>{designs[config.layout].name} · {config.theme} theme{config.brand && " · " + config.brand.name}</strong>
            <span>{widgetSummary(config)}</span>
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

const formats = [
  { label: "Embed code", icon: CodeXml, copy: "Copy code" },
  { label: "AI prompt", icon: Sparkles, copy: "Copy prompt" },
  { label: "SKILL.md", icon: MarkdownMark, copy: "Copy file" },
] as const;

export function WidgetInstall({ origin, config, id, business, manage, pending, publish, message, onClose }: {
  origin: string; config: WidgetConfig; id?: string; business: boolean; manage: boolean;
  pending: boolean; publish: () => void; message: string; onClose: () => void;
}) {
  const [format, setFormat] = useState(0);
  const [status, setStatus] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const text = format === 0 ? (id ? widgetEmbed(origin, config, id) : "")
    : format === 1 ? widgetPrompt(origin, config, id) : widgetSkill(origin, config, id);

  useEffect(() => { dialog.current?.showModal(); }, []);
  useEffect(() => {
    if (!status) return;
    const timer = setTimeout(() => setStatus(""), 2500);
    return () => clearTimeout(timer);
  }, [status]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus("Copied");
    } catch {
      field.current?.focus();
      field.current?.select();
      setStatus("Text selected. Copy it manually.");
    }
  }

  return <dialog className={w.dialog + " " + w.install} ref={dialog} aria-labelledby="install-title" onClose={onClose}>
    <div className={w.dialogTop}>
      <h2 id="install-title">Add to your site</h2>
      <button type="button" aria-label="Close" onClick={() => dialog.current?.close()}><X size={19}/></button>
    </div>
    <div className={w.status} data-live={!!id}>
      <span>{id ? "Published" : "Draft"}</span>{designs[config.layout].name} · {config.theme} theme
    </div>
    <div className={w.formats} role="group" aria-label="Integration format">
      {formats.map(({ label, icon: Icon }, index) =>
        <button type="button" key={label} aria-pressed={format === index} onClick={() => { setStatus(""); setFormat(index); }}>
          <Icon size={16}/>{label}
        </button>)}
    </div>
    {text ? <>
      <p className={w.help}>{format === 0 ? "Paste this iframe into an HTML block on your website."
        : format === 1 ? "Paste this into Codex, Claude Code or Cursor."
        : <>Save this file in <code>.agents/skills/railor-comparison-widget/</code> in your project.</>}</p>
      <textarea key={format} className={w.content} aria-label={formats[format]!.label} ref={field} readOnly value={text} spellCheck={false}/>
      {!id && <p className={w.help}>Draft instructions only. Publish to include the widget URL.</p>}
      <div className={w.actions}>
        <span role="status">{status}</span>
        <button type="button" className={format === 2 ? w.secondary : w.copy} onClick={copy}>
          {status === "Copied" ? <Check size={16}/> : <Copy size={15}/>}{formats[format]!.copy}
        </button>
        {format === 2 && <a className={w.copy} href={"data:text/markdown;charset=utf-8," + encodeURIComponent(text)} download="SKILL.md">
          <Download size={16}/>Download SKILL.md
        </a>}
      </div>
    </> : <div className={w.draft}>
      <CodeXml size={28} aria-hidden/>
      <strong>Publish to get your embed code</strong>
      <p>Publishing creates a public URL for this design. You can unpublish it at any time.</p>
      {config.brand && <p className={w.publishedBrand}>Your branding and button link will be public. The button opens {config.brand.link}</p>}
      {!business ? <Link className={s.primary} href="/app/upgrade">Upgrade to Business to publish</Link>
        : !manage ? <p>Ask a workspace owner or admin to publish this widget.</p>
        : <button type="button" className={s.primary} disabled={pending} onClick={publish}>
          {pending ? "Publishing…" : "Publish & generate code"}</button>}
      {message && <p role="alert">{message}</p>}
    </div>}
  </dialog>;
}
