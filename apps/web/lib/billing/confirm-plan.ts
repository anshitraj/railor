import "server-only";
import { eq } from "drizzle-orm";
import { organizations, settleBillingCheckout, users } from "@railor/database";
import { createPlanActiveEmail } from "../emails/plan-active";
import { sendMail, smtpConfigured } from "../mail";
import { appOrigin } from "../security";

// Only the winner of the atomic checkout settlement can send the confirmation.
// Do not hold a transaction open across SMTP or fail a purchase if email is down.
export async function settleAndNotify(
  db: Parameters<typeof settleBillingCheckout>[0],
  input: Parameters<typeof settleBillingCheckout>[1],
  providerTrial = false,
) {
  const result = await settleBillingCheckout(db, input);
  if (!result.settled || !result.plan?.applied || input.effect.kind === "top_up") return;
  const { checkout, plan } = result;
  const sub = input.effect.kind === "subscription" ? input.effect.subscription : null;
  if (checkout.testMode || sub?.testMode || !checkout.userId || checkout.purpose !== "plan") return;
  // The entitlement may include a grace period. Only the provider knows the billing date.
  const periodEnd = sub ? sub.trialEndsAt ?? sub.currentPeriodEnd : plan.validUntil;
  if (!periodEnd || periodEnd <= (input.now ?? new Date())) return;
  try {
    if (!smtpConfigured()) return;
    const [recipient] = await db.select({ email: users.email, workspace: organizations.name })
      .from(users).innerJoin(organizations, eq(organizations.id, checkout.organizationId))
      .where(eq(users.id, checkout.userId)).limit(1);
    if (!recipient?.email) return;
    const delivery = await sendMail(createPlanActiveEmail({
      to: recipient.email, workspace: recipient.workspace, plan: plan.plan,
      currency: checkout.currency, amountCents: checkout.amountCents, chargeCents: checkout.chargeCents,
      trial: checkout.trial || providerTrial, renews: !!sub && !sub.cancelAtPeriodEnd,
      prepaid: !sub, periodEnd, billingUrl: new URL("/app/wallet", appOrigin()).href,
    }));
    if (!delivery.sent) console.warn("[billing] Plan confirmation was not delivered");
  } catch {
    console.warn("[billing] Plan confirmation could not be sent");
  }
}
