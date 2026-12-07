# Railor SEO: audit, implementation and growth plan

Written 2026-11-29 against the live site (`https://www.railor.xyz`) and the codebase.
Nothing here claims a page is indexed. Indexing is Google's decision; the only evidence is Google Search Console (see "Search Console").

## 1. Initial audit

**Stack.** Next.js 15 (App Router) on Google Cloud Run. Pages are server-rendered (`force-dynamic`), so crawlers get full HTML. Nonce-based CSP set in `middleware.ts`.

**Canonical host.** `https://railor.xyz` answers `308 → https://www.railor.xyz/`. The production origin is therefore **`https://www.railor.xyz`**, and that is what the sitemap already used.

### Critical problems (found live)
| # | Problem | Evidence |
|---|---|---|
| 1 | **No `robots.txt`** | `GET /robots.txt` returned a 404 HTML page |
| 2 | **No canonical tag on any page** except guides | homepage `<head>` had none |
| 3 | **Homepage title/description were generic and off-topic**: "Financial infrastructure, mapped." | `<title>` on the live homepage |
| 4 | **No Open Graph or Twitter tags, no share image** | homepage `<head>` |
| 5 | **No structured data** on the homepage (guides had Article + FAQ only) | no `ld+json` |
| 6 | **Homepage HTML was 1.26 MB**; ~650 KB was a calculator result (market coverage + a historical survey) the hero never reads | RSC payload analysis |
| 7 | **No landing pages for the target searches** (USD to INR fees, provider comparison, freelancers, business payouts, stablecoin) | route list |

### Important improvements
- Private areas (`/app`, `/admin`, `/api`, `/v1`, sign-in, setup, invites) had no consistent `noindex`.
- `.mp4` files ran through the CSP middleware on every range request; `/video` and `/images` had `max-age=0`.
- `NEXT_PUBLIC_APP_URL` fell back to `http://localhost:3000` in code, so a missing variable would leak localhost into canonicals and the sitemap.
- Homepage H1 ("Send more home. Lose less on the way.") said nothing searchable. Replaced on 1 Dec 2026; see "Decisions for you".

### Missing infrastructure
robots.txt, share image, site-wide JSON-LD (Organization / WebSite), breadcrumbs, a test for the sitemap, internal links to the search-intent pages.

### Already good (kept)
Server-rendered HTML, one `<h1>` per page, a working sitemap on the right host, Article + FAQ markup on guides, 20+ India/USD-INR guides with live ranking, `/go/*` already `noindex`, the apex → www redirect, HTTPS + HSTS, lazy-loaded images with `alt`.

## 2. What was implemented

