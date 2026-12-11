import { requireSession } from "../../../lib/auth";
import { businessReviewContactEmail } from "../../../lib/business-verification";
import { CompanyGate } from "../../../components/app/company-gate";
import { PaymentAudit } from "../../../components/app/payment-audit";
import { ProductHeader } from "../../../components/app/product-ui";
import { hasCompanyAccess } from "../../../lib/workspace-profile";

export const dynamic = "force-dynamic";
export const metadata = { title: "Payment audit" };

export default async function AuditPage() {
  const session = await requireSession();
  if (!session.organization) return null;
  if (!hasCompanyAccess(session.organization, session.user.isAdmin)) {
    return <div className="product-page"><CompanyGate feature="Payment audit" next="/app/audit" contactEmail={businessReviewContactEmail()} /></div>;
  }
  return (
    <div className="product-page space-y-7">
      <ProductHeader eyebrow="Business" title="Payment audit" description="Match your provider’s payouts to what reached your bank." />
      <PaymentAudit />
    </div>
  );
}
