import { headers } from "next/headers";
import { desc, sql } from "drizzle-orm";
import { getDb, savedSearches } from "@railor/database";
import { AdminHeader } from "../../../components/admin/admin-shell";
import { adminRouteHref, isAdminHost } from "../../../lib/admin-host";
import { isOperatorRequest } from "../../../lib/operator-page";

export const dynamic = "force-dynamic";
export const metadata = { title: "Operations · Widget requests" };

export default async function WidgetRequests({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  if (!(await isOperatorRequest())) return null;
  const h = await headers();
  const admin = h.get("x-railor-admin-host") === "1" || isAdminHost(h.get("x-forwarded-host") ?? h.get("host"));
  const page = Math.max(1, Math.min(100000, Number.parseInt((await searchParams).page ?? "", 10) || 1));
  const href = (n: number) => adminRouteHref("/admin/widgets", admin) + "?page=" + n;
  const rows = await (await getDb()).select().from(savedSearches)
    .where(sql`${savedSearches.query}->>'kind' = 'white_label_request'`)
    .orderBy(desc(savedSearches.createdAt), desc(savedSearches.id)).limit(21).offset((page - 1) * 20);

  return <>
    <AdminHeader title="Widget requests" description="Customers who shared their white-label setup. Reply directly to their account email."/>
    <div className="grid gap-4">
      {!rows.length && <p>No widget requests on this page.</p>}
      {rows.slice(0, 20).map(({ id, query: q, createdAt }) => <article key={id}
        className="grid items-start gap-4 rounded-2xl border border-[var(--color-line)] bg-white p-5 text-sm [overflow-wrap:anywhere] sm:grid-cols-[120px_1fr_auto]">
        <img src={"data:image/png;base64," + q.logo} alt="" className="h-16 w-28 rounded-xl border border-[var(--color-line)] bg-stone-50 object-contain p-2"/>
        <div className="grid gap-1">
          <h2 className="text-lg font-semibold">{String(q.name)}</h2>
          <p>{String(q.contact || q.email)} · {String(q.company)} {q.domain ? "· " + q.domain : ""}</p>
          <a className="w-fit underline" href={"mailto:" + q.email}>{String(q.email)}</a>
          <p className="mt-2">{String(q.design)} · {String(q.theme)} · {String(q.settings)}</p>
          <p>Button · {String(q.label)} · {String(q.accent)}</p>
          <p>Destination · {String(q.link)}</p>
        </div>
        <div className="text-xs text-stone-600">
          <time>{createdAt.toISOString().slice(0, 16).replace("T", " ")} UTC</time>
          <p className={q.delivery === "failed" ? "font-semibold text-red-700" : ""}>Email {String(q.delivery)}</p>
        </div>
      </article>)}
      <nav aria-label="Request pages" className="flex gap-4">
        {page > 1 && <a href={href(page - 1)}>Newer requests</a>}
        {rows.length > 20 && <a href={href(page + 1)}>Older requests</a>}
      </nav>
    </div>
  </>;
}
