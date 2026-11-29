# Railor launch audit

2026-11-29. Source: the repository, the live site (`https://www.railor.xyz`), a crawl of all 58 sitemap URLs, DNS lookups, `pnpm typecheck`, `pnpm test`, `pnpm audit --prod`, and the existing `PRODUCTION_READINESS.md` / `RAILOR_PRODUCT_PRIORITIES.md`.
Not tested: signing up (it creates an account, so I left that to you), real provider checkouts, real email delivery, Lighthouse/PageSpeed (the public API quota was exhausted), and anything behind sign-in in a browser.

## Verdict

**Ready for a public soft launch as a free comparison tool with alerts and a developer API. Not ready to be "the end of build", and not ready to learn from users.**
The product itself is far more complete than most launches: 58 public pages all return 200, no duplicate titles, one H1 per page, no mobile overflow, a layered CSP and security headers, rate limits, magic-link + Google sign-in, a billing path, nightly crons, source monitoring with alerts, and about 800+ tests. The gaps are the things around the product: you cannot see what users do, you cannot earn from the free path, and three fixes are written but not live.

## A. Fix before you publish (blockers)

| # | Issue | Evidence | Fix |
|---|---|---|---|
| 1 | **Unshipped work.** The SEO + performance work is not committed or deployed. Live still has no `robots.txt` (404), no canonical on 37 of 58 pages, generic homepage title, no share image, and a **1.27 MB homepage** (~560 KB is unused calculator data). | live crawl; `git status` | Review and commit the SEO files, deploy, then follow `docs/SEO.md` section 7 (Search Console) |
| 2 | **Next.js 15.5.28 has 3 moderate advisories** (GHSA-7qx7-33qx-rqx2, GHSA-f3mh-rxg3-f5g2, GHSA-pc58-hwjq-p385). Your own docs say zero advisories; that is no longer true. | `pnpm audit --prod` | Patch bump to `15.5.29` (published), rebuild, test, deploy |
| 3 | **No analytics and no error monitoring.** Nothing in the web app reports visits, conversions or crashes. You would launch blind. | grep: no Sentry/PostHog/Plausible/Vercel Analytics | Add a cookieless analytics tool (Plausible, Umami or Vercel Web Analytics) so the privacy page's "two strictly necessary cookies" stays true, and Sentry (or Vercel's error tracking) for server and client errors. Track: calculator used, "Go to provider" click, sign-up, alert created |
| 4 | **The free path earns nothing.** "Go to provider" (`/go/<slug>`) sends people to provider sites with no affiliate or referral tag. Revenue is only subscriptions ($2.99 / $9.99 / $29), and most visitors never sign in. | `lib/provider-go.ts`, no affiliate code | Apply to provider affiliate/partner programmes (the big remittance apps and the INR-corridor providers all run them), add tags inside `providerLink()`, and add a plain "Railor may earn a commission" disclosure. `/go` already centralises every outbound click, so this is a small change |
| 5 | **The homepage headline price can be a first-transfer promo.** The live hero shows Ria's welcome offer (93,586.93 INR, above mid-market) as the single result; the prices page ranks four offers above any standard price and labels the top one "Cheapest". It is labelled, but a first-time visitor will read "above mid-market" as too good to trust, and the real standard price is not what they see. | live hero and `/prices` | Default the hero and the "Cheapest" badge to the best standard price; show offers as a separate "new-customer offers" chip. Keep the labels |
| 6 | **No social proof.** Testimonials are correctly hidden in production (no real quotes), so the page makes claims with nothing behind them. | `testimonials.tsx` | Get 3 real quotes from early users before launch, or replace with a dated number you can prove (prices checked, providers tracked) |

## B. Strongly recommended in week one

