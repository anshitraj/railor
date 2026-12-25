import type { PriceCheckInput } from "../pricing.js";
import type { PaymentMethod } from "../customer-profiles.js";

export const SBI_REMIT_FEES = "https://www.remit.co.jp/en/kaigaisoukin/exchangeratecommission/commission/";

// The bank-deposit column is separate from cash collection, wallet and
// cross-currency wires. SBI confirms corporate and personal use here:
// https://www.remit.co.jp/kaigaisoukin/information/release20260602/
// https://www.remit.co.jp/en/kaigaisoukin/faq/faq72/
// Any cost of funding the reserve account is separate:
// https://www.remit.co.jp/en/kaigaisoukin/exchangeratecommission/deposit/
type Tier = readonly [maxPrincipal: number, fee: number];
const limit = 1_000_000;
const flat: Tier[] = [[limit, 1_500]];
const shared: Tier[] = [[limit, 4_000]];
const southAsia: Tier[] = [[30_000, 500], [limit, 1_000]];
const indonesia: Tier[] = [[10_000, 460], [50_000, 880], [250_000, 1_480], [limit, 1_980]];
const banks = new Map<string, Tier[]>([
  ...("US-USD GB-GBP AE-AED HK-HKD SG-SGD MY-MYR KR-KRW DK-DKK NO-NOK SE-SEK AU-AUD NZ-NZD " +
    "CM-XAF GH-GHS KE-KES MA-MAD NG-NGN").split(" ").map(k => [k, flat] as const),
  ..."AT BE CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK".split(" ").map(c => [c + "-EUR", flat] as const),
  ["CA-CAD", shared], ["CH-CHF", shared],
  ["IN-INR", southAsia], ["PK-PKR", southAsia], ["BD-BDT", southAsia], ["LK-LKR", southAsia],
  ["ID-IDR", indonesia], ["MM-MMK", indonesia],
  ["NP-NPR", [[30_000, 500], [150_000, 1_000], [limit, 1_500]]],
  ["PH-PHP", [[10_000, 480], [20_000, 720], [30_000, 800], [50_000, 1_000], [200_000, 1_400], [limit, 1_500]]],
  ["TH-THB", [[50_000, 880], [500_000, 1_480], [limit, 1_980]]],
  ["VN-VND", [[50_000, 460], [100_000, 760], [300_000, 980], [limit, 1_760]]],
]);

export function sbiRemitBankFee(input: PriceCheckInput) {
  const { context, sourceCurrency, destinationCountry, destinationCurrency: to, amount } = input;
  if (sourceCurrency !== "JPY" || context?.country !== "JP" || context.direction !== "send" ||
      !destinationCountry || !Number.isSafeInteger(amount) || amount < 881 || amount > limit ||
      (context.paymentMethod && context.paymentMethod !== "local_bank" && context.paymentMethod !== "transfer_service") ||
      (context.profile === "personal" ? context.purpose !== "personal"
        : context.profile !== "business" || context.purpose !== "services")) return null;

  const tiers = banks.get(destinationCountry + "-" + to);
  if (!tiers) return null;
  // Railor asks for the total debit. The table is indexed by the amount
  // remitted. Some budgets near a step have no exact fee-inclusive match.
  const matches = tiers.filter(([max, fee], i) => {
    const principal = amount - fee;
    return principal > (tiers[i - 1]?.[0] ?? 0) && principal <= max;
  });
  if (matches.length !== 1) return null;
  const parts = ["Online transfer to a " + to + " bank account. Your bank may charge separately to fund SBI Remit"];
  if (tiers === shared) parts.push("Shared charges. Intermediary and receiving banks can deduct fees");
  if (to === "GBP") parts.push("The UK fee excludes Scotland");
  const payMethods: PaymentMethod[] = ["local_bank", "transfer_service"];
  return {
    amount: matches[0]![1], currency: "JPY", parts, payMethods, sourceUrl: SBI_REMIT_FEES,
    plan: { id: "sbi-remit:jp-" + destinationCountry.toLowerCase() + "-bank", label: "SBI Remit · Bank deposit" },
  };
}
