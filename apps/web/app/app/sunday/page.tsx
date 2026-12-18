import { redirect } from "next/navigation";
import { requirePageSession } from "../../../lib/auth";
import { getSundayAccess } from "../../../lib/sunday-access";
import { ClearSundayInvite, SundayInvite } from "../../../components/app/sunday-invite";
import { AskAgent } from "../../../components/app/ask/ask-agent";
import { AGENT_PRODUCTS } from "../../../lib/agent/brand";

export const dynamic = "force-dynamic";
export const metadata = { title: AGENT_PRODUCTS.sunday.name };

/** Sunday: the analyst for fintechs (partners, clients, launches, competitor pricing), on the Metabolic engine. Invite only. */
export default async function SundayPage() {
  const session = await requirePageSession();
  if (!session.organization) redirect("/welcome");
  const access = await getSundayAccess(session.user);
  if (!access.allowed) return <SundayInvite email={session.user.email} />;
  return (
    <>
      <ClearSundayInvite />
      <AskAgent
        product="sunday"
        company={access.company}
        storageKey={`railor-sunday:${session.organization.id}:${session.user.id}`}
        userEmail={session.user.email}
      />
    </>
  );
}
