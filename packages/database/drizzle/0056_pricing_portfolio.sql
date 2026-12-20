-- Workspace inputs are private. They never enter public pricing windows.
CREATE TABLE pricing_portfolios (
  organization_id uuid PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
  revision integer NOT NULL CHECK (revision > 0),
  editor_id uuid NOT NULL,
  confirmed_at timestamptz NOT NULL DEFAULT now(),
  policies jsonb NOT NULL CHECK (jsonb_typeof(policies) = 'array' AND jsonb_array_length(policies) <= 150)
);
--> statement-breakpoint
CREATE TABLE pricing_trials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  author_id uuid NOT NULL,
  capture_id uuid NOT NULL REFERENCES pricing_windows(id),
  policy_key text NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  baseline jsonb NOT NULL,
  measurement jsonb,
  measured_at timestamptz,
  measured_by uuid,
  CONSTRAINT pricing_trials_measured CHECK (
    (measurement IS NULL AND measured_at IS NULL AND measured_by IS NULL)
    OR (measurement IS NOT NULL AND measured_at IS NOT NULL AND measured_by IS NOT NULL
      AND measured_at >= started_at + interval '720 hours')
  ),
  CONSTRAINT pricing_trials_capture_policy UNIQUE (organization_id, capture_id, policy_key)
);
--> statement-breakpoint
CREATE INDEX pricing_trials_history ON pricing_trials (organization_id, started_at, id);
