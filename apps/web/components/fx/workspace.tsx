import { requirePageSession } from "../../lib/auth";
import { listSavedPairsWithAlerts } from "../../lib/rate-alerts";
import { getEntitlement } from "../../lib/entitlements";
import { CompanyGate } from "../app/company-gate";
import { canEditFxMonitor, hasApprovedBusinessAccess } from "../../lib/workspace-profile";
import { FxDesk } from "./desk";

export async function FxWorkspace({ mode }: { mode: "monitor" | "intelligence" }) {
  const { organization, user, role } = await requirePageSession();
  if (!organization) return null;
  const business = hasApprovedBusinessAccess(organization);
  if (mode === "monitor" && !business) return <CompanyGate feature="FX monitor" next="/app/fx" />;
  const [pairs, entitlement] = await Promise.all([
    mode === "monitor" ? listSavedPairsWithAlerts(organization.id, user.id, true) : [],
    getEntitlement(organization.id)
  ]);
  return <FxDesk mode={mode} business={business} initial={pairs.filter(p => p.fxMonitor)} plan={entitlement.plan}
    email={user.email} canEdit={canEditFxMonitor(organization, role)}/>;
}
