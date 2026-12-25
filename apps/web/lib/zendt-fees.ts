// Match the published bank and card tariffs separately. Amount examples,
// comparison tables and domestic links on the same page are different products.
export const zendtPages = [
  { slug: "zendt", name: "Zendt · Bank and card fees", url: "https://www.zendtpayments.com/pricing" },
  { slug: "zendt", name: "Zendt · Collection currencies", url: "https://www.zendtpayments.com/global-accounts" },
] as const;

export function zendtFeeFigures(url: string | undefined, text: string): string[] | null {
  if (url !== zendtPages[0].url && url !== zendtPages[1].url) return null;
  const content = text.normalize("NFKC").replace(/\s+/g, " ");
  if (url === zendtPages[0].url) {
    const bank = [...content.matchAll(/\bPayments into a global account cost (\d(?:\.\d{1,3})?)%, GST included, in every one of the \d{1,3}\+ currencies, local or SWIFT\./gi)];
    const card = [...content.matchAll(/\bCard payments through a payment link cost (\d(?:\.\d{1,3})?)% plus (\d{1,2}(?:\.\d{1,2})?)% GST on the fee,/gi)];
    const sample = [...content.matchAll(/\bZendt fee (\d(?:\.\d{1,3})?)%, GST included\b/gi)];
    if (bank.length !== 1 || card.length !== 1 || sample.length !== 1 ||
        bank[0]![1] !== sample[0]![1] || bank[0]!.index! >= card[0]!.index! ||
        !/\bno markup on the exchange rate\b/i.test(content)) return [];
    return ["Bank " + bank[0]![1] + "% incl. GST", "Card link " + card[0]![1] + "% plus " + card[0]![2] + "% GST"];
  }
  const list = [...content.matchAll(/\bLocal account details in ([A-Z]{3}(?:, [A-Z]{3}){1,12} and [A-Z]{3})\. Your SWIFT account receives \d{1,3}\+ currencies, including ([A-Z]{3}(?:, [A-Z]{3}){1,60})\./g)];
  if (list.length !== 1) return [];
  const local = list[0]![1]!.split(/, | and /).sort();
  const wire = list[0]![2]!.split(", ").sort();
  if (new Set(local).size !== local.length || new Set(wire).size !== wire.length || !local.every(c => wire.includes(c))) return [];
  const fee = [...content.matchAll(/\bEvery payment costs a flat (\d(?:\.\d{1,3})?)%, GST included, in every currency\./gi)];
  if (fee.length !== 1) return [];
  return ["Bank " + fee[0]![1] + "% incl. GST", "Local " + local.join(" "), "SWIFT " + wire.join(" ")];
}
