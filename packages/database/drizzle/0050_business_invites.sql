-- Existing invitations keep their feature, code, expiry and redemption state.
ALTER TABLE "feature_invites"
  DROP CONSTRAINT IF EXISTS "feature_invites_feature_check",
  ADD CONSTRAINT "feature_invites_feature_check" CHECK ("feature" IN ('sunday', 'business'));
