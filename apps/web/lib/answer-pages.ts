import type { SeoPage } from "./seo-pages";

/**
 * Pages that answer one buyer question each, titled the way people ask it, with the
 * answer in the first two sentences. They follow the same rule as the other landing
 * pages: only what Railor's own product does. Where Railor is the weaker choice the
 * page says so. Recheck the competitor facts before moving a page's `updated` date.
 */
const REVIEWED = "2026-12-09";

const API_BODY = `{"source_currency": "USD", "destination_currency": "MXN", "amount": 500, "destination_country": "MX"}`;

export const ANSWER_PAGES: readonly SeoPage[] = [
  {
    id: "send-money-to-family",
    path: "/send-money-to-family",
    title: "Which App Sends the Most to Your Family? Compare What Arrives",
    description: "Compare money transfer apps by the amount your family receives, not the fee alone. Free, no account, with the source of every price.",
    eyebrow: "Send to family",
    h1: "Which money transfer app gets the most to your family?",
    intro: [
      "The one that delivers the largest amount for the money you send, after its fee and its exchange rate. That changes with the amount, how you pay and how your family collects, so check your own transfer each time.",
      "Railor puts providers side by side and ranks regular prices by what arrives. Below is a live ranking for US dollars to Mexico, where rows tagged First-transfer offer are one-time prices listed after the regular ones. Railor never holds or moves your money.",
    ],
    updated: REVIEWED,
    cta: { label: "Compare your transfer", href: "/prices?from=USD&to=MXN&amount=500&country=US&direction=send&destinationCountry=MX", hint: "Free to compare. No account needed." },
    sections: [
      {
        id: "check",
        heading: "Four things to settle before you pick an app",
        items: [
          "Amount that arrives: compare this figure, not the advertised fee.",
          "How they collect: bank deposit, mobile wallet or cash pickup can each have a different price.",
          "How you pay: bank transfer is often cheaper than a card.",
          "Regular price: a welcome deal applies once. Check what the second transfer costs.",
        ],
      },
      {
        id: "monthly",
        heading: "If you send every month",
        paragraphs: [
          "Recheck before each transfer, because rates and fees move and the cheapest provider last month may not be cheapest now. A small difference repeated twelve times a year adds up.",
        ],
      },
    ],
    faq: [
      { q: "Is the app with no fee always the best one?", a: "No. A provider with no fee can use a worse exchange rate, so your family gets less. Compare the amount that arrives." },
      { q: "Do I need an account to compare?", a: "No. Comparing on the website is free and needs no account. You create an account only with the provider you decide to send with." },
      { q: "Does Railor send the money?", a: "No. Railor compares. You send with the provider you choose, and that provider confirms the final amount." },
    ],
    related: [
      { href: "/exchange-rate-markup", label: "Is zero fee really free?", note: "Work out the exchange-rate cost." },
      { href: "/first-transfer-offers", label: "First-transfer offers", note: "Compare the price you pay every time." },
      { href: "/send-money-abroad", label: "Send money abroad", note: "Pick any supported country." },
      { href: "/usd-to-inr", label: "Sending to India", note: "Live USD to INR ranking." },
    ],
  },
  {
    id: "exchange-rate-markup",
    path: "/exchange-rate-markup",
    title: "Zero-Fee Transfer? Check the Exchange Rate Markup Too",
    description: "A zero-fee transfer can still cost money through the exchange rate. How to work out the markup, with an example, and compare by what arrives.",
    eyebrow: "Exchange-rate markup",
    h1: "Is a zero-fee money transfer really free?",
    intro: [
      "Not necessarily. A provider can charge no fee and still earn by giving you a worse exchange rate than the mid-market rate, the midpoint between the buying and selling price of a currency.",
      "To compare fairly, look at the amount that arrives, because it includes both the fee and the rate.",
    ],
    updated: REVIEWED,
    cta: { label: "Compare fee and rate together", href: "/prices?from=USD&to=INR&amount=1000", hint: "Free to compare. No account needed." },
    sections: [
      {
        id: "work-it-out",
        heading: "How to work out the markup yourself",
        items: [
          "Find the mid-market rate: take it at the same moment as the quote.",
          "Multiply: the amount you send times that rate is what a transfer with no costs would deliver.",
          "Subtract: take away what the recipient actually receives. The difference is your total cost.",
        ],
      },
      {
        id: "example",
        heading: "An example with round numbers",
        paragraphs: [
          "This is an illustration, not a real quote. Say the mid-market rate is 20.00 pesos to the dollar and you send $500, so a cost-free transfer would deliver 10,000 pesos.",
          "Provider A charges no fee but converts at 19.60, so 9,800 pesos arrive. Provider B charges a $4 fee and converts the other $496 at 19.95, so about 9,895 pesos arrive. The zero-fee transfer costs 200 pesos; the one with a fee costs about 105.",
        ],
      },
      {
        id: "railor",
        heading: "What Railor shows you",
        items: [
          "What arrives: providers are ranked by the amount the recipient gets.",
          "Gap to mid-market: how far an amount lands from the mid-market rate.",
          "Missing costs: where a provider doesn't publish a cost, the price is marked partial instead of counting the cost as zero.",
          "Source: each price says where it came from and how firm it is.",
        ],
      },
    ],
    faq: [
      { q: "What is the mid-market rate?", a: "The midpoint between the buy and sell prices for a currency pair. It is the usual benchmark for judging a quoted rate, and it is not necessarily a rate anyone will give you." },
      { q: "Can a quote be better than the mid-market rate?", a: "A first-transfer offer sometimes is. It applies to new customers only, so check what the same transfer costs the next time." },
      { q: "Which matters more, the fee or the rate?", a: "It depends on the amount. A flat fee weighs more on small transfers and the rate weighs more on large ones, so compare what arrives for your own figure." },
      { q: "Does comparing on Railor cost anything?", a: "No. Some providers may pay Railor when you sign up through its link; your price and the order of results stay the same." },
    ],
    related: [
      { href: "/guides/real-cost-of-sending-money", label: "The real cost of sending money", note: "Fees, rates and bank charges." },
      { href: "/first-transfer-offers", label: "First-transfer offers", note: "Compare the price you pay every time." },
      { href: "/send-money-to-family", label: "Sending to family", note: "Live ranking to Mexico." },
      { href: "/usd-to-inr-fees", label: "USD to INR fees", note: "Where the cost hides on this route." },
    ],
  },
  {
    id: "first-transfer-offers",
    path: "/first-transfer-offers",
    title: "Compare Transfer Rates Without First-Transfer Offers",
    description: "First-transfer deals can make one app look cheapest once. How to spot them and compare the price you will pay every time after.",
    eyebrow: "First-transfer offers",
    h1: "How do you compare money transfer rates without first-transfer deals?",
    intro: [
      "Set aside any price that is only for new customers, then compare the standard rate and fee for the same amount, payment method and payout method. A welcome deal is a real saving once; it is not what you pay next month.",
      "Railor marks these deals as offers so you can tell them apart. An offer can still sit at the top of a list, because on a first transfer it does deliver more.",
    ],
    updated: REVIEWED,
    cta: { label: "Compare and check the offer tags", href: "/prices?from=USD&to=INR&amount=1000", hint: "Free to compare. No account needed." },
    sections: [
      {
        id: "spot",
        heading: "How to spot an introductory price",
        items: [
          "Wording: new customer, first transfer, welcome, promo or special rate.",
          "A rate above mid-market: this is usually a deal with conditions.",
          "Fine print: a cap on the amount that gets the better rate, or one payment method only.",
          "A second look: find the standard rate beside the offer, or price a repeat transfer once signed in at the provider.",
        ],
      },
      {
        id: "railor",
        heading: "How Railor treats offers",
        items: [
          "Marked: the row says it is an offer, for example First-transfer offer.",
          "Not counted as like for like: Railor does not treat an offer as a complete, comparable price.",
          "Standard rate: where the provider shows it, the row's notes give it.",
          "In the API: offer rows carry a public_offer field, so your code can drop them.",
        ],
      },
    ],
    faq: [
      { q: "Which provider is cheapest after the first transfer?", a: "It depends on the route, the amount and how you pay, and it changes over time. Compare your own transfer, skip rows marked as offers and confirm the standard price with the provider." },
      { q: "Is the top result on Railor always a regular price?", a: "No. The top figure can be a first-transfer offer, because it delivers the most that one time. It is marked as one." },
      { q: "Should I use a first-transfer offer?", a: "If you were going to send anyway, it can save money once. Check the standard price before that provider becomes your habit." },
    ],
    related: [
      { href: "/exchange-rate-markup", label: "Is zero fee really free?", note: "Work out the exchange-rate cost." },
      { href: "/send-money-to-family", label: "Sending to family", note: "Live ranking to Mexico." },
      { href: "/compare-payment-providers", label: "How to compare providers", note: "What each price label means." },
      { href: "/money-transfer-comparison-api", label: "Comparison API", note: "Filter offers out in code." },
    ],
  },
  {
    id: "contractor-payments",
    path: "/contractor-payments",
    title: "Compare Contractor and Supplier Payments by What They Receive",
    description: "Compare contractor and supplier payments abroad by the amount that lands, note where each price came from, and trace money that arrives short.",
    eyebrow: "Contractors and suppliers",
    h1: "How do you compare supplier and contractor payments by what they actually receive?",
    intro: [
      "Price the same payment with each provider and compare the amount that reaches the other side after the transfer fee and the exchange rate. Then keep a note of the price you relied on, where it came from and when.",
      "Railor compares prices and says how firm each one is. It does not send the money: you pay with the provider you choose.",
    ],
    updated: REVIEWED,
    cta: { label: "Compare a payment", href: "/prices?from=USD&to=INR&amount=5000", hint: "Free to compare. No account needed." },
    sections: [
      {
        id: "before",
        heading: "Before you pay",
        items: [
          "Same terms: compare the same amount, currencies, payment method and payout method.",
          "Who pays charges: agree whether you or the recipient bears bank and intermediary fees.",
          "Net or gross: decide whether you are fixing what you send or what they receive.",
          "Eligibility: a business may not be able to use a consumer app's price.",
        ],
      },
      {
        id: "record",
        heading: "Keeping a record for your books",
        items: [
          "On the website: every price says where it came from.",
          "Through the API: each row returns its source, when it was observed and, where there is one, when it expires.",
          "A whole payroll: company workspaces can upload a CSV or Excel sheet, price every payout and export the result as CSV. Names stay in your browser.",
          "Your own copy: public prices change through the day, so save the result you acted on.",
        ],
      },
      {
        id: "short",
        heading: "If the money arrives short",
        items: [
          "Split the gap: the expected amount, the exchange-rate move, named deductions and whatever is left unexplained.",
          "Add the evidence: attach the receipt, bank statement or credit advice to the invoice in your Railor workspace.",
          "Look for the charge: for an unexplained amount, Railor can read the provider's published pages and show you the wording it found.",
        ],
      },
    ],
    faq: [
      { q: "Why did my supplier receive less than I sent?", a: "Usually an exchange-rate margin, a fee taken out of the amount, or a charge by an intermediary or receiving bank. Get the transfer confirmation and the credit advice and compare them line by line." },
      { q: "Can Railor pay my contractors?", a: "No. Railor compares and records; the payment goes through the provider you pick. Payouts from Railor are not open yet." },
      { q: "Is a Railor price enough for an audit?", a: "It is evidence of what you compared, not the provider's contract. Keep the provider's own confirmation with it." },
    ],
    related: [
      { href: "/business-payouts-india", label: "Business payouts to India", note: "Rails, documents and costs." },
      { href: "/freelancer-payments-india", label: "Getting paid as a freelancer", note: "For the receiving side." },
      { href: "/money-transfer-comparison-api", label: "Comparison API", note: "Record prices from your own system." },
      { href: "/compare-payment-providers", label: "How to compare providers", note: "What each price label means." },
    ],
  },
  {
    id: "money-transfer-comparison-api",
    path: "/money-transfer-comparison-api",
    title: "Money Transfer Comparison API: Fees, Rates and Payouts",
    description: "One request returns providers ranked by what the recipient gets, with fee, rate, source and time. 100 free comparisons a month.",
    eyebrow: "Comparison API",
    h1: "Is there an API that compares money transfer fees and rates?",
    intro: [
      "Yes. Railor's POST /v1/prices takes two currencies and an amount and returns providers ranked by what the recipient gets, with the fee, the rate, where each number came from and when.",
      "The free plan includes 100 comparisons a month. The API compares prices; it does not send money.",
    ],
    updated: REVIEWED,
    cta: { label: "Read the API reference", href: "/docs/api", hint: "Create a free account to get a key." },
    sections: [
      {
        id: "curl",
        heading: "One request with cURL",
        code: `curl https://www.railor.xyz/v1/prices \\
  -H "Authorization: Bearer $RAILOR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '${API_BODY}'`,
      },
      {
        id: "python",
        heading: "The same request in Python",
        code: `import os
import requests

response = requests.post(
    "https://www.railor.xyz/v1/prices",
    headers={"Authorization": f"Bearer {os.environ['RAILOR_API_KEY']}"},
    json=${API_BODY},
    timeout=30,
)
response.raise_for_status()
for row in response.json()["data"]:
    print(row["provider_name"], row["recipient_amount"], row["basis"])`,
      },
      {
        id: "response",
        heading: "What comes back",
        items: [
          "data: one row per price, with recipient_amount, fee_amount, rate and, when every cost is known, total_cost_pct.",
          "basis: exact, live_public, published or market_estimate, so you know how firm a number is.",
          "source and observed_at: where the price came from and when.",
          "reference: the mid-market rate used, with its source and time.",
          "public_offer: set on first-transfer deals, so you can drop them.",
          "unavailable: providers with no price for the request, and why.",
        ],
      },
      {
        id: "cost",
        heading: "What it costs",
        items: [
          "Comparisons: 100 a month on the free plan; beyond a plan's allowance each one is $0.005.",
          "One named provider: free, 100 a day, with POST /v1/prices/provider.",
          "Lookups: provider and coverage lookups are free, 1,000 a day.",
          "Failures: a comparison that fails or finds no price is free.",
        ],
      },
      {
        id: "not-for",
        heading: "When another tool fits better",
        items: [
          "Only the exchange rate: if you need a reference rate and nothing else, a dedicated FX rate API is simpler.",
          "Sending money: Railor does not move funds.",
          "Packaged SDKs: ours are not on npm or PyPI yet, so call the API over HTTPS.",
        ],
      },
    ],
    faq: [
      { q: "How do I get an API key?", a: "Create a free Railor account, open Developers and create a key. Then send your route and amount to POST /v1/prices." },
      { q: "Can an AI assistant use it?", a: "Yes. Railor has an MCP server for assistants such as Claude, Cursor and Codex; the MCP documentation shows the setup." },
      { q: "Are the prices guaranteed?", a: "No. Each row says what kind of price it is, and only the provider can confirm the final amount." },
    ],
    related: [
      { href: "/docs/api", label: "API reference", note: "Every endpoint and field." },
      { href: "/docs/mcp", label: "MCP for AI tools", note: "Use Railor inside your assistant." },
      { href: "/pricing", label: "Plans and limits", note: "What each plan includes." },
      { href: "/first-transfer-offers", label: "First-transfer offers", note: "Why some rows are marked." },
    ],
  },
  {
    id: "monito-alternative",
    path: "/monito-alternative",
    title: "Monito Alternative: Where Railor and Monito Differ",
    description: "A comparison written by Railor: where Monito is stronger, what Railor does differently, and which one to use. Checked December 2026.",
    eyebrow: "Monito alternative",
    h1: "What is a good alternative to Monito?",
    intro: [
      "Railor is one: a free comparison of transfer apps, banks and stablecoin routes that ranks providers by what arrives. We wrote this page ourselves, so read it with that in mind; Monito is stronger in several ways, and those come first.",
      "The facts about Monito come from its own public pages, read in December 2026. Check them there, because they change.",
    ],
    updated: REVIEWED,
    cta: { label: "Try the same transfer on Railor", href: "/prices?from=USD&to=INR&amount=1000", hint: "Free to compare. No account needed." },
    sections: [
      {
        id: "monito-stronger",
        heading: "Where Monito is the better choice",
        items: [
          "Breadth: Monito says it compares more than 200 providers.",
          "Track record: it dates its comparison engine to 2013 and reports more than 25 million comparisons.",
          "Reviews and guides: it publishes detailed provider reviews and says it has more than 2,000 guides.",
          "Route history: its route pages show which provider was most often cheapest over recent months.",
        ],
      },
      {
        id: "railor-different",
        heading: "What Railor does differently",
        items: [
          "Price type on every row: account quote, published estimate or market reference, each with its source.",
          "Developer access: a public API and an MCP server. We found no public developer API on Monito's site.",
          "Work after the comparison: invoice routing and a missing-money check when signed in, and payroll sheet pricing for company workspaces.",
          "Stablecoin routes: cash-out and buy prices read from exchange order books.",
        ],
      },
      {
        id: "same",
        heading: "What the two have in common",
        items: [
          "No money moves: neither is a money transfer company, so you send with the provider you pick.",
          "How they earn: Monito says it receives a referral fee from the provider you select. Some providers may pay Railor when you sign up through its link.",
        ],
      },
      {
        id: "which",
        heading: "Which one to use",
        paragraphs: [
          "For a consumer check with a very wide provider list and long reviews, start with Monito. If you want to see how firm each number is, pull prices into your own software or work out why less arrived, try Railor. Checking both takes a few minutes.",
        ],
      },
    ],
    faq: [
      { q: "Is Monito free?", a: "Yes. Monito says its comparison is free to use and that it receives a referral fee from the provider you select." },
      { q: "Does Railor compare as many providers as Monito?", a: "We don't claim that. Monito reports more than 200 providers. Railor's list differs by route, and some providers appear only as dated references." },
      { q: "Can I send money through either site?", a: "No. Both compare, and the transfer happens with the provider." },
    ],
    related: [
      { href: "/compare-payment-providers", label: "How to compare providers", note: "What each price label means." },
      { href: "/money-transfer-comparison-api", label: "Comparison API", note: "Prices inside your own software." },
      { href: "/send-money-abroad", label: "Send money abroad", note: "Pick any supported country." },
      { href: "/docs/pricing", label: "How prices are sourced", note: "Methodology and sources." },
    ],
  },
];