### Technical SEO
- `lib/seo.ts`: one source of truth for the origin (`NEXT_PUBLIC_APP_URL`, else `https://www.railor.xyz` in production), `absoluteUrl()` (strips query/fragment), `pageMetadata()` (title, description, canonical, Open Graph, Twitter, image that always agree), and the list of private paths.
- **Canonicals everywhere.** The root layout sets `alternates.canonical = "./"`, which Next resolves to each page's own path on the canonical host, so every page gets one automatically and `?amount=`, `?from=` etc. are stripped. Pages that set their own canonical (guides, new pages) keep it.
- **`app/robots.ts`**: allow `/`; disallow `/app/ /admin/ /api/ /v1/ /auth/ /go/`; sitemap + host. `/_next` is not blocked, so CSS/JS stay fetchable. `/login`, `/welcome`, `/invite`, `/oauth`, `/compare` are deliberately **not** disallowed: they carry `X-Robots-Tag: noindex, nofollow`, and a crawler can only obey noindex on a page it may fetch.
- **`middleware.ts`**: `X-Robots-Tag: noindex, nofollow` on every private path (pages and route handlers). `.mp4/.webm/.avif/.gif/.woff` now skip the middleware.
- **`app/sitemap.ts`**: public pages only (new landing pages, docs, help, guides, legal). Excludes signed-in areas, sign-in, APIs, provider profiles (they ask for sign-in) and live status. `lastmod` only where a page has a real review date (guides, landing pages).
- **Structured data** (`lib/seo-schema.ts`, `components/seo/json-ld.tsx`): Organization, WebSite and WebApplication on the homepage; WebPage + BreadcrumbList + FAQPage on each landing page; BreadcrumbList added to guides. No ratings, reviews, prices, address, credentials, partners or social profiles (none exist in the repo to link), and no `SearchAction` (public search doesn't exist).
- **Share card** (`app/opengraph-image.tsx`, `app/twitter-image.tsx`, `lib/share-card.tsx`): 1200×630, real logo lockup, product line, "A comparison platform, not a bank". No figures, so it never goes stale.

### Metadata
Homepage: **Title** `Railor | Compare USD to INR Rates, Fees & Payouts`, **description** `Compare USD to INR exchange rates, transfer fees, payout speeds and payment providers. Find the right international payment route with Railor.` Hero lead now says "Compare USD to INR and other routes…". Every landing page has its own title (≤ 61 chars) and description (≤ 160), checked by a test.

### Landing pages (new, each a different search intent)
| URL | Intent | What is unique |
|---|---|---|
| `/usd-to-inr` | "USD to INR", "USD to INR exchange rate", "best USD to INR rate" | Live mid-market rate with source and time, a converter table computed from it, and the live provider ranking |
| `/usd-to-inr-fees` | "USD to INR transfer fees" | The four places cost hides; live table of stated fees with the colour/bps rating and cost vs mid-market |
| `/compare-payment-providers` | "compare USD to INR payment providers" | What to compare; how Railor labels price firmness; what Railor is and isn't |
| `/freelancer-payments-india` | "receive USD payments in India" | Receiver's view: ways to get paid, who pays the fee, records to keep |
| `/business-payouts-india` | "cross-border business payments India" | Volume, limits, verification, API; links to docs |
| `/stablecoin-to-inr` | "USDC to INR", "USDT to INR" | How a stablecoin becomes INR, what changes the result, honest compliance note; links to the real comparison |

All six share `components/marketing/seo/seo-landing.tsx` (one H1, breadcrumb, FAQ whose text is identical to its markup, related links, CTA, "content reviewed" date and the not-a-bank/not-advice disclaimer). Copy lives in `lib/seo-pages.ts`. Live figures come only from Railor's own price check and show their source and time; if they can't be read, the block says so instead of showing a number.

`/guides/usd-to-inr` (the live "top 10" guide) is kept. It is educational and ranks providers; `/usd-to-inr` is the rate/converter hub. See "Remaining issues" for the cannibalisation watch.

### Internal linking
Footer: the old "Legal" column is merged into "Company" and a new "Compare" column links all six pages (site-wide). Each landing page links to the others, to the guides and to `/docs/pricing`.

### Performance
- Homepage payload: removed the unused `marketCoverage` and `historicalPricing` from the hero calculator's props: **≈ 560 KB less HTML/RSC** (hero data 655 KB → 97 KB measured).
- Earlier this session: scroll jank fixes, off-screen animation pausing, cached wheel lookups, stale-while-revalidate site stats, long-lived cache headers for `/video` and `/images`, mp4 out of middleware.
- Not changed: hero film (3 MB desktop / 1.5 MB mobile) still loads after first paint. Re-encoding smaller is the next real LCP/bandwidth win.

### Verified locally (2026-11-29)
`tsc --noEmit` clean; `next build` exits 0 with no warnings and lists the six new routes plus `/robots.txt`, `/sitemap.xml`, `/opengraph-image`, `/twitter-image`; 10 new unit tests pass (canonicals, sitemap has no private or duplicate URLs, robots, titles/descriptions, schema). In the dev server: canonical, OG/Twitter and JSON-LD present on `/` and all six pages; query strings stripped from canonicals; `X-Robots-Tag: noindex, nofollow` on `/login`, `/app/*`, `/welcome`, `/compare/*`. Not verifiable from here: Google indexing, PageSpeed scores, Search Console state.

## 3. Files

Created: `lib/seo.ts`, `lib/seo-schema.ts`, `lib/seo-pages.ts`, `lib/share-card.tsx`, `lib/seo.test.ts`, `components/seo/json-ld.tsx`, `components/marketing/seo/seo-landing.tsx`, `components/marketing/seo/live-blocks.tsx`, `app/robots.ts`, `app/opengraph-image.tsx`, `app/twitter-image.tsx`, `app/(public)/{usd-to-inr,usd-to-inr-fees,compare-payment-providers,freelancer-payments-india,business-payouts-india,stablecoin-to-inr}/page.tsx`, `docs/SEO.md`.
Modified: `app/layout.tsx`, `app/page.tsx`, `app/sitemap.ts`, `middleware.ts`, `components/marketing/footer.tsx`, `components/marketing/home/hero.tsx`, `app/(public)/guides/[slug]/page.tsx`.

## 4. Decisions for you
1. **Homepage H1.** Decided 1 Dec 2026: the H1 is now "Keep more of every global transfer." with the sub-line "Every hidden charge, disclosed." (it replaced "Send more home. Lose less on the way."). It stays currency-neutral because Railor covers more than India; the USD→INR intent still lives in the title, description and hero lead. One place to change it: `components/marketing/home/hero.tsx`.
2. **Legal/tax wording** on `/freelancer-payments-india` and `/stablecoin-to-inr` is deliberately general (keep inward-remittance proof; check crypto tax/reporting with a professional). Have someone qualified review it before you rely on it.
3. **Social profiles.** None are in the repo, so `Organization.sameAs` is empty. Add LinkedIn/X/GitHub/Product Hunt URLs to `organizationJsonLd()` when they exist.

## 5. Remaining issues
- **Needs deployment**: nothing above is live until this is deployed. The live site still has no robots.txt.
- Confirm production's `NEXT_PUBLIC_APP_URL` is exactly `https://www.railor.xyz` (not the apex, not localhost). The live sitemap already shows www, so it looks right.
- `/guides/usd-to-inr` and `/usd-to-inr` both rank providers live. If Search Console later shows them competing for the same queries, 301 the guide to `/usd-to-inr` or differentiate further.
- Core Web Vitals field data does not exist until the site has traffic. Lab numbers were not measured with PageSpeed (no API access from here); run it after deploy.
- Hero film weight (above). Homepage still ships ~137 KB of inline SVG and a 44 KB globe-dots path.
- No public provider pages (they ask for sign-in), so there is no long-tail "Wise vs X" content. That is a product decision, not a bug.
- Help-article and docs pages only have generic titles from their layouts; unique descriptions would help.

## 6. Deployment
1. Merge to `main` (once CI passes, `.github/workflows/deploy-web.yml` deploys to Cloud Run).
2. In GitHub → Settings → Secrets and variables → Actions confirm the variable `NEXT_PUBLIC_APP_URL=https://www.railor.xyz`; it is compiled into the build. No DNS change is needed: apex → www already redirects.
3. After deploy verify (replace nothing, these are the real URLs):
   - `https://www.railor.xyz/robots.txt` shows the rules and the sitemap line.
   - `https://www.railor.xyz/sitemap.xml` lists the six new URLs.
   - View source on `/` and `/usd-to-inr`: one canonical on `www`, OG/Twitter tags, `ld+json` blocks.
   - `curl -sI https://www.railor.xyz/login` shows `x-robots-tag: noindex, nofollow`.
   - `https://www.railor.xyz/opengraph-image` returns a PNG.
4. Validate markup: Google Rich Results Test and the Schema.org validator on `/`, `/usd-to-inr` and `/guides/usd-to-inr`.
5. Share the homepage in a message/LinkedIn post preview to check the card (LinkedIn Post Inspector and the X card preview).

## 7. Search Console: exactly what to check and submit
Search Console is already verified; do not create another property. Things only you can do there:

1. **Which property is it?** Settings → check the property type.
   - A **Domain** property (`railor.xyz`, DNS-verified) covers apex and www. Good.
   - A **URL-prefix** property `https://railor.xyz/` only sees the redirect. Add a URL-prefix property for **`https://www.railor.xyz/`** (or switch to a Domain property), because that is where pages are indexed.
2. **Sitemaps** → submit `https://www.railor.xyz/sitemap.xml` (after deploying). Remove any old sitemap entry that points at the apex or at `localhost`. Status should become "Success"; "Discovered URLs" should match the count in the file.
3. **URL Inspection** (top bar) for each of these, then "Test live URL", then **Request indexing**: `/`, `/usd-to-inr`, `/usd-to-inr-fees`, `/compare-payment-providers`, `/freelancer-payments-india`, `/business-payouts-india`, `/stablecoin-to-inr`. In the live test confirm "Page is indexable", the Google-selected canonical is the same URL, and "Crawl allowed: Yes".
4. **Also inspect `https://railor.xyz/`**: expect "Page with redirect". That is correct.
5. **Pages (Indexing) report**, after a few days:
   - "Blocked by robots.txt" should only list `/app/`, `/admin/`, `/api/`, `/v1/`, `/auth/`, `/go/`.
   - "Excluded by 'noindex' tag" should be sign-in, setup, invite, compare. Expected.
   - "Alternate page with proper canonical" for URLs with `?amount=` or `?from=`: expected.
   - "Crawled – currently not indexed" on the new pages is normal at first; do not resubmit repeatedly. Improve the page and links instead.
   - "Duplicate, Google chose different canonical": inspect the URL; this is the signal that `/usd-to-inr` and `/guides/usd-to-inr` overlap.
6. **Enhancements**: after indexing, check Breadcrumbs and FAQ for errors.
7. **Experience → Core Web Vitals** and **Settings → Crawl stats**: watch for host errors and slow response.
8. Recheck at 7, 14 and 28 days. A page is indexed only when URL Inspection says "URL is on Google". A sitemap entry is not evidence.

## 8. Off-page: brand and links (no purchased or automated links)
**Positioning (use verbatim everywhere).**
- One line: *Railor compares USD to INR rates, fees and payout speeds so you can see what actually arrives.*
- Short: *Railor is a cross-border payment comparison platform. It shows what each bank, transfer app and stablecoin route delivers for the amount you send, with the source and time of every price. It is not a bank or a payment provider and never holds your money.*
- Do not claim partnerships, user counts, savings figures or "cheapest" without a dated, sourced number.

**Where to be listed (genuine, free or earned).**
- Product Hunt (launch with the free comparison as the hook), Hacker News "Show HN" only if there is something technical to show (the price-evidence model, the API/MCP server).
- Startup/product directories: BetaList, Indie Hackers, Uneed, AlternativeTo (as an alternative to rate-checking sites), StartupBase, Fazier.
- Fintech/India-focused: Inc42 / YourStory / Entrackr tips for a launch note, r/IndiaInvestments and r/developersIndia posts only as helpful answers, never link-dropping.
- Developer surfaces: GitHub org README, npm/PyPI package pages for the SDKs (they link home), an MCP server directory listing, the API docs submitted to API directories.
- LinkedIn company page and the founder's profile with the positioning line; X account with the same bio. Add them to `organizationJsonLd().sameAs`.

**Earn links with content people cite.**
- Publish a **monthly "what actually arrives" data note**: median cost vs mid-market for USD→INR by amount, from Railor's own price checks, with method and dates. This is original data journalists and freelancer communities can cite.
- Freelancer-community answers (Upwork/Fiverr forums, indie freelancer groups): link to the fee explainer only when it answers the question.
- Offer expert quotes on remittance costs to fintech writers; write one guest piece with real data.
- Keep a visible, dated methodology page (`/docs/pricing`, `/company/trust`): it is what makes the numbers linkable.

## 9. Prioritised 30-day plan
**Week 1 — ship and verify**
1. Deploy; run the checks in section 6.
2. Search Console: sitemap, inspect + request indexing for the 7 URLs (section 7).
3. Set up LinkedIn, X and Product Hunt profiles with the positioning text; add to `sameAs`.
4. Run PageSpeed Insights on `/`, `/usd-to-inr`, `/prices` (mobile) and record the baseline.

**Week 2 — performance and content**
5. Re-encode the hero film smaller (target < 1.2 MB desktop, < 700 KB mobile) and re-measure LCP.
6. Unique meta descriptions for help articles and docs pages.
7. Review the legal/tax wording on the two India pages with a qualified person.

**Week 3 — first earned links**
8. Publish the first "what actually arrives" data note (one page, one chart, method + date) and link it from `/usd-to-inr`.
9. Submit to 4–5 directories; post a genuine Show HN / Product Hunt launch.
10. Answer 5–10 real freelancer questions in communities, linking only where it helps.

**Week 4 — measure and adjust**
11. Search Console Performance: which queries show impressions; compare `/usd-to-inr` vs `/guides/usd-to-inr`.
12. Fix anything in Pages/Enhancements; improve (not resubmit) any "Crawled – not indexed" page.
13. Plan month 2: a corridor page only where there is real, distinct data (for example USD→PHP or USD→NGN if those are priced), not more INR keyword variants.

**Success measures (honest).** Branded searches ("Railor"), impressions and average position for "USD to INR" cluster queries, number of referring domains, indexed pages in Search Console. Do not expect rankings for "USD to INR" within 30 days; that query is dominated by large currency sites. The realistic month-one goal is correct indexing, a recognisable brand, and long-tail traffic for fees / freelancer / stablecoin questions.

## 10. AI assistants and agents

**In the code.** Every AI bot may read public pages, training crawlers included; only SEO harvesters, data resellers and scraping tools are refused (`lib/bot-guard.ts`). Live price endpoints still answer only this site's own pages. `/llms.txt`, `/llms-full.txt`, the About page and Organization JSON-LD say that railor.xyz is not affiliated with railor.eu. `server.json` at the repository root describes the MCP server for the official registry. IndexNow runs daily from Cloud Scheduler (`railor-indexnow`), so Bing gets new URLs without extra work.

**Needs an account holder (once).**

1. **Bing Webmaster Tools** (https://www.bing.com/webmasters): sign in, choose "Import from Google Search Console", then check `sitemap.xml` is listed.
2. **Official MCP registry.** Install `mcp-publisher`, then in Git Bash from the repository root, keeping `key.pem` outside the repository:
   - `openssl genpkey -algorithm Ed25519 -out ~/railor-mcp-key.pem`
   - `echo "v=MCPv1; k=ed25519; p=$(openssl pkey -in ~/railor-mcp-key.pem -pubout -outform DER | tail -c 32 | base64)"` and add that text as a TXT record on `railor.xyz` itself.
   - `MCP_PRIVATE_KEY="$(openssl pkey -in ~/railor-mcp-key.pem -noout -text | sed -n '/priv:/,/pub:/p' | sed '1d;$d' | tr -d ' :\n')" mcp-publisher login dns --domain railor.xyz`
   - `mcp-publisher publish`
3. **Other directories:** submit `https://www.railor.xyz/api/mcp` to Glama, Smithery and cursor.directory.
4. **SDKs.** `.github/workflows/sdk-release.yml` publishes them. npm: create the `railor` organization and add an automation token as the `NPM_TOKEN` repository secret, then push the tag `sdk-npm-v0.2.0`. PyPI: add that workflow as a pending trusted publisher for project `railor` (environment `pypi`), then push `sdk-python-v0.2.0`.
5. **Mentions by others** (what moves AI answers most): Product Hunt, Show HN, relevant Reddit threads and "money transfer comparison" lists. Write the name as "Railor.xyz".

**Check again** two to four weeks after deploy: ask each assistant "What is Railor.xyz?" and a few buyer questions, and compare with 8 December 2026, when four clean Claude answers named railor.xyz in none.
