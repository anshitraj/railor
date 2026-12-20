# Intraday pricing operations

## Scope

Migration 0052 adds an independent pricing_windows table. Migration 0053 adds
pricing_source_runs and pricing_source_reads for separate public fee page reviews.
Migration 0054 adds pricing_reviews for proposals explicitly shared with teammates.
Migration 0056 adds pricing_portfolios and pricing_trials. Include both in
encrypted backups and restoration tests. The new tables are workspace-private
and separate from market observations, supplier licences and public exports.
The existing daily snapshots,
evidence and archive stay in place. Read the private archive runbook at `deploy/vps/pricing-archive/README.md`
before changing persistence. The existing archive covers the existing views only.
The intraday table has no retirement policy. Keep it in database backups and budget
storage separately. Never send these rows to the daily archive cleanup function.

The hourly job at five minutes past the UTC hour runs the exact outbound requests in
apps/web/lib/collection-plan.ts. It starts with fourteen hourly transactions across
USD, GBP, EUR, AED and CAD → INR, plus USD → EUR and USD → MXN. Both consumer and
business use 1,000 units of the sending currency, except AED which uses 5,000.
The other 126 transactions rotate across six hourly batches. They include 200
consumer and 10,000 business tickets on the seven priority pairs. The plan
totals 840 transaction checks per UTC day across 140 distinct configurations.
Each new window includes its cadence and phase. Earlier records remain unchanged.
Each check can contact several calculators. Check upstream permissions, quotas,
request time and database headroom before enabling the job. This is a schedule,
never a guarantee of quotes. Jobs request local bank funding. The reported
pay-in and payout reflect the actual evidence returned.

The three workers share a four-minute launch budget. They skip third-party
market estimates, await direct quotes and retry transient public GET failures
and anonymous Wise quote previews at most once under the initial timeout.
The aggregate transport counters indicate retries and successful HTTP responses.
Only a subsequent validated capture contributes to quote or match coverage.

## Release and recovery

1. Before migrating, take a recoverable database backup and verify a restore in
   isolation. Record counts for quote_snapshots, source_snapshots and evidence.
   Pause writers during a count comparison or use a fixed historical cutoff.
   Check the applied journal. Apply missing migrations in order through 0056. Follow the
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
The completed-day file uses that day's schedule. If cadence changed during
the day, schedule_changed_at marks the transition and cadence_hours is the
final cadence. Reconcile against scheduled_checks even on transition days.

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
The Coverage tab counts complete UTC days. The first saved collector check
starts the monitored interval even when the result was empty. Missing and
empty checks after activation count against coverage. The first window with
schedule metadata marks the cadence change and activates new tickets.
Partial monitoring periods show their counts separately from graded results.
Its strongest pair is selected by repeat matches of the same two products,
countries, methods, benchmark and offer. Select two providers to test a
customer's specific requirement. The 95% default and selectable 90% and 80%
targets are trial thresholds. They are not contractual guarantees.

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

Before release, check that 0056 is present, the pricing tables retain their prior
row counts at a fixed cutoff, and quote collection, login and dashboards respond.
Test two reviewers on a disposable workspace with synthetic data. Verify a viewer,
the author and another organization cannot complete the review. A retry must leave
one outcome. Verify the download contains the source, capture ID, proposal inputs,
reviewer, time and comment. Restrict downloaded files to authorized colleagues.
Roll back the application version without dropping the table or deleting reviews.
The foreign key deliberately preserves the linked pricing window. Organization
deletion cascades to its reviews. Agree on retention before onboarding a buyer.

## Portfolio acceptance

1. Use an approved synthetic business. Owners and admins can confirm prices
   or record results. Members can inspect the shared portfolio. Viewers and
   other workspaces have no access. Verify a stale tab cannot overwrite a
   newer import. Keep upload bodies and server action arguments out of logs.
2. Preview a scheduled amount and its payment methods. The CSV template uses
   destination units per source unit for both rates. The sending amount
   includes the fee. Enter settlement cost and minimum contribution per
   transfer in the sending currency. Volume covers the prior 30 days.
   Import upserts by transfer, profile and method pair, with at most 150
   rows in the resulting portfolio. Confirmed inputs expire after 24 hours.
