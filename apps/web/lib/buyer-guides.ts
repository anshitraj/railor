import type { SeoPage } from "./seo-pages";
import { wiseBusinessIndia } from "./public-price-examples";

const methodology = { href: "/docs/pricing", label: "Price sources", note: "See how Railor labels quotes and estimates." };
const firstTransfer = { href: "/first-transfer-offers", label: "First-transfer offers", note: "Separate a one-off bonus from repeat pricing." };
const payroll = { href: "/payroll-cost-comparison", label: "Compare payroll costs", note: "Check the full cost of a recurring batch." };
const audit = { href: "/audit-transfer-fees", label: "Audit transfer fees", note: "Reconcile an agreed amount against a bank credit." };

export const BUYER_GUIDES: readonly SeoPage[] = [
  {
    id: "wise-alternatives",
    path: "/wise-alternatives",
    title: "Wise Alternatives for International Transfers | Compare Payouts",
    description: "Compare a Wise quote with banks and transfer apps using the same total spend, delivery method and deadline. Includes a worked USD to INR example.",
    eyebrow: "Transfer comparison",
    h1: "When does an alternative to Wise pay out more?",
    intro: [
      "An alternative pays more when the recipient gets a larger final credit for the same total debit. Start with a Wise quote for your route. Compare it against a bank and a transfer app using the same payment method and delivery deadline.",
    ],
    updated: "2026-12-17",
    cta: { label: "Compare $1,000 to India", href: "/prices?from=USD&to=INR&amount=1000&destinationCountry=IN", hint: "Change the currencies or amount to match your transfer." },
    sections: [
      {
        id: "example",
        heading: "A $1,000 budget with two different fees",
        paragraphs: [
          "For illustration, suppose one quote deducts $5 and converts $995 at ₹84 per dollar. That delivers ₹83,580. A second quote converts all $1,000 at ₹83.50 and charges no separate fee. That delivers ₹83,500.",
          "The first quote pays ₹80 more before any receiving charges. These are invented numbers for the calculation. Neither is a current provider price.",
        ],
      },
      {
        id: "repeat",
        heading: "Which quote belongs in your comparison?",
        items: [
          "For a bank deposit, match the funding account, destination country, payout currency and exact amount debited.",
          "For a family transfer, exclude options that cannot pay the recipient by the required method or date.",
          "For repeat payments, check the price after introductory offers expire. Compare a business quote separately from a personal one.",
          "If a receiving charge is unknown, keep it marked unknown. Confirm the credit and deadline with the provider before sending.",
        ],
      },
    ],
    faq: [
      { q: "Is Railor a substitute for a Wise account?", a: "No. Railor compares payment options. Your chosen provider handles the account and the transfer." },
      { q: "Should I compare a card quote against a bank quote?", a: "Only if you can use either method and have included any extra charges in both totals." },
      { q: "Which service is cheapest today?", a: "That depends on the route and amount. Check the time and source of the best eligible payout, then confirm it with the provider." },
    ],
    related: [
      wiseBusinessIndia,
      { href: "https://wise.com/us/pricing/send-money", label: "Wise US pricing", note: "Check the provider’s own US sending price." },
      { href: "/compare-payment-providers", label: "Compare providers", note: "Check fees, payout methods and timing." },
      firstTransfer, methodology,
    ],
  },
  {
    id: "payroll-cost-comparison",
    path: "/payroll-cost-comparison",
    title: "International Payroll Costs | Compare Cross-Border Payouts",
    description: "Compare the cost of meeting the same local payroll targets across providers. Account for conversion rates, payout fees, batch costs and timing.",
    eyebrow: "Business payments",
    h1: "How can a company reduce international payroll costs?",
    intro: [
      "Keep the target pay fixed in each employee’s local currency. Compare how much the company must spend to deliver those amounts by payday. Include recurring fees and the cost of splitting a batch across providers.",
    ],
    updated: "2026-12-17",
    cta: { label: "Explore payroll pricing", href: "/business#payroll", hint: "Business teams can price a payroll file in Railor." },
    sections: [
      {
        id: "batch",
        heading: "When does a monthly fee pay for itself?",
        paragraphs: [
          "Suppose a provider charges $5 per payout. Another charges $60 a month and $2 per payout. At the same exchange rate and with no other charges, both cost $100 for 20 payouts. At 50 payouts, the second costs $160 against $250 for the first.",
          "This example isolates the fee schedule. A weaker conversion rate can erase the $90 difference. Reprice each destination at the same time and total the resulting costs in one funding currency.",
        ],
      },
      {
        id: "review",
        heading: "What to bring to a payroll review",
        items: [
          "Group payouts by destination, local net pay, delivery date and funding currency. Keep employee names out of a pricing exercise where possible.",
          "Record which quotes include bank charges, which expire before approval and which require onboarding.",
          "Compare the cost of one provider for the batch with the cost of the best eligible route for each payout. Add the extra reconciliation work.",
          "Check the actual bank credits after payment. Investigate any shortfall before using the same assumptions next month.",
        ],
      },
    ],
    faq: [
      { q: "Can Railor execute payroll?", a: "Railor helps price and check payouts. Your company or payroll provider authorizes and sends them." },
      { q: "Can we add payouts in different currencies?", a: "Add the company’s funding costs after converting them to a common currency. Keep local pay targets separate." },
      { q: "What if a provider gives only an estimate?", a: "Mark the row for confirmation and get an amount-specific quote before relying on the total." },
    ],
    related: [audit, methodology, { href: "/contractor-payments", label: "Contractor payments", note: "Review supplier terms and expected amounts." }],
  },
  {
    id: "audit-transfer-fees",
    path: "/audit-transfer-fees",
    title: "How to Audit International Transfer Fees and Short Payments",
    description: "Reconcile an invoice, provider receipt and bank credit. Identify where a shortfall arose and avoid counting conversion costs twice.",
    eyebrow: "Payment reconciliation",
    h1: "Why did less money arrive than the invoice amount?",
    intro: [
      "Compare three records in the same currency. Check what was due on the invoice, what the provider said would arrive and what the bank actually credited. Two separate gaps can explain one short payment.",
    ],
    updated: "2026-12-17",
    cta: { label: "Explore payout audits", href: "/business#audit", hint: "Review the payment records you already have." },
    sections: [
      {
        id: "reconcile",
        heading: "Reconcile a €50 shortfall",
        paragraphs: [
          "For example, an invoice calls for €5,000. The payment receipt lists €4,970 as the expected credit and the bank statement shows €4,950. Check the first €30 with the sender against the payment instruction. Request a breakdown of the remaining €20 from the provider and receiving bank.",
          "A gap alone does not identify the party that charged a fee. Match references and dates, check for split payments or credits and keep unexplained differences open until you have evidence.",
        ],
      },
      {
        id: "evidence",
        heading: "How to compare the FX rate fairly",
        items: [
          "Use a benchmark from the time the exchange rate was agreed. Record both currencies and the direction of conversion.",
          "If the receipt already includes a charge in the final amount, do not subtract it again.",
          "Record missing charges as unknown. Keep the original invoice, confirmation and credit details with the case.",
        ],
      },
    ],
    faq: [
      { q: "Does the shortfall prove a provider overcharged?", a: "No. A partial payment, a second conversion or a bank deduction could also explain it. Check each record." },
      { q: "Can I compare a past payment with today’s rate?", a: "That measures a different point in time. Use the rate from the original quote or a reference for the same period." },
      { q: "Who can identify a missing transfer?", a: "Start with the sending provider and its payment reference. Railor cannot trace or reverse a bank transfer." },
    ],
    related: [payroll, methodology, { href: "/exchange-rate-markup", label: "Exchange rate markup", note: "Estimate the cost included in a quoted rate." }],
  },
  {
    id: "stablecoin-vs-bank-transfer",
    path: "/stablecoin-vs-bank-transfer",
    title: "Stablecoin vs Bank Transfer | Compare the Final Bank Credit",
    description: "Compare a stablecoin route with a bank transfer from the same starting budget through to the final cash payout, including network and withdrawal costs.",
    eyebrow: "Stablecoin comparison",
    h1: "Is sending stablecoins cheaper than a bank transfer?",
    intro: [
      "It depends on how the recipient wants to be paid. If they need bank funds, compare the final bank credit after buying, sending and selling the tokens. A low network fee tells you the cost of just one step.",
    ],
    updated: "2026-12-17",
    cta: { label: "Check cash-out prices", href: "/prices?mode=stablecoin", hint: "Choose the token, network and payout currency." },
    sections: [
      {
        id: "compare",
        heading: "Start and finish in the same currencies",
        items: [
          "For the bank route, start with the full amount debited. Record what arrives after conversion and any receiving charges.",
          "For the token route, record how many tokens the same budget buys. Deduct transfer costs in the correct currency, then check the sale price and fiat withdrawal fee.",
          "If the sender already owns tokens, document that different starting point. Do not assume a token can always be sold for exactly one dollar.",
          "Compare availability, timing and withdrawal limits as well as the final amount. Confirm that both sides support the same asset and network.",
        ],
      },
      {
        id: "threshold",
        heading: "How much room is left for extra charges?",
        paragraphs: [
          "Suppose a bank quote delivers €915 and a token route estimates €922 before a withdrawal charge. At €7 the two outcomes match. Above €7 the bank pays more, assuming all other costs and prices stay fixed. These amounts illustrate the calculation only.",
        ],
      },
    ],
    faq: [
      { q: "Does a stablecoin quote include the purchase cost?", a: "A cash-out quote begins with tokens you already have. Include the purchase separately if you start with bank funds." },
      { q: "What if the withdrawal charge is missing?", a: "Treat the comparison as incomplete until the venue confirms the charge and account eligibility." },
      { q: "Can Railor send the tokens?", a: "No. Railor compares routes. You use your own wallet or chosen provider to carry out a transfer." },
    ],
    related: [
      { href: "/stablecoin-cash-out", label: "Stablecoin cash-out", note: "Review the steps from a wallet to a bank." },
      { href: "/prices", label: "Compare bank payouts", note: "Check the alternative for the same budget." },
      methodology,
    ],
  },
];
