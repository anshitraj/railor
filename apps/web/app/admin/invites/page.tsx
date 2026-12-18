import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { ensureMigrated, featureInterest, featureInvites, getDb, organizations } from "@railor/database";
import { getSession } from "../../../lib/auth";
import { adminRouteHref, isAdminHost } from "../../../lib/admin-host";
import { AdminHeader } from "../../../components/admin/admin-shell";
import { inviteToSunday, revokeSundayInvite, inviteToBusiness, revokeBusinessInvite } from "./actions";
import { isOperatorRequest } from "../../../lib/operator-page";

export const dynamic = "force-dynamic";
export const metadata = { title: "Operations · Sunday invites" };

const field = "h-10 w-full min-w-0 rounded-xl border border-[var(--color-line-strong)] bg-[var(--color-paper)] px-3 text-[13.5px] outline-none transition focus:border-[var(--color-ink)] focus:bg-white";
const card = "flex flex-col gap-4 rounded-2xl border border-[#e5e0d6] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]";
const primary = "min-h-10 rounded-full bg-[var(--color-ink)] px-5 text-[13.5px] font-semibold text-white transition hover:bg-[#2a2520]";

export default async function InvitesPage({ searchParams }: { searchParams: Promise<{ error?: string; notice?: string }> }) {
  if (!(await isOperatorRequest())) return null;
  const h = await headers();
  const onAdminHost = h.get("x-railor-admin-host") === "1" || isAdminHost(h.get("x-forwarded-host") ?? h.get("host"));
  const session = await getSession();
  if (!session?.user.isAdmin) redirect(adminRouteHref("/admin/login", onAdminHost));
  const { error, notice } = await searchParams;

  await ensureMigrated();
  const db = await getDb();
  const [invites, requests] = await Promise.all([
    db.select({
      feature: featureInvites.feature, id: featureInvites.id, email: featureInvites.email, companyName: featureInvites.companyName,
      revokedAt: featureInvites.revokedAt, redeemedAt: featureInvites.redeemedAt, codeExpiresAt: featureInvites.codeExpiresAt,
    }).from(featureInvites).orderBy(desc(featureInvites.updatedAt)).limit(200),
    db
      .select({ id: featureInterest.id, email: featureInterest.email, workspace: organizations.name, createdAt: featureInterest.createdAt })
      .from(featureInterest)
      .leftJoin(organizations, eq(organizations.id, featureInterest.organizationId))
      .where(eq(featureInterest.feature, "sunday"))
      .orderBy(desc(featureInterest.createdAt))
      .limit(100),
  ]);
  const answered = new Set(invites.filter(i => i.feature === "sunday").map((invite) => invite.email));
  const waiting = requests.filter((request) => !answered.has(request.email));
  const date = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });

  return (
    <>
      <AdminHeader
        title="Invitations"
        description="Codes are emailed directly and expire in seven days. Resending replaces the previous code."
      />

      {error === "invalid" ? <p role="alert" className="text-[13px] text-[var(--color-bad)]">Enter a valid email and a company name.</p> : null}
      {error === "mail" && <p role="alert" className="text-sm text-[var(--color-bad)]">Email delivery failed. Check mail settings and resend the invite.</p>}
      {notice === "sent" && <p role="status" className="text-sm text-green-800">Invitation sent.</p>}
      {notice === "active" && <p role="status" className="text-sm">This account already has access.</p>}
      {error === "work-email" && <p role="alert">Use a company email address.</p>}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] [&>*]:min-w-0">
        <div className="grid gap-5 self-start">
          <form action={inviteToBusiness} className={card}>
            <h2 className="font-semibold">Invite a Business owner</h2>
            <label className="grid gap-1 text-sm">Work email<input name="email" required type="email" maxLength={254} className={field} /></label>
            <label className="grid gap-1 text-sm">Company name<input name="company" required minLength={2} maxLength={80} className={field} /></label>
            <button className={primary}>Send Business invite</button>
          </form>
          <form action={inviteToSunday} className={card}>
            <h2 className="text-[15px] font-semibold">Invite to Sunday</h2>
            <label className="grid gap-1.5 text-[12.5px] font-semibold text-[var(--color-ink-soft)]">
              Sign-in email
              <input required type="email" name="email" maxLength={320} placeholder="name@company.com" className={field} />
            </label>
            <label className="grid gap-1.5 text-[12.5px] font-semibold text-[var(--color-ink-soft)]">
              Company name, spelled as the company writes it
              <input required name="company" minLength={2} maxLength={80} placeholder="Skydo" className={field} />
            </label>
            <button className={primary}>Send invite</button>
          </form>
        </div>

        <div className="flex flex-col gap-5">
          <section className={card}>
            <h2 className="text-[15px] font-semibold">Sunday requests ({waiting.length})</h2>
            {waiting.length === 0 ? <p className="text-[13px] text-[var(--color-muted)]">No one is waiting.</p> : null}
            {waiting.map((request) => (
              <form key={request.id} action={inviteToSunday} className="flex flex-col gap-2 border-t border-[#efeae1] pt-3">
                <input type="hidden" name="email" value={request.email} />
                <p className="break-all text-[13.5px] font-semibold">{request.email} <span className="font-normal text-[var(--color-muted)]">· {date.format(request.createdAt)}</span></p>
                <div className="flex flex-wrap gap-2">
                  <input required name="company" minLength={2} maxLength={80} defaultValue={request.workspace ?? ""} aria-label={`Company for ${request.email}`} className={`${field} flex-1 basis-40`} />
                  <button className={primary}>Invite</button>
                </div>
              </form>
            ))}
          </section>

          <section className={card}>
            <h2 className="text-[15px] font-semibold">Invitations ({invites.length})</h2>
            {invites.length === 0 ? <p className="text-[13px] text-[var(--color-muted)]">No invites yet.</p> : null}
            {invites.map((invite) => (
              <div key={invite.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-[#efeae1] pt-3">
                <div className="min-w-0">
                  <p className="text-[13.5px] font-semibold">{invite.companyName} · {invite.feature === "business" ? "Business" : "Sunday"}</p>
                  <p className="break-all text-[12.5px] text-[var(--color-muted)]">{invite.email} · {invite.revokedAt ? "Revoked" : invite.redeemedAt ? "Active" :
                    !invite.codeExpiresAt ? "Needs a code" : invite.codeExpiresAt.getTime() <= Date.now() ? "Expired" :
                    "Pending · expires " + date.format(invite.codeExpiresAt)}</p>
                </div>
                {(invite.revokedAt || !invite.redeemedAt) && (
                  <form action={invite.feature === "business" ? inviteToBusiness : inviteToSunday} className="ml-auto">
                    <input type="hidden" name="company" value={invite.companyName} />
                    <input type="hidden" name="email" value={invite.email} />
                    <button className="min-h-9 px-3 text-[13px] font-semibold text-[var(--color-orange-deep)]">{invite.revokedAt ? "Invite again" : "Resend code"}</button>
                  </form>
                )}
                {invite.revokedAt || (invite.feature === "business" && invite.redeemedAt) ? null : (
                  <form action={invite.feature === "business" ? revokeBusinessInvite : revokeSundayInvite}>
                    <input type="hidden" name="id" value={invite.id} />
                    <button className="min-h-9 rounded-full border border-[var(--color-line-strong)] px-4 text-[12.5px] font-semibold">Revoke</button>
                  </form>
                )}
              </div>
            ))}
          </section>
        </div>
      </div>
    </>
  );
}
