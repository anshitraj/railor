import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight, BellRing, Building2, CalendarDays, ChevronDown, ChevronRight, History, KeyRound, LockKeyhole, LogOut, Mail, PlugZap, ReceiptText, ShieldCheck, Sparkles, Wallet } from "lucide-react";
import { currentBillingSubscription, getDb } from "@railor/database";
import { availableMethods } from "../../../lib/billing/config";
import { shellWalletBalance, walletTestModeEnabled } from "../../../lib/wallet";
import { formatCents } from "../../../lib/wallet-options";
import { SettingsAlerts, Transactions } from "../../../components/app/settings/activity";
import { AddMoneyButton, PromoCard } from "../../../components/app/wallet/wallet-controls";
import { billingStatus } from "../../../components/app/wallet/wallet-billing";
import { getSession } from "../../../lib/auth";
import { getOrgMembers } from "../../../lib/org";
import { TeamInvitation, TeamPanel, WorkspaceSwitcher } from "../../../components/app/team-panel";
import { NameForm, ProfilePhoto, SettingsView } from "../../../components/app/settings/settings-sections";
import { listUserWorkspaces } from "../../../lib/invites";
import { getEntitlement } from "../../../lib/entitlements";
import { API_TIERS, apiTierFor, planName } from "../../../lib/plans";
import { hasCompanyAccess, workspaceSlots } from "../../../lib/workspace-profile";
import styles from "../../../components/app/settings/settings.module.css";
import { AlertChannels } from "../../../components/price/alert-channels";
import { CHANNELS, channelConfigured } from "../../../lib/messaging";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settings" };

const PROFILE_LABEL: Record<string, string> = { personal: "Personal", freelancer: "Freelancer", freelancer_business: "Freelancer" };
const ROLE_LABEL: Record<string, string> = { owner: "Owner", admin: "Admin", member: "Member", viewer: "Viewer" };