- **Speed.** Homepage answers in ~2.3 s and `/prices` in ~1.8 s because every public page is rendered per request (`force-dynamic`) and runs a DB migration check, session lookup and platform counts. Guides, help, docs and company pages could be cached (ISR) with the nav's signed-in state read on the client. This is the biggest remaining lever for LCP and for surviving a launch traffic spike on a small database. Also re-encode the hero film (3 MB desktop / 1.5 MB mobile).
- **Email authentication.** SPF and DKIM exist for `mail.railor.xyz` (Resend). DMARC is `p=none` with no report address. Add `rua=` reports, watch for a week, then move to `p=quarantine`. Magic-link deliverability is your sign-in; test Gmail, Outlook and Zoho inboxes.
- **Uptime and alerting for the website itself.** Ingestion has Cloud Monitoring alerts; the website has `/status` and a health route but I found no external uptime check. Add one (UptimeRobot, Better Stack) on `/api/health/live` and the homepage.
- **Search Console** per `docs/SEO.md`. Confirm whether the property is a Domain property or covers `www`.
- **Billing mode.** Confirm Vercel Production has `DODO_PAYMENTS_ENVIRONMENT=live_mode` and `BILLING_ALLOW_TEST_MODE` unset, and make one real $2.99 payment yourself end to end before announcing paid plans.
- **Legal.** Terms and Privacy exist. Have them reviewed for India and the EU/UK (you collect email addresses and show financial comparisons), and add a visible affiliate disclosure when item A4 ships.

## C. Would I use Railor as a user?

**Yes, for one job: "I'm about to move $1,000–$10,000 to India; what actually arrives?"** On the live site I got a ranked list of 12 providers for USD→INR in under 3 seconds, each with the rupees received, fee, bps, mid-market gap, speed and the source/time of the price. Nothing else I found does that with provenance. That is the product.

What I would do next, and where it lets me down:
1. **I compare, then click "Go to provider."** Good. But I have no reason to come back tomorrow, because there is no target-rate alert ("tell me when USD/INR hits 95"). Current alerts are daily / weekly / "smart" (when the best price moves). Target-rate alerts are the habit-forming feature on every rate site, and it is the first item in the "not built" list.
2. **I can't tell whether the top result applies to me.** Promo rows and "Partial estimate" rows sit among clean ones. The labels are honest but there is no "just show me the standard prices that apply to my account" switch.
3. **Signing in is not obviously worth it for a casual user.** The free plan's one rate alert and three saved routes are fair, but the sign-up pitch on the calculator is "Email me updates", which now opens the new dialog; I would like to subscribe with an email only (this exists for guests via `subscribeToRateUpdates`, so surface it).
4. **As a freelancer** I need the next step after choosing a route: invoice, receipt documents (FIRA/e-FIRC), and a record for my accountant. `RAILOR_PRODUCT_PRIORITIES.md` correctly ranks this as the stickiest feature and says it is not built.
5. **Trust.** The company/trust pages and per-price sources are the strongest part. What is missing is a named team, a contact email and a real address on the Company page. Fintech buyers look for these.

## D. Features not implemented (from the repo's own docs and the code)

Already acknowledged as missing or incomplete:
- Invoice / payment-request creation and tracking, receipt document inbox (FIRA, e-FIRC), accounting reconciliation (CSV first, then Zoho/Tally). Priorities 1–3.
- Saved verified customer profile and onboarding checklist. Priority 4.
- Official account quotes for the first providers customers actually use. Priority 5. Most catalog providers have no quote adapter.
- Collection tracking / exception inbox. Priority 6.
- Realised-cost and settlement analytics; **target-rate** and budget notifications. Priority 7.
- Payment execution, beneficiary creation: deliberately off in production.
- WhatsApp alerts (planned for Pro and above; nothing is sent), Slack and webhook alerts, benchmarking numbers, orchestration, unified API: all "coming soon" with notify-me buttons.
- Card pricing: "coming soon" in the calculator.

