import { ConnectViaAi } from "../../../../components/app/connect-via-ai";
import { loadDeveloperData } from "../data";

export const dynamic = "force-dynamic";
export const metadata = { title: "Connect via AI" };

export default async function ConnectViaAiPage() {
  const { baseUrl, canManage, keys } = await loadDeveloperData();
  const testKey = keys.find((key) => !key.revoked && key.mode === "test" && key.secret);
  return <ConnectViaAi baseUrl={baseUrl} canManage={canManage} testKey={testKey?.secret ?? null} />;
}