function Heading({ id, title, hint }: { id: string; title: string; hint: string }) {
  return (
    <header className={styles.heading}>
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

  const db = await getDb();
  const [members, entitlement, workspaces, balance, subscription] = await Promise.all([
    getOrgMembers(org.id),
    getEntitlement(org.id, db),
    listUserWorkspaces(user.id),
    shellWalletBalance(org.id, user.id),
    currentBillingSubscription(db, org.id),
  ]);

  return (
    <SettingsView key={org.id} panels={{
      profile: (
        <>
          <Heading id="profile" title="Profile" hint="Manage your photo, display name and sign-in details." />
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
      alerts: (
        <>
          <Heading id="alerts" title="Rate alerts" hint={`Choose when to send rate updates to ${user.email}.`} />
          <SettingsAlerts workspaceId={org.id} plan={entitlement.plan} email={user.email} />
          <LinkRow href="/app/monitoring" icon={BellRing} label="Route changes" hint="Manage updates for providers and routes you watch." />
          {CHANNELS.some(channelConfigured) && (
            <div className={styles.block}><h3>Messaging apps</h3><AlertChannels /></div>
          )}
        </>
      ),
      dashboard: (
        <>
          <Heading id="dashboard" title="Workspace details" hint="Manage your workspace identity and access." />
          <div className={styles.banner}>
            <NameForm workspace initialName={org.name} readOnly={!canManage} />
          </div>
          <div className={styles.detail}>
            <span><Building2 size={17} aria-hidden />Workspace type</span>
            <strong>
              {company ? (org.companyDomain ? `Business · ${org.companyDomain}` : "Company") : PROFILE_LABEL[org.building ?? ""] ?? "Personal"}
              {!company && session.role === "owner" && <Link href="/welcome">Change</Link>}
            </strong>
          </div>
          <div className={styles.detail}><span><ShieldCheck size={17} aria-hidden />Your role</span><strong className={styles.role}>{ROLE_LABEL[session.role ?? ""] ?? "Member"}</strong></div>
          <div className={styles.detail}><span><CalendarDays size={17} aria-hidden />Created</span><strong>{org.createdAt ? new Date(org.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—"}</strong></div>
          {!workspaceSlots(workspaces).business && <Link href="/welcome?setup=business" className="text-sm font-semibold text-[var(--color-orange-deep)]">Create Business workspace</Link>}
          {workspaces.length > 1 && (
            <details className={styles.disclosure}>
              <summary>Switch workspace<ChevronDown size={16} aria-hidden /></summary>
              <WorkspaceSwitcher workspaces={workspaces} currentId={org.id} />
            </details>
          )}
          {(company || members.length > 1) && (
            <details className={styles.disclosure}>
              <summary>Workspace members ({members.length})<ChevronDown size={16} aria-hidden /></summary>
              {org.businessStatus === "approved" && canManage && <TeamInvitation />}
              <TeamPanel
                members={members.map((m) => ({ userId: m.userId, email: m.email, name: m.name, role: m.role, joinedAt: m.joinedAt ? new Date(m.joinedAt).toISOString() : null }))}
                currentUserId={user.id}
                currentRole={session.role}
              />
            </details>
          )}
        </>
      ),
      billing: (
        <>
          <Heading id="billing" title="Plan & billing" hint={`Subscription and prepaid credit for ${org.name}.`} />
          <div className={styles.banner}>
            <div className={styles.plan}>
              <div>
                <strong className={styles.planName}><Sparkles size={19} aria-hidden />{planName(entitlement.plan)} plan</strong>
                <small>{subscription?.testMode && "Test · "}{subscription && subscription.plan !== entitlement.plan && planName(subscription.plan) + " · "}{billingStatus(entitlement.plan, entitlement.validUntil, subscription)}</small>
              </div>
              <Link href="/app/upgrade" className={styles.button}>{!canManage ? "View plans" : entitlement.plan === "free" && !subscription ? "Compare plans" : "Manage plan"}<ArrowUpRight size={15} aria-hidden /></Link>
            </div>
          </div>
          <details className={styles.disclosure}>
            <summary>Plan limits<ChevronDown size={16} aria-hidden /></summary>
            <ul className={styles.limits}>
              <li><strong>{entitlement.limits.savedPairs}</strong> <span>saved routes</span></li>
              <li><strong>{entitlement.limits.savedCorridors}</strong> <span>saved corridor searches</span></li>
              <li><strong>{entitlement.limits.monitors}</strong><span>monitors</span></li>
              <li><strong>{entitlement.limits.rateAlerts}</strong><span>rate alerts</span></li>
              <li><strong>{API_TIERS[apiTierFor(entitlement.plan)].perDay.toLocaleString("en-US")}</strong><span>API requests a day</span></li>
            </ul>
          </details>
          <div className={styles.balance}>
            <div><Link href="/app/wallet"><Wallet size={17} aria-hidden />Wallet balance<ArrowUpRight size={14} aria-hidden /></Link>
              <strong>{balance === null ? "Unavailable" : formatCents(balance) + " USD"}</strong>
            </div>
            {canManage && balance !== null && <AddMoneyButton balanceCents={balance} testMode={walletTestModeEnabled()} canManage={canManage} methods={availableMethods("top_up")} />}
          </div>
          {!canManage && <small>Only owners and admins can change plans or add money.</small>}
          {session.role !== "viewer" && <div className={styles.promo}><PromoCard canRedeem /></div>}
          <a className={styles.linkRow} href="#transactions"><span className={styles.linkIcon}><ReceiptText size={19} aria-hidden /></span><span><strong>Transaction history</strong><small>Wallet activity and plan payments</small></span><ChevronRight size={17} aria-hidden /></a>
        </>
      ),
      transactions: (
        <>
          <Heading id="transactions" title="Transaction history" hint={`Wallet activity and plan checkouts for ${org.name} in USD.`} />
          <Transactions workspaceId={org.id} />
          <LinkRow href="/app/payments" icon={History} label="Transfer history" hint="See recent transfers and comparisons." />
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
