import { ConnectViaAi } from "../../../../components/app/connect-via-ai";
import { SETUP_CLIENTS } from "../../../../lib/developer-setup";
import { loadDeveloperData } from "../data";

export const dynamic = "force-dynamic";
export const metadata = { title: "Connect via AI" };

export default async function ConnectViaAiPage({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  const { baseUrl, canManage } = await loadDeveloperData();
  const { client } = await searchParams;
  const initialClient = SETUP_CLIENTS.find((name) => name === client) ?? "Claude Code";
  return <ConnectViaAi baseUrl={baseUrl} canManage={canManage} initialClient={initialClient} />;
}
