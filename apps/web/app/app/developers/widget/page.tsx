import { requirePageSession } from "../../../../lib/auth";
import { listWidgets } from "../../../../lib/published-widgets";
import { getEntitlement } from "../../../../lib/entitlements";
import { apiTierFor } from "../../../../lib/plans";
import { appOrigin } from "../../../../lib/security";
import { widgetStartingConfig } from "../../../../lib/comparison-widget";
import { WidgetBuilder } from "../../../../components/fx/widget-builder";

export const metadata = { title: "Comparison widget" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { organization, role, user } = await requirePageSession();
  if (!organization) return null;
  const [widgets, entitlement] = await Promise.all([listWidgets(organization.id), getEntitlement(organization.id)]);
  const startingConfig = widgetStartingConfig(await searchParams);
  return <WidgetBuilder key={JSON.stringify(startingConfig)} startingConfig={startingConfig} origin={appOrigin()} initial={widgets} business={apiTierFor(entitlement.plan) !== "free"}
    manage={role === "owner" || role === "admin"}
    contact={{ name: user.name ?? "", email: user.email, company: organization.name, domain: organization.companyDomain ?? "" }}/>;
}
