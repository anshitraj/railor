/**
 * Editorial money-transfer guides published by Railor.
 *
 * Every real-world provider pricing structure, bank wire fee, and regulatory
 * threshold cited here comes from verified first-party pages or independent
 * corridor benchmarks (checked December 2026) and is clearly distinguished
 * from live real-time quotes.
 *
 * Inline formatting supported by `RichText`:
 * - **bold** for key concepts and takeaways
 * - *italic* for natural editorial emphasis and nuance
 * - `code` for banking codes, tax forms, and SWIFT instructions
 * - [label](/internal-path) and [label](https://verified-source)
 */

import { INDIA_CONTENT } from "./content-india";
import { GUIDE_FIGURES, GUIDE_VIDEOS, SOURCES } from "./media";

export interface StepItem {
  title: string;
  text: string;
  action?: { label: string; href: string };
}

export interface GuideSource {
  label: string;
  url: string;
}

export type Block =
  | { type: "p"; text: string }
  | { type: "list"; items: string[]; ordered?: boolean }
  | { type: "callout"; tone: "tip" | "warning" | "example" | "note"; title: string; text: string }
  | { type: "table"; caption?: string; head: string[]; rows: string[][] }
  | { type: "steps"; title?: string; items: StepItem[] }
  | { type: "video"; src: string; poster: string; badge?: string; title: string; caption: string; cta?: { label: string; href: string } }
  | { type: "figure"; src: string; alt: string; badge?: string; title: string; caption: string; aspect?: "wide" | "document" };

export interface Section {
  id: string;
  heading: string;
  chapter?: string;
  lead?: string;
  blocks: Block[];
}

export interface GuideContent {
  intro: string;
  takeaways?: string[];
  sections: Section[];
  faq: Array<{ q: string; a: string }>;
  sources?: GuideSource[];
}

const p = (text: string): Block => ({ type: "p", text });
const list = (items: string[], ordered = false): Block => ({ type: "list", items, ordered });
const tip = (title: string, text: string): Block => ({ type: "callout", tone: "tip", title, text });
const warn = (title: string, text: string): Block => ({ type: "callout", tone: "warning", title, text });
const note = (title: string, text: string): Block => ({ type: "callout", tone: "note", title, text });

