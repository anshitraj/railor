import type { BillingPlan } from "@railor/database";
import { offerFor, type PlanCurrency } from "@railor/database/catalog";
import { planName } from "../plans";
import type { MailMessage } from "../mail";
import { details, transaction } from "./transaction";

export interface PlanConfirmation {
  to: string;
  workspace: string;
  plan: BillingPlan;
  currency: PlanCurrency;
  amountCents: number;
  chargeCents: number | null;
  periodEnd: Date;
  trial: boolean;
  renews: boolean;
  prepaid: boolean;
  billingUrl: string;
}

export function createPlanActiveEmail(input: PlanConfirmation): MailMessage {
  const { to, workspace, plan, currency, trial, renews, prepaid, billingUrl } = input;
  const name = planName(plan);
  const title = trial ? `Your ${name} trial is active` : `Welcome to Railor ${name}`;
  const intro = trial ? `Your trial has started in ${workspace}.` : `Your plan is now active in ${workspace}.`;
  const date = input.periodEnd.toLocaleDateString("en-GB", {
    day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
    ...(trial ? { hour: "2-digit", minute: "2-digit", timeZoneName: "short" } : {}),
  });
  const price = (minor: number) => prepaid ? (minor / 100).toFixed(2) + " USDC"
    : new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", { style: "currency", currency }).format(minor / 100);
  const rows: [string, string][] = [];
  if (!trial || renews) {
    rows.push([trial ? "After trial" : prepaid ? "One month" : "Monthly price", price(input.amountCents) + (trial ? " / month" : "")]);
  }
  if (!trial && input.chargeCents != null && input.chargeCents !== input.amountCents) {
    rows.push(["After discount", price(input.chargeCents)]);
  }
  const credits = offerFor(plan, currency).credits;
  if (!trial && credits) rows.push(["Plan credits", credits.toLocaleString("en-US") + " credits"]);
  rows.push([trial ? "Trial ends" : renews ? "Next billing date" : "Access until", date]);
  const note = renews ? (trial
    ? "Your paid plan starts automatically when the trial ends. Cancel before then to avoid a charge."
    : "Your plan renews monthly. You can turn off renewal in Wallet.") + " Prices exclude applicable taxes."
    : "This plan won’t renew automatically.";
  return {
    to, subject: trial ? `Your Railor ${name} trial is active` : `Your Railor ${name} plan is active`,
    text: [title, intro, ...rows.map(([k, v]) => k + ": " + v), note, "View plan and billing: " + billingUrl].join("\n\n"),
    ...transaction({ section: "Plan confirmation", title, intro, bodyHtml: details(rows),
      action: { label: "View plan and billing", url: billingUrl }, note }),
  };
}
