import type { Faq } from "./seo-schema";

export type TransferQuestion = Faq & { action: { label: string; href: `/${string}` } };

/** Editorial questions. The linked tools check prices when opened. No fixed provider winners. */
export const providerQuestions: TransferQuestion[] = [
  {
    q: "Which payment provider is best for an international transfer?",
    a: "Start with the amount you can spend and how the recipient wants to get paid. In Railor, compare the payout after fees for the same funding and delivery methods. If two payouts are close, check the delivery time and transfer limit before choosing.",
    action: { label: "Compare two providers", href: "/tools/compare" },
  },
  {
    q: "Can you check a currency conversion before I send money?",
    a: "Yes. Enter the amount and currencies in Railor’s converter. The mid-market calculation gives you a benchmark. The provider payout shows how much could arrive after its rate and fees are applied.",
    action: { label: "Check a conversion", href: "/tools/currency-converter" },
  },
  {
    q: "Can a transfer with a fee beat a zero-fee offer?",
    a: "Yes. A better exchange rate can more than cover a transfer fee. Compare the amount delivered for the same total spend, including any fee added on top at checkout.",
    action: { label: "Check the exchange rate markup", href: "/exchange-rate-markup" },
  },
  {
    q: "Should my overseas client pay by card or by bank transfer?",
    a: "For a bank payment, compare what reaches your account after conversion. For a card payment, check the gateway’s international card fee, currency conversion and settlement schedule. Ask which methods your client can use before comparing costs.",
    action: { label: "Compare card payment gateways", href: "/tools/compare?type=gateways" },
  },
  {
    q: "Which app should I use to send money home every month?",
    a: "Compare the regular payout for your usual amount and collection method. Check the second transfer separately if the first one includes a welcome discount. A one-time promotion can change the first result.",
    action: { label: "Compare recurring transfers", href: "/send-money-to-family" },
  },
];

export const compareQuestions: TransferQuestion[] = [
  {
    q: "Which provider gives me the most rupees for a $1,000 client payment?",
    a: "Choose Business receive for an invoice paid into an Indian bank account. Compare the INR payout after conversion and collection fees. Open the provider details to check the available remittance documents and account requirements.",
    action: { label: "Compare a $1,000 invoice", href: "/tools/compare?from=USD&to=INR&amount=1000&profile=business&direction=receive" },
  },
  {
    q: "How much will my family get if I send $500 to the Philippines?",
    a: "Set the transfer to Personal and compare USD to PHP for the same $500 budget. Check whether the displayed payout goes to a bank, a wallet or a cash pickup point. The method can change the fee.",
    action: { label: "Check USD to PHP", href: "/tools/compare?from=USD&to=PHP&amount=500&profile=personal" },
  },
  {
    q: "Is Wise or another provider cheaper for a business payment to Europe?",
    a: "Compare the same USD amount sent to the same destination in EUR. A public calculator may show an exchange rate before your account fee is confirmed. Railor only shows a savings difference when both payouts have complete pricing.",
    action: { label: "Compare a US business payment to Germany", href: "/tools/compare?from=USD&to=EUR&amount=1000&profile=business&direction=send&providers=wise,ofx" },
  },
  {
    q: "Why does the cheapest transfer change when I enter a larger amount?",
    a: "A flat fee costs a smaller share of a larger payment. Some providers also change the rate or fee when the amount crosses a threshold. Enter the full amount again instead of multiplying a smaller quote.",
    action: { label: "Check a ₹50,000 transfer", href: "/tools/compare?from=INR&to=USD&amount=50000&profile=personal" },
  },
  {
    q: "How long will it take for the money to reach a bank account?",
    a: "Look for the delivery window on the provider row. For a range of 1–3 business days, allow three business days after processing starts. A provider may need to receive the funds or finish account checks first. Only the bank can confirm the actual deposit.",
    action: { label: "See delivery times", href: "/prices" },
  },
  {
    q: "Why can I see a rate but no final payout?",
    a: "A provider may publish an exchange rate and leave a payout charge or account term open. Railor keeps those amounts separate from confirmed costs. Open the price source to check the final terms before paying.",
    action: { label: "How Railor compares prices", href: "/compare-payment-providers" },
  },
];

export const conversionQuestions: TransferQuestion[] = [
  {
    q: "How much is £500 in euros after transfer fees?",
    a: "Enter 500 GBP and choose EUR. Compare the mid-market value with the provider’s estimated payout. Their difference is the cost in euros for the same £500 budget, provided all charges are included.",
    action: { label: "Convert £500 to euros", href: "/tools/currency-converter?from=GBP&to=EUR&amount=500" },
  },
  {
    q: "Why is my bank offering less than the currency converter?",
    a: "The converter shows a reference value. A bank can use its own exchange rate and deduct fees. Divide the amount credited by the full amount you paid to find your effective rate, then compare rates from the same time.",
    action: { label: "Check how much the rate costs", href: "/exchange-rate-markup" },
  },
  {
    q: "How do I compare USD to PHP conversion at a bank and a transfer app?",
    a: "Use the same dollar amount for both quotes and ask each provider for the pesos deposited after fees. If the bank converts on arrival, the rate may change before the deposit. Keep that uncertainty separate from an amount the app has locked.",
    action: { label: "Convert $1,000 to pesos", href: "/tools/currency-converter?from=USD&to=PHP&amount=1000" },
  },
  {
    q: "Can I check what a transfer cost me after it arrived?",
    a: "Use the amount debited, the currency and amount received, and the conversion date. Compare your effective rate with a benchmark for that date. A daily reference can help explain the difference, but it cannot reconstruct an exact intraday quote.",
    action: { label: "Review a completed payment", href: "/audit-transfer-fees" },
  },
  {
    q: "Can I check whether the exchange rate has improved this month?",
    a: "Choose a currency pair and review its 30-day chart. Look at the dates on the observations. A gap means no rate was available for that day. Check a new provider quote before deciding when to transfer.",
    action: { label: "Open the FX monitor", href: "/tools/fx-monitor" },
  },
];

export const gatewayQuestions: TransferQuestion[] = [
  {
    q: "Which payment gateway works best for international customers?",
    a: "Start with the country where your business is registered and the currencies customers pay in. Compare card acceptance, settlement currency, fixed charges and payout timing for your usual order size. Confirm international payments are enabled on your account.",
    action: { label: "See gateway prices", href: "/prices?mode=gateways" },
  },
  {
    q: "How do I compare Stripe alternatives for a subscription business?",
    a: "Check which providers can onboard your business and support recurring billing. Compare the payout on a renewal as well as the first payment. Include fixed fees, conversion costs and the way refunds are charged.",
    action: { label: "Compare payment gateways", href: "/tools/compare?type=gateways" },
  },
  {
    q: "Why has my customer paid but the money is still missing from my bank?",
    a: "A successful card charge and a bank deposit happen at different stages. Check when the payment becomes available, the next payout date, any minimum balance and the bank processing window. Only your gateway and bank can confirm an individual payment’s status.",
    action: { label: "Review settlement options", href: "/prices?mode=gateways" },
  },
];
