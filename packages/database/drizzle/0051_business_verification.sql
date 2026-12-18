-- A single, replaceable verification in progress per signed-in user.
CREATE TABLE "business_verifications" (
  "user_id" uuid PRIMARY KEY REFERENCES "users"("id") ON DELETE CASCADE,
  "work_email" text NOT NULL,
  "challenge" uuid DEFAULT gen_random_uuid() NOT NULL,
  "code_hash" text,
  "attempts" integer DEFAULT 0 NOT NULL,
  "expires_at" timestamptz NOT NULL,
  "email_verified_at" timestamptz,
  "domain_verified_at" timestamptz
);
