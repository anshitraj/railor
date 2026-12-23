# Protect Railor data

Treat Railor's live records and historical pricing as irreplaceable. Keep
production data, database credentials, private configuration and backups out
of Git, logs and test fixtures. Use synthetic records for tests.

For changes to pricing storage, start with the
[archive runbook](deploy/vps/pricing-archive/README.md). Preserve live reads,
evidence links, daily prices and prior revisions. Keep the VPS archive and
off-site recovery copy separate. Before removing any source records, verify
the exact versions against both copies, restore the backup and recheck
eligibility. Stop cleanup on any mismatch or missing backup.

Use read-only production checks by default. For migrations, preserve a tested
recovery path and verify record counts and application health afterwards.
