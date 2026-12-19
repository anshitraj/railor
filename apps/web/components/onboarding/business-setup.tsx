"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, CircleAlert, Globe2, Loader2, Mail } from "lucide-react";
import { BUSINESS_ONBOARDING_PLANS, TEAM_SIZES, validateWorkEmail } from "../../lib/business-rules";
import styles from "./business-setup.module.css";

export type WorkVerification = {
  workEmail: string; domain: string; verified: boolean;
};

export type SetupProgress = WorkVerification | { workEmail: string; resendIn: number };

type Props = {
  userEmail: string; next?: string; onBack?: () => void;
  verification?: SetupProgress | null; existingName?: string;
};

const steps = ["send", "email", "domain", "team", "finish"] as const;
type Step = typeof steps[number];
const headings = {
  send: "What’s your work email?",
  email: "Check your inbox",
  domain: "What’s your domain?",
  team: "How big is your team?",
  finish: "Choose your plan",
};

/** The same folded letter opens when the email has been sent. */
function Letter({ open }: { open: boolean }) {
  return <svg className={styles.art} viewBox="0 0 200 104" fill="none" aria-hidden="true">
    <path className={styles.trail} d="M4 68C36 79 59 42 36 41C15 40 32 92 79 55M129 42Q169 52 181 15" />
    <g className={styles.envelope} transform="rotate(-9 100 57)">
      {open && <path d="M61 42 96 17Q101 13 106 17L140 42V86H61Z" fill="var(--color-orange-deep)" />}
      <g className={open ? styles.openLetter : styles.letter}>
        <rect x="69" y="11" width="63" height="50" rx="5" fill="var(--color-surface)" stroke="var(--color-line)" />
        <path d="M80 24H96M80 32H120M80 40H109" stroke="var(--color-accent-light)" strokeWidth="3" strokeLinecap="round" />
      </g>
      <path d="M60 41 100 66 141 41V84Q141 90 135 90H66Q60 90 60 84Z" fill="var(--color-orange)" />
      <path d="M61 87 96 61Q100 58 105 61L140 87Q139 90 135 90H66Q62 90 61 87Z" fill="var(--color-action)" />
      {!open && <path d="M61 41Q62 37 67 37H134Q139 37 140 41L105 66Q100 70 95 66Z" fill="var(--color-accent-light)" />}
    </g>
    <path className={styles.plane} d="m153 14 38-8-16 32-4-16 15-12-19 10Z" fill="var(--color-orange)" />
  </svg>;
}

