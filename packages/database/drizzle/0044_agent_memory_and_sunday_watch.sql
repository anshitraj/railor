-- Agent memory (answers, feedback, sourced learnings) and Sunday watches with
-- daily alerts. Additive only: new tables, so it can be applied before the code.
CREATE TABLE IF NOT EXISTS "agent_answers" (
 "id" uuid PRIMARY KEY NOT NULL,
 "organization_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE CASCADE,
 "user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
 "product" text NOT NULL,
 "mode" text NOT NULL,
 "question" text NOT NULL,
 "headline" text NOT NULL,
 "answer" jsonb NOT NULL,
 "used_learning_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
 "vote" text,
 "flagged_wrong" boolean DEFAULT false NOT NULL,
 "feedback_note" text,
 "feedback_at" timestamptz,
 "cost_usd" numeric(10, 4),
 "seconds" numeric(8, 1),
 "created_at" timestamptz DEFAULT now() NOT NULL,
 CONSTRAINT "agent_answers_product_check" CHECK ("product" in ('metabolic','sunday')),
 CONSTRAINT "agent_answers_vote_check" CHECK ("vote" is null or "vote" in ('up','down'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "agent_answers_org_idx" ON "agent_answers" ("organization_id","created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "agent_answers_feedback_idx" ON "agent_answers" ("flagged_wrong","vote","created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "agent_learnings" (
 "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
 "statement_hash" text NOT NULL,
 "statement" text NOT NULL,
 "keys" text[] DEFAULT '{}'::text[] NOT NULL,
 "source_kind" text NOT NULL,
 "source_title" text NOT NULL,
 "source_url" text,
 "source_observed_at" text,
 "excerpt" text NOT NULL,
 "origin_answer_id" uuid REFERENCES "agent_answers"("id") ON DELETE SET NULL,
 "status" text DEFAULT 'active' NOT NULL,
 "confirmations" integer DEFAULT 1 NOT NULL,
 "times_used" integer DEFAULT 0 NOT NULL,
 "expires_at" timestamptz NOT NULL,
 "last_confirmed_at" timestamptz DEFAULT now() NOT NULL,
 "created_at" timestamptz DEFAULT now() NOT NULL,
 CONSTRAINT "agent_learnings_status_check" CHECK ("status" in ('active','rejected'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "agent_learnings_hash_idx" ON "agent_learnings" ("statement_hash");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "agent_learnings_status_idx" ON "agent_learnings" ("status","expires_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sunday_watches" (
 "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
 "organization_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE CASCADE,
 "company_slug" text NOT NULL,
 "company_name" text NOT NULL,
 "rivals" text[] DEFAULT '{}'::text[] NOT NULL,
 "corridors" jsonb DEFAULT '[]'::jsonb NOT NULL,
 "profile" text DEFAULT 'business' NOT NULL,
 "threshold_bps" integer DEFAULT 10 NOT NULL,
 "email_enabled" boolean DEFAULT true NOT NULL,
 "partners" jsonb DEFAULT '[]'::jsonb NOT NULL,
 "created_by" uuid REFERENCES "users"("id") ON DELETE SET NULL,
 "last_run_on" date,
 "created_at" timestamptz DEFAULT now() NOT NULL,
 "updated_at" timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sunday_watches_org_idx" ON "sunday_watches" ("organization_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sunday_alerts" (
 "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
 "watch_id" uuid NOT NULL REFERENCES "sunday_watches"("id") ON DELETE CASCADE,
 "organization_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE CASCADE,
 "observed_on" date NOT NULL,
 "previous_on" date NOT NULL,
 "kind" text NOT NULL,
 "provider_slug" text NOT NULL,
 "provider_name" text NOT NULL,
 "corridor" text NOT NULL,
 "amount" numeric(18, 2) NOT NULL,
 "before_amount" numeric(20, 2),
 "after_amount" numeric(20, 2),
 "delta_bps" integer,
 "headline" text NOT NULL,
 "detail" text NOT NULL,
 "read_at" timestamptz,
 "emailed_at" timestamptz,
 "created_at" timestamptz DEFAULT now() NOT NULL,
 CONSTRAINT "sunday_alerts_kind_check" CHECK ("kind" in ('price_move','new_leader','rank_change'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sunday_alerts_unique_idx" ON "sunday_alerts" ("watch_id","observed_on","kind","provider_slug","corridor","amount");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sunday_alerts_org_idx" ON "sunday_alerts" ("organization_id","created_at");
