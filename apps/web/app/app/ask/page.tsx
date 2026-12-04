import { redirect } from "next/navigation";
import { requireSession } from "../../../lib/auth";
import { AskAgent } from "../../../components/app/ask/ask-agent";
import { AGENT_NAME } from "../../../lib/agent/brand";

export const dynamic = "force-dynamic";
export const metadata = { title: AGENT_NAME };

/** The research agent: one question in, a checked answer with its sources out. */
export default async function AskPage() {
  const session = await requireSession();
  if (!session.organization) redirect("/welcome");
  return <AskAgent storageKey={`railor-ask:${session.organization.id}:${session.user.id}`} />;
}
