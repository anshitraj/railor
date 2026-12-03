"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { addFeePages, answerFeeChange, checkFeePagesNow } from "../../app/admin/fees/actions";

const primary = "inline-flex min-h-10 items-center gap-2 rounded-full bg-[var(--color-ink)] px-4 text-[13.5px] font-semibold text-white disabled:opacity-60";
const secondary = "inline-flex min-h-10 items-center gap-2 rounded-full border border-[var(--color-line-strong)] px-4 text-[13.5px] font-semibold disabled:opacity-60";

export function FeeWatchButtons({ hasKey }: { hasKey: boolean }) {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const run = (work: () => Promise<{ message: string }>) => start(async () => {
    setMessage(null);
    try { setMessage((await work()).message); } catch { setMessage("That didn’t work. Try again."); }
  });
  return (
    <div className="flex flex-col items-end gap-1.5">
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" disabled={pending} onClick={() => run(() => addFeePages(10))} className={secondary}>Add 10 pages (trial)</button>
        <button type="button" disabled={pending} onClick={() => { if (window.confirm("Start watching every fee page?")) run(() => addFeePages(null)); }} className={secondary}>Add all pages</button>
        <button type="button" disabled={pending || !hasKey} onClick={() => run(checkFeePagesNow)} className={primary}>
          {pending ? <Loader2 size={15} className="animate-spin" aria-hidden /> : null}Check 10 now
        </button>
      </div>
      <span role="status" className="max-w-[420px] text-right text-[12.5px] text-[var(--color-muted)]">{message ?? "Also runs once a day by itself."}</span>
    </div>
  );
}

export function FeeChangeAnswer({ id }: { id: string }) {
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);
  const answer = (decision: "real" | "ignored") => start(async () => { setFailed(false); const result = await answerFeeChange(id, decision); setFailed(!result.ok); });
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" disabled={pending} onClick={() => answer("real")} className={primary}>Real change</button>
      <button type="button" disabled={pending} onClick={() => answer("ignored")} className={secondary}>Ignore</button>
      {failed ? <span role="alert" className="text-[12.5px] text-[var(--color-bad)]">Already answered. Reload the page.</span> : null}
    </div>
  );
}
