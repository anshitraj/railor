// User-selected examples. Listing or opening a prompt never runs a tool.
type Example = { name: string; title: string; question: string; amount?: number };
const examples: Example[] = [
  { name: "best_provider", title: "Compare a family transfer", amount: 500,
    question: "Which payment provider gives my family the most PHP if I send {amount} USD from a US bank to a Philippine bank?" },
  { name: "currency_conversion", title: "Check a currency conversion", amount: 500,
    question: "Can you check the currency conversion for {amount} GBP to EUR before fees and tell me when the rate was published?" },
  { name: "client_invoice", title: "Compare an overseas invoice", amount: 1000,
    question: "Which provider leaves my Indian business the most INR from a {amount} USD client invoice paid by bank transfer?" },
  { name: "supplier_payment", title: "Pay an overseas supplier", amount: 1000,
    question: "Compare bank transfers for my UK business paying a services invoice in Nigeria. Which delivers the most NGN for {amount} GBP?" },
  { name: "fee_or_markup", title: "Compare fees and exchange rates", amount: 1000,
    question: "If I send {amount} USD from the US to a bank in Mexico, does the lowest transfer fee give my family the most MXN?" },
  { name: "bank_delivery", title: "Check delivery to a bank", amount: 1000,
    question: "How long would {amount} PHP take to reach a UK bank in GBP from a Philippine business bank account? Show the published duration and any limits." },
  { name: "provider_fees", title: "Check one provider's fees", amount: 500,
    question: "What would Wise charge for a personal transfer of {amount} GBP from a UK bank to a German bank in EUR?" },
  { name: "compare_providers", title: "Compare provider coverage",
    question: "How do Wise and Western Union compare for GBP to EUR bank transfers? Show published delivery times, account requirements and limits." },
  { name: "payment_gateways", title: "Compare payment gateways",
    question: "Which payment gateways support a company in India accepting international cards? How do Stripe and Razorpay compare on onboarding?" },
  { name: "stablecoin_cashout", title: "Check a stablecoin payout", amount: 500,
    question: "What are the fees and bank payouts for cashing out {amount} USDC on Base to EUR?" },
];

function question(example: Example, amount = String(example.amount)) {
  return example.question.replace("{amount}", amount);
}

export const MCP_PROMPTS = examples.map(example => ({
  name: example.name, title: example.title, description: question(example),
  arguments: example.amount ? [{
    name: "amount", description: "Source amount, e.g. " + example.amount + ". Use digits and an optional decimal point.", required: false,
  }] : [],
}));

export function mcpPrompt(params: Record<string, unknown> | undefined) {
  const example = examples.find(item => item.name === params?.name);
  if (!example) return null;
  const args = params?.arguments === undefined ? {} : params.arguments;
  if (!args || typeof args !== "object" || Array.isArray(args) ||
      Object.keys(args).some(key => key !== "amount" || !example.amount)) return null;
  const amount = "amount" in args ? args.amount : undefined;
  if (amount !== undefined && (typeof amount !== "string" || !/^\d{1,8}(?:\.\d{1,2})?$/.test(amount) ||
      !(Number(amount) > 0 && Number(amount) <= 10_000_000))) return null;
  return {
    description: example.title,
    messages: [{ role: "user", content: { type: "text", text: question(example, amount) } }],
  };
}
