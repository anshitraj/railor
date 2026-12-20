"use client";

import { LoginCode } from "../auth/login-code";
import { MAGIC_LINK_MINUTES } from "../../lib/auth-constants";

import { useState } from "react";
import { TechnologyLogo } from "@railor/ui";
import { AlertTriangle, ArrowRight, CheckCircle2, KeyRound, Lock, LogOut, ShieldCheck } from "lucide-react";

interface AdminLoginFormProps {
  returnTo: string;
  onAdminHost: boolean;
  mainOrigin: string;
  oauth: { google: boolean };
  initialError?: string;
  signedInEmail?: string | null;
}

const ERROR_COPY: Record<string, string> = {
  admin_only: "This email is not on the Railor operator allowlist. Access is restricted to authorized admins.",
  not_operator: "The account you signed in with does not have Railor operator permissions.",
  missing_token: "That sign-in link was missing its verification token.",
  expired: "That sign-in link expired or has already been used. Request a fresh operator link below.",
  oauth_denied: "Sign-in was cancelled before completing verification.",
  oauth_state: "Your sign-in session could not be verified. Please try again.",
  oauth_failed: "Could not complete SSO sign-in. Try again or use your operator email below.",
  email_unavailable: "Email delivery is currently unavailable on this server. Use Google sign-in or check SMTP configuration.",
  sign_in_unavailable: "Sign-in is temporarily unavailable. Check database migrations or server health and try again.",
  rate_limited: "Too many sign-in attempts. Please wait a few minutes before retrying.",
};

