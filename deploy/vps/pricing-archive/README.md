# Railor pricing archive

Production uses Neon for accounts, billing, operational evidence and current prices.
The VPS keeps long-term public pricing in /var/lib/railor-archive/pricing.sqlite.
The archive never needs to listen on a network port. Jobs use a dedicated login over
verified TLS. No changes to web or worker connection strings are required.

## Retention

* Every day at 04:35 and 16:35 UTC (plus up to five minutes of jitter), scan both
  views. Compare SHA-256 of PostgreSQL's exact row JSON, including IDs, timestamps
  and decimal strings. Copy changed versions even on old dates. Same-day upserts
  between scans may replace intermediate prices before the archive sees them.
* Write gzip JSON Lines packs to the private Google Cloud Storage bucket
  `gs://<project-id>-railor-pricing-archive/pricing/v1/`.
  Object names include a digest of the uncompressed bytes. The VM has creator and
  viewer access only. Uploads use a create-only precondition. There is no expiry.
  The bucket and VM share a project. Protect project owner access.
* Import the same bytes into SQLite. The primary key includes the digest so that
  revisions coexist. Before each retirement, re-download and restore all affected
  packs into a separate SQLite file and compare contents. On Sunday morning
  repeat this for all local packs. Leave 12 GiB free on the shared disk.
* Only the matching public calculator parser and JSON kind without stored files,
  extracted text or evidence links qualify after 48 hours. Keep 90 UTC days of
  normalized prices, all recently observed prices, and the latest two distinct
  days per corridor/profile for Sunday Watch. Review these rules before expanding
  product lookback periods or changing document types.
* The function compares exact row digests and eligibility again at deletion.
  Each call affects at most 500 rows in its own transaction. A failure stops
  further cleanup. Already completed batches remain in both archives.
  Normal PostgreSQL vacuum makes freed space available to future inserts.
  Avoid a blocking table rewrite during production traffic.

## Operations

Check the timer, job and storage from the server:

```sh
sudo systemctl list-timers railor-pricing-archive.timer
sudo journalctl -u railor-pricing-archive.service -n 40 --no-pager
sudo du -sh /var/lib/railor-archive
df -h /var/lib/railor-archive
```

Production Cloud Monitoring uses the existing Railor ingestion notification
channel for failures, missing completion over 22 hours and 70% / 85% database
usage. The job checks PostgreSQL database bytes against neon.max_cluster_size.
Check Neon separately for branch usage, compute and transfer quotas. A host
snapshot alone is insufficient because the boot disk follows the VM lifecycle.

Pause and fence cleanup before repairs. Stop the timer first and wait for a
running job to finish, or stop the service as well. Revoking execute on the
function prevents any further retirement even if a timer is re-enabled.

```sh
sudo systemctl disable --now railor-pricing-archive.timer
sudo systemctl stop railor-pricing-archive.service
```

```sql
REVOKE EXECUTE ON FUNCTION railor_archive.retire(text,uuid[],text[]) FROM railor_archive;
```

## Recovery

Run from the state directory with enough room for a second copy, using an
identity with object viewer access. Use a new filename. Keep the existing
archive untouched until review is complete.

```sh
cd /var/lib/railor-archive
sudo -u railor-archive python3 -B /opt/railor-archive/archive.py --restore recovered.sqlite
```

The restore reads every page of the object listing, validates the pack name,
gzip and hashes, deduplicates version keys and checks SQLite integrity. Compare
per-day counts and hashes against the original where available. With the job
stopped, preserve the original file under a different name, then install the
verified replacement as pricing.sqlite owned by railor-archive with mode 0600.
Run a copy-only check before resuming the schedule. On a completely new VM,
install the dependencies below and re-establish the restricted role credential.

Read archived quotes using SQLite in read-only mode. Keep the original body
bytes for exact numeric precision. Multiple versions of a quote can exist.
For a PostgreSQL recovery, load selected bodies into an isolated staging table
with json_populate_record, verify foreign keys and compare overlapping versions
before merging. Never bulk overwrite newer live prices.

```sql
SELECT day, provider, count(DISTINCT id) AS quotes
FROM history WHERE kind='quotes'
GROUP BY day, provider ORDER BY day DESC LIMIT 25;
```

## Provisioning and updates

Use Python 3.11+, python3-requests and python3-psycopg2 on Debian. Create a
system user and group railor-archive without a login shell. Place archive.py
and store.py under /opt/railor-archive as root. Put the Google Cloud project ID
in /opt/railor-archive/project-id, owned by root and readable by the service.
Verify the intended backup bucket before enabling retirement. Install both units under
/etc/systemd/system. Store only the dedicated direct connection URI with
sslmode=verify-full and channel_binding=require in /etc/railor-archive/db,
owned by root, mode 0600. The service reads it through systemd credentials.
Use a private bucket with public access prevention and no automatic expiry.
The VM also needs log writer permission.

Create a non-inheriting login railor_archive without administrative privileges.
Install the supporting index outside a transaction, then apply access.sql
in one owner transaction. This deliberately disables cleanup until verified.

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS evidence_snapshot_archive_idx
  ON public.evidence(snapshot_id) WHERE snapshot_id IS NOT NULL;
```

```sh
sudo systemctl daemon-reload
sudo systemd-run --wait --pipe -p User=railor-archive -p StateDirectory=railor-archive \
  -p WorkingDirectory=/var/lib/railor-archive -p LoadCredential=db:/etc/railor-archive/db \
  /usr/bin/python3 -Bu /opt/railor-archive/archive.py --full
```

After verifying both copies, enable the narrow retirement function as the owner.

```sql
GRANT EXECUTE ON FUNCTION railor_archive.retire(text,uuid[],text[]) TO railor_archive;
```

```sh
sudo systemctl start railor-pricing-archive.service
sudo systemctl enable --now railor-pricing-archive.timer
```

Run test_archive.py for corruption and recovery checks. Its PostgreSQL test
requires ARCHIVE_TEST_PORT for a disposable local database with a testonly
administrator. It creates its own empty fixtures in a rolled-back transaction.
