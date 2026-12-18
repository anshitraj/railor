import { requirePageSession } from "../../../../lib/auth";
import { listWidgets } from "../../../../lib/published-widgets";
import { getEntitlement } from "../../../../lib/entitlements";
import { apiTierFor } from "../../../../lib/plans";
import { appOrigin } from "../../../../lib/security";
import { WidgetBuilder } from "../../../../components/fx/widget-builder";

export const metadata = { title: "Comparison widget" };

export default async function Page() {
  const { organization, role, user } = await requirePageSession();
  if (!organization) return null;
  const [widgets, entitlement] = await Promise.all([listWidgets(organization.id), getEntitlement(organization.id)]);
  return <WidgetBuilder origin={appOrigin()} initial={widgets} business={apiTierFor(entitlement.plan) !== "free"}
    manage={role === "owner" || role === "admin"}
    contact={{ name: user.name ?? "", email: user.email, company: organization.name, domain: organization.companyDomain ?? "" }}/>;
}
