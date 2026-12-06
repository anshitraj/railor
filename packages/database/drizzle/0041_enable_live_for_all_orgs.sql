-- Enable live workspace access by default and backfill existing organizations with safe default limits.
ALTER TABLE "org_payment_settings" ALTER COLUMN "live_enabled" SET DEFAULT true;
--> statement-breakpoint
INSERT INTO "org_payment_settings" (
	"organization_id",
	"live_enabled",
	"live_enabled_at",
	"live_note",
	"max_payment_amount",
	"daily_payment_amount",
	"updated_at"
)
SELECT
	"id",
	true,
	now(),
	'Enabled for all workspaces',
	'10000',
	'100000',
	now()
FROM "organizations"
ON CONFLICT ("organization_id") DO UPDATE
SET
	"live_enabled" = true,
	"live_enabled_at" = COALESCE("org_payment_settings"."live_enabled_at", now()),
	"live_note" = COALESCE(NULLIF("org_payment_settings"."live_note", ''), 'Enabled for all workspaces'),
	"max_payment_amount" = COALESCE("org_payment_settings"."max_payment_amount", '10000'),
	"daily_payment_amount" = COALESCE("org_payment_settings"."daily_payment_amount", '100000'),
	"updated_at" = now()
WHERE "org_payment_settings"."live_enabled" = false;