export function AdminLoginForm({
  returnTo,
  onAdminHost,
  mainOrigin,
  oauth,
  initialError,
  signedInEmail,
}: AdminLoginFormProps) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">(initialError ? "error" : "idle");
  const [challenge, setChallenge] = useState("");
  const [devLink, setDevLink] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(
    initialError ? (ERROR_COPY[initialError] ?? "Operator authentication failed. Please try again.") : null,
  );

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (state === "sending") return;
    setState("sending");
    setMessage(null);
    try {
      const res = await fetch("/api/auth/magic", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, returnTo, adminOnly: true }),
      });
      const data = (await res.json().catch(() => ({}))) as { sent?: boolean; challenge?: string; devLink?: string; error?: string };
      if (res.ok && data.sent) {
        setChallenge(data.challenge ?? "");
        setState("sent");
        setDevLink(data.devLink ?? null);
      } else {
        setState("error");
        setMessage(
          res.status === 429
            ? ERROR_COPY.rate_limited!
            : (ERROR_COPY[data.error ?? ""] ?? "Could not issue an operator sign-in link."),
        );
      }
    } catch {
      setState("error");
      setMessage("Network error while contacting Railor auth. Check your connection and retry.");
    }
  }

  const signOutNext = onAdminHost ? "/login" : "/admin/login";

  return (
    <div className="w-full max-w-[420px] rounded-3xl border border-white/12 bg-[#0f1522]/90 p-7 text-white shadow-[0_32px_80px_-24px_rgba(0,0,0,0.85)] backdrop-blur-xl sm:p-8">
      <div className="mb-6 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#ff7a3d]/35 bg-[#ff7a3d]/12 px-2.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#ff9f72]">
          <Lock size={11} aria-hidden />
          Operator Gate
        </span>
        <span className="font-mono text-[11px] text-slate-400">admin.railor.xyz</span>
      </div>

      <h1 className="font-display text-[26px] font-semibold leading-tight tracking-[-0.03em] text-white">
        {signedInEmail ? "Operator access required" : "Sign in to Railor Admin"}
      </h1>
      <p className="mt-2 text-[13.5px] leading-relaxed text-slate-400">
        {signedInEmail
          ? "Your current session is not authorized for the operations console. Switch to an operator account below."
          : "Authenticate with an authorized operator account to access ops consoles, kill switches, and internal Railor tools."}
      </p>

      {signedInEmail ? (
        <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-amber-400/25 bg-amber-500/10 p-4">
          <div className="flex items-start gap-2.5">
            <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-300" aria-hidden />
            <div className="min-w-0 text-[13px]">
              <p className="font-semibold text-amber-100">Signed in as non-operator</p>
              <p className="mt-0.5 truncate font-mono text-[12px] text-amber-200/80">{signedInEmail}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <form action="/api/auth/signout" method="post">
              <input type="hidden" name="next" value={signOutNext} />
              <button
                type="submit"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[#ff7a3d] px-4 text-[12.5px] font-semibold text-[#180c05] transition hover:bg-[#ff9461]"
              >
                <LogOut size={13} aria-hidden />
                Sign out &amp; switch account
              </button>
            </form>
            <a
              href={onAdminHost ? `${mainOrigin}/app` : "/app"}
              className="inline-flex min-h-9 items-center rounded-full border border-white/15 px-3.5 text-[12.5px] font-semibold text-slate-200 transition hover:bg-white/8"
            >
              Return to workspace
            </a>
          </div>
        </div>
      ) : null}

      {state !== "sent" && oauth.google && !signedInEmail ? (
        <>
          <div className="mt-6 flex flex-col gap-2.5">
            <a
              href={`/api/auth/oauth/google?returnTo=${encodeURIComponent(returnTo)}`}
              className="inline-flex min-h-11 items-center justify-center gap-2.5 rounded-xl border border-white/14 bg-white/[0.05] px-4 text-[14px] font-semibold text-white transition hover:border-white/30 hover:bg-white/[0.09]"
            >
              <TechnologyLogo name="google" size={18} />
              Continue with Google
            </a>
          </div>
          <div className="my-5 flex items-center gap-3">
            <span className="h-px flex-1 bg-white/10" />
            <span className="font-mono text-[11px] uppercase tracking-wider text-slate-500">or operator email</span>
            <span className="h-px flex-1 bg-white/10" />
          </div>
        </>
      ) : null}

      {!signedInEmail ? (
        state === "sent" ? (
          <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-emerald-400/25 bg-emerald-500/10 p-4">
            <div className="flex items-center gap-2 text-emerald-300">
              <CheckCircle2 size={18} aria-hidden />
              <span className="text-[14px] font-semibold text-white">Check your inbox</span>
            </div>
            <p className="text-[13px] leading-relaxed text-slate-300">
              Use the link sent to <strong className="break-all text-white">{email}</strong>{challenge && " or enter the code below"}. Valid for {MAGIC_LINK_MINUTES} minutes.
            </p>
            {challenge && <LoginCode challenge={challenge} dark />}
          {devLink ? (
              <div className="rounded-xl border border-[#ff7a3d]/30 bg-[#ff7a3d]/10 p-3">
                <p className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[#ff9f72]">
                  Development direct link
                </p>
                <a href={devLink} className="mt-1 block break-all font-mono text-[12px] text-white underline decoration-[#ff7a3d]">
                  {devLink}
                </a>
              </div>
            ) : null}
            <button
              type="button"
              onClick={() => {
                setState("idle");
                setDevLink(null);
              }}
              className="w-fit text-[12px] font-semibold text-slate-300 underline underline-offset-4 hover:text-white"
            >
              Request a new email
            </button>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-3" aria-busy={state === "sending"}>
            <label htmlFor="admin-email" className="text-[12.5px] font-semibold text-slate-300">
              Operator email
            </label>
            <input
              id="admin-email"
              name="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="operator@railor.xyz"
              className="h-11 rounded-xl border border-white/14 bg-[#070b14] px-3.5 text-[14.5px] text-white placeholder:text-slate-500 outline-none transition focus:border-[#ff7a3d] focus:ring-2 focus:ring-[#ff7a3d]/25"
            />
            <button
              type="submit"
              disabled={state === "sending"}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#ff7a3d] px-4 text-[14px] font-bold text-[#180c05] transition hover:bg-[#ff9461] disabled:opacity-60"
            >
              <KeyRound size={15} aria-hidden />
              {state === "sending" ? "Verifying allowlist…" : "Send verification email"}
              <ArrowRight size={15} aria-hidden />
            </button>

            {state === "error" && message ? (
              <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/12 px-3.5 py-2.5 text-[12.5px] leading-snug text-rose-200">
                {message}
              </p>
            ) : null}
          </form>
        )
      ) : null}

      <div className="mt-6 flex items-center justify-between border-t border-white/10 pt-4 text-[11.5px] text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck size={13} className="text-emerald-400" aria-hidden />
          SHA-256 allowlist enforced
        </span>
        <a
          href={onAdminHost ? mainOrigin : "/"}
          className="font-semibold text-slate-300 transition hover:text-white"
        >
          railor.xyz ↗
        </a>
      </div>
    </div>
  );
}
