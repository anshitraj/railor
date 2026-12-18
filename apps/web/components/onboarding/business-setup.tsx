"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useCallback } from "react";
import { ArrowLeft, Building2, Check, Copy, Loader2 } from "lucide-react";
import { BUSINESS_ONBOARDING_PLANS, extractEmailDomain, TEAM_SIZES, validateWorkEmail } from "../../lib/business-rules";

type Challenge = { host: string; value: string; companyName: string };
const field = "min-h-11 w-full rounded-xl border border-[var(--color-line-strong)] bg-[var(--color-surface)] px-3 text-sm font-normal focus:border-[var(--color-orange-deep)]";
const label = "grid gap-1.5 text-[13px] font-semibold";

function RecordField({ title, value }: { title: string; value: string }) {
  const [copied, setCopied] = useState(false);
  const content = useRef<HTMLElement>(null);
  return <div className={label}>
    <div className="flex items-center justify-between">
      <span>{title}</span>
      <button type="button" className="inline-flex min-h-9 items-center gap-1 text-xs text-[var(--color-orange-deep)]"
        aria-label={"Copy " + title} onClick={async () => {
          try { await navigator.clipboard.writeText(value); setCopied(true); }
          catch { if (content.current) window.getSelection()?.selectAllChildren(content.current); }
        }}>
        {copied ? <Check size={14} /> : <Copy size={14} />}{copied ? "Copied" : "Copy"}
      </button>
    </div>
    <code ref={content} className="select-all break-all rounded-xl border border-[var(--color-line)] bg-[var(--color-sand)] p-3 font-mono text-xs font-normal">{value}</code>
  </div>;
}

export function BusinessSetup({ userEmail, contact, next, onBack }: { onBack?: () => void; userEmail: string; contact: string; next?: string }) {
  const [email, setEmail] = useState(validateWorkEmail(userEmail).ok ? userEmail : "");
  const [code, setCode] = useState("");
  const [domain, setDomain] = useState<string | null>(null);
  const [team, setTeam] = useState("");
  const [plan, setPlan] = useState("free");
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [checked, setChecked] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const companyDomain = domain ?? extractEmailDomain(email) ?? "";
  useEffect(() => { if (challenge) title.current?.focus(); }, [challenge]);

  const checking = useRef(false);
  const verify = useCallback(async () => {
    if (checking.current) return;
    checking.current = true;
    setPending(true);
    setError("");
    try {
      const res = await fetch("/api/business/apply", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ workEmail: email, inviteCode: code, companyDomain, teamSize: team, selectedPlan: plan, returnTo: next }),
      });
      const result = await res.json();
      if (res.status === 202 && result.status === "verify_domain") {
        if (challenge) setChecked(true);
        else setChallenge(result);
      } else if (res.ok && result.status === "approved") {
        window.location.assign(result.destination);
        return;
      } else setError(result.error || "Couldn’t verify your invitation. Try again.");
    } catch { setError("We couldn’t reach Railor. Please try again."); }
    checking.current = false;
    setPending(false);
  }, [email, code, companyDomain, team, plan, next, challenge]);

  useEffect(() => {
    if (!challenge) return;
    // Poll briefly while the setup is open. Longer DNS changes can be checked manually.
    let attempts = 0;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible" || checking.current) return;
      void verify();
      if (++attempts >= 5) window.clearInterval(timer);
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [challenge, verify]);

  return <div className="mx-auto max-w-lg">
    {onBack ? <button type="button" onClick={onBack} className="mb-4 inline-flex items-center gap-1 text-sm"><ArrowLeft size={15} /> Back</button> : <Link href="/app/prices" className="mb-4 inline-flex items-center gap-1 text-sm"><ArrowLeft size={15} /> Back to workspace</Link>}
    <form className="grid gap-5 rounded-3xl border border-[var(--color-line)] bg-[var(--color-surface)] p-5 sm:p-8"
      onSubmit={e => { e.preventDefault(); void verify(); }}>
      <div>
        <span className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-orange-deep)]">
          <Building2 size={15} /> Business · {onBack ? (challenge ? "3 of 3" : "2 of 3") : (challenge ? "2 of 2" : "1 of 2")}
        </span>
        <h1 tabIndex={-1} ref={title} className="break-words font-display text-2xl font-semibold tracking-tight">{challenge ? "Verify " + challenge.companyName : "Create a Business workspace"}</h1>
        <p className="mt-2 text-sm text-[var(--color-muted)]">{challenge
          ? "Add this TXT record in your domain’s DNS settings. You can send the record to your IT team."
          : "Your Personal workspace and its history stay separate."}</p>
      </div>
      <fieldset className="grid min-w-0 gap-4" disabled={pending}>
        {challenge ? <>
          <RecordField title="Host" value={challenge.host} />
          <RecordField title="TXT value" value={challenge.value} />
          {checked && <p role="status" className="text-sm text-[var(--color-muted)]">Waiting for the TXT record. You can retry later with this invitation.</p>}
          <button type="button" className="justify-self-start text-sm underline" onClick={() => { setChallenge(null); setChecked(false); setError(""); }}>Edit details</button>
        </> : <>
          <label className={label}>Work email<input type="email" required autoComplete="email" placeholder="name@company.com" value={email} maxLength={254}
            onChange={e => { setEmail(e.target.value); setDomain(null); }} className={field} /></label>
          <label className={label}>Invite code<input required autoComplete="one-time-code" maxLength={48} value={code}
            onChange={e => setCode(e.target.value)} placeholder="From your Railor invitation" className={field} /></label>
          <label className={label}>Company domain<input required value={companyDomain} onChange={e => setDomain(e.target.value)}
            placeholder="company.com" autoCapitalize="none" spellCheck={false} className={field} /></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={label}>Team size<select required className={field} value={team} onChange={e => setTeam(e.target.value)}>
              <option value="">Select size</option>{TEAM_SIZES.map(size => <option key={size.value} value={size.value}>{size.label}</option>)}
            </select></label>
            <label className={label}>Plan<select className={field} value={plan} onChange={e => setPlan(e.target.value)}>
              {BUSINESS_ONBOARDING_PLANS.map(p => <option key={p.id} value={p.id}>{p.id === "free" ? "Free" : p.name + " · " + p.price + " " + p.cadence}</option>)}
            </select></label>
          </div>
        </>}
      </fieldset>
      {error && <p className="text-sm text-[var(--color-bad)]" role="alert">{error}</p>}
      <button type="submit" disabled={pending} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[var(--color-action)] px-4 text-sm font-semibold text-white disabled:opacity-60">
        {pending ? <><Loader2 className="animate-spin" size={16} />Verifying…</> : challenge ? "Verify domain and open workspace" : "Check invitation"}
      </button>
      {!challenge && <a className="justify-self-center text-sm underline" href={"mailto:" + contact + "?subject=Railor%20Business%20invitation"}>Request an invite</a>}
    </form>
  </div>;
}