export function BusinessSetup({ userEmail, next, onBack, verification, existingName }: Props) {
  const saved = verification && "verified" in verification ? verification : null;
  const sent = verification && "resendIn" in verification ? verification : null;
  const [step, setStep] = useState<Step>(saved?.verified ? "team" : saved ? "domain" : sent ? "email" : "send");
  const [proof, setProof] = useState(saved);
  const [sentTo, setSentTo] = useState(sent?.workEmail);
  const [email, setEmail] = useState(verification?.workEmail ?? (validateWorkEmail(userEmail).ok ? userEmail : ""));
  const [code, setCode] = useState("");
  const [team, setTeam] = useState("");
  const [plan, setPlan] = useState("free");
  const [pending, setPending] = useState(false);
  const [backwards, setBackwards] = useState(false);
  const [error, setError] = useState("");
  const [domainInput, setDomainInput] = useState(saved?.domain ?? "");
  const domain = domainInput.trim().toLowerCase();
  const matchesEmail = !!proof && domain === proof.domain;
  const checked = matchesEmail && proof.verified;
  const checking = step === "domain" && matchesEmail && !checked && !error;
  const [resendIn, setResendIn] = useState(sent?.resendIn ?? 0);
  const busy = useRef(false);
  const title = useRef<HTMLHeadingElement>(null);
  const codeInput = useRef<HTMLInputElement>(null);
  const index = steps.indexOf(step);
  const address = email.trim().toLowerCase();

  useEffect(() => {
    if (step === "email") codeInput.current?.focus({ preventScroll: true });
    else title.current?.focus({ preventScroll: true });
  }, [step]);
  useEffect(() => {
    if (!resendIn) return;
    const timer = window.setTimeout(() => setResendIn(value => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [resendIn]);

  useEffect(() => {
    if (!checking || !proof) return;
    const controller = new AbortController();
    const { signal } = controller;
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch("/api/business/apply", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ step: "domain", workEmail: proof.workEmail, domain }),
          signal,
        });
        const result = await response.json();
        if (signal.aborted) return;
        if (response.status === 410) {
          setProof(null);
          setSentTo(undefined);
          setCode("");
          setStep("send");
          setBackwards(true);
        }
        if (!response.ok || result.status !== "verified" || result.domain !== domain) {
          setError(result.error || "We couldn’t verify this domain. Try again.");
          return;
        }
        setProof({ ...proof, verified: true });
      } catch {
        if (!signal.aborted) setError("We couldn’t reach Railor. Try again.");
      }
    }, 450);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [checking, proof, domain]);

  function move(to: Step) {
    setBackwards(steps.indexOf(to) < index);
    setError("");
    if (to === "domain" && proof) setDomainInput(proof.domain);
    setStep(to);
  }

  async function submit(action: Step) {
    if (busy.current) return;
    if (action === "team") { if (team) move("finish"); return; }
    if (action === "send") {
      const identity = validateWorkEmail(address);
      if (!identity.ok) { setError(identity.reason); return; }
      if (step === "send" && sentTo === address) { move("email"); return; }
      if (proof?.workEmail === address) { move(proof.verified ? "team" : "domain"); return; }
    }
    if (action === "domain") {
      if (checked) move("team");
      else if (matchesEmail && error) setError("");
      return;
    }
    busy.current = true;
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/business/apply", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step: action, workEmail: address,
          ...(action === "email" && { code }),
          ...(action === "finish" && { teamSize: team, selectedPlan: plan, returnTo: next }),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 410) { setSentTo(undefined); setProof(null); setCode(""); move("send"); }
        setError(result.error || "We couldn’t verify your details. Try again.");
        return;
      }
      if (result.status === "sent") {
        setProof(null);
        setCode("");
        setResendIn(60);
        setSentTo(address);
        move("email");
        codeInput.current?.focus();
      } else if (result.status === "verify_domain") {
        setSentTo(undefined);
        setProof({ workEmail: address, domain: result.domain, verified: false });
        setDomainInput(result.domain);
        setCode("");
        move("domain");
      } else if (result.status === "approved") {
        window.location.assign(result.destination);
      } else setError("Something went wrong. Try again.");
    } catch {
      setError("We couldn’t reach Railor. Check your connection and try again.");
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  const actionLabel = {
    send: proof?.workEmail === address || sentTo === address ? "Continue" : "Send verification code",
    email: "Verify email", domain: error && matchesEmail ? "Try again" : "Continue",
    team: "Continue", finish: plan === "free" ? "Open workspace" : "Continue to checkout",
  }[step];
  const back = step === "send" ? onBack : () => move(step === "domain" ? "send" : steps[index - 1]!);
  const canSubmit = step === "domain" ? checked || (matchesEmail && !!error)
    : step === "email" ? code.length === 6 : step === "team" ? Boolean(team) : true;
  return <section className={styles.setup} aria-label="Business setup">
    <header className={styles.progress}>
      {back ? <button type="button" onClick={back} disabled={pending} aria-label="Back"><ArrowLeft size={19} /></button>
        : <Link href="/app/prices" aria-label="Back to workspace"><ArrowLeft size={19} /></Link>}
      <div className={styles.steps} role="progressbar" aria-label="Business setup" aria-valuemin={1} aria-valuemax={5} aria-valuenow={index + 1}>
        {steps.map((item, i) => <span key={item} data-active={i <= index} />)}
      </div>
      <span>{index + 1} / {steps.length}</span>
    </header>
    <form key={step} className={styles.screen} data-back={backwards} onSubmit={event => { event.preventDefault(); void submit(step); }}>
      {(step === "send" || step === "email") && <Letter open={step === "email"} />}
      <div className={styles.kicker}>
        {step === "domain" || step === "team" ? <><Check size={16} /> {step === "domain" ? "Email verified" : "Domain matched"}</> : "Railor Business"}
      </div>
      <h1 ref={title} id="setup-question" tabIndex={-1}>{headings[step]}</h1>
      <div className={styles.body}>
        {step === "send" && <>
          <p>{existingName ? <>Verify <strong>{existingName}</strong> with your work email.</> : "We’ll send you a six-digit code."}</p>
          <label className={styles.input}>
            <Mail size={21} aria-hidden />
            <input type="email" aria-label="Work email" required autoComplete="email" autoCapitalize="none"
              placeholder="you@company.com" value={email} readOnly={pending} maxLength={254}
              onChange={e => { setEmail(e.target.value); setError(""); }} />
          </label>
        </>}
        {step === "email" && <>
          <p id="email-hint">Enter the code sent to <strong>{address}</strong>.</p>
          <input className={styles.code} ref={codeInput} aria-label="Verification code" aria-describedby="email-hint"
            required autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" placeholder="000000"
            value={code} readOnly={pending} onChange={e => { setCode(e.target.value.replace(/\D/g, "").slice(0, 6)); setError(""); }} />
        </>}
        {step === "domain" && proof && <div className={styles.domain}>
          <label className={styles.input} data-valid={checked} data-invalid={!!error || (!!domain && !matchesEmail)}>
            <Globe2 size={21} aria-hidden />
            <input aria-label="Company domain" aria-describedby="domain-status" inputMode="url" autoComplete="off"
              autoCapitalize="none" spellCheck={false} maxLength={253} placeholder="company.com"
              aria-invalid={!!domain && !matchesEmail} value={domainInput}
              onChange={event => { setDomainInput(event.target.value); setError(""); }} />
            {checking && <Loader2 size={21} className={styles.spin} aria-hidden />}
            {checked && <span className={styles.tick} aria-hidden><Check size={16} strokeWidth={3} /></span>}
            {(error || (!!domain && !matchesEmail)) && <CircleAlert size={21} aria-hidden />}
          </label>
          <div id="domain-status" role="status" data-valid={checked} data-invalid={!!error || (!!domain && !matchesEmail)}>
            {error || (checked ? "Domain matches your verified work email." : checking ? "Checking domain…"
              : "Use " + proof.domain + " to match your work email.")}
          </div>
        </div>}
        {step === "team" && <fieldset className={styles.options} aria-labelledby="setup-question">
          {TEAM_SIZES.map(size => <label key={size.value}>
            <input type="radio" name="team" checked={team === size.value} onChange={() => setTeam(size.value)} />
            {size.label}
          </label>)}
        </fieldset>}
        {step === "finish" && <fieldset className={styles.options} aria-labelledby="setup-question" disabled={pending}>
          {BUSINESS_ONBOARDING_PLANS.map(item => <label key={item.id}>
            <input type="radio" name="plan" checked={plan === item.id} onChange={() => setPlan(item.id)} />
            <span>{item.name}<small>{item.features[0]}</small></span>
            <b>{item.price}<small>{item.cadence}</small></b>
          </label>)}
        </fieldset>}
        {error && step !== "domain" && <p className={styles.error} role="alert">{error}</p>}
        <button className={styles.primary} disabled={pending || !canSubmit} type="submit">
          {pending ? <><Loader2 className={styles.spin} size={19} />{step === "finish" ? "Opening…" : step === "send" ? "Sending…" : "Verifying…"}</>
            : <>{actionLabel}<ArrowRight size={19} /></>}
        </button>
        {step === "email" && <button className={styles.secondary} type="button" disabled={pending || resendIn > 0} onClick={() => void submit("send")}>
          {resendIn ? "Resend in " + resendIn + "s" : "Resend code"}
        </button>}
        {step === "domain" && <button className={styles.secondary} type="button" disabled={pending} onClick={() => move("send")}>Change work email</button>}
      </div>
    </form>
  </section>;
}
