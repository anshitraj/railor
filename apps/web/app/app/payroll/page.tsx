import { requirePageSession } from "../../../lib/auth";
import { businessReviewContactEmail } from "../../../lib/business-verification";
import { CompanyGate } from "../../../components/app/company-gate";
import { PayrollPricing } from "../../../components/app/payroll-pricing";
import { ProductHeader } from "../../../components/app/product-ui";
import { getReferenceOptions } from "../../../lib/reference";
import { hasCompanyAccess } from "../../../lib/workspace-profile";
import { canConnectPayroll, payrollConfig } from "../../../lib/payroll-oauth";
import { geminiConfigured } from "@railor/core";

export const dynamic = "force-dynamic";
export const metadata = { title: "Payroll pricing" };

export default async function PayrollPage() {
  const session = await requirePageSession();
  if (!session.organization) return null;
  if (!hasCompanyAccess(session.organization, session.user.isAdmin)) {
    return <div className="product-page"><CompanyGate feature="Payroll pricing" next="/app/payroll" contactEmail={businessReviewContactEmail()} /></div>;
  }
  const options = await getReferenceOptions();
  const home = options.currencyByCountry[session.organization.entityCountry ?? ""] ?? "USD";
  return (
    <div className="product-page space-y-7">
      <ProductHeader eyebrow="Transfer" title="Payroll pricing" description="Compare transfer costs for each employee and see how much arrives in their local currency." />
      <PayrollPricing
        defaultCurrency={home}
        platforms={{ allowed: canConnectPayroll(session), configured: { deel: !!payrollConfig("deel"), remote: !!payrollConfig("remote") } }}
        payslips={{ aiEnabled: geminiConfigured(), sharedDemo: session.user.email === "demo@railor.dev", canUpload: ["owner", "admin", "member"].includes(session.role ?? "") }}
      />
    </div>
  );
}
