-- Independent hourly captures. Do not backfill daily rows with invented precision.
CREATE TABLE pricing_windows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  route_key text NOT NULL,
  slot timestamptz NOT NULL,
  captured_at timestamptz NOT NULL,
  payload jsonb NOT NULL,
  signals jsonb NOT NULL,
  CONSTRAINT pricing_windows_route_slot UNIQUE(route_key,slot)
);
--> statement-breakpoint
CREATE INDEX pricing_windows_clock ON pricing_windows(slot);
--> statement-breakpoint
CREATE INDEX pricing_windows_captured ON pricing_windows(captured_at);
