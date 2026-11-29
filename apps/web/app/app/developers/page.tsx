import { DeveloperPortal } from "../../../components/app/developer-portal";
import { loadDeveloperData } from "./data";

export const dynamic = "force-dynamic";
export const metadata = { title: "API keys" };

export default async function DevelopersPage() {
  const { baseUrl, canManage, keys, quota } = await loadDeveloperData();
  return <DeveloperPortal baseUrl={baseUrl} canManage={canManage} keys={keys} quota={quota} />;
}
