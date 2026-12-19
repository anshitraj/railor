CREATE TABLE pricing_source_runs (
  day text PRIMARY KEY,
  started_at timestamptz NOT NULL DEFAULT now(),
  requested integer NOT NULL CHECK (requested BETWEEN 1 AND 10)
);
--> statement-breakpoint
CREATE TABLE pricing_source_reads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  day text NOT NULL REFERENCES pricing_source_runs(day),
  url text NOT NULL,
  checked_at timestamptz NOT NULL,
  reading jsonb NOT NULL,
  CONSTRAINT pricing_source_once UNIQUE(day,url)
);
--> statement-breakpoint
CREATE INDEX pricing_source_history ON pricing_source_reads(url,checked_at);
