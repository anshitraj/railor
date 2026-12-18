import Link from "next/link";
import { EXCHANGE_FEEDS, PUBLISHED_PRICING } from "@railor/core";
import audit from "../../../../../../packages/core/src/public-pricing/provider-source-audit.json";
import discovery from "../../../../../../packages/core/src/public-pricing/corridor-discovery.json";
import pricingReview from "../../../../../../packages/core/src/public-pricing/provider-pricing-review.json";
import { Screen } from "../../../../components/docs/screens";
import { Step } from "../../../../components/docs/guide";
import { DocsHeader } from "../../../../components/docs/docs-header";
import { PricingSourceDirectory } from "../../../../components/docs/pricing-source-directory";
import { BenchmarkIllustration, DataStatusLegend } from "../../../../components/docs/docs-visuals";
import { ProviderFeatureComparison } from "../../../../components/app/provider-feature-comparison";
import { INDIA_EXCHANGES } from "../../../../lib/india-exchanges";
import { pageMetadata } from "../../../../lib/seo";

export const metadata = pageMetadata({
  markdown: true,
  title: "Pricing, Sources & Provider Coverage",
  description: "How Railor compares account quotes, live public calculators, 240+ published fee schedules and crypto order books with official source verification.",
  path: "/docs/pricing",
});