Not in any doc, worth adding (ordered by launch value):
1. **Target-rate alert** (in-app and email): one number, one click.
2. **Affiliate-aware `/go` links** with disclosure (revenue, section A4).
3. **A real "Railor" rate widget / embed** for freelancer blogs, communities and newsletters ("USD→INR, live, via Railor"). Free distribution and backlinks.
4. **A shareable result link and image** ("I'd get ₹92,880 via X"): the compare page already has URLs; add a share button and use the OG card.
5. **Corridor pages from real data** (USD→PHP, USD→NGN, GBP→INR, AED→INR) using the same template as the six new pages, only where prices exist. This is how the long tail of "send money to X" searches is won.
6. **Weekly "what actually arrived" email** from your own price data. Doubles as the first content people can cite.
7. **Hindi (and later Tamil/Telugu) interface** for the India audience; the product's first customer is Indian freelancers.
8. **Public provider pages.** `/providers` is behind sign-in, so none of the "Wise vs Remitly" long-tail traffic is capturable. Consider a read-only public layer.
9. **A web app manifest / install prompt** (it 404s) so mobile users can pin it.

## E. Production-readiness checklist

| Area | State |
|---|---|
| Typecheck | passes (`pnpm typecheck`, all workspaces) |
| Unit and integration tests | core (61 files), SDK and connector pass. Web: 694 pass, **1 fails** (`lib/pricing-query.test.ts` expects country `IN`, gets `US`) because of uncommitted edits to `lib/pricing.ts` / `price-destination.ts` that are not part of the pushed code |
| Production build | passes (checked earlier today, no warnings) |
| CI | typecheck, test, build, worker tests, Python SDK tests, Postgres migration run twice (idempotence). Good |
| Dependencies | **3 moderate advisories in Next 15.5.28** (see A2). Python runtime reported clean in your 31 Oct review |
| Secrets | `.env` is git-ignored; only `.env.example` is tracked |
| Headers and CSP | nonce CSP, XFO, nosniff, referrer policy, HSTS present on live |
| Auth | magic link and Google; demo route is disabled in production (returns `demo_unavailable` / 403); health-ready is protected (401) |
| Rate limiting | present on sign-in, alerts and admin actions |
| Data freshness | Cloud Run ingestion every 6 h with failure and missing-run alerts; Vercel crons for rollups, source monitor, rate alerts (daily 02:30 UTC), quote snapshots |
| Email | Resend with DKIM and SPF on `mail.railor.xyz`; DMARC `p=none` |
| Monitoring | ingestion: yes. **Web errors and analytics: none.** External uptime: none found |
| SEO | everything written and tested, **not deployed** |
| Legal pages | present; privacy states two necessary cookies and no tracking |
| Backups / DR | a private backup and restore test were recorded on 29 Oct 2026; confirm Neon's point-in-time retention on your plan |

## F. Launch plan, in order

1. **Today.** Commit the SEO work and the Next patch bump, run tests, deploy.
2. **Today.** Add analytics + error monitoring + an uptime check. Without these the next steps teach you nothing.
3. **This week.** Hero shows standard price first. Ship target-rate alert. Apply for 3–5 affiliate programmes and wire `/go`.
4. **This week.** Get 3 real quotes from your first users. Add a named team and contact email to the Company page.
5. **Launch.** Product Hunt + one honest Show HN (the "price evidence" angle), plus 5–10 genuine answers in freelancer and expat communities. Details in `docs/SEO.md` section 8.
6. **Weeks 2–4.** Watch Search Console, analytics and error logs; pick the next feature from what people actually do (sign-up rate after a comparison, clicks per provider, alert creation), not from the roadmap.


## G. UI / UX audit

**What works.** Calculator-first landing, readable type, show-don't-tell cards, source and time on every price, consistent segmented controls, loading skeletons, error and 404 pages, skip link, `lang="en"`, no horizontal overflow at 320-1440 px (your own release checks, plus mine at 375 px), reduced motion respected, no images without `alt`, every form control labelled on `/prices`.

**Changed in this pass (not yet committed).**
- App comparison card: removed the "Price observations" pill and the "I'm receiving as" label. Personal / Freelancer / Business now carry icons like the homepage, use the same order, and no longer truncate on a 375 px screen.
- Pay-method picker redesigned: an icon plus one name (Bank transfer, Wire transfer, Card, Transfer app), a small "Soon" tag on Card, no sentences and no rail chips. The old explanations moved into tooltips.

