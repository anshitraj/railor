import { redirect } from "next/navigation";
import { getSession } from "../../../lib/auth";
import { getEntitlement } from "../../../lib/entitlements";
import { monthlyLimits } from "../../../lib/plans";
import { listInvoices } from "../../../lib/freelancer";
import { countryCurrency } from "../../../lib/price-destination";
import { getReferenceOptions } from "../../../lib/reference";
import { FreelancerWorkspace } from "../../../components/app/freelancer-workspace";
import { geminiConfigured } from "@railor/core";
export const dynamic = "force-dynamic";
export const metadata = { title: "Check your transfer" };
const METHODS = new Set(["local_bank", "wire", "card", "transfer_service"]);
type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function FreelancerPage({ searchParams }: { searchParams: Search }) {
  const session = await getSession();
  if (!session?.organization) redirect("/login");
  const [entitlement, invoices, options, params] = await Promise.all([getEntitlement(session.organization.id), listInvoices(session.organization.id), getReferenceOptions(), searchParams]);
  const entityCountry = session.organization.entityCountry?.trim().toUpperCase() || null;
  const country = entityCountry ?? "US";
  const settlementCurrency = options.currencyByCountry[country] ?? countryCurrency(country) ?? "USD";
  // Context carried over from the public price check. Each value is checked; anything odd is dropped.
  const one = (key: string) => (typeof params[key] === "string" ? (params[key] as string).trim() : "");
  const amount = /^\d{1,9}(\.\d{1,2})?$/.test(one("amount")) && Number(one("amount")) > 0 ? one("amount") : undefined;
  const currency = options.currencies.some((c) => c.value === one("currency").toUpperCase()) ? one("currency").toUpperCase() : undefined;
  const method = METHODS.has(one("method")) ? (one("method") as "local_bank" | "wire" | "card" | "transfer_service") : undefined;
  const prefill = one("from") === "prices" && (amount || currency || method) ? { amount, currency, paymentMethod: method } : null;
  return <FreelancerWorkspace reports={monthlyLimits(entitlement.plan).scans !== 0} initialId={invoices.find(row => row.id === one("invoice"))?.id} initialInvoices={invoices} countries={options.countries.map((c) => ({ value: c.value, label: c.label }))} currencies={options.currencies.map((c) => ({ value: c.value, label: c.label }))} country={country} settlementCurrency={settlementCurrency} canWrite={["owner", "admin", "member"].includes(session.role ?? "")} aiEnabled={monthlyLimits(entitlement.plan).scans !== 0 && geminiConfigured()} sharedDemo={session.user.email === "demo@railor.dev"} prefill={prefill} />;
}
