import type { AgentAnswer } from "../../../lib/agent/engine";

export interface TransferGuide {
  provider: string;
  steps: string[];
  sources: [label: string, url: string][];
}

// Editorial instructions from the linked provider help pages. Keep eligibility
// next to the steps. Never substitute the default speed-estimate corridor here.
export function transferGuide(slug: string, question: string, answer: AgentAnswer): TransferGuide | null {
  const route = answer.comparison;
  if (answer.brief || answer.partnerList || answer.askBack?.length || route?.direction === "receive") return null;
  if (/\b(receiv(?:e|ing)|get paid|invoice|payroll|refund|cancel|crypto|usdc|usdt|swift|wallet|cash pick[ -]?up|collect cash|upi|vpa|mobile money|cash collection)\b/i.test(question)) return null;
  if (!/\b(send(?:ing)?|remit(?:tance)?|transfer(?:ring)?|wire)\b/i.test(question) && route?.direction !== "send") return null;
  if (/\b(?:cash pick[ -]?up|upi|mobile wallet|mobile money|crypto)\b/i.test(answer.headline)) return null;

  const text = question + " " + answer.headline;
  const india = route ? route.to === "INR" : /(?:\bto\b|→|->|\/)\s*(?:india|inr)\b/i.test(text);
  const us = route?.senderCountry ? route.senderCountry === "US"
    : /\b(?:from (?:the )?(?:us|usa|united states)\b|(?:us|usa|united states|usd)\s*(?:to|→|->|\/))/i.test(text)
      && (!route || route.from === "USD");

  switch (slug) {
    case "worldremit":
    case "world-remit":
      return {
        provider: "WorldRemit",
        steps: [
          india ? "Sign in, select India and enter the amount. Choose Bank transfer." : "Sign in, enter the destination and amount, then choose Bank transfer if available.",
          india ? "Use the name on the recipient’s bank statement. Add their city, mobile number, bank, branch, IFSC and account number." : "Enter the recipient and bank details WorldRemit requests for that country.",
          india ? "Select the account type and reason for sending. Check the fee and INR payout before paying." : "Check the fee, rate and payout, then pay with an available method.",
          "Open Activity and select the transfer to check its status.",
        ],
        sources: [
          ["Bank transfers", "https://www.worldremit.com/en/how-it-works-bank-transfer"],
          ...(india ? [["India requirements", "https://www.worldremit.com/en/india/bank-transfer"] as [string, string]] : []),
          ["Tracking", "https://www.worldremit.com/en/faq/wheres-my-money"],
          ["Missing deposit", "https://www.worldremit.com/en/faq/my-transfer-is-taking-a-long-time"],
        ],
      };
    case "wise":
      return {
        provider: "Wise",
        steps: [
          "Select Send on the Wise home screen. Choose a saved recipient or add a new one.",
          india ? "For an INR bank deposit, enter their full name in Latin letters, account number and IFSC. Select the payment purpose." : "Enter the bank details Wise requests for the recipient’s currency.",
          "Enter the amount, then compare payment methods by fee and arrival time.",
          "Review the payout and confirm. Follow the payment instructions and track it in Transactions.",
        ],
        sources: [
          ["Sending with Wise", "https://wise.com/help/articles/2977959/how-do-i-send-money-with-wise"],
          ["Missing deposit", "https://wise.com/help/articles/2977950/why-does-it-say-my-transfers-complete-when-the-money-hasnt-arrived-yet"],
          ...(india ? [["INR requirements", "https://wise.com/help/articles/2932151/guide-to-inr-transfers"] as [string, string]] : []),
        ],
      };
    case "remitly":
      if (!us) return null;
      return {
        provider: "Remitly",
        steps: [
          "Sign in to Remitly. Choose the destination, currency, amount and delivery speed.",
          "Select Bank deposit and choose the recipient’s bank.",
          india ? "Match the recipient’s name to their ID. Fill in their address, contact and bank account details." : "Enter the recipient and account details requested for that bank.",
          india ? "Choose how to pay, review the transfer and select Send. Track delivery in the Remitly app." : "Enter payment details, review the payout and confirm the transfer.",
        ],
        sources: [india ? ["US to India", "https://www.remitly.com/us/en/money-transfer/send-money-to-india"]
          : ["Bank deposits", "https://www.remitly.com/us/en/landing/bank-deposit"]],
      };
    case "western-union":
      if (!us) return null;
      return {
        provider: "Western Union",
        steps: [
          "Sign in or verify a new Western Union profile with a government ID. Select Send now.",
          "Choose the destination and amount, then select Bank account for delivery.",
          "Select a saved receiver or enter their name, phone number and bank details. Review the payment method and confirm.",
          "Keep the tracking number (MTCN) from the confirmation email to follow delivery.",
        ],
        sources: [["Bank transfers", "https://www.westernunion.com/us/en/send-to-bank-account.html"],
          ...(india ? [["US to India", "https://www.westernunion.com/us/en/send-money-to-india.html"] as [string, string]] : [])],
      };
    case "taptap-send":
      return {
        provider: "Taptap Send",
        steps: [
          "In the app, pick the destination, enter the amount and tap Send.",
          "Choose a saved recipient or add a recipient and select bank transfer.",
          india ? "Enter their full name, bank name, account number and IFSC. The deposit goes directly to their account." : "Fill in the details requested for that bank.",
          "Choose how to pay. Check the Confirm Transfer screen before tapping Pay.",
        ],
        sources: [["App instructions", "https://support.taptapsend.com/en/sending-money/how-do-i-send-money-with-taptap-send"],
          ...(india ? [["India requirements", "https://support.taptapsend.com/en/receiving-countries/how-can-i-send-money-to-india"] as [string, string]] : [])],
      };
    case "ria":
    case "ria-money-transfer":
      if (!us || !india) return null;
      return {
        provider: "Ria",
        steps: [
          "Sign in to Ria, choose India and enter the send amount.",
          "Select a payment method, then choose bank deposit and add your recipient’s details.",
          "Review the INR payout and confirm. Use your PIN or order number to track the transfer.",
        ],
        sources: [["US to India", "https://www.riamoneytransfer.com/en-us/send-money-to-india/"]],
      };
    case "xoom":
    case "xoom-paypal":
      if (!india) return null;
      return {
        provider: "Xoom",
        steps: [
          "Use PayPal to sign in or create a Xoom account. Choose a bank deposit to India.",
          "Enter the amount, select the recipient’s bank and enter their account information.",
          "Check the INR amount and choose an available payment method to complete the deposit.",
        ],
        sources: [["India deposits", "https://www.xoom.com/india/send-money?locale=en-US"]],
      };
    case "xe":
      return {
        provider: "Xe",
        steps: [
          "In Xe, select Send money and choose your destination.",
          "Fill in You send, or use Recipient gets to set the amount they need.",
          "Choose payment and bank delivery. Add your recipient and the transfer reason.",
          "Review and confirm. If paying by bank transfer, follow the bank instructions Xe emails you.",
        ],
        sources: [["Set up a transfer", "https://help.xe.com/hc/en-gb/articles/360019749938-How-to-set-up-a-transfer"]],
      };
    default:
      return null;
  }
}
