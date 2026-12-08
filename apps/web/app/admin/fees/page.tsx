import { ArrowUpRight } from "lucide-react";
import { feeWatchStatus, listFeeChanges } from "@railor/core";
import { AdminHeader } from "../../../components/admin/admin-shell";
import { FeeChangeAnswer, FeeWatchButtons } from "../../../components/admin/fee-controls";
import { ProviderLogo } from "../../../components/app/provider-logo";
import { isOperatorRequest } from "../../../lib/operator-page";

export const dynamic = "force-dynamic";
// "Check 10 now" reads live pages from here, which can take a minute or two.
export const maxDuration = 300;
export const metadata = { title: "Operations · Fee changes" };

const card = "rounded-2xl border border-[var(--color-line)] bg-[var(--color-surface)] p-4";
const path = (url: string) => url.replace(/^https:\/\/(www\.)?/, "");

export default async function FeeChangesPage() {
  if (!(await isOperatorRequest())) return null;
  const [status, changes] = await Promise.all([feeWatchStatus(), listFeeChanges()]);
  const keys = status.readers.length ? status.readers.map((reader) => (reader === "exa" ? "Exa" : "Firecrawl")).join(" and ") : null;
  return (
    <>
      <AdminHeader
        title="Fee changes"
        description="The pages behind Railor’s published prices, read once a day. When the stated figures change it is listed here for you. No price is edited or published by itself."
        action={<FeeWatchButtons hasKey={Boolean(keys)} />}
      />
      {!keys ? <p className="mt-6 rounded-2xl bg-[#fff1d6] p-4 text-[13.5px] text-[#7a4f0e]">No page reader is set up. Add <code>EXA_API_KEY</code> (and <code>FIRECRAWL_API_KEY</code> as the backup) to the server’s environment.</p> : null}
      <dl className="mt-6 grid gap-3 sm:grid-cols-4">
        {([["Pages watched", status.pages], ["Checked in 24 hours", status.checkedLastDay], ["Couldn’t read", status.unreadable], ["Reading with", keys ?? "nothing"]] as const).map(([label, value]) => (
          <div key={label} className={card}>
            <dt className="text-[12.5px] text-[var(--color-muted)]">{label}</dt>
            <dd className="mt-1 text-[22px] font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      <section className="mt-8 grid gap-4" aria-labelledby="fee-changes">
        <h2 id="fee-changes" className="text-[17px] font-semibold">To review <span className="text-[var(--color-muted)]">{changes.length}</span></h2>
        {changes.length ? changes.map((change) => (
          <article key={change.id} className={`${card} grid gap-3`}>
            <header className="flex flex-wrap items-center gap-3">
              <ProviderLogo name={change.providerName} slug={change.providerSlug} size={30} />
              <strong className="text-[15px]">{change.providerName}</strong>
              <span className="text-[12.5px] text-[var(--color-muted)]">{change.detectedAt.toISOString().slice(0, 10)} · read by {change.reader === "exa" ? "Exa" : "Firecrawl"}</span>
              <a href={change.url} target="_blank" rel="noreferrer noopener" className="ml-auto inline-flex items-center gap-1 text-[13px] font-semibold text-[var(--color-orange-deep)]">Open the page<ArrowUpRight size={13} aria-hidden /></a>
            </header>
            <div className="grid gap-3 sm:grid-cols-2">
              <Lines title="Was" figures={change.removed} lines={change.oldLines} tone="bg-[var(--color-bad-bg)]" />
              <Lines title="Now" figures={change.added} lines={change.newLines} tone="bg-[var(--color-ok-bg)]" />
            </div>
            <FeeChangeAnswer id={change.id} />
          </article>
        )) : <p className="text-[13.5px] text-[var(--color-muted)]">{status.pages ? "Nothing waiting." : "No pages are watched yet. Start with the trial of 10."}</p>}
      </section>

      {status.problems.length ? (
        <section className="mt-8 grid gap-3" aria-labelledby="fee-problems">
          <h2 id="fee-problems" className="text-[17px] font-semibold">Couldn’t read <span className="text-[var(--color-muted)]">{status.unreadable}</span></h2>
          <ul className={`${card} grid gap-2`}>
            {status.problems.map((problem) => (
              <li key={`${problem.providerName} ${problem.url}`} className="grid gap-0.5 border-b border-[var(--color-line)] pb-2 text-[13px] last:border-0 last:pb-0">
                <span><strong>{problem.providerName}</strong> · <a href={problem.url} target="_blank" rel="noreferrer noopener" className="break-all underline">{path(problem.url)}</a></span>
                <span className="text-[12.5px] text-[var(--color-muted)]">{problem.error} · {problem.failures} {problem.failures === 1 ? "try" : "tries"}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

function Lines({ title, figures, lines, tone }: { title: string; figures: string[]; lines: string[]; tone: string }) {
  return (
    <div className={`rounded-xl ${tone} p-3`}>
      <p className="text-[12.5px] font-semibold">{title}: {figures.length ? figures.join(", ") : "nothing"}</p>
      {lines.map((line) => <p key={line} className="mt-1 break-words text-[12.5px] text-[var(--color-ink-soft)]">{line}</p>)}
    </div>
  );
}
