-- Cards move to Creem, and some features open by invitation. Additive only, so
-- it can be applied before the code that needs it is deployed.
ALTER TABLE "billing_checkouts" DROP CONSTRAINT "billing_checkouts_provider_check";
--> statement-breakpoint
ALTER TABLE "billing_checkouts" ADD CONSTRAINT "billing_checkouts_provider_check" CHECK ("provider" in ('creem','dodo','arcpay'));
--> statement-breakpoint
ALTER TABLE "billing_subscriptions" DROP CONSTRAINT "billing_subscriptions_provider_check";
--> statement-breakpoint
ALTER TABLE "billing_subscriptions" ADD CONSTRAINT "billing_subscriptions_provider_check" CHECK ("provider" in ('creem','dodo'));
--> statement-breakpoint
ALTER TABLE "discount_codes" ADD COLUMN IF NOT EXISTS "creem_discount_id" text;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "feature_invites" (
 "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
 "feature" text NOT NULL,
 "email" text NOT NULL,
 "company_name" text NOT NULL,
 "invited_by" uuid REFERENCES "users"("id") ON DELETE SET NULL,
 "revoked_at" timestamptz,
 "created_at" timestamptz DEFAULT now() NOT NULL,
 "updated_at" timestamptz DEFAULT now() NOT NULL,
 CONSTRAINT "feature_invites_feature_check" CHECK ("feature" in ('sunday')),
 CONSTRAINT "feature_invites_email_check" CHECK ("email" = lower("email"))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "feature_invites_feature_email_idx" ON "feature_invites" ("feature","email");
