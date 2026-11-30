-- Provider news alerts. The scheduled news scan writes drafts here; an operator
-- approves one before it is shown beside a provider's price. Both tables are new,
-- so the code that is running now ignores them and this can be applied first.
CREATE TABLE "provider_alerts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider_slug" text NOT NULL,
	"provider_name" text NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"severity" text NOT NULL,
	"kind" text NOT NULL,
	"label" text NOT NULL,
	"title" text NOT NULL,
	"regime" text NOT NULL,
	"detail" text NOT NULL,
	"extra" text,
	"currencies" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"countries" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"source_label" text NOT NULL,
	"source_url" text NOT NULL,
	"sources" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"fingerprint" text NOT NULL,
	"confidence" integer DEFAULT 0 NOT NULL,
	"event_date" date,
	"found_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "provider_alerts_status_check" CHECK (status in ('draft','live','dismissed','resolved')),
	CONSTRAINT "provider_alerts_severity_check" CHECK (severity in ('alert','caution')),
	CONSTRAINT "provider_alerts_kind_check" CHECK (kind in ('regulatory_action','outage','shutdown','license','fee_change','other'))
);
--> statement-breakpoint
ALTER TABLE "provider_alerts" ADD CONSTRAINT "provider_alerts_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "provider_alerts_fingerprint_idx" ON "provider_alerts" USING btree ("fingerprint");
--> statement-breakpoint
CREATE INDEX "provider_alerts_status_idx" ON "provider_alerts" USING btree ("status","provider_slug");
--> statement-breakpoint
CREATE TABLE "provider_news_items" (
	"url" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"published_at" timestamp with time zone,
	"provider_slug" text,
	"alert_id" uuid,
	"relevant" boolean DEFAULT false NOT NULL,
	"seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "provider_news_items" ADD CONSTRAINT "provider_news_items_alert_id_provider_alerts_id_fk" FOREIGN KEY ("alert_id") REFERENCES "public"."provider_alerts"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "provider_news_items_seen_idx" ON "provider_news_items" USING btree ("seen_at");
