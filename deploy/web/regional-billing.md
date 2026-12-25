# Railor regional billing

## Prices and entitlements

The application catalog lives in `packages/database/src/catalog.ts`. Each credit funds US$0.01 of wallet usage. The signup grant is 200 credits (US$2), given once on the first signed-in visit. Pre-existing grants stay in the ledger.

| Dodo product setting | Monthly amount before tax | Credits per paid period |
| --- | ---: | ---: |
| DODO_PRODUCT_PLUS_IN | ₹99 | 90 |
| DODO_PRODUCT_FREELANCER_IN | ₹299 | 300 |
| DODO_PRODUCT_PLUS | $2.99 | 200 |
| DODO_PRODUCT_FREELANCER | $6.99 | 500 |
| DODO_PRODUCT_BUSINESS | $49 worldwide | 900 |

Enterprise is sold by agreement. Set up separate recurring products with no product-level trial and no adaptive price adjustment. Personal and Freelancer start with payment at checkout. Free keeps its one-time signup grant and free basic Metabolic queries. Dodo hosts card collection. Keep the one-time USD top-up product pay-what-you-want with a $2 minimum. The wallet also offers $5, $10, $25, $50 and $100.

## Staging checks

1. Apply migration 0055 to an isolated database. Check checkout, subscription and entitlement counts and wallet balances before and after the migration. Existing checkouts should default to USD with no trial. The recovery test in `packages/database/src/billing.test.ts` uses a populated synthetic database, restores a pre-migration backup and reapplies the migration.
2. Set the Dodo test environment, API key, signing key and distinct product IDs through deployment configuration. Keep credentials outside version control. Configure the staging webhook endpoint at `/api/webhooks/dodo` for payment, subscription and refund events. The product definitions are in `scripts/dodo-setup.mjs`. That script changes the provider account and defaults to a production webhook URL. Use a staging endpoint and test credentials for testing.
3. Verify the load balancer overwrites `x-country-code` from the client region and that the origin cannot be reached with a forged header. For other edges set `BILLING_COUNTRY_HEADER` to the overwritten country header. Unknown regions use USD. Check both pricing and checkout from India and another country. An INR plan without a configured product must remain unavailable.
4. Check that new Personal and Freelancer checkouts collect the first monthly payment immediately. Verify the amount, currency and renewal date. An old trial form must return an error without creating a checkout. Verify cancellation, failed renewal and duplicate webhooks. Confirm exactly one allowance per paid period. Previously issued trials keep their original deadlines and cancellation controls.
5. Verify wallet top-ups on Free and on paid plans, Basic with zero balance, and a mixed paid answer refund. Monthly credits are spent first. Expiry removes only the unused monthly balance. Scan, payroll and API counters reset on the first day of the UTC calendar month.
6. Keep `BILLING_REFERENCE_PRICES_VERIFIED` unset until each comparison price has supporting records. Enabling it displays the requested strikethroughs and rounded percentages.

## Release and recovery

Back up the production database through the existing protected backup process. Record aggregate counts, deploy the additive schema before the application and repeat the checks above. If checkout verification fails, stop new sales and keep the webhook handler and cancellation path available for existing subscribers. Reconcile provider transactions before any data restore. Preserve the new columns, Freelancer entitlements and wallet portions when rolling back application changes. An older wallet reader ignores expired portions. Use a compatible build or suspend wallet spending until a forward fix is verified.
