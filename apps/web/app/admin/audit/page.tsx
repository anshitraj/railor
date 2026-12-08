import { getAuditLog } from "@railor/core";
import { AdminHeader } from "../../../components/admin/admin-shell";
import { isOperatorRequest } from "../../../lib/operator-page";

export const dynamic = "force-dynamic";
export const metadata = { title: "Operations · Audit log" };

export default async function AuditPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (!(await isOperatorRequest())) return null;
  const params = await searchParams;
  const q = params.q?.trim().toLowerCase();
  const rows = (await getAuditLog(300)).filter(
    (r) => !q || `${r.action} ${r.target ?? ""} ${r.actorEmail ?? ""} ${r.organizationName ?? ""}`.toLowerCase().includes(q),
  );
  return (
    <>
      <AdminHeader
        title="Audit log"
        description="Every operator and security-relevant action: who did it, to what, and why. Append-only."
      />
      <form className="flex max-w-xl gap-2 rounded-2xl border border-[#e5e0d6] bg-white p-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <input
          name="q"
          defaultValue={params.q}
          placeholder="Filter by action, target, actor or workspace"
          aria-label="Filter audit log"
          className="h-9 min-w-0 flex-1 rounded-xl border border-[var(--color-line)] bg-[var(--color-paper)] px-3 text-[13.5px] outline-none focus:border-[var(--color-ink)] focus:bg-white"
        />
        <button className="min-h-9 rounded-xl bg-[var(--color-ink)] px-4 text-[13px] font-semibold text-white transition hover:bg-[#2a2520]">
          Filter
        </button>
      </form>
      <ul className="divide-y divide-[#efebe3] overflow-hidden rounded-2xl border border-[#e5e0d6] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        {rows.map((entry) => (
          <li
            key={entry.id}
            className="grid gap-1.5 px-4 py-3 text-[13px] transition hover:bg-[#faf8f4] sm:grid-cols-[165px_minmax(0,1fr)_minmax(0,1.3fr)] sm:items-start"
          >
            <time className="font-mono text-[12px] text-[var(--color-muted)]">
              {entry.createdAt.toISOString().slice(0, 19).replace("T", " ")}
            </time>
            <span>
              <span className="inline-flex rounded-md bg-[#f5f3ee] px-2 py-0.5 font-mono text-[12px] font-semibold text-[var(--color-ink)]">
                {entry.action}
              </span>
              <span className="mt-1 block text-[12px] text-[var(--color-muted)]">
                {entry.actorEmail ?? "system"}
                {entry.organizationName ? ` · ${entry.organizationName}` : ""}
              </span>
            </span>
            <span className="break-all font-mono text-[12px] text-[var(--color-ink-soft)]">
              {entry.target ?? ""}
              {entry.metadata && Object.keys(entry.metadata).length ? (
                <span className="mt-0.5 block text-[11.5px] text-[var(--color-muted)]">
                  {JSON.stringify(entry.metadata).slice(0, 240)}
                </span>
              ) : null}
            </span>
          </li>
        ))}
        {!rows.length ? (
          <li className="px-4 py-8 text-center text-[13px] text-[var(--color-muted)]">
            No entries{q ? " match that filter" : " yet"}.
          </li>
        ) : null}
      </ul>
    </>
  );
}