const BASE_CONTENT: Record<string, GuideContent> = {
  "how-to-send-money-abroad": {
    intro:
      "Sending money to another country used to mean standing in a bank branch, squinting at a paper SWIFT form, and hoping the money landed sometime next week. Today it takes about **ten minutes from your phone**—*if* you make five small decisions in the right order. Skip even one of them, and a transfer that looked \"free\" can quietly bleed **3% to 5%** into an exchange-rate markup or bounce back days later because of a missing bank code.",
    takeaways: [
      "Always judge a transfer by **one final number**: the exact amount that lands in your recipient's account, never the headline fee.",
      "Specialist services like **Wise**, **Remitly**, **Instarem**, and **Atlantic Money** typically cost **0.3% to 1.2%** all-in, while high-street bank wires and **PayPal** frequently run **3% to 5%+** once FX spreads are included.",
      "Funding by **bank transfer (ACH / Faster Payments / SEPA)** is almost always cheaper than a debit card, and *much* cheaper than a credit card (which can trigger instant cash-advance interest).",
      "Collect the recipient's local bank identifier—`IBAN`, `Sort Code`, `ABA routing`, or `IFSC`—before you open any checkout screen.",
    ],
    sections: [
      {
        id: "details",
        heading: "Start with the recipient's exact bank details",
        lead: "One mistyped digit or a nicknamed recipient is still the single biggest reason international transfers get stuck in compliance review.",
        blocks: [
          p("Before you compare a single exchange rate, message the person (or business) you are paying and ask them to copy their details straight out of their banking app—*never* from an old paper passbook or a screenshot from three years ago. Banks merge branches, update routing numbers, and reject transfers where \"Bob Smith\" does not match \"Robert James Smith\" on the ledger."),
          p("What you ask for depends entirely on where the money is landing. Europe and the Middle East rely on an `IBAN`, the United States uses a 9-digit `ABA routing number`, the UK uses a 6-digit `Sort Code`, and India uses an 11-character `IFSC` (or a `UPI ID` for smaller personal transfers). Our [complete country-by-country bank code reference](/guides/iban-swift-bic-explained) lays out every single format so you can ask once and get it right."),
          {
            type: "table",
            caption: "Quick cheat-sheet of what to ask your recipient before comparing providers.",
            head: ["Destination", "Local bank details needed", "Also needed for bank wires"],
            rows: [
              ["United States", "9-digit `ABA routing` + account number + checking/savings", "`SWIFT/BIC` + recipient street address"],
              ["Eurozone (SEPA)", "`IBAN` (up to 34 chars, e.g. `DE89...`)", "Usually none inside SEPA; `BIC` for international SWIFT"],
              ["United Kingdom", "6-digit `Sort Code` + 8-digit account number", "`GB` IBAN + `SWIFT/BIC`"],
              ["India", "Account number + 11-char `IFSC` (or `UPI ID`)", "`SWIFT/BIC` + purpose code for commercial receipts"],
              ["Canada / Australia", "Canada: 3-digit institution + 5-digit transit; Australia: 6-digit `BSB`", "`SWIFT/BIC` + branch address"],
            ],
          },
          GUIDE_FIGURES.kycDoc(
            "us-passport.webp",
            "Sample government passport document used for first-time transfer KYC verification",
            "First-transfer KYC prep",
            "Keep your own government ID handy for your very first transfer",
            "Regulated money-transfer services must verify your identity under anti-money-laundering laws before releasing your first international transfer. A clear passport or driver's licence photo usually clears in minutes, while larger transfers may ask for a bank statement or payslip.",
          ),
        ],
      },
      {
        id: "arrive",
        heading: "Decide how the money needs to arrive",
        lead: "Bank deposit, instant rail, mobile wallet, or physical cash—pick the payout method first so you only compare providers that actually support it.",
        blocks: [
          p("Most people default to a **bank-to-bank deposit**, and for good reason: it works for both $50 birthday gifts and $50,000 tuition invoices, leaves a clean paper trail, and generally carries the lowest total fee. Services like **Wise**, **Instarem**, **Atlantic Money**, and **Remitly** hold local bank accounts on both sides of popular corridors—so your money moves domestically twice instead of crawling across three correspondent banks on the SWIFT network."),
          p("That said, *local instant rails* and *cash pickup* have real moments to shine. Sending $300 to a parent in India? **Remitly**, **Wise**, and **Xoom** can push rupees straight to a `UPI ID` in minutes. Supporting a relative in a rural town who does not actively use a bank account? **Western Union** and **MoneyGram** run hundreds of thousands of physical cash-pickup counters worldwide—just expect to pay a noticeably wider exchange-rate spread for that convenience."),
          tip("Match the rail to the recipient, not the habit", "Ask your recipient one quick question: *\"Do you want this straight in your bank account, on UPI/mobile wallet, or as cash pickup?\"* Deciding upfront cuts out half the providers immediately and stops you from comparing apples to oranges."),
        ],
      },
      {
        id: "providers",
        heading: "How the major money-transfer options actually compare",
        lead: "Not every household name is built for cross-border value. Here is how the real players stack up based on published pricing models.",
        blocks: [
          p("When comparison editors at sites like *MoneyTransfers.com* or Railor benchmark real corridors, the same pattern repeats across almost every major currency pair: **dedicated online transfer specialists beat high-street banks and consumer e-wallets by a wide margin.** Here is why the gap exists, based on first-party fee schedules checked in December 2026:"),
          {
            type: "table",
            caption: "How major transfer categories price international payments (checked December 2026; exact quotes vary live by route and amount).",
            head: ["Provider / type", "Exchange-rate policy", "Typical fee structure", "Best suited for"],
            rows: [
              ["**Wise**", "True **mid-market rate** (0% FX markup)", "Small fixed fee + ~0.33%–0.65% on major pairs via bank/ACH; higher on cards", "Transparent bank-to-bank transfers & multi-currency balances"],
              ["**Remitly**", "Modest FX spread (~0.5%–2%+, promos for new senders)", "Economy (lower/often $0 over $1k) vs Express (instant card fee)", "Fast family remittances, UPI, mobile wallets & cash pickup"],
              ["**Atlantic Money** *(UK/EEA)*", "True **mid-market rate** (0% FX markup)", "Flat £3 / €3 standard fee up to £1M / €1M", "Larger GBP or EUR bank transfers where percentage fees add up"],
              ["**Revolut** *(Standard)*", "Interbank rate **Mon–Fri** up to monthly allowance", "1% fair-usage fee above cap + **1% weekend FX markup** (Fri 5 PM–Sun 6 PM ET)", "Weekday small transfers & frequent international travellers"],
              ["**Xoom** *(by PayPal)*", "Embedded **FX markup** on conversion", "Often $0 upfront from US bank/PayPal on select routes; card fees apply", "Convenience for existing PayPal users, cash pickup & bill pay"],
              ["**PayPal** *(P2P)*", "**3%–4% currency conversion spread** above wholesale", "5% international P2P fee ($0.99–$4.99 cap) + card fees if funded by card", "Quick same-currency wallet payments—*poor value for FX transfers*"],
              ["**Western Union / MoneyGram**", "Variable FX spread (**~2%–4%+** typical)", "Varies sharply by card vs bank funding and cash vs bank payout", "Urgent physical cash pickup where the recipient is unbanked"],
              ["**Traditional Bank Wire**", "Bank TT selling rate (**~2.5%–5% markup**)", "$25–$50 outgoing wire fee + possible $15–$30 intermediary SWIFT deductions", "Very large regulated transfers, property closings, or exotic currencies"],
            ],
          },
          GUIDE_VIDEOS.whyCost({
            title: "Watch how FX markup quietly outweighs the headline transfer fee",
            caption: "A \"zero-fee\" quote with a 2.5% exchange-rate markup loses far more money than a transparent $5 fee at the mid-market rate.",
            cta: { label: "Compare live payouts", href: "/prices" },
          }),
        ],
      },
      {
        id: "pay",
        heading: "Choose how you fund the transfer (and skip the credit-card trap)",
        lead: "Using the exact same provider, switching your payment button from bank transfer to credit card can double your real cost.",
        blocks: [
          p("Every transfer has *two* legs: how you pay the provider, and how the provider pays your recipient. Paying by **bank transfer** (`ACH` in the US, `Faster Payments` in the UK, `SEPA` in Europe, `NEFT/RTGS` in India) gives providers the lowest processing cost, so they pass those savings on to you. The trade-off is patience: US ACH debits can take 1 to 4 business days to settle before the provider releases funds."),
          p("Paying with a **debit card** funds the transfer in seconds, which is genuinely handy if rent is due tonight—just expect a **0.5% to 1.5% card surcharge** on top. Paying with a **credit card**, however, is almost always a mistake: on top of the provider's 2%–3% card fee, many card issuers classify money transfers as a *cash advance*, slapping you with an immediate 3%–5% issuer fee and **25%+ APR interest starting that very afternoon** (with zero grace period). Dive deeper in [bank transfer, debit card or credit card](/guides/debit-card-vs-bank-transfer)."),
        ],
      },
      {
        id: "safety",
        heading: "Verify licences, limits, and cancellation rights before hitting send",
        lead: "Five quiet seconds of checking saves you from frozen transfers, surprise compliance holds, and irreversible scams.",
        blocks: [
          list([
            "**Check regulatory licensing.** In the US, look up the provider on **NMLS Consumer Access** (state money-transmitter licences); in the UK, check the **FCA Register**; in India, confirm an **RBI Authorised Dealer (AD-I / AD-II)** or licensed **PA-CB** partner. Never wire money to a personal bank account offered over WhatsApp or Telegram.",
            "**Know your transfer caps.** New accounts frequently carry lower first-week limits (e.g., $1,000–$3,000) until your identity is verified. Sending $20,000+ for tuition, property, or relocation? Upload your source-of-funds document (*payslip, tax return, or bank statement*) **before** you initiate the transfer so the payment doesn't sit in compliance limbo.",
            "**Understand cancellation windows.** Once a recipient withdraws cash or a local bank credits the funds, an international transfer is practically irreversible. Under **US CFPB Remittance Transfer Rules**, consumer senders generally have a **30-minute window** to cancel a transfer for a full refund if the funds haven't been picked up or deposited yet—check your country's equivalent rule before paying.",
          ]),
          warn("Never send money under urgency or to someone you only know online", "Scammers lean on artificial deadlines—a \"stranded\" relative, an unexpected customs fee, a romance emergency, or a too-good-to-be-true investment rate. Verify new bank details over a *separate* voice call before you release a single cent."),
        ],
      },
      {
        id: "use-railor",
        heading: "How to use Railor to run this comparison in 60 seconds",
        lead: "Instead of opening seven browser tabs and doing spread math on a napkin, let Railor line up every eligible provider side-by-side.",
        blocks: [
          GUIDE_VIDEOS.stepAmount({
            title: "Step 1 in Railor: Set your corridor, profile, and exact send amount",
            caption: "Pick your currencies, switch between Personal, Freelancer, or Business, and enter the real amount you plan to send.",
            cta: { label: "Open Railor calculator", href: "/prices" },
          }),
          {
            type: "steps",
            title: "Your 5-step Railor workflow before every transfer",
            items: [
              {
                title: "Enter your exact corridor and real amount",
                text: "Open Railor's live price check, select your sending and receiving currencies, and type the **real amount** you are sending—not a placeholder `$100`. Fixed fees dominate small transfers while FX spreads dominate large ones, so the winning provider often flips between `$200` and `$5,000`.",
                action: { label: "Compare live prices", href: "/prices" },
              },
              {
                title: "Match your profile and funding method",
                text: "Toggle **Personal**, **Freelancer**, or **Business** and filter by how you plan to pay (*bank transfer vs debit card*). Railor automatically hides providers that don't legally serve your account type so you never waste 20 minutes creating an ineligible account.",
              },
              {
                title: "Sort by \"Cheapest\" (highest recipient payout) — not lowest fee",
                text: "Look at the **Recipient gets** figure at the top-right of each card and check the **BPS / % below mid-market** badge beside it. Notice whether a top row carries a **First-transfer offer** tag—great once, *not* what you'll pay next month.",
              },
              {
                title: "Open the KYC, Fees & limits, and Delivery tabs before clicking out",
                text: "Click into the top two providers to inspect **exact KYC documents with photo specimens**, realistic approval times, transfer limits, and whether a payment receipt or FIRA is included.",
              },
              {
                title: "Set a rate alert if you aren't sending today",
                text: "If your transfer isn't urgent, click **Email me updates** to set a **threshold rate alert** or **weekly corridor digest**—Railor watches the mid-market rate and emails you when your target rate hits.",
              },
            ],
          },
          GUIDE_FIGURES.railorComparison(
            "What you see inside Railor before you ever open a provider's checkout",
            "Every provider row separates **live quotes**, **published fee schedules**, and **market estimates**—so you always know exactly where a price came from and how many basis points it sits below mid-market.",
          ),
        ],
      },
    ],
    faq: [
      { q: "How long does an international money transfer usually take?", a: "Anywhere from **30 seconds to 5 business days**. Specialist transfers funded by debit card or instant bank rails (like UK Faster Payments or SEPA Instant) often land within minutes. US ACH transfers typically take **1–3 business days** to clear, and traditional SWIFT bank wires take **2–5 business days** (longer across weekends or public holidays)." },
      { q: "What is the single cheapest way to send money abroad?", a: "There is no permanent universal winner because exchange rates and corridor fees move throughout the day. Broadly, **online specialists using local bank rails** (such as Wise, Atlantic Money, Instarem, or Remitly) beat high-street bank wires and PayPal by **2% to 4%**. Always compare the **final recipient payout** on Railor right before you send." },
      { q: "Why is my bank's international transfer so much more expensive than an app?", a: "Traditional banks typically charge in *three* layers: an outgoing wire fee ($25–$50), a hidden **2.5%–5% markup** baked into their retail exchange rate, and potential $15–$30 correspondent-bank deductions along the SWIFT chain." },
      { q: "Can I cancel an international transfer after I hit send?", a: "Only **before** the money has been deposited or picked up. In the US, federal CFPB rules give consumers at least a **30-minute cancellation window** for most international remittances if funds haven't been collected. Once credited to a foreign account, recalling funds requires recipient consent and can take weeks." },
      { q: "Will I or the recipient have to pay tax on a personal transfer?", a: "Simply moving your own money or supporting family is usually *not* taxable income for the recipient, though countries set reporting rules on large gifts (for instance, **IRS Form 709** in the US above the annual gift exclusion, or India's **LRS TCS** above ₹10 lakh when sending out of India). Always consult a tax adviser on large sums." },
    ],
    sources: [
      SOURCES.wisePricingUs,
      SOURCES.paypalFeesUs,
      SOURCES.remitlyIndia,
      SOURCES.revolutFees,
      SOURCES.atlanticMoney,
      SOURCES.moneyTransfersBest,
    ],
  },

  "real-cost-of-sending-money": {
    intro:
      "Walk down any high street or scroll through remittance ads and you will see the same two words plastered everywhere: **\"ZERO FEE.\"** It sounds generous—until you look at the exchange rate sitting quietly underneath in 10-point grey type. In international money transfers, the upfront fee is often the *decoy*. The real money changes hands inside the **exchange-rate markup**, and there is only one honest formula that catches both.",
    takeaways: [
      "Every transfer has **two (and sometimes three) costs**: the **visible upfront fee**, the **hidden FX markup** against the mid-market rate, and any **intermediary SWIFT wire deductions**.",
      "A \"zero-fee\" transfer with a 2.2% exchange-rate markup costs **more than twice as much** as a $5 transfer priced near mid-market.",
      "Remember the one formula that never lies: **`Total Cost = (Send Amount × Mid-Market Rate) − Amount Recipient Actually Receives`**.",
      "Watch out for **Revolut's 1% weekend FX markup**, **PayPal's 3%–4% currency conversion spread**, and **Dynamic Currency Conversion (DCC)** at foreign ATMs and card machines.",
    ],
    sections: [
      {
        id: "two-costs",
        heading: "The two (and sometimes three) costs inside every transfer",
        lead: "Providers love talking about their flat fee because it is tiny—and staying quiet about their exchange-rate spread because it scales with every dollar you send.",
        blocks: [
          p("When you convert one currency into another, wholesale banks trade currencies at a constantly moving midpoint between global buy and sell orders. That midpoint is called the **mid-market exchange rate** (also called the *interbank rate*—the unbiased number you see on Reuters, Bloomberg, or Railor's live reference bar)."),
          p("Almost nobody gives you that rate completely for free—running payment rails, compliance checks, and liquidity pools costs real money. The difference is **transparency**:"),
          list([
            "**1. The visible upfront fee.** A flat fee (like £3 on **Atlantic Money** or ₹1,000 on an **HDFC** wire), a percentage fee (like ~0.4%–0.65% on **Wise** or **Instarem**), or a mix of both. Easy to spot, easy to advertise as \"$0.\"",
            "**2. The exchange-rate markup (FX spread).** The quiet gap between the true mid-market rate and the weaker rate the provider actually gives you. **PayPal** routinely builds a **3% to 4% conversion spread** into international payments; traditional US, UK, and Indian banks frequently embed **2.5% to 5%** into their retail `TT selling rate`.",
            "**3. Hidden transit & receiving charges.** On traditional SWIFT wires, an intermediary correspondent bank in New York or London can quietly shave **$15 to $30** off the principal mid-flight unless you explicitly pay extra for a `SWIFT OUR` instruction.",
          ]),
          GUIDE_VIDEOS.whyCost({
            title: "See how Railor strips away \"zero-fee\" marketing in one glance",
            caption: "Railor converts every provider's fee AND exchange-rate gap into a single total cost vs. the live mid-market benchmark.",
            cta: { label: "Check your route's true cost", href: "/prices" },
          }),
        ],
      },
      {
        id: "example",
        heading: "A worked example: why \"zero fee\" can lose you ₹1,152 on $1,000",
        lead: "Let's put two everyday quotes side by side on simple round numbers so you can see the math with your own eyes.",
        blocks: [
          {
            type: "callout",
            tone: "example",
            title: "Example numbers, not a live rate",
            text: "Suppose the mid-market rate is **1 USD = 90.00 INR**, so **1,000 USD** is worth **90,000 INR** at the fair wholesale rate. Two providers quote you the following on the exact same afternoon:",
          },
          {
            type: "table",
            caption: "Sending 1,000 USD. Illustrative figures showing how FX spread beats upfront fees.",
            head: ["Line item", "Provider A (\"Zero Fee\")", "Provider B (Transparent Fee)"],
            rows: [
              ["Advertised upfront fee", "**0 USD**", "5 USD"],
              ["Exchange rate offered", "88.00 INR", "89.60 INR"],
              ["Amount converted", "1,000 USD", "995 USD"],
              ["**Recipient receives**", "88,000 INR", "**89,152 INR**"],
              ["**Real cost against fair rate**", "**2,000 INR (2.2%)**", "**848 INR (0.9%)**"],
            ],
          },
          p("Look at the bottom line: **Provider A advertised \"zero fee\" and cost more than twice as much** as Provider B. Worse, if you had sent **$10,000** for a semester's tuition instead of $1,000, that \"free\" 2.2% spread would have quietly pocketed **₹20,000**—nearly ten times more than a transparent fee."),
          p("You never have to guess which provider is cheaper if you keep one single formula in your pocket: **cost = (amount × mid-market rate) − amount received.** Divide that cost by `(amount × mid-market rate)` to get your true all-in percentage, or multiply by 100 to read **basis points (`BPS`)**—where `100 BPS = 1.00%`."),
          GUIDE_FIGURES.railorComparison(
            "How Railor exposes the exact BPS spread next to every quote",
            "Instead of hunting for hidden exchange-rate markups in footnotes, Railor calculates the combined fee + FX gap against the live mid-market rate on every single row.",
          ),
        ],
      },
      {
        id: "real-providers",
        heading: "Where the real providers hide—or show—their margin",
        lead: "Comparing how Wise, PayPal, Remitly, Revolut, Western Union, and retail banks make their money.",
        blocks: [
          {
            type: "table",
            caption: "Published pricing models across major providers (checked December 2026; check live quotes before sending).",
            head: ["Provider", "How they price", "Typical hidden catch to watch for"],
            rows: [
              ["**Wise**", "True mid-market rate + explicit fixed & % fee", "Funding by **debit/credit card** or wire jumps the fee sharply vs ACH/bank transfer."],
              ["**PayPal**", "Up to 5% international P2P fee ($4.99 cap) + **3%–4% FX spread**", "The $4.99 fee cap looks tiny, masking the **3%–4% currency conversion markup** on large transfers."],
              ["**Remitly**", "Tiered Economy/Express fees + modest FX spread", "**New-customer promotional rates** often beat mid-market once, then revert to standard rates on transfer #2."],
              ["**Revolut**", "Interbank rate weekdays up to Standard monthly allowance", "**1% weekend markup** (Fri 5 PM–Sun 6 PM ET) + **1% fair-usage fee** over your monthly Standard cap."],
              ["**Western Union / Xoom**", "Often $0–$5 upfront on bank-funded corridors + FX spread", "Rates change dramatically depending on **cash pickup vs bank deposit** and **card vs bank funding**."],
              ["**Major Retail Banks**", "Wire fee ($25–$50 / ₹500–₹1,500) + **2.5%–5% FX markup**", "Intermediary **SWIFT SHA/BEN** deductions can shave another $15–$30 off the payout in transit."],
            ],
          },
          note("What does a \"negative cost\" or negative markup mean?", "Occasionally you'll see a provider deliver *more* than the mid-market value—showing something like `-0.4%` below mid-market. That isn't magic: it's a **subsidized first-transfer promotional rate** (common on Remitly, Xoom, or PandaRemit) designed to win new sign-ups. Railor explicitly tags these as **offers** so you don't mistake a one-time promo for an everyday rate."),
        ],
      },
      {
        id: "watch",
        heading: "Five sneaky cost traps even experienced senders miss",
        lead: "Spot these five patterns and you'll immediately outperform 90% of international senders.",
        blocks: [
          list([
            "**1. Weekend exchange-rate padding.** Global wholesale forex markets close from Friday afternoon to Sunday evening (New York time). To shield themselves from Monday-morning price gaps, apps like **Revolut** add a **1% weekend surcharge** on Standard plans, and many traditional banks widen spreads by 0.5%–1.5%. *Unless it's an emergency, wait until Monday morning.*",
            "**2. Dynamic Currency Conversion (DCC) at foreign ATMs & terminals.** When a hotel card machine in Paris or an ATM in Tokyo asks, *\"Would you like to be charged in your home currency (USD/INR)?\"*—**always press NO and choose the local currency.** Letting the merchant's processor convert for you routinely adds a brutal **4% to 10% markup**.",
            "**3. Unfair amount comparisons.** A $3 flat fee is **3%** on a $100 transfer, **0.3%** on $1,000, and **0.03%** on $10,000. Never assume the provider that won for a $150 gift will also win for a $15,000 tuition bill.",
            "**4. Floating vs. locked rates.** Some services guarantee your quoted exchange rate for 24 to 48 hours while your bank transfer clears; others convert at whatever rate is live *when your money arrives two days later*. Check whether the rate is locked at checkout.",
            "**5. SWIFT `SHA` / `BEN` deductions.** If you pay a university invoice or overseas contractor by bank wire on `SHA`, an intermediary bank can deduct $20 mid-route, leaving the invoice marked *unpaid*. Read our [SWIFT OUR, SHA & BEN guide](/guides/swift-charges-our-sha-ben-explained) before wiring an exact invoice.",
          ]),
        ],
      },
      {
        id: "use-railor",
        heading: "How to use Railor to spot the real cost instantly",
        lead: "Railor calculates the exact all-in cost (fee + FX spread combined) in both currency and basis points (`BPS`) for every single provider.",
        blocks: [
          GUIDE_VIDEOS.stepCompare({
            title: "Watch Railor rank live payouts by net recipient amount",
            caption: "Every card displays the exact recipient payout, the mid-market gap in rupees/dollars/euros, and the basis-point cost (`BPS`).",
            cta: { label: "Compare real costs now", href: "/prices" },
          }),
          {
            type: "steps",
            title: "How to audit any quote inside Railor",
            items: [
              {
                title: "Punch in your real amount and corridor",
                text: "Open [Convert currencies](/prices), choose your send and receive currencies, and type the **exact figure** you're transferring. Railor immediately calculates the pure mid-market value right underneath your input box.",
                action: { label: "Check your transfer cost", href: "/prices" },
              },
              {
                title: "Read the `BPS` badge and \"% below mid-market\" line",
                text: "On every provider card, Railor combines the upfront fee *and* the exchange-rate spread into one honest number—for example, `BPS = 35` (`0.35% below mid-market`). Lower BPS means more money stays with your recipient.",
              },
              {
                title: "Check the source pill at the bottom of each card",
                text: "Railor tells you whether a row is a **live public quote**, a **dated published fee schedule**, or a **market estimate**, and never lets a partial or incomplete estimate outrank a complete quote.",
              },
              {
                title: "Switch funding methods to see the card vs. bank penalty",
                text: "Flip the funding selector between **Bank transfer** and **Debit card** to watch the exact dollar or rupee penalty of paying by card before you decide whether instant speed is worth the premium.",
              },
            ],
          },
        ],
      },
    ],
    faq: [
      { q: "What is the mid-market exchange rate?", a: "It is the exact midpoint between wholesale buy and sell orders on the global currency market—the unbiased reference rate you see on Reuters or Railor. Providers rarely let retail customers convert at zero cost, so the gap between their rate and mid-market tells you their hidden margin." },
      { q: "Is a \"zero-fee\" money transfer ever truly free?", a: "Almost never on recurring transfers. If the upfront fee is `$0`, the provider usually recovers its revenue through a **1% to 4% exchange-rate markup**. The rare exception is a **first-transfer promotional subsidy** for brand-new users, which disappears on your second transfer." },
      { q: "What does BPS mean on Railor?", a: "**BPS** stands for **basis points**, where `100 BPS = 1.00%`. A transfer costing `45 BPS` (`0.45%`) takes `$4.50` per `$1,000` in combined fees and FX spread, whereas a bank wire at `350 BPS` (`3.50%`) takes `$35.00` per `$1,000`." },
      { q: "Why does the amount my recipient gets change between morning and afternoon?", a: "Foreign exchange markets trade 24 hours a day Monday through Friday, moving on economic releases, interest-rate expectations, and market flows. Providers refresh their retail rates every few minutes to hours, so always run a fresh comparison right before you pay." },
      { q: "How much can I save by switching from a traditional bank wire to a specialist?", a: "On a typical `$2,000` international transfer, switching from a 3.5%-markup bank wire (plus a $30 wire fee) to a ~0.5% specialist routinely saves **$85 to $100 per transfer**—over $1,000 a year for someone sending monthly family support." },
    ],
    sources: [
      SOURCES.wisePricingUs,
      SOURCES.paypalFeesUs,
      SOURCES.revolutFees,
      SOURCES.atlanticMoney,
      SOURCES.moneyTransfersBest,
    ],
  },

  "send-money-to-india": {
    intro:
      "The **United States to India** is one of the busiest, most fiercely competitive remittance corridors on earth—which is *great news* for you. Because specialist apps fight hard for USD → INR volume, you can routinely land rupees within **0.35% to 0.8%** of the live mid-market rate—*if* you skip high-street US bank wires and PayPal's default spread. Here is everything you need to choose between **bank deposit, UPI, and cash pickup**, compare the biggest names honestly, and squeeze every last rupee out of your dollars.",
    takeaways: [
      "For an Indian bank deposit, ask for three things: the recipient's **exact account name**, **account number**, and **11-character `IFSC` code** (or a `UPI ID` for smaller instant transfers).",
      "**Wise**, **Remitly**, **Xoom**, **Instarem**, and **Western Union** dominate personal USD → INR transfers—each shines at a different amount and payout speed.",
      "**Do not use personal remittance apps (Remitly, Xoom, Western Union) to pay Indian freelancers or exporters**—they cannot issue the RBI-compliant `FIRA` / `e-FIRC` Indian tax authorities require.",
      "Under India's **MTSS** rules, cash-pickup remittances are capped at **USD 2,500 per transaction** and **30 transfers per calendar year**; direct bank deposits handle much larger verified sums.",
    ],
    sections: [
      {
        id: "needs",
        heading: "What your recipient in India needs to send you",
        lead: "Indian banking rails are fast and standardized—get these three pieces right and your transfer glides through NEFT, IMPS, or UPI.",
        blocks: [
          p("Before opening an app, ask the person in India to copy these details directly from their banking app (HDFC, ICICI, SBI, Axis, Kotak, etc.):"),
          list([
            "**Full legal name** *exactly* as printed on the bank account—including middle initials if their bank uses them.",
            "**Account number** and the branch's **11-character `IFSC` code** (for example, `HDFC0000240` or `SBIN0001234`—always 4 bank letters, a zero `0`, and 6 branch characters). It is printed on every cheque leaf and shown inside net banking.",
            "**Account type**—ask whether it is a **resident savings account**, an **NRE account**, or an **NRO account**. Not all apps credit NRE/NRO accounts identically; see our [NRE, NRO & resident accounts guide](/guides/send-money-to-india-nre-nro-accounts).",
            "**Or a `UPI ID`** (like `name@okhdfcbank` or `mobile@ybl`) if you are sending a quick personal transfer via a provider that supports UPI payouts.",
          ]),
          GUIDE_FIGURES.kycDoc(
            "cheque.webp",
            "Sample Indian bank cancelled cheque showing account number and 11-character IFSC code",
            "Where to find IFSC",
            "Every Indian cheque leaf prints the exact account number and 11-character IFSC",
            "If an older family member isn't sure where to find their `IFSC` in their banking app, ask them for a quick photo of a cheque leaf—it has the exact account number, account holder name, and `IFSC` side by side.",
          ),
        ],
      },
      {
        id: "ways",
        heading: "Bank deposit vs. UPI vs. cash pickup: which payout wins?",
        lead: "All three arrive as Indian rupees—but limits, speed, and exchange-rate margins differ sharply.",
        blocks: [
          {
            type: "table",
            caption: "Comparing the three main payout rails into India (checked December 2026).",
            head: ["Payout rail", "Typical speed", "Limits & RBI rules", "Best used when"],
            rows: [
              ["**Direct Bank Deposit** *(IMPS / NEFT)*", "Minutes to 2 business days (depends on US funding rail)", "High limits on verified accounts (e.g., up to $50k–$100k+ depending on provider KYC)", "Family support, NRE savings, rent, medical bills, or any transfer over $500"],
              ["**UPI ID Payout**", "Often **minutes** once US funding clears", "Subject to NPCI UPI caps (typically up to ₹1 lakh per txn on supported providers)", "Quick, everyday personal payments to relatives who prefer UPI"],
              ["**Cash Pickup** *(MTSS)*", "Minutes to same day at agent counters", "Strict RBI MTSS cap: **max USD 2,500 per transfer** & **30 transfers/year**, personal only", "Recipient has no active bank account or needs physical cash immediately"],
            ],
          },
          p("For **90% of US-to-India transfers**, a direct **bank deposit** delivers the highest rupee payout and the smoothest limits. Use **UPI** for smaller urgent top-ups, and save **cash pickup** strictly for unbanked recipients."),
        ],
      },
      {
        id: "providers",
        heading: "Wise vs. Remitly vs. Xoom vs. Western Union vs. US Banks",
        lead: "How the biggest US-to-India providers actually compare on fees, exchange-rate spreads, UPI support, and transfer limits.",
        blocks: [
          p("We checked the published fee models and corridor features of the major US → India services (and benchmarked them against *MoneyTransfers.com* corridor reviews) so you know what each one does well—and where it quietly charges extra:"),
          {
            type: "table",
            caption: "US-to-India personal transfer providers compared by model (checked December 2026; check live quotes before sending).",
            head: ["Provider", "Exchange-rate model", "Fees & funding", "Payout rails & limits"],
            rows: [
              ["**Wise**", "True **mid-market rate** (0% FX markup)", "Transparent low fixed + variable % (~0.4%–0.7% via ACH; higher via debit/credit card)", "Bank deposit (incl. NRE/NRO) & UPI; high verified transfer limits"],
              ["**Remitly**", "Modest FX spread + **strong new-user promo rates**", "**Economy** (bank ACH, often **$0 fee at $1,000+**) vs **Express** (fast card, higher fee)", "Bank deposit, **UPI**, and cash pickup; verified US accounts up to $100,000"],
              ["**Xoom** *(PayPal)*", "Embedded **FX markup** on USD → INR", "Frequently **$0 upfront fee** from US bank, PayPal balance, or PYUSD; card fees apply", "Bank deposit, **UPI**, cash pickup & bill pay; **personal only (no FIRA)**"],
              ["**Instarem**", "Tight rate close to mid-market + small margin", "Transparent low percentage starting ~0.4% (discounts with InstaPoints)", "Direct bank deposit into Indian accounts"],
              ["**Western Union / MoneyGram**", "Wider FX spread (~2%–4%+ typical)", "Varies sharply by online bank vs retail/card; frequent promo codes", "Massive **cash-pickup** network across India + bank deposit / select UPI"],
              ["**US Bank Wire** *(Chase, BofA, Wells)*", "Heavy retail FX markup (**3%–5%**) if converted in USD→INR", "$25–$50 outgoing wire fee + possible correspondent bank fees", "Best avoided for everyday transfers; used mostly for very large institutional wires"],
            ],
          },
          tip("Watch the \"transfer #2\" trap on promotional rates", "Services like Remitly, Xoom, and Western Union frequently offer an eye-popping **first-transfer promotional rate** that beats the mid-market rate on your first $500–$1,000. *Enjoy it once—just don't set up autopilot without re-comparing on transfer #2*, when their standard FX spread kicks back in."),
          GUIDE_VIDEOS.whyMatch({
            title: "Matching bank deposit, UPI, and personal vs. freelancer rails on Railor",
            caption: "Railor separates personal family transfers from commercial freelancer/business payouts so Indian recipients never lose FIRA eligibility.",
            cta: { label: "Compare USD → INR live", href: "/prices?from=USD&to=INR&amount=1000&destinationCountry=IN&direction=send&profile=personal&country=US&purpose=personal&market=1" },
          }),
        ],
      },
      {
        id: "taxes-limits",
        heading: "Limits, US gift reporting, and paying Indian freelancers",
        lead: "Two compliance details that trip up US senders far more often than exchange rates do.",
        blocks: [
          list([
            "**US IRS gift-tax reporting (Form 709):** Sending money to support parents or siblings in India is completely legal and generally tax-free for the recipient under Section 56(2)(x) of India's Income Tax Act (gifts from specified relatives are exempt). On the US side, if your total gifts to any *single* person exceed the IRS annual gift-tax exclusion in a calendar year, you generally file **IRS Form 709** (informational return—usually no tax owed until your lifetime estate exemption is exhausted). Ask a CPA for large transfers.",
            "**Paying a freelancer or agency in India? Switch tracks!** Never send a business invoice payment through personal remittance tools like **Xoom** or **Remitly Personal**. Indian freelancers and exporters need a bank-issued **FIRA / e-FIRC** to claim 0% GST export status and pass income-tax audits. Instead, ask them for a dedicated receiving account (**DashX**, **Infinity**, **Zendt**, **Skydo**, or **Wise Business**) where you pay via free domestic US ACH—see our [guide to receiving money from abroad in India](/guides/receive-money-from-abroad-in-india).",
          ]),
        ],
      },
      {
        id: "use-railor",
        heading: "How to use Railor to get the most rupees for your dollars",
        lead: "USD → INR rates swing every hour. Here is how to lock in the highest rupee payout using Railor in under a minute.",
        blocks: [
          {
            type: "steps",
            title: "Step-by-step: Sending USD to India with Railor",
            items: [
              {
                title: "Open the pre-loaded USD → INR calculator",
                text: "Start directly on Railor's **USD to INR** comparison with your real dollar amount—try checking both `$1,000` and `$5,000` if you're deciding whether to batch monthly transfers.",
                action: { label: "Compare USD → INR live", href: "/prices?from=USD&to=INR&amount=1000&destinationCountry=IN&direction=send&profile=personal&country=US&purpose=personal&market=1" },
              },
              {
                title: "Check our live Top 10 USD → INR ranking",
                text: "Want a quick benchmark of the ten most-searched US-to-India providers ranked purely by rupees delivered? Open our [live USD to INR ranking](/guides/usd-to-inr) and toggle between $100, $1,000, and $10,000.",
                action: { label: "View live USD → INR Top 10", href: "/guides/usd-to-inr" },
              },
              {
                title: "Filter out first-transfer promos if you already have an account",
                text: "Look for Railor's **Offer** pill on promotional rows. If you already used that app last month, skip straight to the top **standard** payout.",
              },
              {
                title: "Inspect KYC documents and delivery speed before switching apps",
                text: "Click any winning provider row to see its **KYC tab** (US passport / state ID requirements & verification times) and confirm whether it supports **bank deposit**, **NRE**, or **UPI**.",
              },
              {
                title: "Set a USD → INR threshold alert for big transfers",
                text: "Waiting for USD/INR to hit a target rupee level before sending savings or buying property? Click **Email me updates** on Railor and set your exact threshold rate.",
              },
            ],
          },
          GUIDE_FIGURES.railorAlerts(
            "Track USD → INR automatically instead of refreshing Google Finance",
            "Pin your USD → INR route in Railor to receive weekly rate digests or an automatic threshold email the moment the rupee hits your target rate.",
          ),
        ],
      },
    ],
    faq: [
      { q: "What details do I need to send money from the US to an Indian bank account?", a: "The recipient's **full name** matching their bank record, their **account number**, and their branch's **11-character `IFSC` code** (plus confirmation of whether it is a resident, NRE, or NRO account). For supported UPI payouts, their `UPI ID` alone is enough." },
      { q: "Which service gives the most rupees for USD to India?", a: "It shifts throughout the day and by transfer amount. For recurring transfers via bank ACH, **Wise**, **Instarem**, and **Remitly Economy** consistently sit near the top, while **Remitly** and **Xoom** frequently offer aggressive one-time new-user promos. Check Railor's [live USD to INR page](/guides/usd-to-inr) right before sending." },
      { q: "Can I send USD directly to an Indian UPI ID?", a: "Yes—selected regulated providers including **Wise**, **Remitly**, and **Xoom** support direct UPI payouts for personal remittances, typically settling within minutes once your US payment clears." },
      { q: "Is money sent from the US to family in India taxable in India?", a: "Generally no: under Section 56(2)(x) of India's Income Tax Act, money gifted to specified close relatives (parents, spouse, siblings, children) is exempt from Indian income tax, though any *interest earned later* in their Indian bank account is taxable." },
      { q: "Why shouldn't I use Xoom or PayPal to pay an Indian freelancer?", a: "Personal remittance apps like **Xoom** do not issue a **FIRA / e-FIRC** for commercial export services, and **PayPal India** takes roughly **4.4% + a steep FX conversion spread**. Use a commercial receiving rail or check Railor's [Freelancer mode](/freelancer-payments-india)." },
    ],
    sources: [
      SOURCES.wisePricingUs,
      SOURCES.remitlyIndia,
      SOURCES.xoomIndia,
      SOURCES.westernUnion,
      SOURCES.moneyTransfersIndia,
    ],
  },

  "debit-card-vs-bank-transfer": {
    intro:
      "Here is a quiet truth about international transfers: **how you pay the provider often matters just as much as which provider you pick.** On the exact same app—sending the exact same $1,000 to the exact same recipient—clicking *Bank Transfer* instead of *Credit Card* can save you **$35 to $60** overnight. Here is how **bank transfer (ACH / Faster Payments / SEPA)**, **debit card**, **credit card**, and **bank wire** actually stack up in cost, speed, limits, and consumer protection.",
    takeaways: [
      "**Bank transfer (ACH, Faster Payments, SEPA)** is almost always the **cheapest** funding method—especially above $500—because providers pay minimal processing fees.",
      "**Debit cards** buy you **instant funding speed** (minutes instead of 1–4 days), usually for an extra **0.5% to 1.5%** processing surcharge.",
      "**Credit cards** are almost always the **worst deal**: on top of the provider's 2%–3% card fee, your card issuer may classify the transfer as a **cash advance** (3%–5% extra fee + **25%+ APR interest from day one**, with no grace period).",
      "**Domestic wire into a specialist** (like wiring USD to Wise) makes sense for very large urgent transfers ($25,000+), whereas a **direct international bank wire** adds both a wire fee *and* a 2.5%–5% bank FX markup.",
    ],
    sections: [
      {
        id: "compare",
        heading: "The four ways to pay, side by side",
        lead: "Same transfer, four completely different fee structures, settlement clocks, and hidden issuer rules.",
        blocks: [
          {
            type: "table",
            caption: "Comparing international transfer funding methods (checked December 2026 against Wise, Remitly, Xoom & US bank disclosures).",
            head: ["Funding method", "Typical added cost", "Speed to start", "Limits & hidden catch"],
            rows: [
              ["**Local Bank Transfer** *(ACH / Faster Payments / SEPA)*", "**Lowest** (often $0 extra; base Wise/Remitly fee only)", "UK/EU: **minutes**; US ACH: **1–4 business days**", "High limits; US ACH fails/incurs NSF fees if balance dips before settlement"],
              ["**Debit Card** *(Visa / Mastercard)*", "**Moderate** (+0.5% to 1.5% card processing surcharge typical)", "**Instant** (seconds to fund)", "Capped by your bank's daily debit-card spend limit (often $1,000–$5,000/day)"],
              ["**Credit Card**", "**Highest** (+2%–3.5% provider fee **plus** issuer cash-advance risk)", "**Instant**", "Issuers frequently treat transfers as **cash advances**: extra 3%–5% fee + immediate ~25% APR, zero rewards"],
              ["**International Bank Wire** *(direct SWIFT)*", "**High** ($25–$50 wire fee + **2.5%–5% bank FX markup**)", "1–5 business days", "Highest single-transfer ceilings, but intermediary banks may deduct $15–$30 on `SHA`"],
            ],
          },
          GUIDE_VIDEOS.whyMatch({
            title: "See how changing your payment rail changes the winning provider",
            caption: "Railor tags every live quote with its exact funding rail—Bank transfer, Debit card, or Wire—so you never compare an ACH price against a card price.",
            cta: { label: "Compare by payment method", href: "/prices" },
          }),
        ],
      },
      {
        id: "real-examples",
        heading: "Real-world examples: how Wise, Remitly & Xoom price each method",
        lead: "Looking at how actual providers treat your payment button makes the trade-off crystal clear.",
        blocks: [
          list([
            "**On Wise (US sender):** Funding via **ACH bank debit** keeps fees to Wise's rock-bottom fixed + ~0.3%–0.6% tier. Switching to a **US debit card** adds card-network processing costs on top, and switching to a **credit card** pushes costs markedly higher—while wiring USD domestically to Wise adds your *own* bank's $15–$30 outgoing wire charge.",
            "**On Remitly:** Remitly literally names its tiers after the payment trade-off: **Economy** (funded from your bank account, often **$0 fee over $1,000**, arriving in 3–5 business days) vs. **Express** (funded by debit/credit card, arriving in minutes, for a higher upfront fee).",
            "**On Xoom (PayPal):** Sending to India from a linked **US bank account, PayPal balance, or PYUSD** often carries a **$0 upfront fee** (paying only the FX spread), whereas paying by **debit or credit card** immediately adds a tiered card surcharge on top of the FX spread.",
          ]),
          warn("The credit-card cash-advance trap", "Before you ever type a credit card number into a money-transfer checkout, check your card's **Cardmember Agreement** for *\"cash equivalents\"* or *\"quasi-cash transactions.\"* Many major US, UK, and Indian issuers treat remittance apps identically to withdrawing cash at an ATM—charging a 3%–5% cash-advance fee immediately, **disqualifying the charge from reward points**, and accruing daily interest from the moment the charge posts."),
        ],
      },
      {
        id: "choose",
        heading: "A simple rule of thumb for picking your payment method",
        lead: "Match the funding rail to your amount and deadline—not whichever card happens to be saved in Apple Pay.",
        blocks: [
          list([
            "**Sending over $1,000 with 2–4 days of breathing room?** Always use a **bank transfer (ACH / Faster Payments / SEPA / NEFT)**. On a $5,000 transfer, skipping a 1.5% debit-card surcharge keeps **$75** in your pocket for ten seconds of bank-login effort.",
            "**Rent, medical bill, or family emergency due today?** Use a **debit card**—*never* a credit card—and check if your bank has a daily card cap before initiating. If you are in the UK or Eurozone, **Faster Payments** and **SEPA Instant** give you *both* instant speed *and* bank-transfer pricing.",
            "**Moving $25,000+ for tuition, a house deposit, or relocation?** Don't send a retail international SWIFT wire straight from your high-street bank. Instead, check whether sending a **domestic wire into a specialist** (like Wise, OFX, or Atlantic Money) saves you 2%–3% on the exchange rate—even after paying your bank's $25 domestic wire fee.",
            "**Worried about chargebacks or buyer protection?** Remember that international remittance apps are built for sending money to **people and businesses you already trust**, not for shopping with strangers. Neither bank transfer nor debit card gives you e-commerce buyer protection if you knowingly authorize a transfer to a scammer.",
          ]),
          tip("In the UK and Europe, \"Pay by Bank\" beats debit cards on BOTH cost and speed", "Thanks to **Open Banking / Faster Payments** in the UK and **SEPA Instant** across much of Europe, funding a Wise, Revolut, or Atlantic Money transfer straight from your bank app now clears in **seconds**—making debit-card surcharges completely unnecessary on those corridors."),
          GUIDE_FIGURES.railorRoute(
            "Compare bank transfer vs. card quotes side-by-side inside Railor",
            "Every provider card in Railor prints its exact funding method right beside the payout, so you immediately see the real dollar or pound difference between bank transfer and card funding.",
          ),
        ],
      },
      {
        id: "use-railor",
        heading: "How to use Railor to compare funding methods side-by-side",
        lead: "Never guess whether debit-card convenience is worth $8 or $48—toggle the payment method right inside Railor.",
        blocks: [
          {
            type: "steps",
            title: "Compare bank transfer vs. card quotes on Railor",
            items: [
              {
                title: "Open Railor and enter your exact corridor and amount",
                text: "Start on [Convert currencies](/prices) with the real currency pair and amount you plan to send.",
                action: { label: "Compare funding methods live", href: "/prices" },
              },
              {
                title: "Toggle the \"Pay by\" selector",
                text: "Switch the payment-method dropdown from **Bank transfer** to **Debit card** (or **International wire**). Railor re-ranks providers immediately using the actual price for *that* funding method.",
              },
              {
                title: "Compare the dollar/rupee gap against the delivery time",
                text: "Look at the **Recipient gets** difference beside the **Arrives in** estimate. If paying by bank saves $35 and only adds 24 hours, you just made an easy call; if debit card costs only $2 extra and lands in 10 minutes, you know the exact price of speed.",
              },
              {
                title: "Open \"Fees & limits\" to verify card caps before leaving Railor",
                text: "Click the winning provider's **Fees & limits** tab to check whether debit-card funding lowers the per-transfer limit compared to bank transfer.",
              },
            ],
          },
          GUIDE_VIDEOS.stepDetails({
            title: "Inspect exact fees, funding limits, and delivery timelines inside Railor",
            caption: "Before creating an account, check the provider's Fees & limits and Delivery tabs right next to the live quote.",
            cta: { label: "Try it on your route", href: "/prices" },
          }),
        ],
      },
    ],
    faq: [
      { q: "Is bank transfer always cheaper than debit card for sending money abroad?", a: "Almost always—especially above `$300–$500`. Bank rails cost providers pennies to process, whereas debit-card interchange fees scale as a percentage of your transfer. Always compare both on Railor because a few providers run flat-fee promos on small debit-card transfers." },
      { q: "Why did my credit card charge me a cash-advance fee on a money transfer?", a: "Card networks tag many money-transfer and remittance transactions as **quasi-cash**. Your card issuer then treats the payment like an ATM cash withdrawal—adding a **3%–5% cash-advance fee** and starting **daily interest immediately** with no interest-free grace period." },
      { q: "Why does a US ACH transfer take longer than a UK bank transfer?", a: "UK **Faster Payments** settles bank-to-bank in seconds 24/7. The legacy US **ACH network** processes in weekday batches and carries a return window, so many remittance providers wait **1–4 business days** for ACH funds to settle before releasing money abroad." },
      { q: "When is a traditional bank wire actually worth it?", a: "Usually only when sending **very large regulated sums** (like property closings or $100k+ corporate settlements) where your bank's relationship manager negotiates a tight treasury FX rate—or when paying into an exotic currency that online specialists do not cover." },
      { q: "Does a debit card give me fraud protection if I get scammed?", a: "Rarely on authorized transfers. If *you* knowingly approve a money transfer to a fraudster, banks generally treat it as an authorized payment rather than an unauthorized card theft. Only send transfers to recipients whose identity you have verified independently." },
    ],
    sources: [
      SOURCES.wisePricingUs,
      SOURCES.remitlyIndia,
      SOURCES.xoomIndia,
      SOURCES.moneyTransfersBest,
    ],
  },

  "iban-swift-bic-explained": {
    intro:
      "Every country invented its own domestic banking address system decades before the internet existed—and nobody ever merged them. That is why paying a friend in Berlin asks for a 22-character `IBAN`, paying a cousin in London asks for a 6-digit `Sort Code`, paying a landlord in New York asks for a 9-digit `ABA routing number`, and paying family in Mumbai asks for an 11-character `IFSC`. Get one character wrong and your transfer can bounce back a week later—*minus a $25–$40 bank repair fee*. Bookmark this human decoder so you ask for the exact right numbers on your very first message.",
    takeaways: [
      "An **`IBAN`** identifies a specific *bank account* (country + check digits + bank + account), used across Europe, the UK, and the Middle East—**never in the United States, Canada, Australia, or India**.",
      "A **`SWIFT / BIC` code** (8 or 11 characters) identifies the *bank itself* on the global wire network—think of `SWIFT` as the post office building and `IBAN` / account number as the individual mailbox inside.",
      "Domestic rail codes—**US `ABA`**, **UK `Sort Code`**, **India `IFSC`**, **Canada `Institution + Transit`**, **Australia `BSB`**, **Mexico `CLABE`**—let modern providers like Wise and Remitly deliver faster and cheaper than SWIFT wires.",
      "Always **copy and paste** bank numbers directly from the recipient's live mobile banking app, and double-check the exact **legal account name**.",
    ],
    sections: [
      {
        id: "terms",
        heading: "Every banking code explained in plain English",
        lead: "Think of international banking codes like a mailing address: one code finds the bank, the other finds the person's account.",
        blocks: [
          list([
            "**`IBAN` (International Bank Account Number):** One combined string (15 to 34 alphanumeric characters) starting with a 2-letter country code and 2 built-in mathematical check digits—for example, `DE89 3704 0044 0532 0130 00` (Germany) or `AE07 0331 2345 6789 0123 456` (UAE). Those two check digits catch almost every typo *before* the money leaves.",
            "**`SWIFT` / `BIC` (Bank Identifier Code):** An 8- or 11-character global address for a bank (e.g., `HDFCINBBXXX` for HDFC Bank India or `CHASUS33` for JPMorgan Chase US). Format: **4 letters** (bank) + **2 letters** (country) + **2 chars** (city/location) + optional **3 chars** (specific branch; `XXX` means head office).",
            "**US `ABA Routing Number`:** A **9-digit** number identifying a US financial institution (like `021000021`). *Important catch:* many major US banks use **one routing number for domestic ACH** and a **different routing number for incoming wires**—always ask which one your transfer needs!",
            "**UK `Sort Code`:** A **6-digit** code written in pairs (`12-34-56`) paired with an **8-digit** account number. Routes instant UK Faster Payments, Bacs, and CHAPS—and is also embedded inside every UK `GB` IBAN.",
            "**India `IFSC` (Indian Financial System Code):** An **11-character** code identifying an exact Indian bank branch (`SBIN0000691`—4 bank letters + literal zero `0` + 6 branch digits). Used for `NEFT`, `RTGS`, and `IMPS` bank deposits.",
            "**Canada `Institution` + `Transit`:** A **3-digit Institution Number** (the bank, e.g. `003` for RBC) + a **5-digit Transit Number** (the branch) + a 7-to-12-digit account number.",
            "**Australia `BSB` (Bank-State-Branch):** A **6-digit** code formatted `XXX-XXX` paired with the local account number (typically 6–9 digits).",
            "**Singapore `FAST` / `PayNow`:** Singapore uses a 4-digit Bank Code + 3-digit Branch Code + account number (or `PayNow` proxies like a Singapore mobile number, `NRIC/FIN`, or corporate `UEN` for domestic instant clearing).",
          ]),
          GUIDE_FIGURES.kycDoc(
            "bank.webp",
            "Sample bank statement header illustrating where account holders locate IBAN, SWIFT, and local routing numbers",
            "Where to look",
            "Ask your recipient to copy codes straight from their banking app's \"Account details\" screen",
            "Modern banking apps (Monzo, Revolut, Chase, HDFC, DBS, CommBank) include a one-tap **Copy account details** button—eliminating transcription typos like confusing the letter `O` with the digit `0`.",
          ),
        ],
      },
      {
        id: "by-country",
        heading: "Country-by-country cheat sheet: what to ask for",
        lead: "Scroll to your destination country and copy the exact checklist into your message to the recipient.",
        blocks: [
          {
            type: "table",
            caption: "Local bank account identifiers & wire codes across major global corridors (checked December 2026).",
            head: ["Destination country", "Primary local details (specialists)", "Also needed for SWIFT wires", "Local instant rail"],
            rows: [
              ["**United States**", "9-digit `ABA routing` + account number + Checking/Savings", "`SWIFT/BIC` + recipient street address (check *wire* vs *ACH* routing!)", "ACH / FedNow / RTP"],
              ["**United Kingdom**", "6-digit `Sort Code` (`XX-XX-XX`) + 8-digit account number", "`GB` IBAN (22 chars) + `SWIFT/BIC`", "Faster Payments"],
              ["**Eurozone (SEPA)**", "`IBAN` (varies 15–34 chars by country)", "`SWIFT/BIC` (optional inside SEPA, needed from outside)", "SEPA / SEPA Instant"],
              ["**India**", "Account number + 11-char `IFSC` (or `UPI ID`)", "`SWIFT/BIC` + branch name + RBI purpose code", "IMPS / NEFT / UPI"],
              ["**Canada**", "3-digit Institution + 5-digit Transit + account number", "`SWIFT/BIC` + branch address (Canada has no IBAN)", "EFT / Interac *(local)*"],
              ["**Australia**", "6-digit `BSB` (`XXX-XXX`) + account number", "`SWIFT/BIC` (Australia has no IBAN)", "NPP / PayID *(local)*"],
              ["**United Arab Emirates**", "23-char `IBAN` starting with `AE`", "`SWIFT/BIC` + UAE purpose of payment code", "IPP / UAEFTS"],
              ["**Singapore**", "Bank name + account number (+ bank/branch code if asked)", "`SWIFT/BIC`", "FAST / PayNow"],
              ["**Mexico**", "18-digit `CLABE` number", "`SWIFT/BIC` + `CLABE`", "SPEI"],
              ["**Brazil**", "`PIX` key, or 3-digit bank code + branch + account + `CPF/CNPJ`", "`SWIFT/BIC` + `IBAN` (29 chars, `BR...`)", "PIX"],
              ["**Nigeria**", "10-digit `NUBAN` account number + bank name", "`SWIFT/BIC` + beneficiary address", "NIP"],
            ],
          },
          p("Sending to a country not listed above? Ask for the **`IBAN`** first. If that country doesn't participate in the IBAN system, ask for the **account number, exact bank name and branch address, and 8- or 11-character `SWIFT/BIC` code**."),
        ],
      },
      {
        id: "mistakes",
        heading: "Five expensive bank-detail mistakes (and how to avoid them)",
        lead: "A single wrong digit rarely steals your money—but it can trap your transfer in limbo for two weeks and trigger $25–$50 return charges.",
        blocks: [
          list([
            "**1. Using a US ACH routing number for a SWIFT wire (or vice versa).** Large US banks like Bank of America and Wells Fargo publish separate routing numbers for *electronic ACH* and *wire transfers*. Ask your recipient to double-check which column they copied from.",
            "**2. Mixing up the letter `O` and the number `0` in an `IFSC` or `IBAN`.** In every Indian `IFSC` code, the **5th character is always the digit zero (`0`)**—never the letter `O`. Always copy-paste rather than reading aloud over the phone.",
            "**3. Sending to a nickname instead of the legal bank-account name.** Compliance screening matches the name on your transfer against the name on the receiving account. Use the exact spelling printed on the recipient's bank statement.",
            "**4. Skipping the student ID or invoice reference.** When paying a foreign university, landlord, or business, leaving the **Payment Reference / Narration** field blank means the money arrives in their general treasury account and nobody knows it came from you.",
            "**5. Not running a small test transfer before a huge payment.** Sending $30,000 for a house deposit or business invoice to a brand-new recipient? Many experienced senders push a **$50 test transfer first** to prove the bank details work cleanly before wiring the main balance.",
          ]),
          tip("Specialist apps validate codes live as you type", "Services like Wise, Remitly, and Instarem automatically run mathematical checksums on `IBAN`, `Sort Code`, `BSB`, and `IFSC` numbers the second you paste them—catching broken codes *before* you hit pay. Legacy bank wire forms are far less forgiving."),
        ],
      },
      {
        id: "use-railor",
        heading: "How to use Railor to match the right rail to your recipient's details",
        lead: "Knowing your recipient's local code unlocks faster, cheaper local-rail providers that skip SWIFT altogether.",
        blocks: [
          GUIDE_VIDEOS.stepDetails({
            title: "Check supported payout rails and delivery specs inside Railor",
            caption: "Railor shows whether each provider pays via local bank deposit, instant rail (like UPI/Faster Payments), or international SWIFT wire.",
            cta: { label: "Explore your corridor", href: "/prices" },
          }),
          {
            type: "steps",
            title: "Use Railor before asking your recipient for wire codes",
            items: [
              {
                title: "Look up your corridor on Railor first",
                text: "Enter your send and receive countries on [Convert currencies](/prices). You'll immediately see whether low-cost **local-rail specialists** serve your corridor—so you know whether to ask for a simple `Sort Code` / `IFSC` / `BSB` instead of a full SWIFT wire sheet.",
                action: { label: "Check your corridor on Railor", href: "/prices" },
              },
              {
                title: "Check the \"Delivery & paperwork\" tab on your top pick",
                text: "Click into the winning provider row to see its exact payout method (local deposit, UPI, cash, or SWIFT) and realistic arrival window.",
              },
              {
                title: "Need to verify SWIFT charges too?",
                text: "If your corridor *does* require a SWIFT bank wire, check our [SWIFT OUR, SHA & BEN guide](/guides/swift-charges-our-sha-ben-explained) before submitting the wire so intermediary banks don't short-pay your invoice.",
                action: { label: "Read SWIFT OUR/SHA/BEN guide", href: "/guides/swift-charges-our-sha-ben-explained" },
              },
            ],
          },
        ],
      },
    ],
    faq: [
      { q: "What is the exact difference between an IBAN and a SWIFT/BIC code?", a: "An **`IBAN`** identifies the *specific recipient bank account* (country + check digits + bank + account number). A **`SWIFT/BIC`** code (8 or 11 characters) identifies the *bank institution* globally. International bank wires to IBAN countries typically ask for both." },
      { q: "Does the United States use IBAN numbers?", a: "No. US bank accounts never have an IBAN. Instead, they use a **9-digit `ABA routing number`** and an **account number** (plus the bank's `SWIFT/BIC` code for incoming international wires)." },
      { q: "What happens if I enter a wrong digit in an IBAN or IFSC code?", a: "An `IBAN` has two mathematical check digits at positions 3–4, so most apps reject a mistyped IBAN immediately. If a mistyped local account number belongs to a non-existent account, the receiving bank bounces it back in 3–10 business days (often minus a return fee). If it accidentally matches *someone else's* live account, recovery can be slow and uncertain—always double-check." },
      { q: "Where does someone in India find their IFSC code?", a: "On any **bank cheque leaf**, on the front page of their passbook, or inside their bank's mobile app under *Account Details*. It is always **11 characters** long with the digit `0` in the fifth position." },
      { q: "Is a BIC code the same thing as a SWIFT code?", a: "Yes—**`BIC`** (Bank Identifier Code) and **`SWIFT` code** are two names for the exact same 8- or 11-character ISO 9362 bank identifier." },
    ],
    sources: [
      SOURCES.wisePricingUs,
      SOURCES.moneyTransfersBest,
      SOURCES.rbiLrsFaq,
    ],
  },

  "usd-to-inr": {
    intro:
      "Most \"best USD to INR\" articles on the internet are frozen affiliate lists written two years ago—ordered by whichever company paid the highest referral commission. **This page works differently.** Right below, Railor checks the ten major US-to-India services on the exact same dollar amount and ranks them *purely by the rupees that actually land in India*, with live public quotes separated cleanly from dated estimates and one-time new-user offers.",
    takeaways: [
      "The live ranking below sorts strictly by **net INR received**—combining upfront fee *and* exchange-rate spread into one honest number.",
      "**Transfer amount changes the winner:** fixed fees dominate at `$100`–`$250`, while tiny exchange-rate spreads (`0.3%` vs `1.2%`) dominate at `$5,000`–`$10,000`.",
      "Always check the **Offer** badge: services like Remitly or Xoom frequently subsidize your *very first transfer*, then revert to higher standard spreads on transfer #2.",
      "Live quotes appear **above** dated fee estimates, and Railor shows the exact source and timestamp for every single row.",
    ],
    sections: [
      {
        id: "how",
        heading: "How Railor builds this live USD → INR ranking",
        lead: "Zero pay-to-play placements, zero hidden affiliate boosts—just identical inputs across every provider.",
        blocks: [
          p("Comparing money-transfer apps manually is surprisingly deceptive. One site quotes you a debit-card price while another defaults to bank ACH; one bakes in a first-time user coupon while another quotes standard returning-customer pricing. Railor normalizes the test:"),
          list([
            "**Identical transfer inputs.** Every provider in the live table above is queried for the exact same USD amount sent by a personal sender in the United States to a bank account in India.",
            "**Ranked strictly by rupees received.** Not by \"lowest fee\" and not by headline exchange rate—only by the final `INR` credited after both fee and spread.",
            "**Complete live prices come first.** Verified live public quotes always outrank dated published schedules or market estimates, and incomplete estimates are never crowned #1.",
            "**Promotional offers are clearly tagged.** When a provider's price beats mid-market thanks to a new-customer subsidy, Railor marks it with an **Offer** pill so returning senders aren't misled.",
          ]),
          GUIDE_VIDEOS.stepCompare({
            title: "Watch how Railor ranks USD → INR payouts in real time",
            caption: "Toggle between $100, $1,000, $5,000, and $10,000 to watch fixed-fee providers and tight-FX providers swap places.",
            cta: { label: "Customize your USD → INR quote", href: "/prices?from=USD&to=INR&amount=1000&destinationCountry=IN&direction=send&profile=personal&country=US&purpose=personal&market=1" },
          }),
        ],
      },
      {
        id: "amount-effect",
        heading: "Why the #1 provider at $100 is rarely #1 at $10,000",
        lead: "Understanding fixed fees vs. FX spread explains why smart senders switch apps depending on the cheque size.",
        blocks: [
          {
            type: "table",
            caption: "How provider economics shift across USD → INR transfer sizes (general structural patterns; verify live above).",
            head: ["Transfer size", "What dominates your real cost", "What usually wins"],
            rows: [
              ["**Small (`$100–$300`)**", "Upfront **fixed fees** ($2–$5 fixed fee is 2%–5% on $100!)", "Zero-fee or micro-fee promos (**Remitly**, **Xoom**, **Wise ACH**)"],
              ["**Everyday (`$1,000–$3,000`)**", "Balanced mix of **FX spread** and **funding fee**", "**Wise**, **Instarem**, **Remitly Economy** ($0 fee tier at $1,000+)"],
              ["**Large (`$10,000+`)**", "Almost pure **exchange-rate spread** (0.5% spread = $50+ lost!)", "Tightest FX spread specialists (**Wise**, **Instarem**, **OFX**, or negotiated bank treasury desks)"],
            ],
          },
          p("That's why the amount chips right above the live table matter so much: click your *actual* dollar tier instead of reading the `$1,000` default and assuming the ranking holds at `$10,000`."),
        ],
      },
      {
        id: "before",
        heading: "Four checks before you click out to the #1 provider",
        lead: "Even the highest rupee number on screen needs a ten-second sanity check.",
        blocks: [
          list([
            "**1. Are you actually eligible for a first-transfer offer?** If the top row is tagged as a new-customer offer and you already sent money with them last year, compare the #2 and #3 *standard* rows instead.",
            "**2. Does the funding rail match how you're paying?** A provider quoting a razor-sharp rate on **US ACH bank transfer** may charge 1.5% more if you check out with a **debit card**.",
            "**3. Does it support your recipient's exact Indian account?** Confirm bank deposit vs. **UPI** vs. **NRE/NRO** compatibility before funding. Read [sending to NRE, NRO & resident accounts](/guides/send-money-to-india-nre-nro-accounts) if you are transferring to your own NRI account.",
            "**4. Sending business or freelance pay instead of personal support?** Switch immediately to Railor's **Freelancer / Business** receiving comparison—personal remittance apps won't issue a `FIRA`. See [how to receive money from abroad in India](/guides/receive-money-from-abroad-in-india).",
          ]),
          GUIDE_FIGURES.railorRoute(
            "Every USD → INR quote carries its exact source, fee split, and arrival window",
            "Before you sign up for a new app, open the full comparator on Railor to inspect KYC documents, transfer caps, and historical USD/INR movement.",
          ),
        ],
      },
      {
        id: "use-railor",
        heading: "How to use Railor's full USD → INR workspace",
        lead: "Go beyond the Top 10 table when you need custom amounts, rate history charts, KYC checklists, or email alerts.",
        blocks: [
          {
            type: "steps",
            title: "Get the most out of Railor for USD → INR",
            items: [
              {
                title: "Open the full USD → INR price check for your exact amount",
                text: "Jump into the full calculator pre-filled for US dollars to Indian rupees, where you can type any custom amount (like `$2,450` or `$15,000`) and filter by payment method.",
                action: { label: "Open full USD → INR calculator", href: "/prices?from=USD&to=INR&amount=1000&destinationCountry=IN&direction=send&profile=personal&country=US&purpose=personal&market=1" },
              },
              {
                title: "Inspect the \"Historical data\" tab before sending large savings",
                text: "USD/INR fluctuates daily on Fed and RBI rate signals. Check Railor's historical rate chart to see whether today's rate sits near a 30-day high or dip.",
              },
              {
                title: "Set an automated USD → INR threshold email alert",
                text: "Not in a rush? Click **Email me updates** and enter your target INR rate (for example, when USD/INR crosses your chosen rupee mark) so Railor alerts you automatically.",
              },
              {
                title: "Need the full US-to-India walkthrough first?",
                text: "Read our companion [step-by-step guide to sending money from the US to India](/guides/send-money-to-india) covering `IFSC`, `UPI`, cash limits, and US gift rules.",
                action: { label: "Read US → India guide", href: "/guides/send-money-to-india" },
              },
            ],
          },
        ],
      },
    ],
    faq: [
      { q: "Which is the best way to send USD to INR today?", a: "Whichever licensed provider delivers the **highest net rupees** for *your* exact amount, funding method, and payout rail at the hour you send. Check the live ranking at the top of this page—it refreshes directly from provider calculators." },
      { q: "Does the USD to INR ranking stay the same for $100 and $10,000?", a: "No. Fixed fees heavily penalize small transfers (`$100–$300`), while even a `0.4%` difference in FX spread swings `$40` (`₹3,500+`) on a `$10,000` transfer. Click the amount buttons above to re-rank for your real sum." },
      { q: "Why does Wise sometimes beat \"zero-fee\" providers on USD to INR?", a: "Because Wise uses the **true mid-market exchange rate** and charges a small visible percentage fee, whereas \"zero-fee\" services often bake a `0.8%–2.5%` margin into a weaker USD → INR exchange rate." },
      { q: "Can I use these USD → INR services to pay an Indian freelancer?", a: "Most personal remittance tiers (**Remitly**, **Xoom**, **Western Union**) are strictly for personal family support and do **not** generate an RBI-compliant `FIRA`. For commercial invoices, switch to Railor's **Freelancer / Getting paid** mode." },
      { q: "How often does Railor update the USD to INR prices?", a: "Live public quotes are fetched fresh as you view the page, and every card prints the exact collection timestamp and pricing source so you can double-check before funding." },
    ],
    sources: [
      SOURCES.wisePricingUs,
      SOURCES.remitlyIndia,
      SOURCES.xoomIndia,
      SOURCES.instarem,
      SOURCES.moneyTransfersIndia,
    ],
  },

  "best-money-transfer-services": {
    intro:
      "Type \"best money transfer service\" into Google and you'll land on ten blogs that all declare the *exact same* winner for every country, every currency, and every amount. **That's a fantasy.** The service that wins sending `$1,000` from New York to Mumbai is rarely the winner sending `£15,000` from London to Madrid—or sending `$300` cash pickup to a small town in Mexico. Below, we break down the **five distinct categories of providers**, compare real household names honestly, and give you a **live switchable table** built from today's actual prices.",
    takeaways: [
      "There is **no single global winner**: **Wise** excels on transparent everyday bank transfers, **Atlantic Money** shines on large UK/EEA sums (flat £3/€3 fee), **Remitly** dominates fast family & UPI/cash corridors, and **Western Union** remains unmatched for remote cash pickup.",
      "**PayPal** is built for online checkouts and same-currency wallet transfers—its **3%–4% FX conversion spread + up to 5% international P2P fee** makes it one of the priciest ways to move money across currencies.",
      "Always judge providers on **six concrete pillars**: net amount received, FX markup, speed, payout rail support, verified limits, and regulatory licensing.",
      "Use Railor's switchable **Providers at a glance** table below to test *your* exact route and amount against live prices.",
    ],
    sections: [
      {
        id: "what-best-means",
        heading: "What \"best\" actually means (and why opinion lists fail)",
        lead: "A great transfer service solves *your* exact combination of corridor, amount, funding rail, and deadline.",
        blocks: [
          p("Before picking a brand name, anchor your decision on six objective checks—the exact criteria independent benchmarks like *MoneyTransfers.com* and Railor use to rank providers:"),
          list([
            "**1. Net payout delivered.** The only figure that settles the argument between a \"$0 fee\" service and a \"$5 fee\" service is how much lands in the destination currency.",
            "**2. All-in markup vs. mid-market.** Fee + exchange-rate gap combined, expressed as a percentage or basis points (`BPS`). See [the real cost of sending money](/guides/real-cost-of-sending-money).",
            "**3. Realistic delivery speed.** Minutes via card/instant rails vs. 2–4 business days via ACH or SWIFT—plus extra verification time on your *very first* transfer.",
            "**4. Supported funding & payout rails.** Bank deposit, debit card, UPI, PIX, mobile wallet, or physical cash pickup—each changes both availability and price.",
            "**5. Per-transfer & monthly limits.** Some apps cap unverified accounts at $1,000–$3,000 while brokers and specialist business accounts handle $100,000+ smoothly.",
            "**6. Local regulatory licence & transparency.** Authorized money transmitter (US NMLS / FinCEN), FCA e-money institution (UK), or RBI AD-I/AD-II partner (India), with upfront rate locking and clear receipts.",
          ]),
        ],
      },
      {
        id: "kinds",
        heading: "The five kinds of money-transfer provider—compared head to head",
        lead: "Understanding which *category* a brand belongs to instantly tells you when to use it and when to walk away.",
        blocks: [
          {
            type: "table",
            caption: "Head-to-head breakdown of the major global transfer providers & categories (checked December 2026).",
            head: ["Category & examples", "How they price", "Where they win", "Where they fall short"],
            rows: [
              ["**Transparent FX Specialists** *(Wise, Instarem, Atlantic Money)*", "Mid-market (or near mid-market) FX + clear explicit fee", "Everyday bank-to-bank transfers, medium & large amounts, clear receipts", "No physical cash pickup; US ACH can take 1–3 business days"],
              ["**Family Remittance Apps** *(Remitly, Xoom, Sendwave, LemFi)*", "Tiered Economy/Express fees + modest FX spread + strong first-time promos", "Fast delivery to Asia, LatAm & Africa; UPI, mobile wallets & cash pickup", "Standard rates after transfer #1 can trail Wise/Instarem; personal use only"],
              ["**Multi-Currency Neobanks** *(Revolut, N26, Monzo)*", "Weekday interbank FX up to plan cap; paid plans raise allowances", "Travel spending, instant peer-to-peer between users, small weekday swaps", "**1% weekend markup** & **1% over-limit fee** on Revolut Standard plan"],
              ["**Global Cash Networks** *(Western Union, MoneyGram, Ria)*", "Variable upfront fee + **2%–4%+ typical FX spread**", "Unmatched physical cash pickup across 200+ countries & rural towns", "Significantly more expensive for standard bank-to-bank transfers"],
              ["**Consumer Wallets** *(PayPal)*", "Up to 5% international P2P fee ($4.99 cap) + **3%–4% FX spread**", "Universal merchant checkouts & same-currency wallet-to-wallet transfers", "One of the **costliest** choices whenever currency conversion is involved"],
              ["**High-Street Banks & FX Brokers** *(Chase, HSBC, HDFC, OFX, TorFX)*", "Banks: $25–$50 wire + **2.5%–5% FX**; Brokers: tighter bespoke spreads", "$50k+ property/business transfers, forward contracts, exotic corridors", "Retail bank wires are slow, opaque, and exposed to SWIFT `SHA` deductions"],
            ],
          },
          GUIDE_VIDEOS.whyEligibility({
            title: "Not every provider accepts every sender—see how Railor filters eligibility",
            caption: "Switch between Personal, Freelancer, and Business profiles on Railor so you only compare services legally open to your country and purpose.",
            cta: { label: "Compare for your profile", href: "/prices" },
          }),
        ],
      },
      {
        id: "situations",
        heading: "Which provider fits your real-life scenario?",
        lead: "Match your situation below, then verify today's live payout in the switchable table further down this page.",
        blocks: [
          list([
            "**Sending monthly support to family abroad ($500–$3,000):** Compare **Wise**, **Remitly Economy**, and **Instarem** every month on the exact same amount. Watch whether a recipient prefers direct bank deposit or an instant rail like UPI.",
            "**Moving a large lump sum ($15,000–$200,000) for tuition, relocation, or property:** Avoid percentage-heavy card apps and retail bank wires. Compare **Wise**, **Atlantic Money** (flat £3/€3 in UK/EEA), **OFX**, or a negotiated treasury rate from your bank—even a **0.5% spread difference is $250 on $50,000**.",
            "**Sending urgent cash to someone without a bank account:** **Western Union**, **MoneyGram**, and **Remitly** cash pickup win on physical reach—just compare their *online* bank-funded quote rather than walking into a retail booth with cash.",
            "**Getting paid as an Indian freelancer or remote agency:** Skip consumer apps altogether. Compare dedicated export-collection accounts like **DashX** (0.35% flat), **Infinity** (0.5% incl. GST), **Zendt** (0.5% including GST), **Skydo** ($19/$29/0.3% + GST), and **Wise Business**—all of which issue RBI-compliant `FIRA` / `e-FIRC`. Read [receiving money from abroad in India](/guides/receive-money-from-abroad-in-india).",
          ]),
        ],
      },
      {
        id: "read-the-table",
        heading: "How to read the live \"Providers at a glance\" table below",
        lead: "Every column in Railor's live table is designed so you can audit the price in ten seconds.",
        blocks: [
          list([
            "**Recipient gets:** What actually lands in the destination currency after fees and FX conversion. The table sorts by this column first.",
            "**Markup:** Total distance below the pure mid-market payout (fee + spread together). A *negative* markup means the payout beats mid-market—almost always a **first-transfer promotional offer**.",
            "**Fees:** The provider's explicitly stated upfront fee. `Check fee` means the source does not publish a complete fee for that setup.",
            "**Delivery & How you pay:** The provider's stated arrival window and the exact funding rail that price requires—switching from bank transfer to debit card can change both.",
            "**Source badge:** Tells you immediately whether the figure is a **live public quote**, a **published fee schedule**, or a **dated market estimate**.",
          ]),
          tip("Re-check at the exact moment you transfer", "Currency markets move every second Monday through Friday. Use the table below to narrow your shortlist to two providers, then confirm the final locked quote on the provider's checkout screen before authorizing payment."),
          GUIDE_FIGURES.railorComparison(
            "Inside Railor's neutral live comparison workspace",
            "Live quotes, published fee schedules, and dated market estimates are visibly separated—and every row links straight to its verification source.",
          ),
        ],
      },
      {
        id: "use-railor",
        heading: "How to use Railor instead of guessing between 10 apps",
        lead: "Combine our live comparison table, interactive route map, and KYC preview so every transfer is a 60-second routine.",
        blocks: [
          GUIDE_VIDEOS.heroFilm({
            title: "Watch the complete Railor walkthrough: from corridor choice to verified payout",
            caption: "Compare live quotes, inspect KYC document requirements, and monitor target FX rates in one neutral workspace.",
            cta: { label: "Start comparing live", href: "/prices" },
          }),
          {
            type: "steps",
            title: "Your repeatable Railor comparison checklist",
            items: [
              {
                title: "Switch routes right inside the \"Providers at a glance\" table below",
                text: "Pick your route and send amount directly on this page, or open the full [Convert currencies calculator](/prices) to test any of 500+ global corridors.",
                action: { label: "Open full price comparator", href: "/prices" },
              },
              {
                title: "Check payout options and KYC requirements before signing up",
                text: "Verify whether the top provider supports your exact payout method and inspect its **KYC approval time and required documents** so you aren't blindsided mid-transfer.",
              },
              {
                title: "Save your frequent corridor and enable rate alerts",
                text: "Sending to the same country every month? Save the route in Railor and turn on **weekly email updates** or a **target-rate threshold alert** so you never miss a favorable FX swing.",
              },
              {
                title: "Verify provider safety in India before large LRS remittances",
                text: "Sending money out of India? Pair our price check with [how to verify a money transfer service is RBI-authorised](/guides/is-this-money-transfer-service-safe-in-india).",
                action: { label: "Read India safety guide", href: "/guides/is-this-money-transfer-service-safe-in-india" },
              },
            ],
          },
        ],
      },
    ],
    faq: [
      { q: "Which is truly the best money transfer service overall?", a: "There is no single winner across every route. **Wise** and **Atlantic Money** frequently lead on transparent bank-to-bank transfers, **Remitly** excels for fast family and UPI/cash corridors, and **Western Union** leads on physical cash reach. Always check Railor's live table below for your exact corridor and amount." },
      { q: "Is the cheapest provider always the right pick?", a: "Not always. If the #1 cheapest option takes 4 business days via ACH and your rent is due tonight—or if it caps unverified senders below your amount—pick the **cheapest provider that meets your deadline, limit, and payout rail**." },
      { q: "Why does PayPal rarely rank near the top for international transfers?", a: "PayPal is a fantastic online checkout wallet, but for cross-border transfers it layers an international P2P fee (up to 5%, capped at `$4.99` in the US) on top of a **3% to 4% currency conversion spread**, costing far more than dedicated FX specialists." },
      { q: "Why do some rows in Railor's table show a negative markup?", a: "A negative markup means the recipient receives *more* than the pure mid-market value—almost always thanks to a **subsidized first-transfer promotional rate** for brand-new customers." },
      { q: "Does Railor accept payment to boost a provider's ranking?", a: "No. Railor orders every complete quote strictly by **what arrives in the recipient's currency** (or by speed/fee if you choose those sort filters), and prints the exact source and date of every price so you can verify it yourself. Read [how Railor compares prices](/docs/pricing)." },
    ],
    sources: [
      SOURCES.wisePricingUs,
      SOURCES.remitlyIndia,
      SOURCES.paypalFeesUs,
      SOURCES.revolutFees,
      SOURCES.atlanticMoney,
      SOURCES.westernUnion,
      SOURCES.moneyTransfersBest,
    ],
  },
};

export const GUIDE_CONTENT: Record<string, GuideContent> = { ...BASE_CONTENT, ...INDIA_CONTENT };
