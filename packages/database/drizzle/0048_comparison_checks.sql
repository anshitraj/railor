-- One short-lived browser-generated id per deliberate comparison, never per person.
CREATE TABLE IF NOT EXISTS "comparison_checks" (
  "id" uuid PRIMARY KEY NOT NULL,
  "visitor" text NOT NULL,
  "pair" text NOT NULL,
  "signed_in" boolean NOT NULL,
  "stage" integer NOT NULL,
  "outcome" text NOT NULL,
  "provider" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "comparison_checks_created_idx" ON "comparison_checks" ("created_at");
