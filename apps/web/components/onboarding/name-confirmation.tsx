"use client";

import { useState } from "react";
import { ArrowRight, Loader2, UserRound } from "lucide-react";
import styles from "./business-setup.module.css";

export function NameConfirmation({ initial, workspaceId, onContinue }: {
  initial: string; workspaceId: string; onContinue: () => void;
}) {
  const [name, setName] = useState(initial);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const valid = /\p{L}/u.test(name) && name.trim().length <= 80;

  async function confirm() {
    if (pending || !valid) return;
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/onboarding/name", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId, name: name.trim() }),
        signal: AbortSignal.timeout(20_000),
      });
      if (response.status === 401) { window.location.assign("/login"); return; }
      if (response.status === 409) { window.location.reload(); return; }
      const result = await response.json();
      if (response.ok && result.ok) onContinue();
      else setError(result.error || "We couldn’t save your name. Please try again.");
    } catch {
      setError("We couldn’t save your name. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return <section className={styles.setup} aria-labelledby="name-heading">
    <form className={styles.screen} onSubmit={event => { event.preventDefault(); void confirm(); }}>
      <div className={styles.kicker}>Welcome to Railor</div>
      <h1 id="name-heading">{initial ? "Is this your name?" : "What’s your name?"}</h1>
      <div className={styles.body}>
        <label className={styles.input}>
          <UserRound size={20} aria-hidden />
          <input aria-label="Your name" autoComplete="name" name="name" placeholder="Your name"
            value={name} required maxLength={80} disabled={pending}
            onChange={event => { setName(event.target.value); setError(""); }} />
        </label>
        {error && <p className={styles.error} role="alert">{error}</p>}
        <button type="submit" disabled={!valid || pending} className={styles.primary}>
          {pending ? <><Loader2 size={19} className={styles.spin} aria-hidden />Saving…</>
            : <>{initial && name.trim() === initial ? "Yes, continue" : "Continue"}<ArrowRight size={19} aria-hidden /></>}
        </button>
      </div>
    </form>
  </section>;
}
