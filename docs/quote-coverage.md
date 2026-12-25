# Railor quote coverage

## What the comparison measures

A currency conversion answers how much one currency is worth before fees. A provider price answers what the recipient could receive for a specific budget. For a savings claim Railor needs two distinct providers, complete prices for the same request, and no conflict between the stated funding and delivery methods. A quote can establish a product price while account approval, remaining limits and final checkout terms still need confirmation.

A dash in a source feed, a fee schedule with no exchange rate, a public FX calculator with unknown payout charges and a first-transfer discount cannot establish a regular winner. If only an indicative number exists, the comparison identifies it and lists the missing cost or account condition in the details. The bank tables are separate. They show the bank's buy or sell rate per unit of foreign currency.

## Anonymous checks on 24–25 December 2026 UTC

The manual check called public providers from the development environment, with no linked accounts or stored customer quotes. It used the 63 pairs in the collection plan and added PHP to GBP and PHP to ZAR at 1,000 PHP. Each other send used the currency's standard budget. The receiving check used the seven INR destinations in the plan, with a business receiving a local bank payment for services. Results are a point-in-time sample. Provider responses, holidays, rate limits and account-specific terms can change them.

| Request | Pairs | FX benchmark | At least one provider | At least two providers | At least one complete payout | At least two comparable payouts |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Personal send | 65 | 65 | 63 | 62 | 62 | 51 |
| Business send | 65 | 65 | 65 | 60 | 48 | 4 |
| Business receipt in India | 7 | 7 | 7 | 7 | 7 | 7 |

The provider counts include sourced indications. The last two columns exclude them. The first business check found 13 pairs with one complete payout and none with two. An intermediate run found 38 and two, respectively. The 25 December check after combining the bank funding rules found 48 and four. CAD to EUR, EUR to PLN, GBP to NGN and EUR to NGN had two comparable results. On the 61 remaining business routes, 44 needed a second full quote and 17 needed their first. Personal transfers had 11 routes with one full price and three with none.

