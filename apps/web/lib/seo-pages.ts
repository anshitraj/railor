import { ANSWER_PAGES } from "./answer-pages";
import { providerQuestions } from "./transfer-questions";
import { BUYER_GUIDES } from "./buyer-guides";
import { wiseBusinessGermany, wiseBusinessIndia } from "./public-price-examples";
import type { Faq } from "./seo-schema";
import { COUNTRY_PAGE_COUNT, CURRENCY_COUNT } from "./coverage-counts";

/**
 * The search landing pages. Each answers a different question, so no two repeat each
 * other with swapped keywords. Facts are limited to what Railor's own product does;
 * anything that depends on a person's tax or legal position says to check with a professional.
 */
export type SeoPageId =
  | "wise-alternatives"
  | "payroll-cost-comparison"
  | "audit-transfer-fees"
  | "stablecoin-vs-bank-transfer"
  | "usd-to-inr"
  | "usd-to-inr-fees"
  | "compare-payment-providers"
  | "freelancer-payments-india"
  | "business-payouts-india"
  | "stablecoin-to-inr"
  | "send-money-abroad"
  | "stablecoin-cash-out"
  | "send-money-to-family"
  | "exchange-rate-markup"
  | "first-transfer-offers"
  | "contractor-payments"
  | "money-transfer-comparison-api"
  | "monito-alternative";

export interface SeoSection {
  id: string;
  heading: string;
  paragraphs?: readonly string[];
  /** A short list; each item is "Bold lead: sentence" or a plain sentence. */
  items?: readonly string[];
  /** A request or snippet shown exactly as written. */
  code?: string;
}

export interface SeoPage {
  id: SeoPageId;
  path: `/${string}`;
  /** The page's own <title> text (the site name is added). */
  title: string;
  description: string;
  eyebrow: string;
  h1: string;
  intro: readonly string[];
  /** ISO date the content was last reviewed. Shown on the page and used as the sitemap lastmod. */
  updated: string;
  cta: { label: string; href: string; hint: string };
  sections: readonly SeoSection[];
  faq: readonly Faq[];
  /** Other Railor pages worth reading next, by path. */
  related: readonly { href: string; label: string; note: string }[];
}

const COMPARE_USD_INR = "/prices?from=USD&to=INR&amount=1000";

