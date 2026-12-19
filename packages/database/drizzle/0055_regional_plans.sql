-- Additive. Existing orders and subscriptions were priced in USD.
ALTER TYPE entitlement_plan ADD VALUE IF NOT EXISTS 'freelancer';
--> statement-breakpoint
ALTER TABLE billing_checkouts
  ADD COLUMN trial boolean NOT NULL DEFAULT false,
  ADD CONSTRAINT billing_trial_check CHECK (NOT trial OR (provider = 'dodo' AND purpose = 'plan' AND plan IN ('plus','freelancer'))),
  ADD COLUMN currency text NOT NULL DEFAULT 'USD',
  ADD CONSTRAINT billing_checkouts_currency_check CHECK (currency = 'USD' OR (currency = 'INR' AND provider = 'dodo' AND purpose = 'plan' AND plan IN ('plus','freelancer'))),
  DROP CONSTRAINT billing_checkouts_plan_check,
  ADD CONSTRAINT billing_checkouts_plan_check CHECK ((purpose = 'plan') = (plan IS NOT NULL) AND (plan IS NULL OR plan IN ('plus','freelancer','pro','business','scale')));
--> statement-breakpoint
ALTER TABLE billing_subscriptions
  ADD COLUMN trial_ends_at timestamptz,
  ADD COLUMN currency text NOT NULL DEFAULT 'USD',
  ADD CONSTRAINT billing_subscriptions_currency_check CHECK (currency = 'USD' OR (currency = 'INR' AND provider = 'dodo' AND plan IN ('plus','freelancer'))),
  DROP CONSTRAINT billing_subscriptions_plan_check,
  ADD CONSTRAINT billing_subscriptions_plan_check CHECK (plan IN ('plus','freelancer','pro','business','scale'));
--> statement-breakpoint
CREATE UNIQUE INDEX billing_trial_user ON billing_checkouts(user_id) WHERE trial AND status <> 'failed';
--> statement-breakpoint
CREATE UNIQUE INDEX billing_trial_org ON billing_checkouts(organization_id) WHERE trial AND status <> 'failed';
