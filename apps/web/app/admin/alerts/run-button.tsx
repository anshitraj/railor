"use client";

import { useState, useTransition } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { runProviderNewsNow } from "./actions";

export function RunScanButton() {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-end gap-1.5">
      <button type="button" disabled={pending} onClick={() => start(async () => { setMessage(null); const result = await runProviderNewsNow(); setMessage(result.message); })}
        className="inline-flex min-h-10 items-center gap-2 rounded-full bg-[var(--color-ink)] px-4 text-[13.5px] font-semibold text-white disabled:opacity-60">
        {pending ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <RefreshCw size={15} aria-hidden />}{pending ? "Scanning the news…" : "Scan now"}
      </button>
      <span role="status" className="max-w-[320px] text-right text-[12.5px] text-[var(--color-muted)]">{message ?? "Runs every 12 hours from the Railor server."}</span>
    </div>
  );
}
