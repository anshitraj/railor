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

### Checks at all scheduled amounts

On 25 December 2026 at 07:53–07:57 UTC an anonymous public-source check exercised the 140 requests in the collection plan. Each of the 63 currency pairs has a personal and a business send at the standard amount. Seven priority pairs add a small personal transfer and a larger business transfer. This test excludes the Indian receipts and the two extra PHP cases above.

| Send type | Cases | FX benchmark | Provider result | At least one full payout | Two comparable payouts | Both live | Needs one more | Needs two |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Personal | 70 | 70 | 68 | 68 | 63 | 63 | 5 | 2 |
| Business | 70 | 70 | 70 | 53 | 7 | 3 | 46 | 17 |
| Total | 140 | 140 | 138 | 121 | 70 | 66 | 51 | 19 |

Half of the checks had at least two complete payouts on compatible terms, up from 63 of 140 in the earlier 07:09–07:13 UTC check. All 121 cases with a complete payout had at least one live provider quote. Two direct public calculators supplied compatible prices in 66 cases (47.1%). The other four comparisons used RemitBee’s published business pricing alongside a live quote, twice for CAD to INR and once each for CAD to EUR and PHP. The last two columns count missing complete payouts. Requiring two live calculators leaves 74 cases open. Responses can change with the amount and time. The historical standard separately requires a third provider and consistent methods over 30 days.

The seven new personal comparisons used bank funding from [Japan](https://wise.com/help/articles/2932156/guide-to-jpy-transfers) to the UK, US and UAE, [Switzerland](https://wise.com/help/articles/2932338/guide-to-chf-transfers) to the US, [Singapore](https://wise.com/help/articles/2932159/guide-to-sgd-transfers) to Malaysia, [Malaysia](https://wise.com/help/articles/2932332/guide-to-myr-transfers) to the UAE, and the [UAE](https://wise.com/help/articles/2932360/guide-to-aed-transfers) to [Pakistan](https://wise.com/help/articles/2932334/guide-to-pkr-transfers). AED to PHP for a personal sender and USD to [LKR](https://wise.com/help/articles/2955300/guide-to-lkr-transfers) for a business each returned a first complete payout. The calculator must show an enabled bank transfer for the exact currencies, budget and customer type. The [GHS guide](https://wise.com/help/articles/2949655/guide-to-ghs-transfers) currently suspends bank deposits. Recheck this restriction before restoring that method. New reviews apply to future captures with matching dated evidence.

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

## Access worth requesting

Ask for written permission to show and retain the intended price fields. A private customer key alone does not establish redistribution rights. Use the connection screen or a server-side secret store, never an issue, chat message, client bundle or test fixture.

| Priority | Request | What it would add |
| --- | --- | --- |
| 1 | [Airwallex scoped API access](https://www.airwallex.com/docs/developer-tools/api/manage-api-keys) and [transfer pricing](https://www.airwallex.com/docs/api/2024-09-27/payouts/transfers) | Seek an approved platform integration with actual FX, local or SWIFT payout fee, applicable taxes and delivery terms for a specified plan and beneficiary country. FX access alone leaves these costs open. |
| 2 | [dLocal Payouts v3 Quote API](https://docs.dlocal.com/reference/create-quote-payouts-v3) | Request activation with the technical account manager, especially for USD-funded local currency payouts. Validate the total debit including fees and taxes. |
| 3 | [Wise Comparison API](https://docs.wise.com/api-reference/comparison) | Request authenticated access and permitted comparison uses. Treat the collected price and speed observations as informational benchmarks. |
| 4 | [Xflow](https://docs.xflowpay.com/exports/latest/api) | Use an authorized account for Indian exporter settlement FX. Keep unknown transfer fees separate. |
| 5 | [FXC Intelligence business pricing](https://www.fxcintel.com/sme-b2b-international-payments-pricing-data) | Ask for a licensed sample for the same country pairs, business profiles, amounts, timestamps and payment methods. The public checks here cannot establish comparative market leadership. |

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

### Optional Wise comparison feed

Get approval for the [website comparison use case](https://wise.com/partner/website-partnerships) and the [authenticated comparison endpoint](https://docs.wise.com/api-reference/comparison/comparisonget). Confirm the specific display, distribution, caching and retention rights needed for Railor. Only then configure the optional server secret `RAILOR_WISE_COMPARISON_TOKEN`. The web app never reads this from a user's account connection. Leave it unset to keep existing public checks.

Interactive personal sends with market data enabled use the documented 2026Q4 endpoint. Only the currencies, amount, two countries and a flag excluding Wise are sent. A declined or malformed response supplies no extra prices. The credential is never passed into public transports, cross-host redirects or client results. The adapter accepts only matching country and amount observations collected in the preceding 24 hours. The shared pricing code checks the fee and payout arithmetic, keeps the newest verified observation per provider and labels it as consumer context. These observations cannot win a payout comparison. Scheduled collection keeps its existing sources. The partner path was tested with synthetic responses and has not been verified against a live credential.
