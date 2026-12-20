# Production database releases

The web service, schema job, ingestion and recovery jobs use Cloud SQL PostgreSQL
through a Cloud Run socket. Local development uses PGlite or a local Postgres.
Keep production passwords and database URLs out of repository files, GitHub
secrets, shell history, build arguments and logs.

## Normal releases

- Deploy web changes through **Deploy web to Cloud Run**. The workflow checks the
  current secret reference and SQL mount, stages the revision with no traffic,
  checks the template again and then moves traffic. An invalid binding stops
  deployment. Restore application code by redeploying a known good image with
  current SQL settings. Do not restore a revision from before the database move.
- For database changes, inspect the SQL first. Use **Controlled production
  migration** on main in **dry-run** mode. Read the pending names in the
  `railor-schema` execution logs. A dry run never applies DDL. Verify the most
  recent backup, the recovery plan and compatibility with the serving revision.
  Select **apply** only when ready. The job checks the database and role, runs
  migrations once with automatic retries disabled and verifies the journal.
  Check row counts for affected tables and application readiness afterwards.
- For ingestion, use `scripts/deploy-gcp.py` with the production project and
  region. It binds the worker secret, independent of any local database. Use
  `--execute` to run the smoke crawl and enable the schedule. Running the
  provisioning script without that flag may pause the schedule.
- Check the weekly recovery export, daily backups, point-in-time recovery and
  separate VPS archive after a database move. Keep pricing retention copy-only.
  Restore backups into an isolated database and verify counts before any cutover.

## Bootstrap or repair

Provision Cloud SQL, grants, the authenticated connector and Secret Manager
references before setup. The web and schema runtime use `railor-gcp-app`.
Ingestion uses `railor-gcp-worker`. Recovery uses `railor-gcp-backup-reader`.
Each runtime needs Cloud SQL Client on the intended instance and access to its
own secret. The worker may update only the source tracking columns. Preserve the
backup reader grants on newly created tables and sequences.

The schema job uses the existing web runtime identity. The main-branch GitHub
deployer updates this job through Workload Identity Federation. It receives
no database URL. Build a pinned image and provision the job once from the
repository root using an authorized operator account.

```sh
repo="$REGION-docker.pkg.dev/$PROJECT/railor/schema"
gcloud builds submit --config deploy/gcp/migrate-build.yaml --project "$PROJECT" \
  --region "$BUILD_REGION" --substitutions "_IMAGE=$repo:$GIT_SHA" .
python scripts/setup-schema-job.py "$PROJECT" "$REGION" "$repo@$DIGEST"
python scripts/cloudsql_release.py railor-schema "$PROJECT" "$REGION"
gcloud run jobs execute railor-schema --project "$PROJECT" --region "$REGION" --wait
```

Use a clean checkout for builds. Set `DIGEST` to the complete sha256 digest from
the build. The setup script leaves existing job images unchanged. Re-run the
controlled workflow to roll out a new migration image. Never re-enable a retired
database credential to resolve a release error.