export default function PricingDocsPage() {
  const entries = audit.providers.map((provider) => {
    const schedule = PUBLISHED_PRICING.find((item) => item.slug === provider.slug);
    const review = pricingReview.providers.find(item => item.slug === provider.slug);
    return { slug: provider.slug, name: provider.name, website: provider.website,
      sourceStatus: review?.checkedAt ? `${review.status === "readable" ? "Page retrieved" : "Retrieval unavailable"} · ${new Date(review.checkedAt).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" })} UTC` : "No public page retrieved",
      pricing: review?.summary ?? discovery.providers.find(item => item.slug === provider.slug)?.pricingNote ?? (provider.slug === "wise" ? "Public sender reference and authorized account quote adapters. Sender pricing is not the Indian receiving-account price, which is read separately from Wise's pricing-page calculator (USD only)."
        : provider.slug === "skydo" ? "Own public calculator FX feed plus published fee slabs and GST. Indicative model; no executable account quote."
          : provider.slug === "mulya" ? "Own public calculator FX observation plus published all-inclusive fee. Retrieval time is available; rate-publication time is not supplied."
          : schedule ? schedule.partial ? "Published fee information; missing account, tax or partner-cost conditions prevent a complete-price recommendation." : "Published standard fee model at a reference FX rate, subject to profile, plan and product restrictions."
            : ["airwallex", "dlocal"].includes(provider.slug) ? "Authorized account quote adapter exists; pricing depends on account region, method and fee completeness. No universal public all-in price."
              : "No complete amount-specific public price is integrated for every route. Provider eligibility, commercial access and all cost components require confirmation."),
      // Wise's schedule covers one product (India receiving), so its directory entry keeps the provider's own pricing page.
      pricingUrl: (provider.slug === "wise" ? undefined : schedule?.sourceUrl) ?? review?.sourceUrl ?? provider.pricingUrls[0],
    };
  });
  return <>
    <DocsHeader eyebrow="Using Railor" title="Pricing and sources">
      Learn how fees and exchange rates affect a payout, what each price label means and where to verify a provider’s terms.
    </DocsHeader>
    <Step title="Compare two quotes" id="compare-two-quotes">
      <p>Start with the same sending amount, time and payment method. In <a href="/app/prices">Convert currencies</a>, check the estimated payout and the label beside the provider name.</p>
      <Screen name="details" eager>Example comparison. A published estimate uses a fee schedule. Confirm the final price with the provider.</Screen>
      <p>Suppose you send 1,000 USD. Provider A charges 5 USD and converts the rest at 84 INR per dollar. Provider B charges no fee but converts at 83.50.</p>
      <dl className="manual-terms">
        <div><dt>Provider A</dt><dd>995 × 84 = <strong>83,580 INR</strong></dd></div>
        <div><dt>Provider B</dt><dd>1,000 × 83.50 = <strong>83,500 INR</strong></dd></div>
      </dl>
      <p>Provider A delivers 80 INR more before any recipient fees. This is an arithmetic example. The screenshot shows a separate sample quote.</p>
    </Step>
    <section id="sources" className="scroll-mt-24 space-y-4"><h2>How prices and sources work</h2><p>Check the type of evidence behind a price before treating it as a complete payout.</p>
      <DataStatusLegend />
      <details className="rounded-xl border border-[var(--color-line)] p-4"><summary className="cursor-pointer font-semibold">Every source type, in detail</summary>
      <dl className="mt-4 space-y-4 text-[15px]">{[
        ["Your account quote", "Returned by an authorized provider API for your account. A conversion-only quote still cannot stand in for a payout price. Expired quotes are excluded."],
        ["Published estimate", "An official fee schedule applied to the amount, currency, product and profile you selected. It is an estimate, even when every published cost component is modeled."],
        ["Public FX observation", "A rate from a provider's public calculator. Skydo and Mulya public FX observations are used when valid and fresh; they are not locked account quotes. The fee schedule remains separate."],
        ["Known costs only", "A fee is documented but taxes, partner charges, plan access or other conditions are missing. The receive amount is a reference before those unknown costs; it cannot be advertised as the lowest total."],
        ["Provider pricing", "A provider is discoverable but sets an account- or transaction-specific price. Published fee components are available in its details. Missing costs are never converted to zero."],
        ["Fresh public comparisons", "For personal transfers, amount-checked Wise comparison observations collected within 24 hours appear beside provider prices. Sender and recipient countries are preserved. They are third-party consumer references, not account quotes, and do not become the complete-quote winner. Different sender countries, stale observations and business profiles stay in Market view."],
        ["First-transfer offers", "An explicitly promotional public calculator capture is labelled separately with its funding method. It appears only for the exact captured amount, pair and personal profile, and is removed after 24 hours. It is never rescaled, guaranteed for 24 hours or ranked as the universal cheapest route. A Xoom example checked on 30 October 2026 was USD 1,000 → INR 95,046, bank funded, with a zero transfer fee; card fees differed. That dated example is not an ongoing rate."],
        ["Historical context", "Dated World Bank remittance surveys remain in Historical data with their original amounts and collection dates. They are not used as current prices."],
        ["Tax and receipt fields", "Filled from each provider's own pages. “Not stated on the pages checked” means those pages say nothing; “Unknown” means they have not been read yet. Wise's help centre says tax on its fee is included or shown at payment, and that it issues a NOC for business INR transfers, which the partner bank turns into a FIRA. Remitly, Western Union and OFX add taxes on top of their fees. Xoom and WorldRemit state only what applies to Indian taxes."],
      ].map(([title, description]) => <div key={title}><dt className="font-semibold">{title}</dt><dd className="mt-1 leading-relaxed text-[var(--body)]">{description}</dd></div>)}</dl></details>
    </section>
    <section id="calculations" className="scroll-mt-24 space-y-4"><h2>How the estimates are calculated</h2><p>Subtract the sending fee, convert the balance, then subtract any receiving fee. Railor compares the result with the mid-market rate. One basis point is 0.01 percentage points.</p>
      <BenchmarkIllustration />
      <p>A negative cost means the estimated payout exceeds the mid-market benchmark. When a fee is unknown, Railor identifies the missing information.</p>
      <details className="rounded-xl border border-[var(--color-line)] p-4"><summary className="cursor-pointer font-semibold">Fee models by provider, checked 29 October to 18 November 2026</summary><ul className="mt-4 list-disc space-y-3 pl-5 text-[15px] leading-relaxed text-[var(--body)]">
        <li><a href="https://www.refrens.com/receive-international-payments-india" target="_blank" rel="noreferrer noopener">Refrens</a>: bank/ACH/wire fee of 1.5% or lower, with a USD 60 cap and taxes included. The USD model applies that standard fee; additional FX conversion remains unconfirmed. Card processing uses a different tariff.</li>
        <li><a href="https://www.salt.pe/international-payments" target="_blank" rel="noreferrer noopener">Salt</a>: published 1.75% including GST and no advertised FX markup. Current onboarding and the final transaction terms remain unconfirmed; calculator placeholders are not captured as live rates. This remains a conditional reference.</li>
        <li><a href="https://www.skydo.com/send-money-to-india" target="_blank" rel="noreferrer noopener">Skydo</a> (re-checked 18 November 2026): USD 19 through USD 2,000; USD 29 through USD 10,000; then 0.3%. The recipient pays the fee plus 18% GST; the sender pays Skydo nothing. Zero FX margin and a FIRA for every payment. The public calculator's own fresh FX observation is preferred over the common reference rate.</li>
        <li><a href="https://www.infinityapp.in/faqs/articles/what-infinity-charges-for-bank-transfer-payments" target="_blank" rel="noreferrer noopener">Infinity</a> (re-checked 18 November 2026): 0.5% flat for bank transfers, zero FX markup; card payments are priced differently. Its <a href="https://www.infinityapp.in/blog/international-payments-india-startup-founders" target="_blank" rel="noreferrer noopener">own explanation</a> says GST is included and FIRA is free. Above USD 50,000, custom pricing is required.</li>
        <li><a href="https://wise.com/in/pricing/business/receive" target="_blank" rel="noreferrer noopener">Wise Business, India receiving</a> (read from its pricing-page calculator on 18 November 2026): for USD to INR paid by ACH, a 1.6% conversion fee plus a fixed USD 1.46, with 18% GST on the fee, at the mid-market rate. Wise's <a href="https://wise.com/help/articles/71lNXW0Ls3gEFhUH8PtodV/receiving-payments-for-indian-businesses" target="_blank" rel="noreferrer noopener">help centre</a> also says an equivalent of USD 2 is charged for the e-FIRC, while the pricing page calls the e-FIRC free, so the price stays partial. Other currencies and Swift or wire payments are not priced. It is its own product, separate from "Client sends with Wise".</li>
        <li><a href="https://www.mulya.co/" target="_blank" rel="noreferrer noopener">Mulya</a>: advertised 1% all-inclusive, no FX markup and no additional GST charged by the provider. Its own public calculator rate is used when available; retrieval time is shown because the endpoint does not supply a rate-publication timestamp.</li>
        <li><a href="https://payglocal.in/compare/payglocal-vs-skydo" target="_blank" rel="noreferrer noopener">PayGlocal bank collections</a>: USD 10 through USD 2,000; USD 18 through USD 7,500; then 0.25%, plus GST. “From 0.25%” is not applied to small invoices.</li>
        <li><a href="https://razorpay.com/accept-international-payments/money-saver/" target="_blank" rel="noreferrer noopener">Razorpay MoneySaver</a>: 1% for standard bank transfers, with INR 1,000 flat below INR 100,000, plus GST. Payment links and card checkout are different products. Expired promotions are not applied.</li>
        <li><a href="https://payzoll.finance/" target="_blank" rel="noreferrer noopener">PayZoll</a>: the current homepage advertises 1% and zero FX markup. A previously assumed USD 10 floor is not imposed without current source evidence. Minimums, tax inclusion and partner charges remain unconfirmed, so the displayed figure is a known-fee reference.</li>
        <li><a href="https://dashx.xyz/tools/currency-converter" target="_blank" rel="noreferrer noopener">DashX</a>: its public converter and official <a href="https://dashx.xyz/llms.txt" target="_blank" rel="noreferrer noopener">product summary</a> publish a 0.30% fee with zero FX markup. The model uses the common FX reference; tax inclusion and the account's final conversion price are not verified. Its untimestamped homepage widget is not treated as a live quote.</li>
        <li><a href="https://www.xflowpay.com/pricing" target="_blank" rel="noreferrer noopener">Xflow</a> (re-checked 18 November 2026): Starter is USD 12 through USD 2,000, then 0.6%; Growth is USD 20 through USD 5,000, then 0.4%. Plans can be switched any time, so the cheaper one for the amount is shown. Xflow charges no GST (US entity); reverse charge may apply to the flat fee. Its withdrawal rate is not stated to be mid-market, so the price stays partial. An authorized Xflow quote replaces this reference when supplied.</li>
        <li><a href="https://www.winvesta.in/faqs/global-collections-account/what-are-the-charges-for-the-global-collections-account" target="_blank" rel="noreferrer noopener">Winvesta</a>: the standard USD model is USD 3 plus 0.99%. The reference assumes a non-JPMC account with 18% GST and monthly USD receipts no higher than USD 2,000. Account type and monthly volume are unknown, so this is conditional.</li>
      </ul></details>
      <details className="rounded-xl border border-[var(--color-line)] p-4"><summary className="cursor-pointer font-semibold">Stablecoin off-ramps for USDT and USDC to INR</summary>
        <p className="mt-4 text-[15px] leading-relaxed text-[var(--body)]">Each exchange's own fee page: the entry-tier fee on its INR market and what it costs to move INR to a bank. The rate is the exchange's live order book, which Railor never converts or guesses, and 1% TDS is withheld on every sale. Xflow and XEROF settle against an invoice or payout and quote the INR leg per payment, so they carry no published INR total.</p>
        <ul className="mt-4 list-disc space-y-3 pl-5 text-[15px] leading-relaxed text-[var(--body)]">{INDIA_EXCHANGES.map((exchange) => <li key={exchange.slug}><a href={exchange.feeSource} target="_blank" rel="noreferrer noopener">{exchange.name}</a>: {exchange.feeLabel}. {exchange.feeNote} INR to your bank: {exchange.withdrawalNote ?? (exchange.withdrawalFee ? `₹${exchange.withdrawalFee} a withdrawal` : "no fee")}</li>)}</ul>
        <p className="mt-4 text-[15px] leading-relaxed text-[var(--body)]">Signed-in accounts see what each exchange would pay for the amount entered. The market data is read on the server from the exchange's own public endpoint (none needs an API key) on 18 November 2026. Where the exchange publishes its order book the amount walks the live bids; Flitpay publishes only its best bid, so its whole amount is priced at that bid and the card says so. Each quote shows the best bid, when it was observed (the exchange's own timestamp, or Railor's read time where the exchange sends none) and its gap to Wise's mid-market USD/INR rate. It is a market reference, not a quote. Before a price is shown the bid must be above zero and not above the exchange's own ask, carry a timestamp under two minutes old where the exchange sends one, and sit within 30% of Wise's mid-market rate; anything else is dropped and the card says why. The trading fee, 18% GST (unless the published fee includes it), 1% TDS and the INR withdrawal come off. Reads are shared for 15 seconds across every viewer, so a busy page costs an exchange next to nothing. ZebPay's endpoint answered a plain curl that day, but its Cloudflare refused Railor's server with HTTP 403, so its card says so until ZebPay allows it. Endpoints:</p>
        <ul className="mt-4 list-disc space-y-3 pl-5 text-[15px] leading-relaxed text-[var(--body)]">
          {EXCHANGE_FEEDS.map((feed) => <li key={feed.slug}><a href={feed.docs} target="_blank" rel="noreferrer noopener">{feed.name}</a>: <code className="break-all">{feed.endpoint}</code></li>)}
          {INDIA_EXCHANGES.filter((exchange) => exchange.noLivePrice).map((exchange) => <li key={exchange.slug}>{exchange.name}: no live price. {exchange.noLivePrice}.</li>)}
        </ul>
      </details><p>These are each provider's advertised terms, not an independent tax determination or approval of your account. A receiving service, a sender's payout account, card checkout and stablecoin off-ramp are different products and cannot share a fee simply because both mention USD and INR.</p>
    </section>
    <section id="india-payout-sources" className="scroll-mt-24 space-y-4">
      <h2>India payouts and public APIs</h2>
      <p>For inward USD wires, the bank may use its TT Buying rate when the funds are credited. The effective rate is the INR credited divided by the total USD paid. At the same USD 1,000 payment size, ₹93 per USD and ₹92 per USD differ by ₹1,000 before any further deductions. Match the transfer date, funding rail and charge instructions when comparing receipts. <a href="https://www.hdfc.bank.in/remittance/fees-and-charges">HDFC Bank fee schedule</a></p>
      <details className="manual-more"><summary>India payout providers and data limitations</summary><ul className="list-disc space-y-3 pl-5 text-[15px]">
        <li><strong>KoinBX.</strong> Railor reads the public INR order books for USDT and USDC. It shows a gross sale estimate from the available bids. INR withdrawal charges and GST treatment require confirmation. <a href="https://koinbx.com/publicapi">KoinBX market and asset APIs</a></li>
        <li><strong>CoinSwitch PRO.</strong> The public USDT/INR ticker returned the last trade with blank bid and ask. The spot WebSocket documents public order-book subscriptions. REST depth required signed authentication in Railor's check. <a href="https://api-trading.coinswitch.co/spot/reference/">REST documentation</a> · <a href="https://api-trading.coinswitch.co/spot/websockets/order-book">Public spot stream</a></li>
        <li><strong>BuyUcoin.</strong> Its public INR-USDT book returned 11.48 USDT at its best bid on 19 November 2026, with sharply lower bids after that. It separately publishes a 0.24% GST-inclusive spot trading fee. The spread and available bids made this unsuitable as a payout price for a 1,000 USDT sale. <a href="https://apidocs.buyucoin.com/">BuyUcoin API</a> · <a href="https://www.buyucoin.com/fee">Fee schedule</a></li>
        <li><strong>SETTLE by LedgerPe.</strong> The public USDT and USDC calculators illustrate a 0.50% fee. An amount- and network-specific INR quote requires a provisioned partner key and expires after 30 seconds. <a href="https://settle.ledgerpe.com/docs">SETTLE quote API</a> · <a href="https://settle.ledgerpe.com/convert/usdt-inr">USDT calculator</a></li>
        <li><strong>OnMeta.</strong> Documents API payouts in INR funded by USD or USDC for eligible platforms. Pricing requires merchant access. <a href="https://onmeta.in/cross-border-payouts-to-inr">OnMeta payout product</a></li>
      </ul></details>
    </section>
    <section id="ranking" className="scroll-mt-24 space-y-4"><h2>What “recommended” means</h2><p>Railor ranks complete prices that fit the selected profile by the estimated amount the recipient gets. A lower fee alone cannot establish the highest payout.</p>
      <p>Rows marked <strong>Potentially cheaper</strong> have costs that still need confirmation. Check taxes, funding method and payout charges. A provider can appear in search even when it has no quote for your amount.</p>
    </section>
    <section id="routing" className="scroll-mt-24 space-y-4"><h2>What routing can do today</h2><p>Price Check compares amounts. A connected route plan also considers eligibility, policy and the available provider quotes. A balanced plan can favor delivery speed or provider reliability over the largest receipt.</p>
      <p>Expired quotes and quotes for a different transfer are excluded. Railor does not split the transfer across providers. <a href="/docs/payments">Check payment availability</a> before planning an integration.</p>
      <p>Additional coverage reviewed: <a href="https://in.pingpongx.com/" target="_blank" rel="noreferrer noopener">PingPong</a> publishes India receiving support but directs customers to dashboard fees; <a href="https://www.karboncard.com/faqs/what-are-the-charges-for-receving-an-inward-remittance" target="_blank" rel="noreferrer noopener">Karbon</a> describes country-, currency- and method-dependent charges. Neither is assigned a universal invented price.</p></section>
    <section id="freshness" className="scroll-mt-24 space-y-4"><h2>Rates, dates and freshness</h2><p>The panel refreshes every minute while you are using it. That refresh time is different from a source's collection time. Public Wise observations can be shared briefly; Skydo calculator FX is cached for 20 seconds and rejected if its own timestamp is missing, invalid, too far in the future or older than ten minutes. Its wall-clock timestamp is parsed explicitly as India time.</p><p>When the provider FX feed cannot be used, a published schedule may be illustrated at the common reference FX rate with that limitation in its notes. Fee schedules show their review date; they are not relabeled “live” when the page refreshes. The Source tab distinguishes the fee review from a provider FX observation.</p></section>
    <section id="provider-coverage" className="scroll-mt-24 space-y-4"><h2>Provider coverage and source audit</h2><p>The October 2026 audit covers {audit.providers.length} providers. Railor could read {pricingReview.providers.filter(provider => provider.status === "readable").length} official sources. A retrieved page can describe a product without publishing a complete price.</p>
      <p>Search for a provider below. Follow its pricing link to verify fees for the correct product, account type and country.</p>
      <PricingSourceDirectory entries={entries} /></section>
    <section id="features" className="scroll-mt-24 space-y-4"><h2>Selected provider features</h2><p>These published feature comparisons supplement the source audit. Provider approval and exact product access must still be confirmed.</p><ProviderFeatureComparison /></section>
    <section id="community-discovery" className="scroll-mt-24 space-y-4">
      <h2>Discovering more providers by corridor</h2>
      <p>Reddit discussions and X searches helped surface providers such as LemFi, Sendwave and NALA. The catalog cites official provider terms for each route. Prices and delivery methods can change with the sender's location, amount and payment method.</p>
      <p>Each provider below has official sources for its route and customer type. Bank entries cover USD-funded SWIFT wires into INR accounts, with the applied exchange rate and deductions still to confirm. Each community lead links back to the original discussion.</p>
      <ul className="list-disc space-y-3 pl-5 text-[15px]">
        <li><strong>AED → INR, personal:</strong> Careem Pay, Botim Money, Aspora, e&amp; money, Al Ansari Exchange, LuLu Exchange and Taptap Send.</li>
        <li><strong>AED → USD:</strong> Careem Pay, e&amp; money and Al Ansari Exchange for personal transfers; Wio products are recorded separately for personal and business accounts. Currency conversion alone does not include all international transfer fees.</li>
        <li><strong>USD → INR, personal:</strong> Aspora, Remitly and Xoom. These do not automatically qualify for commercial invoice collections, which are compared separately.</li>
        <li><strong>US bank-funded personal transfers.</strong> Xoom's calculator is checked for bank deposits to Bangladesh, the Dominican Republic, Indonesia, Kenya, Mexico, Nepal, Pakistan, the Philippines, Rwanda, Sri Lanka and Vietnam, alongside India and Singapore. Country-specific amount restrictions and first-transfer terms apply. <a href="https://www.xoom.com/legal/xoom-transfer-fees">Xoom fee terms</a></li>
        <li><strong>MXN → USD:</strong> ARQ, formerly DolarApp, has separate personal and business products. Global66 remains a candidate requiring confirmation: its previously indexed Mexico-to-US page redirects to a general page. Reverse-direction support is never assumed.</li>
      </ul>
      <p>ARQ distinguishes digital-dollar balances from bank USD payouts. A published ACH charge is not the complete MXN-to-USD price. <a href="https://wise.com/help/articles/2932360/guide-to-aed-transfers" target="_blank" rel="noreferrer noopener">Wise's AED guide</a> also limits AED funding to an existing Wise balance; an AED conversion rate alone does not establish a UAE bank-funded transfer route.</p>
      <div className="space-y-2">{discovery.providers.map(provider => <details key={provider.slug} className="rounded-xl border border-[var(--color-line)] p-4">
        <summary className="cursor-pointer font-semibold">{provider.name} · sources and limitations</summary>
        <p className="mt-3 text-[15px]">{provider.pricingNote}</p>
        <ul className="mt-3 space-y-2 text-[15px]">{provider.sources.map((url, index) => <li key={url}><a href={url} target="_blank" rel="noreferrer noopener">Official source {index + 1} · {new URL(url).hostname}</a></li>)}</ul>
        <ul className="mt-3 space-y-2 text-[15px] text-[var(--body)]">{provider.discovery.map((url, index) => <li key={url}><a href={url} target="_blank" rel="noreferrer noopener">{url.includes("reddit.com") ? "Reddit discovery discussion" : "X provider profile"} {index + 1} · not pricing evidence</a></li>)}</ul>
      </details>)}</div>
    </section>
    <p><Link href="/prices" className="font-semibold text-[var(--color-orange-deep)]">Return to Price Check →</Link></p>
  </>;
}
