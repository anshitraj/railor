import { redirect } from "next/navigation";
import { requireSession } from "../../../lib/auth";
import { isFeatureClosed } from "../../../lib/coming-soon";
import { ComingSoon } from "../../../components/app/coming-soon";
import { AskAgent } from "../../../components/app/ask/ask-agent";
import { AGENT_PRODUCTS } from "../../../lib/agent/brand";

export const dynamic = "force-dynamic";
export const metadata = { title: AGENT_PRODUCTS.sunday.name };

/** Sunday: competitive intelligence for fintechs, on the Metabolic engine. */
export default async function SundayPage() {
  const session = await requireSession();
  if (isFeatureClosed("sunday", session.user.isAdmin)) return <ComingSoon feature="sunday" />;
  if (!session.organization) redirect("/welcome");
  return (
    <AskAgent
      product="sunday"
      storageKey={`railor-sunday:${session.organization.id}:${session.user.id}`}
      userEmail={session.user.email}
    />
  );
}
