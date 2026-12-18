import { Card, SectionLabel } from "@railor/ui";
import { AdminHeader } from "../../../components/admin/admin-shell";
import { VisitorsChart } from "../../../components/admin/visitors-chart";
import { ComparisonReport } from "../../../components/admin/comparison-report";
import { loadComparisonReport } from "../../../lib/comparison-report";
import { isOperatorRequest } from "../../../lib/operator-page";
import { loadVisitorReport, VISIT_KEEP_DAYS, type VisitDay } from "../../../lib/visits";

export const dynamic = "force-dynamic";
export const metadata = { title: "Operations · Visitors" };

const dayName = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", weekday: "short", timeZone: "UTC" });
const accounts = (n: number) => `${n} new ${n === 1 ? "account" : "accounts"}`;
const total = (days: VisitDay[], key: "visitors" | "views" | "signups") => days.reduce((sum, day) => sum + day[key], 0);

function Ranked({ title, rows, empty }: { title: string; rows: Array<{ label: string; visitors: number }>; empty: string }) {
  const top = Math.max(1, ...rows.map((row) => row.visitors));
  return (
    <Card className="flex min-w-0 flex-col gap-3 p-5">
      <SectionLabel>{title}</SectionLabel>
      {rows.length ? <ul className="flex flex-col gap-2">{rows.map((row) => <li key={row.label} className="flex flex-col gap-1 text-[13px]">
        <span className="flex justify-between gap-3"><span className="truncate">{row.label}</span><span className="tabular font-semibold">{row.visitors}</span></span>
        <span aria-hidden className="h-1 rounded-full bg-[var(--color-orange-deep)]" style={{ width: `${(row.visitors / top) * 100}%` }} />
      </li>)}</ul> : <p className="text-[13px] text-[var(--color-muted)]">{empty}</p>}
    </Card>
  );
}

export default async function VisitorsPage() {
  if (!(await isOperatorRequest())) return null;
  // The table arrives by migration; until then say so instead of failing the console.
  const [report, comparisons] = await Promise.all([
    loadVisitorReport().catch((error) => { console.error("visitor_report_failed", error instanceof Error ? error.message : error); return null; }),
    loadComparisonReport().catch((error) => { console.error("comparison_report_failed", error instanceof Error ? error.message : error); return null; }),
  ]);
  const header = <AdminHeader title="Visitors" description={`Counted by Railor itself, no cookies. One person counts once a day. Days are Indian time. Your own signed-in admin visits and obvious bots are left out; records are kept ${VISIT_KEEP_DAYS} days.`} />;
  if (!report) {
    return <>{header}<Card className="p-5 text-[13.5px]">Visits can’t be read. If this is a new deployment, apply the database migration <code>0047_site_visits</code>.</Card></>;
  }
  const { days } = report;
  const tiles: Array<[string, string, string]> = [
    ["Today", String(days[0]!.visitors), `${days[0]!.views} pages · ${accounts(days[0]!.signups)}`],
    ["Last 7 days", String(total(days.slice(0, 7), "visitors")), `${total(days.slice(0, 7), "views")} pages · ${accounts(total(days.slice(0, 7), "signups"))}`],
    ["Last 30 days", String(total(days, "visitors")), `${total(days, "views")} pages · ${accounts(total(days, "signups"))}`],
    ["Right now", String(report.now), "seen in the last 5 minutes"],
  ];
  return (
    <>
      {header}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map(([label, value, note]) => <Card key={label} className="flex flex-col gap-1 p-4">
          <SectionLabel>{label}</SectionLabel>
          <p className="tabular text-[28px] font-semibold leading-none">{value}</p>
          <p className="text-[12px] text-[var(--color-muted)]">{note}</p>
        </Card>)}
      </div>
      <ComparisonReport report={comparisons} />
      <Card className="flex flex-col gap-1 p-5">
        <SectionLabel>Visitors over time</SectionLabel>
        <VisitorsChart days={days} hours={report.hours} />
        {/* The counter began on 11 Dec 2026; this line goes once that day leaves the 30 shown. */}
        {days.at(-1)!.day <= "2026-12-11" ? <p className="pt-2 text-[12px] text-[var(--color-muted)]">Visits up to 8:22 pm on 11 Dec 2026 were rebuilt from server logs, which start on 3 Dec.</p> : null}
      </Card>
      <div className="grid gap-4 lg:grid-cols-3">
        <Ranked title="Came from — 7 days" rows={report.sources} empty="No other site has sent anyone yet." />
        <Ranked title="Pages opened — 7 days" rows={report.pages} empty="No pages counted yet." />
        <Ranked title="Phone or computer — 7 days" rows={report.devices} empty="No visits counted yet." />
      </div>
      <Card className="flex flex-col gap-3 p-5">
        <SectionLabel>Day by day</SectionLabel>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[420px] text-left text-[13px]">
            <thead className="text-[12.5px] uppercase tracking-wide text-[var(--color-faint)]"><tr><th className="pb-2">Day</th><th className="pb-2">Visitors</th><th className="pb-2">Pages</th><th className="pb-2">New accounts</th></tr></thead>
            <tbody>{days.map((day) => <tr key={day.day} className="border-t border-[var(--color-line)]">
              <td className="py-2">{dayName(day.day)}</td><td className="tabular py-2">{day.visitors}</td><td className="tabular py-2">{day.views}</td><td className="tabular py-2">{day.signups}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
