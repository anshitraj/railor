import { listUserWorkspaces } from "../../../lib/invites";
import { WorkspaceSwitcher } from "../../../components/app/team-panel";
import { redirect } from "next/navigation";
import { requirePageSession } from "../../../lib/auth";
import { hasApprovedBusinessAccess, workspaceSlots } from "../../../lib/workspace-profile";
import { QuickTools, Tools } from "../../../components/app/dashboard/widgets";

export const metadata = { title: "Business workspace" };

export default async function BusinessHome() {
  const { organization, user } = await requirePageSession();
  if (!organization) redirect("/welcome?setup=business");
  if (!hasApprovedBusinessAccess(organization)) {
    const workspaces = await listUserWorkspaces(user.id);
    const businesses = workspaces.filter(hasApprovedBusinessAccess);
    const { business } = workspaceSlots(workspaces);
    if (!businesses.length && business && (business.businessStatus !== null || business.role !== "owner")) {
      return <p>Contact the workspace owner or Railor support to verify {business.name}.</p>;
    }
    if (!businesses.length) redirect("/welcome?setup=business");
    return <div className="mx-auto grid max-w-lg gap-4">
      <h1 className="font-display text-2xl font-semibold">Open your Business workspace</h1>
      <WorkspaceSwitcher workspaces={businesses} currentId={organization.id} />
    </div>;
  }
  return <div className="mx-auto grid max-w-5xl gap-6">
    <header>
      <div className="text-xs font-semibold text-[var(--color-muted)]">Business · {organization.companyDomain}</div>
      <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight">{organization.name}</h1>
    </header>
    <QuickTools />
    <Tools company approvedBusiness />
  </div>;
}
