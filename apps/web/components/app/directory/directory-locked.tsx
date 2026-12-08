import Link from "next/link";
import { Lock } from "lucide-react";
import { PLAN_PRICES } from "../../../lib/plans";

/** What a Free workspace sees in place of the provider directory. */
export function DirectoryLocked() {
  const { name, monthlyUsd } = PLAN_PRICES.plus;
  return (
    <section className="mx-auto mt-10 flex max-w-xl flex-col items-center gap-4 rounded-3xl bg-[var(--color-surface)] px-6 py-10 text-center shadow-[inset_0_0_0_1px_var(--color-line)]">
      <Lock size={26} aria-hidden />
      <h1 className="text-[26px] font-[650] leading-tight tracking-[-0.02em]">Provider directory is on paid plans</h1>
      <p className="text-[15px] leading-relaxed text-[var(--color-muted)]">
        Fees, KYC guides, supported countries and sources for every recorded provider. Included in {name}, ${monthlyUsd} a month, and every plan above it. Comparing prices stays free.
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <Link href="/app/upgrade" className="inline-flex h-11 items-center rounded-full bg-[var(--color-ink)] px-5 text-[14px] font-semibold text-white">See plans</Link>
        <Link href="/app/prices" className="inline-flex h-11 items-center rounded-full px-5 text-[14px] font-semibold shadow-[inset_0_0_0_1px_var(--color-line)]">Compare prices</Link>
      </div>
    </section>
  );
}
