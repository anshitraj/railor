-- Existing email-only grants need a new invitation before they can unlock Sunday.
ALTER TABLE "feature_invites"
  ADD COLUMN "code_hash" text,
  ADD COLUMN "code_expires_at" timestamptz,
  ADD COLUMN "redeemed_at" timestamptz,
  ADD COLUMN "redeemed_by" uuid REFERENCES "users"("id") ON DELETE SET NULL;
