import { Card, SectionLabel } from "@railor/ui";
import type { loadComparisonReport } from "../../lib/comparison-report";

type Report = Awaited<ReturnType<typeof loadComparisonReport>>;
const percent = (part: number, total: number) => total ? Math.round(part / total * 100) + "%" : "—";

export function ComparisonReport({ report }: { report: Report | null }) {
  if (!report) return <Card className="p-5 text-[13px]">Comparison data unavailable. Check migration 0048_comparison_checks and the server log.</Card>;
  const { all, audiences, routes, providers } = report;
  const steps = [
    ["Checks started", all.starts],
    ["At least one complete price", all.complete],
    ["Two or more providers", all.multiple],
    ["Clicked a provider after seeing two or more", all.usefulOpens],
  ] as const;
  const breakdown = [
    { label: "All comparisons", ...all },
    ...audiences.map(row => ({ label: row.signedIn ? "Signed in" : "Guest", ...row })),
    ...routes.map(row => ({ label: row.pair, ...row })),
  ];
  return <Card className="flex min-w-0 flex-col gap-4 p-5 text-[13px]">
    <SectionLabel>Bank transfer comparisons · 7 days</SectionLabel>
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="flex flex-col gap-3">
        {steps.map(([label, n]) => <div key={label}>
          <div className="mb-1 flex justify-between gap-3"><span>{label}</span><b className="tabular whitespace-nowrap">{n} · {percent(n, all.starts)}</b></div>
          <div className="h-1 rounded-full bg-[var(--color-line)]" aria-hidden>
            <div className="h-full rounded-full bg-[var(--color-orange-deep)]" style={{ width: all.starts ? percent(n, all.starts) : "0%" }} />
          </div>
        </div>)}
      </div>
      <div className="flex flex-col gap-2">
        <p><b>{all.visitors}</b> comparing visitor-days · <b>{all.opens}</b> checks with a provider click</p>
        <p><b>{all.empty}</b> with zero complete prices · <b>{all.failed}</b> failed · <b>{all.starts - all.complete - all.empty - all.failed}</b> unfinished</p>
        <p><b>{report.newAlerts}</b> new workspace alerts · <b>{report.emailConfirmations}</b> email confirmations across the site</p>
        <p className="font-semibold">First provider clicked</p>
        <p>{providers.map(row => row.provider + " (" + row.opens + ")").join(" · ") || "No clicks recorded yet."}</p>
      </div>
    </div>
    {all.starts > 0 && <div className="overflow-x-auto">
      <table className="w-full min-w-[500px] text-right tabular">
        <thead className="text-[12px] text-[var(--color-muted)]"><tr>
          {["Audience / top routes", "Started", "0 complete", "1 complete", "2+ complete", "Failed", "Clicked"].map((label, i) =>
            <th scope="col" key={label} className={i === 0 ? "pb-2 text-left" : "pb-2"}>{label}</th>)}
        </tr></thead>
        <tbody>{breakdown.map(row => <tr key={row.label} className="border-t border-[var(--color-line)]">
          <th scope="row" className="py-2 text-left font-medium">{row.label}</th>
          <td>{row.starts}</td><td>{row.empty}</td><td>{row.complete - row.multiple}</td>
          <td>{row.multiple} ({percent(row.multiple, row.starts)})</td><td>{row.failed}</td><td>{row.opens}</td>
        </tr>)}</tbody>
      </table>
    </div>}
    <p className="text-[12px] text-[var(--color-muted)]">Counts deliberate calculator edits, retries and interactions with initial results. Passive previews and automatic refreshes are excluded. Each provider counts once per check, excluding incomplete, expired and welcome prices. Clicks indicate interest only. A visitor counts once per Indian day.</p>
  </Card>;
}
