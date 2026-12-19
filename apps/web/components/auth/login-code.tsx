"use client";

import { useState, type FormEvent } from "react";

export function LoginCode({ challenge, dark = false }: { challenge: string; dark?: boolean }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function verify(event: FormEvent) {
    event.preventDefault();
    if (busy || code.length !== 6) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auth/code", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challenge, code }),
      });
      if (response.ok) {
        const { destination } = await response.json();
        window.location.assign(destination);
        return;
      }
      setError(response.status === 429 ? "Too many attempts. Use the link in your email or try again later."
        : response.status === 400 ? "That code is incorrect or expired. Check your email and try again."
        : "Couldn’t verify your code. Try again or use the email link.");
    } catch {
      setError("Check your connection and try again.");
    }
    setBusy(false);
  }

  return (
    <form onSubmit={verify} className="flex min-w-0 flex-col gap-2" aria-busy={busy}>
      <label htmlFor="login-code" className="text-sm font-semibold">Login verification code</label>
      <input id="login-code" type="text" inputMode="numeric" autoComplete="one-time-code"
        required pattern="[0-9]{6}" enterKeyHint="go" value={code} placeholder="000000"
        aria-invalid={!!error} aria-describedby={error ? "code-error" : undefined}
        onChange={event => { setCode(event.target.value.replace(/\D/g, "").slice(0, 6)); setError(""); }}
        className="h-12 w-full min-w-0 rounded-xl border border-black/15 bg-white text-center font-mono text-2xl tracking-[.24em] text-[#191512] placeholder:text-stone-300 focus:outline-2 focus:outline-orange-600" />
      {error && <p id="code-error" role="alert" className={dark ? "text-sm text-rose-200" : "text-sm text-red-800"}>{error}</p>}
      <button type="submit" disabled={busy || code.length !== 6}
        className="min-h-12 rounded-xl bg-[#c3421c] text-[15px] font-semibold text-white disabled:opacity-60">
        {busy ? "Verifying…" : "Verify and sign in"}
      </button>
    </form>
  );
}