**Still to fix.**
1. **Accessible names.** 7 links/buttons on `/prices` have no text or `aria-label`; 19 controls are smaller than 32 px (the touch guideline is 44 px). Mostly icon buttons and chips.
2. **Jargon.** "Market estimates on", "Partial estimate", "Market reference", "bps" and "First-transfer offer" are accurate but read as insider language. Add one plain-English line on first view or in a tooltip; keep the labels.
3. **The result list is long and promo-heavy** on USD to INR (12 rows, the top four are new-customer offers). Add a "standard prices only" default (A5).
4. **The calculator carries three jobs** (compare, save, alert) before the user has chosen anything; save and alert only matter after a pick.
5. **No Hindi or other Indian language**, and no region auto-detect beyond the default USD to INR.
6. **No web app manifest**; the site cannot be installed or pinned on a phone.
7. **New-account empty states** ("what do I do first?") could not be tested without creating an account. Do a clean-account walkthrough on a phone before launch.

## H. Frontend code

- Stack: Next 15 App Router, React, Tailwind plus CSS modules, motion, lucide. About 77,500 lines in `apps/web` and 2,500 in the shared UI package. First-load JS is 103 kB shared and 177-192 kB per page: good.
- **Very large client components** carry most of the risk: `swap-quote.tsx` (~700 lines), `price-provider-browser.tsx` (~640), `quick-quote.tsx` (440). They mix data loading, state, layout and copy. Split them before adding more features; each tweak is easy to get wrong.
- **Dead CSS** remains from removed features (search styles in `nav.module.css`, old `.methodRails` and `.methodPanelHead` in `price.module.css`). Harmless, but remove it.
- **Rendering.** Every public page is `force-dynamic` (see B). Static content pages could be ISR.
- **Tests.** About 700 unit and component tests. The browser journeys are Python scripts in `apps/web/e2e/*.py` that are **not in CI**, so UI regressions (like a broken dropdown) are caught by hand.
- `next.config.ts` is clean; `images.unoptimized` is intentional (logos come from `/api/logos`). Three 1.7-2 MB PNGs in `public/images` are not used on the landing page; delete or compress them.

## I. Backend and data

**Strong.**
- `pnpm typecheck` passed across workspaces in this audit; 39 migrations, run twice in CI against Postgres for idempotence; production never auto-migrates a hosted database.
- Input validated with zod; the `v1Route` wrapper gives every `/v1` endpoint auth, usage metering and idempotency; internal cron routes use `cronGuard`; connector polling is token-authenticated and rate limited; rate limits are atomic in Postgres and store only hashes.
- The evidence model keeps source, retrieval time and a basis label on every price; missing fees are never shown as zero.
- Ingestion on Cloud Run with scoped identities, snapshots, a review queue and alerting.

**Risks.**
1. **Third-party fragility and terms.** A large share of prices come from providers' public calculators (`retail-calculators.ts`, ~1,500 lines, plus per-provider modules). Providers can change a page or block you, and some terms forbid automated access. Pursue partnerships so the important providers move to official or permitted feeds, and keep the "dated estimate" labels honest.
2. **Per-request cost and latency.** Public price checks run live provider lookups and a Postgres rate-limit write on each request; the read cache is 120 s. A traffic spike (a Product Hunt day) multiplies provider calls, DB connections and third-party API spend. Add a short shared cache per route and amount, and watch Neon connection limits.
3. **Schedulers.** `vercel.json` schedules six jobs. `/api/internal/webhook-deliveries` and `/api/internal/payments-reconcile` are documented as "every minute" but are not scheduled there. Payments are off in production, so this is dormant; confirm webhook retries are scheduled elsewhere before you advertise webhooks.
4. **No OpenAPI spec.** API docs are hand-written; SDKs and docs can drift. Generate a spec from the zod schemas.
5. **Stale copies in the repo.** `.claude/worktrees/*` holds four old full copies of the project inside the repo folder. They are untracked, but they slow searches and can confuse tools. Delete them once you are sure nothing in them is needed.
6. **Uncommitted edits that are not part of this work** (pricing files in `packages/core`, `apps/web/lib/pricing.ts`, `price-destination`, `quick-quote.tsx`): one test fails because of them, and `packages/core/src/logos.ts` showed two duplicate-key type errors while I was working. Finish or revert them before committing.
7. **Single point of failure.** One Neon database serves reads, writes, rate limits and sessions. Confirm Neon's backup retention and keep a restore runbook; your 29 Oct restore test is a good start.

