import type { PriceCheckInput, PriceRow } from "../pricing.js";
import { unconfirmedAssessment, type ProviderProfileAssessment } from "../customer-profiles.js";

const reviewedOn = "2026-12-25";
const guides: Record<string, string> = {
  JPY: "2932156", AED: "2932360", MYR: "2932332", CHF: "2932338", SGD: "2932159",
  USD: "2932150", GBP: "2932148", PKR: "2932334", PHP: "2932333", INR: "2932151",
  LKR: "2955300", GHS: "2949655",
};

function guide(code: string) {
  return { label: "Wise guide to " + code + " transfers",
    url: "https://wise.com/help/articles/" + guides[code] + "/guide-to-" + code.toLowerCase() + "-transfers" };
}

type BankRoute = { origin: string; destination: string; maxSend?: number; maxReceived?: number };

// External bank funding only. Apply the lower limit where the request does
// not identify the recipient account type or the sender's residency class.
const personal: Record<string, BankRoute> = {
  "JPY:GBP": { origin: "JP", destination: "GB", maxSend: 150_000_000, maxReceived: 20_000_000 },
  "JPY:USD": { origin: "JP", destination: "US", maxSend: 150_000_000, maxReceived: 1_000_000 },
  "JPY:AED": { origin: "JP", destination: "AE", maxSend: 150_000_000 },
  "CHF:USD": { origin: "CH", destination: "US", maxSend: 5_000_000, maxReceived: 1_000_000 },
  "SGD:MYR": { origin: "SG", destination: "MY", maxSend: 2_000_000, maxReceived: 10_000 },
  "MYR:AED": { origin: "MY", destination: "AE", maxSend: 5_000 },
  "AED:PKR": { origin: "AE", destination: "PK", maxReceived: 35_000_000 },
  "AED:PHP": { origin: "AE", destination: "PH", maxReceived: 70_000_000 },
  "AED:INR": { origin: "AE", destination: "IN", maxReceived: 1_500_000 },
  "USD:PKR": { origin: "US", destination: "PK", maxReceived: 35_000_000 },
  "GBP:PKR": { origin: "GB", destination: "PK", maxReceived: 35_000_000 },
  "USD:LKR": { origin: "US", destination: "LK", maxReceived: 4_980_000 },
};

const funding: Record<string, string> = {
  AED: "Use your own UAE bank account and a verified personal Wise account in the UAE. Wise sets your limit based on verified income.",
  JPY: "Pay from your own bank account in Japan. Your bank account name must match your Wise account.",
  CHF: "Pay by regular transfer from a Swiss bank account. Your bank may charge extra for instant payments.",
  MYR: "Pay from your own Malaysian bank. Check your remaining monthly transfer and recipient limits. Temporary employment pass holders can send only to their home country.",
  SGD: "Use a linked Singapore bank account. A non-resident local bank account in Malaysia can receive up to 10,000 MYR per day.",
};
const payout: Record<string, string> = {
  PKR: "Use a personal PKR bank account in Pakistan that accepts local transfers. Business and express accounts are excluded.",
  LKR: "Wise allows up to 4.98 million LKR per transfer and 5 million LKR per day. Check your remaining daily limit.",
};

/** The public calculator only knows the currencies. Match the verified country
 * pair and the enabled option for this budget before using a product guide.
 * Price freshness, completeness and promotional terms are checked separately. */
export function personalWiseBankEvidence(input: PriceCheckInput, row: PriceRow) {
  const { sourceCurrency: from, destinationCurrency: to, context, amount } = input;
  const route = personal[from + ":" + to];
  const scope = row.optionScope;
  if (!route || row.providerSlug !== "wise" || row.basis !== "live_public" || row.source.url !== "https://wise.com/" ||
      context?.profile !== "personal" || context.purpose !== "personal" || context.direction !== "send" ||
      (context.paymentMethod && !["local_bank", "transfer_service"].includes(context.paymentMethod)) ||
      context.country !== route.origin || input.destinationCountry !== route.destination ||
      (row.senderCountry && row.senderCountry !== route.origin) || row.side === "recipient" ||
      row.requestedProfile !== "personal" || scope?.profile !== "personal" ||
      scope.from !== from || scope.to !== to || scope.amount !== amount || row.feeCurrency !== from ||
      row.observedMethods?.payIn !== "BANK_TRANSFER" || row.observedMethods.payOut !== "BANK_TRANSFER" ||
      !Number.isFinite(amount) || amount <= 0 || row.recipientAmount == null || !Number.isFinite(row.recipientAmount) ||
      row.recipientAmount <= 0 || amount > (route.maxSend ?? Infinity) ||
      row.recipientAmount > (route.maxReceived ?? Infinity)) return null;
  return { reviewedOn, origin: guide(from), destination: guide(to),
    verification: [funding[from], payout[to]].filter(Boolean).join(" ") };
}

/** A calculator can still show a price when the provider has suspended the route. */
export function wiseBankRestriction(input: PriceCheckInput, row: PriceRow): ProviderProfileAssessment | null {
  if (row.providerSlug !== "wise" || row.basis !== "live_public") return null;
  const business = input.context?.direction === "send" && input.context.profile === "business";
  const issue = input.destinationCurrency === "GHS" && row.observedMethods?.payOut === "BANK_TRANSFER"
    ? ["GHS", "Wise has temporarily suspended deposits into Ghanaian bank accounts. Its mobile wallet service has separate limits."] as const
    : business && input.sourceCurrency === "AED"
      ? ["AED", "Wise currently accepts AED funding from eligible personal customers in the UAE only."] as const
      : business && input.sourceCurrency === "MYR"
        ? ["MYR", "Wise does not allow business accounts to send from Malaysian ringgit."] as const
        : null;
  return issue ? { ...unconfirmedAssessment(), status: "not_supported", priceApplicable: false, reviewedAt: reviewedOn,
    reasons: [issue[1]], corridors: issue[1], sources: [guide(issue[0])] } : null;
}
