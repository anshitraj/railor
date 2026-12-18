import Link from "next/link";
import { redirect } from "next/navigation";
import { BellRing, Building2, ChevronRight, KeyRound, LockKeyhole, LogOut, Mail, PlugZap, ShieldCheck, Sparkles, Users, Wallet } from "lucide-react";
import { getSession } from "../../../lib/auth";
import { getOrgMembers } from "../../../lib/org";
import { PayoutWave } from "../../../components/app/payout-wave";
import { TeamPanel, WorkspaceSwitcher } from "../../../components/app/team-panel";
import { NameForm, ProfilePhoto, SettingsView } from "../../../components/app/settings/settings-sections";
import { inviteUrl, listPendingInvites, listUserWorkspaces } from "../../../lib/invites";
import { getEntitlement } from "../../../lib/entitlements";
import { API_TIERS, apiTierFor, planName } from "../../../lib/plans";
import { hasCompanyAccess } from "../../../lib/workspace-profile";
import styles from "../../../components/app/settings/settings.module.css";
import { AlertChannels } from "../../../components/price/alert-channels";
import { CHANNELS, channelConfigured } from "../../../lib/messaging";
import { COMING_SOON } from "../../../lib/coming-soon";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settings" };

const PROFILE_LABEL: Record<string, string> = { personal: "Personal", freelancer: "Freelancer", freelancer_business: "Freelancer" };
const ROLE_LABEL: Record<string, string> = { owner: "Owner", admin: "Admin", member: "Member", viewer: "Viewer" };

function Heading({ id, title, hint }: { id: string; title: string; hint: string }) {
  return (
    <header className={styles.heading}>
      <PayoutWave />
      <h2 id={id + "-title"}>{title}</h2>
      <p>{hint}</p>
    </header>
  );
}

function LinkRow({ href, icon: Icon, label, hint }: {
  href: string; icon: React.ComponentType<{ size?: number }>; label: string; hint: string;
}) {
  return (
    <Link href={href} className={styles.linkRow}>
      <span className={styles.linkIcon} aria-hidden><Icon size={19} /></span>
      <span><strong>{label}</strong><small>{hint}</small></span>
      <ChevronRight size={17} aria-hidden />
    </Link>
  );
}

