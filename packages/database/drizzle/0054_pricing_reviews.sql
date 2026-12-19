CREATE TABLE pricing_reviews (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  author_id uuid NOT NULL,
  capture_id uuid NOT NULL REFERENCES pricing_windows(id),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  provider text NOT NULL,
  action text NOT NULL,
  rationale text NOT NULL,
  assumptions jsonb NOT NULL,
  summary jsonb NOT NULL,
  reviewer_id uuid,
  outcome text,
  reviewed_at timestamptz,
  comment text,
  CONSTRAINT pricing_reviews_separation CHECK (
    (reviewer_id IS NULL AND outcome IS NULL AND reviewed_at IS NULL AND comment IS NULL)
    OR (reviewer_id IS NOT NULL AND reviewer_id <> author_id AND reviewed_at IS NOT NULL
      AND comment IS NOT NULL AND outcome IS NOT NULL AND outcome IN ('Approved','Declined'))
  )
);
--> statement-breakpoint
CREATE INDEX pricing_reviews_queue ON pricing_reviews (organization_id,submitted_at,id);
