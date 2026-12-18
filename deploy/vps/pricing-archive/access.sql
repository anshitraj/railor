-- Run in one transaction as the application table owner. The login has no
-- direct rights to application tables. Enable the retention grant separately.
CREATE SCHEMA IF NOT EXISTS railor_archive;
REVOKE ALL ON SCHEMA railor_archive FROM PUBLIC;
GRANT USAGE ON SCHEMA railor_archive TO railor_archive;

CREATE OR REPLACE VIEW railor_archive.raw WITH (security_barrier=true) AS
SELECT s.id, s.fetched_at < now() - interval '48 hours' AND NOT EXISTS
  (SELECT FROM public.evidence e WHERE e.snapshot_id=s.id) AS eligible,
  row_to_json(s)::text AS body
FROM public.source_snapshots s JOIN public.source_documents d ON d.id=s.source_document_id
WHERE d.parser='public_calculator_quote' AND s.raw_payload->>'kind'='public_calculator_quote'
  AND s.storage_path IS NULL AND s.extracted_text IS NULL;

-- Keep the two most recently priced days even for dormant Sunday Watch corridors.
CREATE OR REPLACE VIEW railor_archive.quotes WITH (security_barrier=true) AS
SELECT q.id, CASE WHEN q.observed_on < current_date - 89 AND q.observed_at < now()-interval '48 hours'
  THEN EXISTS (
    SELECT 1 FROM public.quote_snapshots n
    WHERE (n.source_currency,n.destination_currency,n.profile) =
          (q.source_currency,q.destination_currency,q.profile)
      AND n.observed_on > q.observed_on GROUP BY n.observed_on LIMIT 1 OFFSET 1
  ) ELSE false END AS eligible, row_to_json(q)::text AS body
FROM public.quote_snapshots q;

CREATE OR REPLACE VIEW railor_archive.capacity AS
SELECT sum(pg_database_size(datname))::bigint AS used_bytes,
       pg_size_bytes(current_setting('neon.max_cluster_size')) AS limit_bytes
FROM pg_database WHERE has_database_privilege(datname, 'CONNECT');
GRANT SELECT ON railor_archive.raw, railor_archive.quotes, railor_archive.capacity TO railor_archive;

CREATE OR REPLACE FUNCTION railor_archive.retire(kind text, ids uuid[], hashes text[])
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp SET timezone = 'UTC' SET datestyle='ISO, YMD'
AS $$
DECLARE removed integer;
BEGIN
  IF cardinality(ids) NOT BETWEEN 1 AND 500 OR cardinality(ids) IS DISTINCT FROM cardinality(hashes)
    THEN RAISE EXCEPTION 'invalid archive batch'; END IF;
  IF kind = 'raw' THEN
    DELETE FROM public.source_snapshots s
    USING unnest(ids,hashes) AS b(id,digest), public.source_documents d
    WHERE s.id=b.id AND s.source_document_id=d.id AND d.parser='public_calculator_quote'
      AND s.raw_payload->>'kind'='public_calculator_quote'
      AND s.storage_path IS NULL AND s.extracted_text IS NULL
      AND s.fetched_at < now()-interval '48 hours'
      AND NOT EXISTS (SELECT FROM public.evidence e WHERE e.snapshot_id=s.id)
      AND encode(sha256(convert_to(row_to_json(s)::text,'UTF8')),'hex')=b.digest;
  ELSIF kind = 'quotes' THEN
    DELETE FROM public.quote_snapshots q
    USING unnest(ids,hashes) AS b(id,digest)
    WHERE q.id=b.id AND q.observed_on < current_date - 89 AND q.observed_at < now()-interval '48 hours'
      AND EXISTS (SELECT 1 FROM public.quote_snapshots n
        WHERE (n.source_currency,n.destination_currency,n.profile) =
              (q.source_currency,q.destination_currency,q.profile)
          AND n.observed_on > q.observed_on GROUP BY n.observed_on LIMIT 1 OFFSET 1)
      AND encode(sha256(convert_to(row_to_json(q)::text,'UTF8')),'hex')=b.digest;
  ELSE RAISE EXCEPTION 'invalid archive kind';
  END IF;
  GET DIAGNOSTICS removed = ROW_COUNT;
  RETURN removed;
END $$;
REVOKE ALL ON FUNCTION railor_archive.retire(text,uuid[],text[]) FROM PUBLIC, railor_archive;
