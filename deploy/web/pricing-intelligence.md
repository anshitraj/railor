# Intraday pricing operations

## Scope

Migration 0052 adds an independent pricing_windows table. Migration 0053 adds
pricing_source_runs and pricing_source_reads for separate public fee page reviews.
Migration 0054 adds pricing_reviews for proposals explicitly shared with teammates.
The existing daily snapshots,
evidence and archive stay in place. Read the private archive runbook at `deploy/vps/pricing-archive/README.md`
before changing persistence. The existing archive covers the existing views only.
The intraday table has no retirement policy. Keep it in database backups and budget
storage separately. Never send these rows to the daily archive cleanup function.

The hourly job at five minutes past the UTC hour runs the exact outbound requests in
apps/web/lib/collection-plan.ts. It starts with eight hourly transactions across
USD → INR, GBP → INR, USD → EUR and USD → MXN. Both consumer and business use
1,000 units of the sending currency. The other 126 transactions rotate across
six hourly batches. They include 200 consumer and 10,000 business tickets on
the four priority pairs. The plan totals 696 transaction checks per UTC day.
Each check can contact several calculators. Check upstream permissions, quotas,
request time and database headroom before enabling the job. This is a schedule,
never a guarantee of quotes. Jobs request local bank funding. The reported
pay-in and payout reflect the actual evidence returned.

## Release and recovery

1. Before migrating, take a recoverable database backup and verify a restore in
   isolation. Record counts for quote_snapshots, source_snapshots and evidence.
   Pause writers during a count comparison or use a fixed historical cutoff.
   Check the applied journal. Apply missing migrations in order through 0054. Follow the
   standard database migration process, then verify the original counts,
   schema, new unique key, entry count and application health.
2. Deploy the web release before enabling the new Scheduler entry in crons.json.
   Use the existing authenticated scheduler mechanism. Keep the cron credential
   outside the repo and logs. The route rejects anonymous requests. It never
   opens connected accounts and disables paid warming. A failed or skipped
   task can be retried within the same hour. Saved slots are immutable.
3. Check the scheduled aggregate response. A 503 denotes an operational failure,
   skipped work, or zero public observations across the slot. Zero comparable
   transactions emit intraday_coverage_issue even when the response is 200.
   Alert on this event and on a missed scheduler invocation. Verify a second
   adjacent slot and check both the daily chart and the intraday page. Expect
   gaps at startup. Use the route finder to review the last 24 complete hours.
4. For rollback, suspend the pricing-windows and pricing-sources schedulers and restore the prior
   application version while retaining the table and all rows. Before resuming,
   restore the compatible release and compare counts and latest slot with
   the backup. Keep source and recovery copies separate. Avoid replaying
   missed windows as new historical prices.
5. Local tests run all migrations on disposable PGlite, exercise two adjacent
   collections with retries and verify a legacy row survives transaction rollback
   and reapplication. These checks do not establish the recoverability of a
   specific hosted database.

## Customer delivery

The new in-app monitor requires an approved Business workspace. It shows indicative
public observations. The alerts inbox checks for new events every two minutes while
visible. Alerts are computed during ingestion even if the dashboard is closed.
Review status and display threshold are scoped to this browser, workspace and user.
The volume scenario is local. It holds the ticket size constant and estimates the
funding change from rounded basis points. No messages or price updates are sent.

The separate /v1/prices/intraday endpoint requires a Business or Enterprise key.
It delivers nothing by default. Configure RAILOR_INTRADAY_API_GRANTS through the
server's private configuration only after reviewing delivery rights. It contains
a JSON array. Every entry needs the following fields.

| Field | Required scope |
| --- | --- |
| organization | Exact buyer workspace ID |
| provider and product | Provider slug and exact observed product ID. Empty product matches only an unlabelled product. |
| host | Exact HTTPS source hostname |
| from and to | Uppercase sending and receiving currency codes |
| profile | personal or business |
| startsAt and expiresAt | UTC ISO timestamps defining allowed collection and service period |
| referenceSource | Optional exact reference name when authorized for delivery with cost metrics |
| origin and destination | Optional exact two-letter country codes |
| amount | Optional exact sending amount as a number |
| payIn and payOut | Optional exact normalized method labels |
| offer | Optional intro, discount or unmarked |