3. The first stage checks the public calculator and the documented customer
   profile for that product and route. Individual customer approval remains
   unknown. Keep offer, payment methods and amount separate. An unmarked price
   has no observed promotion. Manual proposals require a current qualified pair.
   Automated suggestions additionally require the same products in three
   matching slots over 24 hours including the latest two. The stricter checks
   apply to new captures. No historical customer profile should be inferred.
4. Verify missing or expired peers suppress the ranking. During entry, the
   route finder only lists hourly bank transfers with enough evidence at the
   time of the search. The selected terms are checked again before ranking.
   Keep the shared demo read-only for company costs. Confirm a single
   competitor remains visible for context. A quote outside the reference
   checks or an inconsistent fee and FX calculation cannot support a proposal.
   Review currency direction if funding is more than 5% from the reference or
   the current payout is more than 10% from the target.
5. Simulate a volume change. The default 30-day model keeps volume and costs
   constant. Changes in customer behaviour remain unknown. Only start tracking
   once the company confirms that it changed its own price externally. Railor
   never publishes a price. The snapshot retains the original assumptions and
   quote link. Confirm the new inputs before comparing that route again.
6. After 720 hours, record aggregate volume and contribution. Optional revenue
   and retention use paired before/after observations. The competitor cost
   change uses the same product and benchmark at the end of the 30-day window.
   Results describe association only. Saving results locks the observation.
   Removing an input preserves its measurement history.

On rollback, restore the previous web revision and leave both new tables
in place. Rehearse restoring a backup separately and compare per-workspace
counts and linked capture IDs before resuming writes. Never discard collected
measurements to roll back the interface.

## Buffering public quotes during a database outage

Set RAILOR_INTRADAY_FALLBACK_BUCKET only for a private bucket with public
access prevention, uniform access and no expiry. Grant the runtime identity
storage.objectCreator only within intraday-buffer/v1/. Leave account data,
the VPS archive and the off-site archive untouched. Disable by unsetting the
variable. Never give the web service permission to overwrite or remove files.

On a connection or quota failure the scheduled job can still read anonymous
public calculators. It writes a gzip JSON document per completed check with
the original UTC slot, schedule, capture time and source evidence. The
filename is the SHA-256 digest of the uncompressed bytes. A failed upload
counts as a failure. The scheduler still receives HTTP 503 while PostgreSQL
is unavailable. Monitor buffered, failed and skipped counts separately.
A buffered observation is not visible in the product until reconciled.

After recovery, use a separate read-only storage identity and a disposable
database to inspect the files. Verify every digest, timestamp, ticket, method
and source against the original schedule. Group by slot and ticket. Resolve
multiple observations for the same slot manually before importing. Preserve
all versions. Never replace an existing price. Rehearse a restore from a
fresh backup before any live write, reconcile chronologically against
pricing_windows and validate adjacent signals and counts. Retain the source
files. No automatic replay or cleanup runs from the collector.

## Reading Today and Coverage

Today checks hourly bank transfers. Each row represents one amount, route
and customer type. A recommendation needs the same qualifying products in
three checks within 24 hours, including both most recent slots. Allow the
scheduled job through minute 15 of the hour before flagging a missing check.
Expired evidence stops supporting decisions immediately. The checkout
comparison runs in the browser and never upgrades source evidence.

Coverage measures historical depth separately. The 30-day target requires
a full schedule across 30 completed UTC days. At least 95% of scheduled
checks must contain three distinct qualifying providers on a consistent
payment method pair and benchmark. Providers can rotate between checks.
Review named pairs separately before committing to coverage for a customer.
Only export or redistribute evidence within the applicable source permissions.

If collection fails, verify the scheduler response and database availability
with a read-only health check. Resolve any hosting quota block before retrying.
Confirm new scheduled slots arrive and inspect the reported gaps. Leave
missed slots empty. Never reconstruct historical quotes from current prices.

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