export default async function SettingsPage() {
  const session = await getSession();
  if (!session?.organization) redirect("/login");
  const org = session.organization;
  const user = session.user;
  const canManage = session.role === "owner" || session.role === "admin";
  const company = hasCompanyAccess(org, user.isAdmin);

  const [members, entitlement, invites, workspaces] = await Promise.all([
    getOrgMembers(org.id),
    getEntitlement(org.id),
    listPendingInvites(org.id),
    listUserWorkspaces(user.id),
  ]);

  return (
    <SettingsView key={org.id} panels={{
      profile: (
        <>
          <Heading id="profile" title="Profile" hint="How you appear to your team." />
          <ProfilePhoto initial={user.avatarUrl} name={user.name} email={user.email} />
          <NameForm initialName={user.name ?? ""} />
          <div className={styles.email}>
            <strong>Sign-in email</strong>
            <span><Mail size={17} aria-hidden />{user.email}<LockKeyhole size={15} aria-label="Read only" /></span>
          </div>
          <footer className={styles.footer}>
            <Link href="/legal/privacy"><ShieldCheck size={16} aria-hidden />Privacy policy</Link>
            <form action="/api/auth/signout" method="post">
              <button type="submit"><LogOut size={16} aria-hidden />Sign out</button>
            </form>
          </footer>
        </>
      ),
      notifications: (
        <>
          <Heading id="notifications" title="Notifications" hint="Choose which changes you want to hear about." />
          <LinkRow href="/app/monitoring" icon={BellRing} label="Route changes" hint="Manage email updates for providers and routes you watch." />
          <LinkRow href="/app/saved" icon={Mail} label="Rate alerts" hint="Set a target for a saved currency pair." />
          {CHANNELS.some(channelConfigured) && (
            <div className={styles.block}><h3>Messaging apps</h3><AlertChannels /></div>
          )}
          <div className={styles.detail}><span>Sign-in links</span><strong>Email · Always on</strong></div>
        </>
      ),
      dashboard: (
        <>
          <Heading id="dashboard" title="Workspace settings" hint="These details apply to everyone in this workspace." />
          {canManage ? <NameForm workspace initialName={org.name} /> : (
            <div className={styles.detail}><span>Workspace name</span><strong>{org.name}</strong></div>
          )}
          <div className={styles.detail}>
            <span>Workspace type</span>
            <strong><Building2 size={16} aria-hidden />
              {company ? (org.companyDomain ? `Business · ${org.companyDomain}` : "Company") : PROFILE_LABEL[org.building ?? ""] ?? "Personal"}
              <Link href="/welcome">Change</Link>
            </strong>
          </div>
          <div className={styles.detail}><span>Your role</span><strong>{ROLE_LABEL[session.role ?? ""] ?? "Member"}</strong></div>
          <div className={styles.detail}><span>Created</span><strong>{org.createdAt ? new Date(org.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—"}</strong></div>
          {workspaces.length > 1 && (
            <div className={styles.block}><h3>Switch workspace</h3><WorkspaceSwitcher workspaces={workspaces} currentId={org.id} /></div>
          )}
        </>
      ),
      team: (
        <>
          <Heading id="team" title="Team members" hint={`${members.length} ${members.length === 1 ? "member" : "members"} in ${org.name}`} />
          <TeamPanel
            members={members.map((m) => ({ userId: m.userId, email: m.email, name: m.name, role: m.role, joinedAt: m.joinedAt ? new Date(m.joinedAt).toISOString() : null }))}
            invites={invites.map((i) => ({ token: i.token, email: i.email, role: i.role, expiresAt: i.expiresAt.toISOString(), url: inviteUrl(i.token) }))}
            currentUserId={user.id}
            currentRole={session.role}
          />
          {company && !COMING_SOON.rules && <LinkRow href="/app/policies" icon={ShieldCheck} label="Company rules" hint="Set limits and requirements for your team." />}
        </>
      ),
      plan: (
        <>
          <Heading id="plan" title="Plan & billing" hint="Your current plan, limits and payment details." />
          <div className={styles.plan}>
            <div>
              <span className={styles.planName}><Sparkles size={15} aria-hidden />{planName(entitlement.plan)}</span>
              {entitlement.validUntil ? <small>{entitlement.status === "expired" ? "Expired" : "Valid until"} {entitlement.validUntil.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</small> : null}
            </div>
            <Link href="/app/upgrade" className={styles.button}>{entitlement.plan === "free" ? "See plans" : "Change plan"}</Link>
          </div>
          <ul className={styles.limits}>
            <li><strong>{entitlement.limits.savedCorridors}</strong><span>saved routes</span></li>
            <li><strong>{entitlement.limits.monitors}</strong><span>monitors</span></li>
            <li><strong>{entitlement.limits.rateAlerts}</strong><span>rate alerts</span></li>
            <li><strong>{API_TIERS[apiTierFor(entitlement.plan)].perDay.toLocaleString("en-US")}</strong><span>API requests a day</span></li>
          </ul>
          <LinkRow href="/app/wallet" icon={Wallet} label="Wallet & billing" hint="Manage credits, promo codes, auto-reload and billing history." />
        </>
      ),
      developers: (
        <>
          <Heading id="developers" title="Developers" hint="Connect Railor to your tools and payment providers." />
          <LinkRow href="/app/developers" icon={KeyRound} label="API keys & usage" hint="Manage access keys and check request usage." />
          <LinkRow href="/app/connectors" icon={PlugZap} label="Connectors" hint="Browse and connect payment providers." />
          <LinkRow href="/app/developers/ai" icon={Sparkles} label="AI tools" hint="Set up Railor in your AI assistant." />
        </>
      ),
    }} />
  );
}
