import { redirect } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { businessAccessRequests, ensureMigrated, getDb, users } from "@railor/database";
import { requireSession } from "../../../../lib/auth";
import { ProductHeader } from "../../../../components/app/product-ui";
import { BusinessRequestsPanel } from "../../../../components/app/admin/business-requests-panel";

export const dynamic = "force-dynamic";
export const metadata = { title: "Business requests · Admin" };

export default async function AdminBusinessRequestsPage() {
  const session = await requireSession();
  if (!session.user.isAdmin) redirect("/app");

  await ensureMigrated();
  const db = await getDb();
  const rows = await db
    .select({
      id: businessAccessRequests.id,
      organizationId: businessAccessRequests.organizationId,
      workEmail: businessAccessRequests.workEmail,
      companyName: businessAccessRequests.companyName,
      companyDomain: businessAccessRequests.companyDomain,
      domainVerified: businessAccessRequests.domainVerified,
      teamSize: businessAccessRequests.teamSize,
      referralSource: businessAccessRequests.referralSource,
      selectedPlan: businessAccessRequests.selectedPlan,
      note: businessAccessRequests.note,
      status: businessAccessRequests.status,
      reviewNote: businessAccessRequests.reviewNote,
      reviewedAt: businessAccessRequests.reviewedAt,
      createdAt: businessAccessRequests.createdAt,
      accountEmail: users.email,
      accountName: users.name,
    })
    .from(businessAccessRequests)
    .leftJoin(users, eq(businessAccessRequests.userId, users.id))
    .orderBy(desc(businessAccessRequests.createdAt))
    .limit(100);

  return (
    <div className="product-page space-y-7">
      <ProductHeader
        eyebrow="Admin"
        title="Business access requests"
        description="Review DNS-verified company applications. Approving a request unlocks all Company tools for that organization immediately."
      />
      <BusinessRequestsPanel
        initial={rows.map((r) => ({
          ...r,
          reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : null,
          createdAt: r.createdAt.toISOString(),
        }))}
      />
    </div>
  );
}
