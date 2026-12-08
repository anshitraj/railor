-- The Scale plan. Additive: one enum value and two wider checks, so it can be
-- applied before the code that sells it is deployed.
ALTER TYPE "entitlement_plan" ADD VALUE IF NOT EXISTS 'scale';
--> statement-breakpoint
ALTER TABLE "billing_checkouts" DROP CONSTRAINT "billing_checkouts_plan_check";
--> statement-breakpoint
ALTER TABLE "billing_checkouts" ADD CONSTRAINT "billing_checkouts_plan_check" CHECK (("purpose" = 'plan') = ("plan" is not null) and ("plan" is null or "plan" in ('plus','pro','business','scale')));
--> statement-breakpoint
ALTER TABLE "billing_subscriptions" DROP CONSTRAINT "billing_subscriptions_plan_check";
--> statement-breakpoint
ALTER TABLE "billing_subscriptions" ADD CONSTRAINT "billing_subscriptions_plan_check" CHECK ("plan" in ('plus','pro','business','scale'));
