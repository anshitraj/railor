import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { getDb, organizationEntitlements, organizations } from "@railor/database";
import { getSession } from "../../../lib/auth";
import { adminRouteHref, isAdminHost } from "../../../lib/admin-host";
import { activateFounding } from "./actions";
import { AdminHeader } from "../../../components/admin/admin-shell";
import { isOperatorRequest } from "../../../lib/operator-page";

export const dynamic = "force-dynamic";
export const metadata = { title: "Operations · Plan access" };

const field =
  "h-10 w-full rounded-xl border border-[var(--color-line-strong)] bg-[var(--color-paper)] px-3 text-[13.5px] outline-none transition focus:border-[var(--color-ink)] focus:bg-white";

export default async function AccessPage() {
  if (!(await isOperatorRequest())) return null;
  const h = await headers();
  const onAdminHost = h.get("x-railor-admin-host") === "1" || isAdminHost(h.get("x-forwarded-host") ?? h.get("host"));
  const session = await getSession();
  if (!session?.user.isAdmin) redirect(adminRouteHref("/admin/login", onAdminHost));

  const db = await getDb();
  const rows = await db
    .select({ entitlement: organizationEntitlements, slug: organizations.slug, name: organizations.name })
    .from(organizationEntitlements)
    .innerJoin(organizations, eq(organizations.id, organizationEntitlements.organizationId))
    .orderBy(desc(organizationEntitlements.updatedAt))
    .limit(50);

  return (
    <>
      <AdminHeader
        title="Plan access"
        description="Verify the payment in the billing provider first. Every activation is audited, and reusing a payment reference does not extend access."
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] [&>*]:min-w-0">
        <form
          action={activateFounding}
          className="flex flex-col gap-4 rounded-2xl border border-[#e5e0d6] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
        >
          <h2 className="text-[15px] font-semibold">Activate workspace plan</h2>
          <label className="grid gap-1.5 text-[12.5px] font-semibold text-[var(--color-ink-soft)]">
            Plan tier
            <select name="plan" defaultValue="business" className={field}>
              <option value="plus">Plus · $2.99</option>
              <option value="pro">Pro · $9.99</option>
              <option value="business">Business · $29</option>
              <option value="scale">Scale · $99</option>
              <option value="founding">Founding (legacy)</option>
            </select>
          </label>
          <label className="grid gap-1.5 text-[12.5px] font-semibold text-[var(--color-ink-soft)]">
            Workspace slug
            <input required name="slug" maxLength={120} placeholder="acme-payments" className={field} />
          </label>
          <label className="grid gap-1.5 text-[12.5px] font-semibold text-[var(--color-ink-soft)]">
            Verified payment reference
            <input required name="reference" minLength={4} maxLength={160} placeholder="pay_..." className={`${field} font-mono`} />
          </label>
          <label className="grid gap-1.5 text-[12.5px] font-semibold text-[var(--color-ink-soft)]">
            Access expires at (UTC)
            <input required type="datetime-local" name="validUntil" className={field} />
          </label>
          <button className="mt-1 min-h-10 rounded-full bg-[var(--color-ink)] px-5 text-[13.5px] font-semibold text-white transition hover:bg-[#2a2520]">
            Activate plan
          </button>
        </form>

        <section className="flex flex-col gap-3 rounded-2xl border border-[#e5e0d6] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-semibold">Recent entitlements</h2>
            <span className="font-mono text-[11.5px] text-[var(--color-muted)]">{rows.length} shown</span>
          </div>
          {rows.length ? (
            <ul className="divide-y divide-[#efebe3]">
              {rows.map(({ entitlement: e, slug, name }) => (
                <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-[13px]">
                  <div className="min-w-0">
                    <p className="font-semibold text-[var(--color-ink)]">
                      {name} <span className="font-mono text-[12px] font-normal text-[var(--color-muted)]">({slug})</span>
                    </p>
                    <p className="font-mono text-[11.5px] text-[var(--color-faint)]">
                      expires {e.validUntil ? e.validUntil.toISOString().slice(0, 16).replace("T", " ") + " UTC" : "—"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-[#f5f3ee] px-2.5 py-0.5 font-mono text-[11.5px] font-bold uppercase text-[var(--color-ink)]">
                      {e.plan}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold capitalize ${
                        e.status === "active"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {e.status}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-xl border border-dashed border-[#e5e0d6] p-6 text-[13px] text-[var(--color-muted)]">
              No manual plan activations recorded yet.
            </p>
          )}
        </section>
      </div>
    </>
  );
}