export const SEO_PAGES: readonly SeoPage[] = [
  {
    id: "usd-to-inr",
    path: "/usd-to-inr",
    title: "USD to INR: Live Rate and What Actually Arrives",
    description: "See the live USD to INR mid-market rate and the rupees that arrive through each provider, ranked by what the recipient receives, with the source of every price.",
    eyebrow: "USD to INR",
    h1: "USD to INR: the rate, and the rupees that actually arrive",
    intro: [
      "The number on a currency converter is not the number that lands in your bank account. Providers add a fee, a markup on the exchange rate, or both. Railor shows the live mid-market rate as the yardstick, then ranks providers by the rupees the recipient actually receives.",
    ],
    updated: "2026-11-29",
    cta: { label: "Compare USD to INR with your amount", href: COMPARE_USD_INR, hint: "Free to compare. Railor doesn't move your money." },
    sections: [
      {
        id: "rate-vs-received",
        heading: "The mid-market rate is a yardstick, not a price",
        paragraphs: [
          "The mid-market rate is the midpoint between what buyers and sellers of a currency pair are willing to pay. No provider is obliged to give it to you. Compare any offer with it and the gap is the real cost of the transfer, whether the provider calls it a fee, a margin or nothing at all.",
          "That is why a provider advertising “zero fees” can still be expensive: the cost has moved into the exchange rate. What matters is the final rupee amount for the dollars you send.",
        ],
      },
      {
        id: "get-more-inr",
        heading: "How to get more rupees for the same dollars",
        items: [
          "Compare the amount received, not the headline rate: a better-looking rate can be cancelled out by a fee.",
          "Check the amount you are sending: some providers are cheaper at $200 and others at $5,000.",
          "Look at the label on each price: an account quote, a published fee estimate and a market reference are not equally firm.",
          "Weigh speed against cost: the cheapest route is not always the fastest.",
          "Confirm the final figure with the provider before you pay. Prices change through the day.",
        ],
      },
    ],
    faq: [
      { q: "What is the USD to INR exchange rate today?", a: "The live mid-market rate is shown at the top of this page with its source and the time it was read. It moves through the day, so Railor doesn't print a fixed number in the text." },
      { q: "Why is the rate I am offered lower than the one I see online?", a: "Online converters usually show the mid-market rate. Providers sell at a rate with a margin built in, and often add a fee on top. The difference is what the transfer costs you." },
      { q: "What is the best way to convert USD to INR?", a: "It depends on how much you send, how fast you need it and how you pay. Railor ranks providers by the rupees the recipient receives for your amount, and labels where each price comes from." },
      { q: "Does Railor send my money?", a: "No. Railor is a comparison platform, not a bank or a payment provider. You send the money through the provider you choose." },
    ],
    related: [
      { href: "/usd-to-inr-fees", label: "USD to INR transfer fees", note: "Where the cost hides, and which fees are high." },
      { href: "/compare-payment-providers", label: "How to compare payment providers", note: "What to check before you choose." },
      { href: "/guides/usd-to-inr", label: "Top ways to send USD to India", note: "The full live ranking, with provider details." },
      { href: "/freelancer-payments-india", label: "Getting paid in India as a freelancer", note: "Receiving USD from clients abroad." },
    ],
  },
  {
    id: "usd-to-inr-fees",
    path: "/usd-to-inr-fees",
    title: "USD to INR Transfer Fees, Explained and Compared",
    description: "Where a USD to INR transfer costs money: provider fee, exchange-rate markup and bank charges. See today's stated fees and real cost against the mid-market rate.",
    eyebrow: "Transfer fees",
    h1: "USD to INR transfer fees: what you pay and where it hides",
    intro: [
      "A transfer from dollars to rupees can cost money in four different places. Some providers show one and bury the rest. Below is what each one is, and a live table of the fees providers state for $1,000, next to what each route really costs against the mid-market rate.",
    ],
    updated: "2026-11-29",
    cta: { label: "Compare fees for your amount", href: COMPARE_USD_INR, hint: "Change the amount and see how the fees move." },
    sections: [
      {
        id: "four-costs",
        heading: "The four places a transfer costs money",
        items: [
          "The provider's fee: a flat or percentage charge, shown before you pay. Easy to see, and often the smallest part.",
          "The exchange-rate markup: the gap between the mid-market rate and the rate you are given. It is usually not itemised.",
          "Intermediary bank charges: on a SWIFT wire, banks along the way can take a cut. Who pays is set by the charge option (OUR, SHA or BEN).",
          "The receiving side: the recipient's bank or payout partner may charge to credit the money or convert it.",
        ],
      },
      {
        id: "fee-levels",
        heading: "How Railor rates a fee",
        paragraphs: [
          "Inside Railor a stated fee is rated by its share of the amount sent: up to 1% is low (green), up to 3% is moderate (yellow) and above 3% is high (red). Three percent is the figure the United Nations has set as a target ceiling for the average cost of sending remittances.",
          "The rating only covers the provider's stated fee. It does not include the exchange-rate markup, which is why the table shows the full cost against the mid-market rate as well.",
        ],
      },
    ],
    faq: [
      { q: "What are the fees for sending USD to INR?", a: "They vary by provider, amount and payment method. The table on this page shows the fee each provider states for $1,000 and the full cost against the mid-market rate, with the source of each price." },
      { q: "Is a zero-fee transfer really free?", a: "Not necessarily. A provider can earn through the exchange-rate margin instead. Compare the rupees received with the mid-market rate to see the real cost." },
      { q: "What do OUR, SHA and BEN mean on a bank wire?", a: "They decide who pays the bank charges on an international wire: the sender (OUR), shared (SHA) or the recipient (BEN). Railor explains them in a separate guide." },
      { q: "Why does a fee show as not published?", a: "Some providers set fees per account or per transaction and publish no fixed schedule. Railor shows that openly and never treats a missing fee as zero." },
    ],
    related: [
      { href: "/usd-to-inr", label: "USD to INR: live rate", note: "The mid-market rate and what arrives." },
      { href: "/guides/swift-charges-our-sha-ben-explained", label: "SWIFT charges: OUR, SHA, BEN", note: "Who pays the bank charges on a wire." },
      { href: "/guides/real-cost-of-sending-money", label: "The real cost of sending money", note: "Fees and the exchange-rate markup." },
      { href: "/compare-payment-providers", label: "How to compare payment providers", note: "Beyond fees: speed, limits and source quality." },
    ],
  },
  {
    id: "compare-payment-providers",
    path: "/compare-payment-providers",
    title: "Compare International Money Transfer Services and Apps",
    description: "Compare international money transfer apps, banks and remittance providers by exchange rate, fees, delivery time and the amount your recipient gets.",
    eyebrow: "Compare providers",
    h1: "Which money transfer service is best for your route?",
    intro: [
      "Use Railor to compare the same amount, destination and delivery method across services. Start with the amount your recipient gets after fees, then check whether the money will arrive on time.",
    ],
    updated: "2026-12-24",
    cta: { label: "Compare providers for your route", href: "/tools/compare", hint: "Every price shows where it came from." },
    sections: [
      {
        id: "what-to-compare",
        heading: "How to compare international money transfer apps and banks",
        items: [
          "What arrives: the final amount in the recipient's currency for the amount you send. This is the one number that includes fee and markup together.",
          "Speed: from “same day” to several business days. Speed is often traded against cost.",
          "The rail: a local payout, a card, a SWIFT wire or a stablecoin route behave differently on cost, limits and reversibility.",
          "Limits and checks: minimums, maximums and the identity or business verification each provider requires.",
          "Who it serves: some providers are built for individuals, others for freelancers or companies.",
        ],
      },
      {
        id: "price-labels",
        heading: "How firm is each price? Railor labels every one",
        items: [
          "Account quote: returned by a provider for a connected account. The firmest kind.",
          "Published estimate: the provider's own fee schedule applied to your amount. An estimate, even when every published cost is included.",
          "Partial estimate: a fee is published but another cost is missing or unconfirmed, so the final price must be confirmed with the provider.",
          "Market reference: a public quote or a dated consumer price. Useful for comparison, not a guarantee.",
          "First-transfer offer: a price for new customers only; later transfers cost more.",
        ],
        paragraphs: ["Where a provider's price isn't published, Railor says so. It doesn't fill the gap with a guess or count a missing fee as zero."],
      },
      {
        id: "what-railor-is",
        heading: "What Railor is, and is not",
        paragraphs: [
          "Railor compares routes. It is not a bank and not a payment provider, and it does not hold or move your money. You pay the provider you choose. Paid placements, where they exist, are labelled “Promoted”.",
          "How each price is collected and what its label means is documented in full on the pricing and sources page.",
        ],
      },
    ],
    faq: [
      ...providerQuestions,
      { q: "When should I use Railor as an alternative to Monito or MoneyTransfers.com?", a: "Try Railor when you want to see which prices are estimates, compare bank and stablecoin payouts or check what reached your account. For a second opinion, compare the same route and amount on both sites within a few minutes." },
      { q: "How does Railor rank providers?", a: "By what the recipient receives for the amount you enter, for prices that can be compared like for like. Each price carries a label showing where it comes from and how firm it is." },
      { q: "Does Railor move my money or hold funds?", a: "No. Railor is a comparison platform, not a bank or a payment provider. You send money through the provider you pick." },
      { q: "Why do some providers show no price?", a: "Some providers set prices per account or per transaction. Railor shows that the price is unpublished instead of guessing." },
      { q: "Are the prices guaranteed?", a: "No. Only an account quote is close to firm, and even that expires. Always confirm the final amount with the provider before you send." },
    ],
    related: [
      wiseBusinessGermany,
      { href: "/monito-alternative", label: "Railor vs Monito", note: "Choose a tool for your transfer." },
      { href: "/business#payroll", label: "International payroll pricing", note: "Compare what each employee receives." },
      { href: "/docs/pricing", label: "Pricing, sources & provider coverage", note: "How every price is collected and labelled." },
      { href: "/company/trust", label: "Trust: where every price comes from", note: "Sources, timestamps and how we handle gaps." },
      { href: "/guides/best-money-transfer-services", label: "The best money transfer services, ranked live", note: "A live table built from today's prices." },
      { href: "/usd-to-inr-fees", label: "USD to INR transfer fees", note: "Where the cost hides." },
    ],
  },
  {
    id: "freelancer-payments-india",
    path: "/freelancer-payments-india",
    title: "Receive International Payments in India as a Freelancer",
    description: "How freelancers in India can receive USD from clients abroad: bank wires, platforms, local accounts and stablecoins. What to compare and what to keep on record.",
    eyebrow: "For freelancers",
    h1: "Getting paid from abroad as a freelancer in India",
    intro: [
      "When a client abroad pays you in dollars, you have several ways to get rupees into your account, and they cost different amounts. As the person receiving the money you usually don't choose the route alone, so it helps to know what to ask your client and what to compare.",
    ],
    updated: "2026-11-29",
    cta: { label: "Compare routes as a freelancer", href: "/prices?from=USD&to=INR&amount=1000&profile=freelancer", hint: "Set the amount your client will pay." },
    sections: [
      {
        id: "ways-to-get-paid",
        heading: "Ways to receive USD in India",
        items: [
          "Bank wire (SWIFT): the client sends to your Indian bank account. Familiar, but intermediary and receiving charges can reduce what lands.",
          "A payment platform or marketplace payout: the platform converts and pays out. Convenient; check its fee and the rate it applies.",
          "A receiving account with local USD details: the client pays what looks like a local transfer, then the money is converted to INR. Often cheaper at higher amounts.",
          "Stablecoins: a client pays in USDC or USDT and you cash out to INR through an exchange or off-ramp. More steps, with their own fees and rules.",
        ],
      },
      {
        id: "what-to-compare",
        heading: "What to compare when you are the receiver",
        items: [
          "The rupees that arrive for the invoice amount, after the provider's fee and its exchange-rate margin.",
          "Who pays the fee: you, the client, or shared. It changes the number on your invoice.",
          "How long it takes before the money is usable.",
          "The paperwork each route produces. Keep proof of the inward remittance; your bank or provider can tell you what they issue (for example a FIRC or e-FIRA).",
        ],
      },
      {
        id: "tax-and-rules",
        heading: "Tax and rules",
        paragraphs: [
          "How export-of-services income is taxed, and whether GST applies, depends on your situation. Railor does not give tax advice: confirm with a chartered accountant. Our guide to receiving money from abroad in India covers the practical side in more detail.",
        ],
      },
    ],
    faq: [
      { q: "What is the cheapest way for a freelancer to receive USD in India?", a: "It depends on the invoice amount, how fast you need it and what your client can use. Compare the rupees received across routes with Railor, and confirm the final amount with the provider." },
      { q: "Who pays the transfer fee when a client pays me?", a: "It depends on the route and the charge option chosen. On a bank wire it can be the sender, shared or the recipient. Ask your client, and check the amount that arrives." },
      { q: "Do I need to keep proof of foreign payments?", a: "Keep the records your bank or provider issues for each inward remittance. Ask them what they provide, and talk to an accountant about what you need for tax." },
      { q: "Can I receive USDC or USDT and convert it to INR?", a: "Some routes exist, with their own fees and rules. Railor compares them on its stablecoin-to-INR page." },
    ],
    related: [
      { href: "/guides/receive-money-from-abroad-in-india", label: "Receive money from abroad in India", note: "A practical guide." },
      { href: "/usd-to-inr", label: "USD to INR: live rate", note: "What actually arrives today." },
      { href: "/stablecoin-to-inr", label: "USDC and USDT to INR", note: "Stablecoin routes for freelancers." },
      { href: "/help/invoices-and-getting-paid", label: "Invoices and getting paid", note: "Using Railor for your own invoices." },
    ],
  },
  {
    id: "business-payouts-india",
    path: "/business-payouts-india",
    title: "Cross-Border Business Payouts to India: How to Compare Routes",
    description: "How companies paying vendors, contractors and staff in India can compare payout routes by cost, speed and limits, and what to check before moving volume.",
    eyebrow: "For businesses",
    h1: "Paying vendors and contractors in India: comparing business payout routes",
    intro: [
      "Once a company pays in India every month, small differences compound: a half-percent in exchange-rate margin on a regular payout is real money by year end. Business payouts also bring checks that individuals never see, such as business verification and records for finance.",
    ],
    updated: "2026-11-29",
    cta: { label: "Compare payout routes", href: "/prices?from=USD&to=INR&amount=10000&profile=business", hint: "Try the amount you pay each month." },
    sections: [
      {
        id: "what-changes",
        heading: "What changes at business scale",
        items: [
          "Cost compounds: compare at your real payment size, not a default of $100. Providers are priced differently at $1,000 and at $10,000.",
          "Predictability: a fixed-fee route is easier to budget than a floating margin.",
          "Verification: providers usually need business documents before paying out; approval time differs.",
          "Records: finance teams need receipts and a clear trail for each payout.",
        ],
      },
      {
        id: "what-to-check",
        heading: "What to check before you move volume",
        items: [
          "The rupees received for your typical payment size, from more than one provider.",
          "Per-transaction and monthly limits, and what happens above them.",
          "Whether the provider offers an API or bulk payouts if you will automate.",
          "Who bears the fee, and whether payees receive the full invoice amount.",
          "How the provider's price is sourced: an account quote is firmer than a published estimate.",
        ],
      },
      {
        id: "with-railor",
        heading: "Using Railor for payouts",
        paragraphs: [
          "Railor compares routes and keeps the evidence behind each price. Teams can use the web app or the API to compare routes programmatically; the developer documentation explains what the API returns. Railor compares and routes: your funds stay with the provider you choose.",
        ],
      },
    ],
    faq: [
      { q: "How do companies compare cross-border payout providers?", a: "By the amount received at their real payment size, speed, limits, verification requirements and how firm each price is. Railor shows these side by side with the source of each price." },
      { q: "Does Railor handle my company's funds?", a: "No. Railor is a comparison platform, not a bank or a payment provider. Funds stay with the provider you pick." },
      { q: "Can I compare routes from code?", a: "Yes. Railor has a developer API for comparing routes. See the API documentation for what it returns." },
      { q: "Is the cheapest option always the best for a business?", a: "Not always. Limits, verification, reliability and records matter at volume. Cost is one input among several." },
    ],
    related: [
      wiseBusinessIndia,
      { href: "/docs/api", label: "API reference", note: "Compare routes from your own code." },
      { href: "/pricing", label: "Plans and pricing", note: "What each plan includes." },
      { href: "/compare-payment-providers", label: "How to compare providers", note: "The checklist, in full." },
      { href: "/usd-to-inr", label: "USD to INR: live rate", note: "What arrives today." },
    ],
  },
  {
    id: "stablecoin-to-inr",
    path: "/stablecoin-to-inr",
    title: "USDC and USDT to INR: Compare Stablecoin Routes",
    description: "How to turn USDC or USDT into INR: the steps, the costs at each one and what to compare. Railor lists first-party sourced routes and never moves your funds.",
    eyebrow: "Stablecoin to INR",
    h1: "USDC and USDT to INR: how the routes work and what they cost",
    intro: [
      "Stablecoins can be a way to move dollars to India, but turning them into rupees in a bank account is a multi-step process, and each step has its own cost and rules. Railor compares the routes it can source from the providers' own pages and shows when they were last checked.",
    ],
    updated: "2026-11-29",
    cta: { label: "Compare stablecoin routes", href: "/prices?mode=stablecoin", hint: "Open the stablecoin comparison. Quotes need a free account." },
    sections: [
      {
        id: "how-it-works",
        heading: "How a stablecoin becomes INR",
        items: [
          "Hold the token on a network it is issued on: USDC and USDT each exist on specific networks, and the network decides the transfer fee and speed.",
          "Move it to an exchange or off-ramp that can pay out INR.",
          "Sell it for rupees at that venue's price. USDC and USDT trade at their own market price, not exactly one dollar.",
          "Withdraw the INR to a bank account, where withdrawal fees and verification apply.",
        ],
      },
      {
        id: "what-changes-result",
        heading: "What changes the rupees you end up with",
        items: [
          "The network fee to move the token, and whether the exchange supports deposits on that network.",
          "The exchange's trading spread and fee.",
          "Withdrawal fees and minimums for INR.",
          "Identity verification requirements and limits.",
          "Delays between steps.",
        ],
      },
      {
        id: "what-railor-does",
        heading: "What Railor does here",
        paragraphs: [
          "Railor compares stablecoin routes using each provider's own published information and shows the date it was last checked. It never converts a stablecoin at an assumed one-to-one rate, and funds, keys and conversion stay with the provider. Quotes open once you sign in to a free account.",
          "Rules on crypto assets in India, including tax and reporting, are specific and change over time. Check the current position with a qualified tax professional before you rely on any route.",
        ],
      },
    ],
    faq: [
      { q: "How do I convert USDC to INR?", a: "Move the USDC to an exchange or off-ramp that supports INR, sell it for rupees and withdraw to your bank account. Costs arise at each step, which is why comparing routes matters." },
      { q: "Is 1 USDT always worth 1 USD?", a: "No. USDT and USDC trade at their own market prices, which stay close to one dollar but are not fixed. Railor doesn't assume a one-to-one rate." },
      { q: "Does Railor hold or convert my stablecoins?", a: "No. Railor compares routes. Funds, keys and conversion stay with the provider you choose." },
      { q: "Are stablecoin transfers to India legal and taxed?", a: "The rules are specific and change. Railor doesn't give tax or legal advice: speak to a qualified professional." },
    ],
    related: [
      { href: "/usd-to-inr", label: "USD to INR: live rate", note: "The traditional route, for comparison." },
      { href: "/freelancer-payments-india", label: "Freelancer payments in India", note: "Ways to receive USD." },
      { href: "/compare-payment-providers", label: "How to compare providers", note: "What to check, and how prices are labelled." },
      { href: "/docs/pricing", label: "Pricing and sources", note: "How every route is sourced." },
    ],
  },
  {
    id: "send-money-abroad",
    path: "/send-money-abroad",
    title: `Cheapest Way to Send Money Abroad? Compare Rates and Fees`,
    description: `Find the cheapest way to send money abroad for your route. Compare bank and app exchange rates, transfer fees and payouts across ${COUNTRY_PAGE_COUNT} countries.`,
    eyebrow: "Global transfers",
    h1: `What’s the cheapest way to send money abroad?`,
    intro: [
      `For a fixed budget, choose the service that delivers the most in local currency by your deadline. Railor compares transfer apps, bank exchange rates and published fees across ${COUNTRY_PAGE_COUNT} countries and ${CURRENCY_COUNT} currencies.`,
    ],
    updated: "2026-12-13",
    cta: { label: "Compare international rates", href: "/prices", hint: `Pick any of ${COUNTRY_PAGE_COUNT} countries and see what arrives.` },
    sections: [
      {
        id: "transfer-cost-example",
        heading: "Can a zero-fee transfer cost more?",
        paragraphs: [
          "Suppose you have £500 to send to France. One app charges no fee and offers €1.15 per pound, so the recipient gets €575. Another deducts a £3 fee and converts £497 at €1.16 per pound. That pays €576.52.",
          "The second app delivers €1.52 more for the same £500. These are illustrative rates. Check the provider’s final quote and any receiving bank charges before sending.",
        ],
      },
      {
        id: "global-coverage",
        heading: "One comparison across local rails, transfer apps and SWIFT banks",
        items: [
          "109 destination countries across Europe, Asia Pacific, the Middle East, Africa and the Americas.",
          "Real-time calculators plus 240+ regional and global provider fee schedules labelled by data strength.",
          "Honest separation of live quotes, published schedules (with FX spread noted when unquoted) and consumer market references.",
          "Upfront KYC, delivery speed and payment-rail requirements before you start a transfer.",
        ],
      },
      {
        id: "how-to-pick",
        heading: "How to pick the strongest route for any corridor",
        paragraphs: [
          "Compare the net amount that lands in the recipient's local currency rather than looking at a '$0 fee' banner alone. A zero-fee transfer with a 2.5% exchange-rate markup costs more than a small flat fee paired with a near-mid-market rate.",
        ],
      },
    ],
    faq: [
      { q: "How many countries can Railor compare?", a: `Railor has comparison pages for ${COUNTRY_PAGE_COUNT} destination countries, which receive ${CURRENCY_COUNT} currencies. Prices come from live public transfer calculators, multi-exchange stablecoin books and published regional bank and MTO fee schedules, and how many providers have one differs by route.` },
      { q: "Why do some zero-fee providers cost more?", a: "Providers often move their charge into the exchange-rate spread. Comparing the final recipient payout against the mid-market rate exposes the real cost." },
      { q: "Does Railor mark incomplete fee schedules?", a: "Yes. Where a provider publishes its transfer fee without its live FX spread, Railor labels the estimate partial and ranks verified live quotes first." },
      { q: "Does Railor require an account to compare international transfers?", a: "No. Public transfer rate and fee comparison is free without signing in. Creating an account adds saved corridors, rate alerts and API/invoice tools." },
    ],
    related: [
      { href: "/guides/countries", label: "Browse destination countries", note: "Open country-by-country rate pages." },
      { href: "/compare-payment-providers", label: "How to compare providers", note: "What makes prices comparable." },
      { href: "/coverage", label: "Global market coverage", note: "Provider depth by country." },
      { href: "/stablecoin-cash-out", label: "Stablecoin cash-out routes", note: "USDC & USDT across 27 currencies." },
    ],
  },
  {
    id: "stablecoin-cash-out",
    path: "/stablecoin-cash-out",
    title: "Cash Out USDC & USDT Across 27 Fiat Currencies",
    description: "Compare live USDC and USDT off-ramp payouts, trading fees and network support across 27 fiat currencies and multi-chain DEX quotes.",
    eyebrow: "Stablecoin rails",
    h1: "Cash out USDC and USDT across 27 fiat currencies — never assuming 1:1 parity",
    intro: [
      "Turning digital dollars into local bank money involves network deposit support, live order-book liquidity, taker trading fees, withdrawal fees and local tax rules. Railor reads 32 live crypto exchanges alongside DEX swap routes and fiat payouts without assuming 1 USDC equals 1 USD.",
    ],
    updated: "2026-11-30",
    cta: { label: "Compare stablecoin cash-out", href: "/prices?mode=stablecoin", hint: "Filter by token, blockchain network and payout currency." },
    sections: [
      {
        id: "global-venues",
        heading: "Global fiat off-ramps and on-ramps in one live view",
        items: [
          "Live order-book depth across 27 fiat currencies including USD, EUR, GBP, INR, AED, SAR, SGD, AUD, CAD, JPY, KRW, BRL, MXN, PLN, NGN, IDR, THB, TWD, ZAR and CLP.",
          "Clear trading taker fees, local bank rail withdrawal charges and statutory tax items (including India 1% TDS and GST) on every quote row.",
          "First-party blockchain network support matrix covering Ethereum, Solana, Base, Arbitrum, Polygon and Tron so you never send funds over an unsupported chain.",
          "Live EURC DEX swap quotes on Solana (Jupiter) and EVM chains (KyberSwap).",
        ],
      },
    ],
    faq: [
      { q: "Which fiat currencies does Railor price for stablecoin cash-out?", a: "Railor reads live public order books across 27 fiat currencies through regulated exchanges in North America, Europe, the UK, India, the Gulf, APAC, Latin America and Africa." },
      { q: "Does Railor assume 1 USDC or 1 USDT equals 1 USD?", a: "No. Railor reads real bid/ask order books on every venue and prices the actual fiat amount that reaches your bank after taker trading and withdrawal fees." },
      { q: "Can I compare buying stablecoins (on-ramps) too?", a: "Yes. Switch between Cash out and Buy (On-ramp) in the stablecoin comparison to compare token acquisition cost across live ask books." },
    ],
    related: [
      { href: "/stablecoin-to-inr", label: "USDC & USDT to INR", note: "Detailed guide for Indian payouts." },
      { href: "/send-money-abroad", label: "Global fiat transfers", note: "Compare bank & app corridors." },
      { href: "/guides/countries", label: "All supported countries", note: "Explore 109 country pages." },
      { href: "/docs/pricing", label: "How prices are sourced", note: "Methodology and transparency." },
    ],
  },
  ...ANSWER_PAGES,
  ...BUYER_GUIDES,
];

export function seoPage(id: SeoPageId): SeoPage {
  const page = SEO_PAGES.find((item) => item.id === id);
  if (!page) throw new Error(`Unknown SEO page: ${id}`);
  return page;
}