For a new scheduled observation, product scope needs evidence for the exact route, amount, profile and payment methods. The collector can use a new business guide only after a live bank option matches those terms and the reviewed source. It keeps earlier evidence dates and leaves existing records alone. Collection frequency and the full 30-day target are described in the [operations guide](../deploy/web/pricing-intelligence.md#reading-today-and-coverage).

* **Saudi Arabia** — Personal SAR to PKR and PHP had fee schedules only. The business checks returned one provider each. [Enjaz](https://www.enjaz.com/en/fees-and-charges) directs customers to its app or branches for route-specific pricing. Request permission for a source that reports both the fee and the rate at the requested amount.
* **Bangladesh** — Business USD and GBP to BDT had one provider each. [Wise's BDT guide](https://wise.com/help/articles/2932161/guide-to-bdt-transfers) excludes business transfers. The [TransferGo business destinations](https://support.transfergo.com/hc/en-gb/articles/17823585407762-Business-Beyond-Borders-Where-can-you-send-business-transactions) also restrict which routes can be offered.
* **Dominican Republic** — USD to DOP had one provider per profile. The [Airwallex bank guide](https://www.airwallex.com/docs/payouts/payout-network/bank-accounts/dominican-republic) describes a wire route. The comparison leaves wire costs unresolved until a provider prices them.
* **Philippines** — Both reported PHP pairs returned a complete Wise Business bank quote. [Wise's PHP guide](https://wise.com/help/articles/2932333/guide-to-php-transfers) describes business funding by bank transfer. [GBP](https://wise.com/help/articles/2932148/guide-to-gbp-transfers) and [ZAR](https://wise.com/help/articles/2932359/guide-to-zar-transfers) have their own recipient and amount requirements.

### Latest coverage of the 140 scheduled requests

An anonymous check on 25 December 2026 at 12:27–12:30 UTC used the same requests. The six UK business transfers with new bank pricing were checked again against both providers at 13:52 UTC. Each request below uses its latest result. These checks do not establish continuous availability.

| Send type | Requests | FX benchmark | One or more full payouts | Two comparable payouts | Both live | Two with timing | Needs one more | Needs two |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Personal | 70 | 70 | 68 | 63 | 63 | 48 | 5 | 2 |
| Business | 70 | 70 | 57 | 17 | 13 | 16 | 40 | 13 |
| Total | 140 | 140 | 125 | 80 | 76 | 64 | 45 | 15 |

Of the 70 original gaps, ten business requests gained a second payout. At AUD 1,000, [OrbitRemit](https://www.orbitremit.com/) and Wise returned comparable payouts to India, the Philippines, the UK and the US. At GBP 1,000, [GlobalWebPay](https://www.globalwebpay.com/international-business-payments) and Wise supplied bank payouts to Australia, Germany, Kenya, the Philippines, South Africa and the US. [Alaan](https://www.alaan.com/superpay) provided the first full payout for four UAE requests. They still need an alternative that supports balance funding. The four Canadian comparisons with one published business tariff still need a second live provider.

The remaining 60 requests need at least 75 more complete payouts. Requiring two live providers everywhere raises these numbers to 64 and 79. A separate historical assessment needs repeated observations of the same products with matching methods. A quoted delivery duration describes a provider window. It cannot prove when the recipient's bank posted the funds.

### Earlier checks at all scheduled amounts

On 25 December 2026 at 07:53–07:57 UTC an anonymous public-source check exercised the 140 requests in the collection plan. Each of the 63 currency pairs has a personal and a business send at the standard amount. Seven priority pairs add a small personal transfer and a larger business transfer. This test excludes the Indian receipts and the two extra PHP cases above.

| Send type | Cases | FX benchmark | Provider result | At least one full payout | Two comparable payouts | Both live | Needs one more | Needs two |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Personal | 70 | 70 | 68 | 68 | 63 | 63 | 5 | 2 |
| Business | 70 | 70 | 70 | 53 | 7 | 3 | 46 | 17 |
| Total | 140 | 140 | 138 | 121 | 70 | 66 | 51 | 19 |

Half of the checks had at least two complete payouts on compatible terms, up from 63 of 140 in the earlier 07:09–07:13 UTC check. All 121 cases with a complete payout had at least one live provider quote. Two direct public calculators supplied compatible prices in 66 cases (47.1%). The other four comparisons used RemitBee’s published business pricing alongside a live quote, twice for CAD to INR and once each for CAD to EUR and PHP. The last two columns count missing complete payouts. Requiring two live calculators leaves 74 cases open. Responses can change with the amount and time. The historical standard separately requires a third provider and consistent methods over 30 days.

The seven new personal comparisons used bank funding from [Japan](https://wise.com/help/articles/2932156/guide-to-jpy-transfers) to the UK, US and UAE, [Switzerland](https://wise.com/help/articles/2932338/guide-to-chf-transfers) to the US, [Singapore](https://wise.com/help/articles/2932159/guide-to-sgd-transfers) to Malaysia, [Malaysia](https://wise.com/help/articles/2932332/guide-to-myr-transfers) to the UAE, and the [UAE](https://wise.com/help/articles/2932360/guide-to-aed-transfers) to [Pakistan](https://wise.com/help/articles/2932334/guide-to-pkr-transfers). AED to PHP for a personal sender and USD to [LKR](https://wise.com/help/articles/2955300/guide-to-lkr-transfers) for a business each returned a first complete payout. The calculator must show an enabled bank transfer for the exact currencies, budget and customer type. The [GHS guide](https://wise.com/help/articles/2949655/guide-to-ghs-transfers) currently suspends bank deposits. Recheck this restriction before restoring that method. New reviews apply to future captures with matching dated evidence.

### Availability between checks

On 25 December at 08:36–08:40 UTC a second public-source run found the same 66 comparisons with two live quotes. The four CAD comparisons using [RemitBee Business](https://www.remitbee.com/business-money-transfers) were unavailable in that run. All four returned on a targeted check at 08:41 UTC. A result that depends on a published rate can come and go while the fee schedule stays the same.

RemitBee pages can serve an older snapshot during background regeneration. On an expired feed with the [stale response marker](https://nextjs.org/docs/pages/api-reference/functions/get-static-props), Railor makes one additional request to the same page inside the existing timeout. The snapshot time supplied by the provider still controls the 15-minute expiry. No stale rate, consumer substitute or introductory rate fills a missing business payout.

### Business checks at other amounts

Eight routes were also checked at 250, 5,000 and 10,000 units of the source currency. The sample covered USD to INR, PHP and SGD, GBP to EUR and NGN, EUR to NGN, and PHP to GBP and ZAR. All 24 checks returned a benchmark and at least one provider. Twenty-three returned at least one complete payout and six returned two comparable payouts.

Wise declined the 250 PHP to ZAR amount because the recipient amount was below its minimum. The comparison explains that response when all applicable options agree. An accepted quote at a higher amount does not establish the exact threshold.

## Public sources and timing

The official-rate check found recent publications for 63 of 63 scheduled pairs over six calendar days. The 25 December check found at least 20 published observations for each pair over the preceding 30 calendar days. These are daily benchmarks. A date with no publication contributes no invented point. Each cross rate uses two legs from one source on the same date.

| Feed | Use |
| --- | --- |
| [European Central Bank](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html) | EUR reference series |
| [Narodowy Bank Polski](https://api.nbp.pl/en.html) | PLN reference tables |
| [Bank of Canada](https://www.bankofcanada.ca/valet-api-how-to/) | CAD daily exchange series |
| [Nepal Rastra Bank](https://www.nrb.org.np/forex/) | Unit-adjusted buy/sell midpoints for NPR coverage |
| [Banca d’Italia](https://tassidicambio.bancaditalia.it/terzevalute-wf-ui-web/) | Additional same-day EUR pairs |
| [Central Bank of Uzbekistan](https://cbu.uz/en/arkhiv-kursov-valyut/veb-masteram/) | Dated rates normalized by the quoted number of currency units |
| [Indian Overseas Bank](https://www.iob.bank.in/en/forex) | Dated inward and outward wire rates in INR, including per-unit yen |
| [BPI](https://www.bpi.com.ph/personal/bank/forex/rates) and [Maybank Philippines](https://www.maybank.com.ph/en/personal/investment/Forex.page) | Indicative PHP buy and sell rates. Omit stale, unrecognized and starred rows. |
| [Eastern Bank](https://ebl.com.bd/forexrate) and [Bank Asia](https://www.bankasia-bd.com/other/exchange_rates/) | Dated commercial wire rates for USD, GBP and EUR against BDT. Both publish TT clean buying. Only Bank Asia supplies the outward TT/OD selling rate used here. Cash, card and B.C. selling columns are excluded. |

A quoted arrival timestamp must have a time zone. The bank row uses the elapsed time to that timestamp or the provider’s published duration. Ranges and business-day qualifiers stay visible. A weekday alone cannot establish an elapsed time. Check the details for cutoffs and conditions. A bank posting time can only be confirmed after the bank credits the account.

### Airwallex settlement checks on 25 December

The [bank payout network](https://www.airwallex.com/docs/payouts/payout-network/bank-accounts) distinguishes local deposit, wire and currency support. The public calculator also quotes FX for some currencies that lack a supported bank payout. The price list uses the guide for the exact destination and currency. A window starts after processing. It cannot account for future bank reviews or cutoffs.

* The local table now includes 17 more country and currency matches. It uses the default [US ACH](https://www.airwallex.com/docs/payouts/payout-network/bank-accounts/united-states) and [Canadian EFT](https://www.airwallex.com/docs/payouts/payout-network/bank-accounts/canada) options and keeps the longer window where multiple bank schemes apply. The calculator and fee fallback apply published transaction limits. [Japan](https://www.airwallex.com/docs/payouts/payout-network/bank-accounts/japan) requires approval for local payouts. [Sri Lankan](https://www.airwallex.com/docs/payouts/payout-network/bank-accounts/sri-lanka) banks can request business documents. The calculation leaves both conditions visible.
* The [EU fee schedule](https://www.airwallex.com/eu/terms/fee-schedule) and [Morocco guide](https://www.airwallex.com/docs/payouts/payout-network/bank-accounts/morocco) support an indicative EUR to MAD price for a German business. This is separate from the US schedule.
* For [Ghana](https://www.airwallex.com/docs/payouts/payout-network/bank-accounts/ghana) and 12 more currency destinations with only SWIFT, the rate is shown before wire charges. The price cannot establish net savings. [Taiwan](https://www.airwallex.com/docs/payouts/payout-network/bank-accounts/taiwan-(china)), [Uganda](https://www.airwallex.com/docs/payouts/payout-network/bank-accounts/uganda) and [Ukraine](https://www.airwallex.com/docs/payouts/payout-network/bank-accounts/ukraine) list other payout currencies. The matching local currency is excluded, along with MZN where the network has no confirmed bank route.

In the coverage diagnostic, `withDuration` counts checks with a complete payout carrying a usable duration. `comparableWithDuration` requires two comparable payouts that both carry a duration. These measures exclude the general timing fallback shown in the directory.

## Access worth requesting

Ask for written permission to show and retain the intended price fields. A private customer key alone does not establish redistribution rights. Use the connection screen or a server-side secret store, never an issue, chat message, client bundle or test fixture.

| Priority | Request | What it would add |
| --- | --- | --- |
| 1 | [Airwallex scoped API access](https://www.airwallex.com/docs/developer-tools/api/manage-api-keys) and [transfer pricing](https://www.airwallex.com/docs/api/2024-09-27/payouts/transfers) | Seek an approved platform integration with actual FX, local or SWIFT payout fee, applicable taxes and delivery terms for a specified plan and beneficiary country. FX access alone leaves these costs open. |
| 2 | [dLocal Payouts v3 Quote API](https://docs.dlocal.com/reference/create-quote-payouts-v3) | Request activation with the technical account manager, especially for USD-funded local currency payouts. Validate the total debit including fees and taxes. |
| 3 | [Wise Comparison API](https://docs.wise.com/api-reference/comparison) | Request authenticated access and permitted comparison uses. Treat the collected price and speed observations as informational benchmarks. |
| 4 | [Xflow](https://docs.xflowpay.com/exports/latest/api) | Use an authorized account for Indian exporter settlement FX. Keep unknown transfer fees separate. |
| 5 | [FXC Intelligence business pricing](https://www.fxcintel.com/sme-b2b-international-payments-pricing-data) | Ask for a licensed sample for the same country pairs, business profiles, amounts, timestamps and payment methods. The public checks here cannot establish comparative market leadership. |

For the 26 US business requests, [Veem's developer sandbox](https://developer.veem.com/page/dev-dashboard-sandbox?portalLocation=%2FSignUpC) and [payment quotes](https://developer.veem.com/docs/generate-payment-quote) are a starting point. The enhanced endpoint requires account and funding identifiers on both sides. Ask for approved representative business profiles and display rights. Sandbox quotes cannot establish live coverage.

For the gaps with no complete payout, ask [EximPe](https://eximpe.com/contact-us) or [Quick Forex](https://quickforex.in/for/business) for company payments from India, [SiFi](https://www.sifi.sa/en/get-sifi/) for Saudi supplier transfers and [MoneyMatch](https://moneymatch.co/enterprise) for MYR to AED. A [moneyHOP API application](https://www.moneyhop.co/remittance-as-a-service-raas) can address personal INR requests separately. [Taptap Send Business](https://business.taptapsend.com/signup) lists British and German senders. Request permission for a licensed feed before collecting calculator data. Verify recipient eligibility for each destination.

The [SingX Business coverage guide](https://www.singx.co/business/country-coverage) describes destinations and methods. The anonymous calculator declined the Singapore and Australia checks with HTTP 403. Request a permitted business quote integration for the amount debited including fees.

For Saudi transfers, request a business or comparison feed directly from a local provider such as [Enjaz](https://www.enjaz.com/en/fees-and-charges). For all new sources, test minimums, fee-on-top amounts, eligibility, promotions, source timestamps and expiry before admitting a price to a ranking.

## Questions and discovery

The 19 original questions on the provider guide, comparison, converter and gateway pages are based on user needs. Community discussions informed the topics. Prices, fees and limits are checked separately against first-party sources.

| Theme | Example discussions |
| --- | --- |
| Receiving overseas contract income and choosing a card or bank payment | [Indian contractor](https://www.reddit.com/r/personalfinanceindia/comments/1sg1w9b/), [international card payment in India](https://www.reddit.com/r/FreelanceIndia/comments/1wb36om/no_gst_only_udyam_certificate_how_do_i_receive/) |
| Choosing a provider and comparing the result after conversion | [Provider choices for Philippine freelancers](https://www.reddit.com/r/buhaydigital/comments/1pk358b), [paying someone overseas](https://www.reddit.com/r/UKPersonalFinance/comments/1q0iihb) |
| Payment gateways, subscription fees and Stripe alternatives | [SaaS founder](https://www.reddit.com/r/SaaS/comments/1uepg1u/i_need_a_stripe_alternative_that_i_can_use_as_an/), [international gateway choices](https://www.reddit.com/r/indiehackersindia/comments/1u1xw3y/) |

The compact answer includes complete, scoped published estimates alongside provider quotes. It gives the fee verification date and FX observation time separately. A provider guide can supply published limits and delivery terms when a capability profile is missing. It cannot establish destination support or onboarding requirements.

The public plugin exposes 13 read-only tools and ten optional [MCP prompts](https://modelcontextprotocol.io/specification/2025-06-18/server/prompts). Three prompts appear in the [directory package](../integrations/openai-plugin/README.md) to meet the [listing limits](https://developers.openai.com/plugins/deploy/submission-errors). The server does not run tools when a prompt opens. Discovery depends on the client and the user’s question. No ranking or automatic recommendation is guaranteed.

## Repeat the checks

From the repository root, run the diagnostic with no payment credentials. It uses anonymous price checks and prints aggregate counts and missing pairs. It does not migrate, seed or update a pricing database.

```sh
pnpm --filter @railor/core exec tsx ../../apps/web/scripts/check-quote-coverage.ts --scheduled
pnpm --filter @railor/core exec tsx ../../apps/web/scripts/check-quote-coverage.ts --all
pnpm --filter @railor/core exec tsx ../../apps/web/scripts/check-quote-coverage.ts --tiers
```

Use `--scheduled` to repeat the public payout check for all 140 currency pair, profile and amount combinations in the current collection plan. Each gap includes its send budget, for example `USD-INR@200`. This counts opportunities to compare now. A scheduled collection run also needs documented matching payment methods, and the 30-day assessment requires a third provider. The `--all` command checks the standard budgets, the two PHP cases, Indian business receipts and the daily FX benchmarks.

For a smaller check use `--personal`, `--business`, `--receive` or `--benchmarks`. The exit code is 1 if any pair lacks a benchmark, has fewer than two provider options, or fails. A code of 2 means the invocation or audit could not finish. The remaining count separates missing prices, single prices, different terms and failed checks by public currency pair in the gaps field. Always inspect `twoComplete` and `comparable` separately from `twoProviders`.

### Bank charges awaiting complete quotes

[Veem’s sending fees](https://help.veem.com/hc/en-us/articles/360033371254-veem-fees-and-timelines) cover a bank-funded international wire in a local currency. The [currency and bank table](https://help.veem.com/hc/en-us/articles/4417628700179-country-iso-code-and-bank-requirements-), [country list](https://help.veem.com/veem-supported-countries) and [current exceptions](https://help.veem.com/hc/en-us/articles/4853645907987-temporarily-disabled-currencies) agree for 20 destinations in the US business sample, covering 23 budgets. The [minimum](https://help.veem.com/hc/en-us/articles/360060221253-are-there-limits-to-the-amount-of-money-i-can-send-with-veem-) differs for the Philippines. The fee and the 1–6 business day window apply to this wire method only. Ask about GHS, DOP and NGN separately. [Telexoo](https://www.telexoo.com/marges-et-tarifications) publishes CHF exchange margins for shared charges. The [USD example](https://www.telexoo.com/convertisseur-franc-suisse-dollar) describes supplier payments. Neither source establishes a final payout or savings.

### Veem partner access and the US business sample

Start with the [Veem sandbox access instructions](https://developer.veem.com/docs/sandbox-environment) and [developer registration](https://developer.veem.com/page/dev-dashboard-sandbox?portalLocation=%2FSignUpC). If the sandbox returns 403, follow Veem’s IP approval process. Ask [Veem partner sales](https://www.veem.com/partner-solutions/) about rate limits, public comparison rights and the [Enhanced Payment Quote API](https://developer.veem.com/docs/generate-payment-quote). Ask for approved test profiles, funding methods, and a way to price both sides for a standard business without a customer identity.

Provide the sandbox payer account ID and OAuth token for this process as `RAILOR_VEEM_SANDBOX_ACCOUNT_ID` and `RAILOR_VEEM_SANDBOX_TOKEN`. Keep them in the local secret manager. Never put them on the command line or in a ticket. The checker needs no customer, live account or database. Run from the repository root.

```sh
pnpm --filter @railor/core exec tsx ../../apps/web/scripts/check-veem-sandbox.ts
```

Each run posts one [bulk quote request](https://developer.veem.com/docs/generate-payment-quote) against the sandbox. The current schedule has 26 US business samples across 23 destinations. If Veem rejects a batch, append `--to=EUR` to test only the scheduled EUR budgets. The script never retries or follows redirects. A nonzero exit means that the check failed or a result is missing or needs review.

A match establishes that a response for the requested debit and destination currency passes basic arithmetic checks. The response lacks proof of recipient country, both bank methods and final fees. A difference can reflect a charge or a different rate convention. Resolve those questions with Veem before enabling any live feed. Sandbox results stay out of prices, rankings, history and coverage totals.

### Localpayment Stage check for Latin American bank quotes

Ask [Localpayment](https://localpayment.com/en/contact/) for [Stage access](https://localpayment.com/en/developers/sandbox/) with the [FX quote permission](https://docs.localpayment.com/docs/quote-currency-conversion) and test accounts in USD and the payout currency. Confirm which [bank methods](https://docs.localpayment.com/docs/payouts-coverage) a US business can use. For Colombia and the Dominican Republic, start with bank ACH. Brazil has TED and Pix. Mexico has SPEI.

Supply `RAILOR_LOCALPAYMENT_STAGE_TOKEN`, `RAILOR_LOCALPAYMENT_STAGE_USD_ACCOUNT` and the matching destination variable such as `RAILOR_LOCALPAYMENT_STAGE_COP_ACCOUNT` from a secret manager for this process only. Use Stage identities only. Keep request tracing and URL logging off because the provider requires account identifiers in the query. Run from the repository root.

```sh
pnpm --filter @railor/core exec tsx ../../apps/web/scripts/check-localpayment-stage.ts --to=COP
```

Choose exactly one of `COP`, `DOP`, `BRL` or `MXN`. Each run makes one Stage GET for the payout FX quote. The provider returns a temporary rate token. The checker discards it and reports only matching bank method codes. It never executes an exchange or a payout. The checker never retries, follows redirects, calls production, writes to the database or publishes a rate. A zero exit confirms at least one recognised bank method returned a fresh FX quote. A nonzero exit calls for review.

A sandbox rate cannot establish the total debit for an amount or the final deposit. Ask for bank funding costs, FX, deductions, taxes, expiry, delivery and rights to display and retain real prices. Preserve the separate bank methods and both USD to MXN amounts when evaluating any future licensed payout feed.

### Business estimates when fewer than two prices are available

Prices and Compare Providers show a separate set of estimates for business service payments when fewer than two full payouts are available. Every row uses the same total debit. The calculations are display-only and cannot enter the ranking, savings claims, price alerts or historical quotes. Open a row to see the arithmetic, timestamp, assumptions and fee source.

* Airwallex uses the current provider calculator rate, which includes its FX margin. Only the applicable local fee is subtracted before converting. The [US](https://www.airwallex.com/en-us/terms/fee-schedule) and [UK](https://www.airwallex.com/uk/terms/fee-schedule) schedules waive some local charges on Grow and Accelerate. Each plan must pass the recipient and amount checks independently. [Japan](https://www.airwallex.com/jp/terms/fee-schedule) publishes a separate local payout tariff. Individual-only local payouts and unpriced international wires are excluded.
* [Mercury](https://support.mercury.com/hc/en-us/articles/28772836414228-Sending-non-USD-international-wires), [Telexoo](https://www.telexoo.com/marges-et-tarifications) and [ibani](https://www.ibani.com/en/rates) use Railor’s current benchmark with the published conversion cost deducted once. The provider’s execution rate may differ. [Easner](https://www.easner.com/business/pay-overseas-suppliers) assumes an existing USD balance. The [transfer fee](https://docs.easner.com/transfers) is added to the instructed amount. Skip amounts that cannot match the total debit to the cent.
* For AED to INR, [ruya](https://ruyabank.ae/en/pages/Business-international-remittance) uses the business fee including VAT and the indicative selling rate on its own page. The rate must be less than 24 hours old. No other bank’s rate can substitute.
* SWIFT estimates use the same US and UK fee schedules for [Ghana](https://www.airwallex.com/docs/payouts/payout-network/bank-accounts/ghana) and the US schedule for [Dominican peso deposits](https://www.airwallex.com/docs/payouts/payout-network/bank-accounts/dominican-republic). The shared and sender-paid amounts are alternatives. Each reserves its fixed fee before applying the rate for the original budget. Reject a stale or mismatched calculator result. Do not apply local waivers to SWIFT.
* [Easner](https://www.easner.com/business/pay-overseas-suppliers) also lists Bre-B payments in Colombia and bank deposits in Ghana. The same Ease fee calculation applies.

### FX cost examples

When the FX markup is private, a separate control lets the visitor model a rate 0–5% below the current benchmark. The initial 1% is an example, never a provider’s published markup. Each example deducts the documented fee from the budget and multiplies the remainder by the adjusted rate. Keep these examples out of the estimates list and all quote data. Hide them when the benchmark expires or the fee evidence conflicts.

* For [IndusInd](https://www.indusind.bank.in/content/dam/indusind-corporate/schedule-of-charges/trade-and-forex/Standard-Trade-Remittance-Pricing-SOC.pdf), use only standard Form A2 non-trade service wires before taxes. [Maybank2u Biz](https://www.maybank2u.com.my/maybank2u/malaysia/en/business/services/foreign-telegraphic-transfer.page) includes the online fee and SST, with agent charges paid by the recipient.
* [Veem](https://help.veem.com/hc/en-us/articles/360033371254-veem-fees-and-timelines) uses bank funding and local-currency delivery. For [Verto](https://support.verto.co/en/articles/16480868-what-currencies-does-verto-support-for-exchange), model only an existing funded wallet if local payout is available under the [UK](https://verto.co/pricing/united-kingdom/) or [standard](https://verto.co/pricing/rest-of-the-world/) schedule. Apply [default limits](https://docs.verto.co/docs/fx-limits) and confirm local delivery and account eligibility with the provider.

### Service payments from India

The [RBI’s LRS FAQ](https://www.rbi.org.in/scripts/FAQView.aspx?Id=115) distinguishes individuals from companies. Railor restricts the personal outward-remittance products to personal requests. A sole proprietor’s eligibility depends on the actual payment purpose and account.

For a company in India paying a US or UK service invoice, the [IndusInd Bank standard tariff](https://www.indusind.bank.in/content/dam/indusind-corporate/schedule-of-charges/trade-and-forex/Standard-Trade-Remittance-Pricing-SOC.pdf) lists the A2 remittance and SWIFT charges separately in sections 5.3 and 5.4. [Service-import instructions](https://www.indusind.bank.in/content/dam/indusind-corporate/Other/SOP-for-Handling-International-Trade-Transactions-under-FEMA-23R.pdf) on page 19 describe the relevant non-trade process. Confirm the invoice classification and account plan with the bank. Railor shows the two charges before tax. The exchange rate, taxes, correspondent fees, credited amount and arrival time remain unconfirmed. The daily price monitor checks the revision, both charges and the exclusions.

### Afriex Business sandbox

[Sign up with a work email](https://business.afriex.com/). In **Test** mode open **Developer → API Keys**. Create a key restricted to **Read** on **Rates and quotes**. The [permission table](https://docs.afriex.com/api-reference/permissions) maps the quote endpoint to `TRANSACTION.QUOTE.READ`. The full payouts preset includes unnecessary write access. Follow the [authentication guide](https://docs.afriex.com/api-reference/authentication) for IP restrictions. If your account requires signed requests, ask for a compatible sandbox configuration before using this checker. Never weaken an account’s existing controls.

Supply the sandbox key through a private environment variable named `RAILOR_AFRIEX_SANDBOX_KEY`. From the repository root, run `pnpm --filter @railor/core exec tsx ../../apps/web/scripts/check-afriex-sandbox.ts --pair=USD-GHS`. You can also test GBP-GHS, USD-KES, GBP-KES, USD-NGN, GBP-NGN and EUR-NGN. These are test requests from the collection plan. Country or account approval is still required. A rejected request does not prove that a country is unavailable to every customer.

The checker sends one [quote request](https://docs.afriex.com/api-reference/endpoint/transactions/quote) for 1,000 units from a business wallet to a bank channel. It supplies no customer or recipient and cannot create a transfer. It checks amounts, currency, fee arithmetic and payout truncation, then discards the prices. Its result only reports test availability, scope and whether a fee was returned. It has no access to the pricing database. A channel estimate can change when a specific bank is known. Obtain permission for commercial display and retention, full funding costs, recipient-specific pricing evidence, bank deductions and delivery before using a production quote.

### Other business pricing contacts

* [Grey Business](https://grey.co/business/api) lists bank payouts in Ghana, Bangladesh and other markets. The [standard terms](https://grey.co/legal/terms-and-conditions) prohibit API benchmarking and scraping. Contact business@grey.co for express written comparison rights before using a feed. [Account registration](https://app.grey.co/auth/register) and [business eligibility](https://business-support.grey.co/en/articles/17600355-which-countries-and-businesses-are-eligible-for-grey-business) alone are insufficient.
* [Rafiki by NALA](https://www.rafiki.com/request-a-demo) takes applications by invitation. Its [FAQ](https://www.rafiki.com/faq) describes USD, EUR, GBP and CAD funding and a target of at least USD 400,000 in monthly payments. If Railor is applying as a data publisher, describe that role accurately. Ask for a quote feed that covers [bank payments in Bangladesh](https://docs.rafiki.com/docs/country-coverage-asia-bangladesh-payout) and [Ghana](https://docs.rafiki.com/docs/country-coverage-africa-ghana-payout). The ability to pay out to a bank does not establish support for every recipient type.
* [Yativo](https://app.yativo.com/) offers a [sandbox](https://docs.yativo.com/yativo-fiat/sandbox) and a [fee lookup](https://docs.yativo.com/yativo-fiat/fees). Its [rate endpoint](https://docs.yativo.com/fiat-api-reference/payments/exchange-rate) creates a time-limited quote. Request a non-binding comparison feed with funding costs, local payout costs, tax and bank delivery before collecting production prices.
* [Transend](https://transend.com.sg/contact-us/) can confirm Singapore transfer fees separately from the one-way rate. [ONEPIP Malaysia](https://contactus.onepip.net/home/my/en) lists [OPX API access](https://www.onepip.net/business/my/en/) for partners. The application page returned HTTP 405 in our browser check. If it cannot be opened, use the published customer service contact mycustomercare@onepip.net to ask for FX Rate Inquiry permissions and a public display agreement.
* [Zuba signup](https://dash.zuba.com/auth/signup) opens its [sandbox](https://docs.zuba.com/2026-11-05/quickstart). Ask [Zuba sales](https://zuba.com/booking-demo) for a restricted quote path for Ghanaian bank deposits. The [documented scopes](https://docs.zuba.com/2026-11-05/authentication) couple quote creation with payout privileges. Do not connect payout-capable credentials to Railor.
* Use the [Bluevine partner form](https://www.bluevine.com/partner/form) to request licensed access for US business accounts. Its [international payment table](https://www.bluevine.com/business-checking/international-payments/send) includes local NPR and COP. Payments to a country in USD cannot establish a payout in that country's own currency. See the [terms for use of site information](https://www.bluevine.com/terms-use).
* [PEXX](https://pexx.com/platform/request-demo) documents an [indicative exchange rate](https://docs.pexx.com/docs/payout-integration-flow). Never create a payment to obtain a final price. [Raiz](https://www.raizfinance.com/contact) offers a sandbox for African payouts. Request the full bank funding cost separately from a balance-funded payout.

### Optional Wise comparison feed

Get approval for the [website comparison use case](https://wise.com/partner/website-partnerships) and the [authenticated comparison endpoint](https://docs.wise.com/api-reference/comparison/comparisonget). Confirm the specific display, distribution, caching and retention rights needed for Railor. Only then configure the optional server secret `RAILOR_WISE_COMPARISON_TOKEN`. The web app never reads this from a user's account connection. Leave it unset to keep existing public checks.

Interactive personal sends with market data enabled use the documented 2026Q4 endpoint. Only the currencies, amount, two countries and a flag excluding Wise are sent. A declined or malformed response supplies no extra prices. The credential is never passed into public transports, cross-host redirects or client results. The adapter accepts only matching country and amount observations collected in the preceding 24 hours. The shared pricing code checks the fee and payout arithmetic, keeps the newest verified observation per provider and labels it as consumer context. These observations cannot win a payout comparison. Scheduled collection keeps its existing sources. The partner path was tested with synthetic responses and has not been verified against a live credential.