## J. Business model

**What you sell today.**
- Free: unlimited price checks, public guides, API (500 requests), 1 rate alert, 3 saved routes.
- Plus $2.99, Pro $9.99, Business $29 per month (card/UPI through Dodo as merchant of record, USDC through ArcPay); a legacy $29 "Founding" plan; top-ups; Enterprise "Contact us"; admin-run **paid placements** labelled "Promoted"; developer API and MCP server.
- Not present: affiliate commissions, annual plans or discounts, free trials, a referral programme, usage-based API pricing above 100k requests.

**Assessment.**
1. **The wedge is right, the positioning is too wide.** The strongest, most testable audience is Indian freelancers and exporters receiving USD (your own priorities doc says so), plus senders to India found through search. The site also pitches businesses, finance teams, developers, AI agents, policies, approvals, payroll and routing. For launch, sell one story (what actually arrives in my account) and let everything else be quiet depth.
2. **Subscriptions alone will not carry it.** At $2.99 a month the buyer pays for alerts and saved state, which most casual users do not need. At realistic early volumes that is pocket money. The two scalable lines are (a) affiliate commissions on funded transfers, which is how comparison sites in this category earn, and (b) B2B: API volume and company workflows. Subscriptions are a useful third.
3. **Trust versus money.** Affiliate links and paid placements fit a trust brand only if ranking never depends on commission. Publish a short ranking policy, keep the "Promoted" and "Offer" labels, disclose commissions on every outbound click, and never label a commissioned provider "Cheapest" unless it is on standard terms.
4. **Cost to serve grows with free usage.** Free checks cost real money in provider lookups, database writes and AI/search calls (the research pipeline uses several paid APIs). Add a free-tier cache and per-IP limits (the rate limiter exists) and track cost per 1,000 checks.
5. **Pricing structure.** Add an annual option (for example two months free) and a 7-14 day Pro trial, and measure the upgrade moment: the first time someone tries to set a second alert or save a fourth route (the upgrade prompts exist).
6. **Moat.** A maintained, evidenced, dated price history and eligibility rules are hard to copy; the daily snapshots and change feed are the asset. Say so on the site and start publishing the monthly "what actually arrived" note from that data.
7. **Regulatory posture.** "Not a bank, not a payment provider, no advice" is stated repeatedly and payments are off. Keep it that way until a licensed partner exists. When you add affiliate links, check the advertising rules for financial promotions in your target markets.

**Numbers you need before spending on marketing.** Cost per 1,000 price checks; sign-up rate after a comparison; share of checks that click "Go to"; commission per funded transfer by provider; free-to-paid conversion; monthly infrastructure cost at 10x traffic. You have none of these yet because there is no analytics (A3).

## K. Final blockers, in one list

1. Finish or revert the other uncommitted pricing edits (one failing test, the `logos.ts` type errors), then commit and deploy the SEO and UI work.
2. Bump Next to 15.5.29.
3. Add analytics, error monitoring and an uptime check.
4. Hero and "Cheapest" badge to standard prices; offers separate.
5. Affiliate links with disclosure on `/go`.
6. Three real testimonials or a provable number; a named team and contact on the Company page.
7. Clean-account walkthrough on a phone: sign up, first comparison, first alert, first upgrade.