Missing, expired or malformed permissions fail closed. If several entries overlap,
the first matching entry controls the reference fields. Changing private configuration
requires refreshing running instances. Recheck permitted, unpermitted and expired
requests. Log request status and counts only. Raw customer IDs, quotes, grants
and keys stay out of test fixtures, logs and Git. This registry covers the new
intraday endpoint only. Review existing daily exports, customer display, reuse
and any downstream redistribution independently before contracting.

Omitting optional restrictions permits all corresponding values in the rest
of that grant. Use the narrowest reviewed scope. Unrecognized keys invalidate
the registry. Check the API delivery summary on a specific intraday observation
with the buyer's workspace. The key tier is checked separately on every API call.
For a completed UTC date request day=YYYY-MM-DD instead of hours. The JSON
download includes counts and a checksum over JSON.stringify(captures) in UTF-8.
Reconcile by capture ID and verify the checksum before ingesting. Downloads are
filtered by current grants, including on a repeat request.

## Exa page monitoring

The authenticated pricing-sources job runs at 05:35 UTC. It stays idle until
RAILOR_INTELLIGENCE_EXA_PROVIDERS is set to a comma-separated list of approved
provider slugs. Check every associated URL in sourceCatalog before enabling a
provider. Confirm collection and display permissions, cost and allowed uses.
Provide EXA_API_KEY only in private server configuration. No browser action
starts a paid read. This job is independent of the existing fee watch.

The job reserves one daily run before contacting Exa. At most ten catalog pages
rotate per day, oldest first. A process crash after reservation can leave a
missing batch. Inspect the job result and pending run status. A subsequent
attempt that day cannot double-charge. Do not delete the reservation to retry.
An unavailable page or missing figures cannot establish that a fee disappeared.
Only the latest reading and the preceding priced reading in the 90-day view
are compared. The stored hash covers the trimmed bounded text returned by Exa.
Keep the two new tables in backup and verify restored counts independently.
No raw page body, account information or credential belongs in these records.

The Sources tab distinguishes page changes from calculator quotes. Review
figures against the original page before applying any commercial conclusion.
The Coverage tab counts complete UTC days including all missed scheduled slots.
Its strongest pair is selected by repeat matches of the same two products,
countries, methods, benchmark and offer. Select two providers to test a
customer's specific requirement. The 80% filter is a trial target only.

Pricing proposals use the entered funding rate and contribution floor at fixed
volume. Private decisions stay in that browser for the signed-in user
and workspace. Explicitly shared proposals go to Reviews. Neither action can
publish a price. The pilot form uses the existing
enterprise contact channel after explicit submission, without including
scenario inputs or decision history.

## Workspace review checks

Include pricing_reviews in encrypted backup and recovery tests. Shared assumptions,
margin and rationale are confidential workspace records. Never log form payloads.
Restrict access to editors in an approved business. A different owner or admin
may record one final outcome and a review note. These decisions describe scenarios
at a saved capture time. The floor and funding assumptions come from the submitter.
They are not enforced company policy or a guarantee of a current provider price.

Before release, check that 0054 is present, the pricing tables retain their prior
row counts at a fixed cutoff, and quote collection, login and dashboards respond.
Test two reviewers on a disposable workspace with synthetic data. Verify a viewer,
the author and another organization cannot complete the review. A retry must leave
one outcome. Verify the download contains the source, capture ID, proposal inputs,
reviewer, time and comment. Restrict downloaded files to authorized colleagues.
Roll back the application version without dropping the table or deleting reviews.
The foreign key deliberately preserves the linked pricing window. Organization
deletion cascades to its reviews. Agree on retention before onboarding a buyer.

## Signal definitions

- A matched check needs two distinct providers in the same slot with the same
  customer, countries, currencies, amount, direction, funding method, payout
  method and offer label. Missing or incomplete quotes remain outside comparisons.
- The direct calculator clock can be Railor's fetch time. It is separate from
  capture time, the reference timestamp and the source display deadline.
- Changes require the same provider, product and payment methods in adjacent
  expected slots. Reference sources must match for cost changes. The storage
  threshold is five basis points. A promotion transition is a separate event.
  Unmarked means no offer detected. Eligibility and settlement are unverified.
- Contract coverage should be measured on named peers, known payment methods and
  agreed amounts over a fresh trial period. A day with two providers in the
  legacy history alone cannot substantiate this claim.
