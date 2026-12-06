-- Add verified company metadata & admin approval queue for Business accounts.
ALTER TABLE "organizations" ADD COLUMN IF NOT EXISTS "company_domain" text;
--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN IF NOT EXISTS "team_size" text;
--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN IF NOT EXISTS "business_status" text;
--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN IF NOT EXISTS "business_approved_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN IF NOT EXISTS "business_approved_by" uuid REFERENCES "users"("id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "business_access_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE cascade,
	"user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
	"work_email" text NOT NULL,
	"company_name" text NOT NULL,
	"company_domain" text NOT NULL,
	"domain_verified" boolean DEFAULT false NOT NULL,
	"team_size" text NOT NULL,
	"referral_source" text,
	"selected_plan" text DEFAULT 'free' NOT NULL,
	"note" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"reviewed_by" uuid REFERENCES "users"("id"),
	"reviewed_at" timestamp with time zone,
	"review_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "business_access_requests_org_idx" ON "business_access_requests" USING btree ("organization_id","created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "business_access_requests_status_idx" ON "business_access_requests" USING btree ("status","created_at");
