import "server-only";
import { headers } from "next/headers";
import type { PlanCurrency } from "@railor/database/catalog";

// Trust exactly the country header overwritten by the deployment edge. Generic
// browser-supplied geo hints are fine for suggestions, never for billing.
export async function billingRegion(): Promise<PlanCurrency> {
  const header = process.env.BILLING_COUNTRY_HEADER?.trim().toLowerCase()
    || (process.env.VERCEL ? "x-vercel-ip-country" : "x-country-code");
  try {
    return (await headers()).get(header)?.trim().toUpperCase() === "IN" ? "INR" : "USD";
  } catch {
    return "USD";
  }
}
