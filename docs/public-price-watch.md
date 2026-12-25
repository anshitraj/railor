# Scheduled reads of public prices

Railor uses two types of public evidence here. The 20 published fee pages from 18 companies in [the watch list](../apps/web/lib/watched-fees.ts) feed the source changes view in Pricing Intelligence. The five [bank sheets](../apps/web/lib/public-rate-sheets.ts) feed the indicative bank rate panels on Prices and Compare Providers. A change in wording or a new fee figure needs review. Neither a fee nor an exchange rate establishes the cost of a specific transfer.

## Operating the collector

* Use the existing authenticated pricing windows job. It runs at five minutes past each UTC hour. Public page checks run only after a healthy capture with sufficient time remaining. The authenticated pricing sources endpoint uses the same reservations for a one-off check. A page view never starts an Exa request.
* Enable with `RAILOR_EXA_PUBLIC_PRICES=true` and a private `EXA_API_KEY`. Leave the existing opt-in daily scanner unchanged. When both run, the legacy scanner skips the URLs in the fixed list. The independent admin fee review, search and research tools have their own budgets.
* The two daily groups have at most ten pages each. Each hourly group requests five bank pages and at most one National Bank of Pakistan PDF. Exa charges per page and content type. Only text is requested. At [the published text price](https://exa.ai/pricing) the upper bound is 164 pages per day, or 5,084 in 31 days, about USD 5.08 for these new recurring checks. Review pricing before expanding. No searches, generative summaries, browser profiles or customer inputs are sent to Exa.
* Check the aggregate counts for attempts, successful crawls, bank sheets and pages with fee figures. Investigate missing figures and degraded responses. The collector will not retry a paid reservation, including after a crash. It tries again in the next scheduled period. Never remove a reservation to force another read.
* The existing `pricing_source_runs.day` text key accepts a plain UTC date for the previous scan. The new reservation keys append `:fees:0`, `:fees:1` or `:banks:HH` to the UTC date. Each reservation precedes any paid request. No existing row or table changes. Keep the two pricing source tables in encrypted recovery copies and preserve all earlier evidence.
* To disable, switch the public price watch off and keep all stored observations. A rollback to an older web revision should retain the tables and ignore unrelated rate readings. Follow the [operations guide](../deploy/web/pricing-intelligence.md) and [archive runbook](../deploy/vps/pricing-archive/README.md) for recovery.

## Verification

Accept only fresh crawls matched by exact URL and unique success status. A missing or cached result provides no new evidence. The bank's own date, local time where available, units, buy and sell headings, and published amount limits determine what the interface shows. A stored rate needs a validated read within 24 hours and a publication within the last three local calendar days or today. No missing bid or ask is filled from a cash column. The collector keeps a digest and structured results. It discards page text, credentials and account information.

* [National Bank of Pakistan](https://www.nbp.com.pk/RateSheet/index.aspx) publishes a dated PDF. Construct its URL only from the validated date of the latest listing, check the date inside the document and read the ready transaction table. Exclude starred currencies.
* [Metrobank](https://www.metrobank.com.ph/foreign-exchange) separates notes, drafts and electronic transfers. Read both electronic transfer sides only.
* [Hatton National Bank](https://hnb.lk/exchange-rates), [Seylan Bank](https://www.seylan.lk/exchange-rates) and [Commercial Bank of Ceylon](https://www.combank.lk/rates-tariff) have distinct headers and amount restrictions. The Sri Lankan panel carries each bank's terms.

On 25 December 2026 a public source check parsed 70 pairs of buying and selling rates across those five banks. All 20 selected fee pages yielded figures during selection. Counts change as publishers update their pages. Subscription and eligibility conditions, negotiated spreads and unrevealed payment methods still need first-party confirmation. Do not convert those signals into payout rankings or insert them as historical transfer quotes.
