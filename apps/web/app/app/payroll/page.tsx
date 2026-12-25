import Link from "next/link";
import { getEntitlement } from "../../../lib/entitlements";
import { monthlyLimits } from "../../../lib/plans";
import { requirePageSession } from "../../../lib/auth";
import { businessReviewContactEmail } from "../../../lib/business-verification";
import { CompanyGate, WorkspaceExample } from "../../../components/app/company-gate";
import { PayrollPricing } from "../../../components/app/payroll-pricing";
import { ProductHeader } from "../../../components/app/product-ui";
import { getReferenceOptions } from "../../../lib/reference";
import { detectRequestCountry } from "../../../lib/ip-country";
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
  const plan = (await getEntitlement(session.organization.id)).plan;
  if (monthlyLimits(plan).payroll === 0) {
    return <div className="product-page space-y-5">
      <ProductHeader eyebrow="Transfer" title="Payroll pricing" description="Business includes four payroll batches per month with up to 50 payouts each." />
      <WorkspaceExample payroll />
      <Link className="underline" href="/app/upgrade">See Business plans</Link>
    </div>;
  }
  const options = await getReferenceOptions();
  const country = session.organization.entityCountry ?? await detectRequestCountry();
  const home = options.currencyByCountry[country ?? ""] ?? "USD";
  return (
    <div className="product-page space-y-7">
      <ProductHeader eyebrow="Transfer" title="Payroll pricing" description="Compare transfer costs for each employee and see how much arrives in their local currency." />
      <PayrollPricing
        defaultCurrency={home}
        defaultCountry={country}
        countries={options.countries.map(({ value, label }) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label))}
        platforms={{ allowed: canConnectPayroll(session), configured: { deel: !!payrollConfig("deel"), remote: !!payrollConfig("remote") } }}
        payslips={{ aiEnabled: geminiConfigured(), sharedDemo: session.user.email === "demo@railor.dev", canUpload: ["owner", "admin", "member"].includes(session.role ?? "") }}
      />
    </div>
  );
}
