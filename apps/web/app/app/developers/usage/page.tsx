import { DeveloperUsage } from "../../../../components/app/developer-usage";
import { loadDeveloperData } from "../data";

export const dynamic = "force-dynamic";
export const metadata = { title: "API usage" };

export default async function DeveloperUsagePage() {
  const { keys, usage, dailySeries, quota } = await loadDeveloperData();
  return <DeveloperUsage keys={keys} usage={usage} dailySeries={dailySeries} quota={quota} />;
}
