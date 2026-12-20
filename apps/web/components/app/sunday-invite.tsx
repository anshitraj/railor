"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { unlockSunday } from "../../app/app/sunday/actions";
import { takeSundayInvite } from "../../lib/sunday-invite-link";
import { Check, LockKeyhole } from "lucide-react";
import { RailorMark } from "../brand";
import styles from "./coming-soon.module.css";

export function ClearSundayInvite() {
  useEffect(() => { takeSundayInvite(); }, []);
  return null;
}

export function SundayInvite({ email }: { email: string }) {
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");

  const router = useRouter();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const pending = takeSundayInvite();
    if (pending) setCode(pending);
  }, []);

  async function redeem() {
    setBusy(true);
    setError("");
    try {
      const result = await unlockSunday(code);
      if (result.error) setError(result.error);
      else router.refresh();
    } catch {
      setError("We couldn’t check the code. Try again or reload the page.");
    } finally {
      setBusy(false);
    }
  }

  const request = async () => {
    setState("sending");
    try {
      const response = await fetch("/api/notify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ feature: "sunday" }),
      });
      setState(response.ok ? "done" : "error");
    } catch {
      setState("error");
    }
  };

  return (
    <div className="product-page">
      <section className={styles.stage} aria-labelledby="sunday-invite-title">
        <span className={styles.orb} data-tone="a" aria-hidden />
        <span className={styles.orb} data-tone="b" aria-hidden />
        <div className={styles.card}>
          <div className={styles.mark} aria-hidden>
            <RailorMark size={46} />
            <span className={styles.badgeIcon}><LockKeyhole size={15} /></span>
          </div>
          <span className={styles.pill}><i aria-hidden />Invite only</span>
          <h1 id="sunday-invite-title">Unlock Sunday</h1>
          <p>Explore competitors, pricing and partnerships with Railor’s AI analyst for fintech teams.</p>
          <form className="grid w-full gap-3 text-left" onSubmit={event => { event.preventDefault(); void redeem(); }}>
            <label htmlFor="sunday-code" className="text-sm font-semibold">Invite code</label>
            <input id="sunday-code" value={code} onChange={event => { setCode(event.target.value); setError(""); }}
              required autoComplete="one-time-code" autoCapitalize="characters" maxLength={64} spellCheck={false}
              aria-describedby="sunday-account" aria-invalid={Boolean(error)}
              placeholder="XXXX-XXXX-XXXX-XXXX-XXXX"
              className="h-12 w-full min-w-0 rounded-xl border border-[var(--color-line-strong)] bg-white px-3 text-center font-mono text-base uppercase focus:outline-[var(--color-orange)]" />
            <div id="sunday-account" className="break-words text-center text-sm text-[var(--color-muted)]">Use the code emailed to <strong>{email}</strong>.</div>
            {error && <div className="text-center text-sm text-[var(--color-bad)]" role="alert">{error}</div>}
            <button type="submit" disabled={busy || !code.trim()} className={styles.primary + " justify-center disabled:opacity-60"}>
              {busy ? "Checking code…" : "Unlock Sunday"}
            </button>
          </form>
          <div className="flex flex-wrap items-center justify-center gap-x-2 text-sm">
            Don’t have a code?
            <button type="button" className="inline-flex items-center gap-1 py-2 font-semibold underline" onClick={() => void request()} disabled={state === "sending" || state === "done"}>
              {state === "done" && <Check size={16} aria-hidden />}
              {state === "done" ? "Request sent" : state === "sending" ? "Sending…" : "Request access"}
            </button>
          </div>
          <Link className="inline-flex min-h-11 items-center underline" href="/app/ask">Compare providers with Metabolic instead</Link>
          <p role="status">
            {state === "error" ? "That didn’t send. Try again." : state === "done" ? "If approved, you’ll receive an invite by email." : null}
          </p>
        </div>
      </section>
    </div>
  );
}
