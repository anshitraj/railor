-- A rate alert can now watch for a rate target as well as, or instead of, sending a digest.
-- The mode lives in the existing "frequency" column: the digest (daily, weekly, smart or none),
-- optionally followed by ":target" when a rate target is set (its amount is in "target_amount").
-- This only widens what the column accepts, so the code that is running now keeps working
-- while this is applied, and it can be applied before the new code is deployed.
ALTER TABLE "rate_alerts" DROP CONSTRAINT "rate_alerts_frequency_check";
--> statement-breakpoint
ALTER TABLE "rate_alerts" ADD CONSTRAINT "rate_alerts_frequency_check" CHECK ("frequency" ~ '^(daily|weekly|smart|none)(:target)?$');
