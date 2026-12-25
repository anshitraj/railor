// Each page also covers New Zealand. On the Philippine page a fee waiver
// applies only to wallets. Isolate the bank tariff for the Australian sender.
export const orbitFeePages = [
  { slug: "orbitremit", name: "OrbitRemit · AUD to INR", currency: "INR", url: "https://www.orbitremit.com/india" },
  { slug: "orbitremit", name: "OrbitRemit · AUD to PHP", currency: "PHP", url: "https://www.orbitremit.com/philippines" },
  { slug: "orbitremit", name: "OrbitRemit · AUD to GBP", currency: "GBP", url: "https://www.orbitremit.com/united-kingdom" },
  { slug: "orbitremit", name: "OrbitRemit · AUD to USD", currency: "USD", url: "https://www.orbitremit.com/usa" },
] as const;

/** null means a different source. An empty result means this source changed
 * shape and needs review. Never fall back to unrelated figures on the page.
 * Only the public calculator can confirm a fee for a particular live quote. */
export function orbitBankFigures(url: string | undefined, text: string): string[] | null {
  const source = orbitFeePages.find(p => p.url === url);
  if (!source) return null;
  const prefix = "Sending " + source.currency + " from Australia";
  const pieces = text.split(prefix);
  if (pieces.length !== 2 || !/(?:^|\n)[ \t]*$/.test(pieces[0]!)) return [];
  const paragraph = pieces[1]!.replace(/\s+/g, " ");
  const terms = paragraph.match(/^(?: or New Zealand)? with OrbitRemit (is fee-free|has no transfer fee|costs (?:just )?\$(\d{1,3}(?:\.\d{1,2})?) per transaction)(?=[,.](?:\s|$))/);
  if (!terms) return [];
  const fee = Number(terms[2] ?? 0);
  const figures = ["Bank fee AUD " + fee];
  // Keep a cap from the NZ paragraph out of a fee-free Australian offer.
  if (!fee) return paragraph.startsWith(terms[0] + ".") ? figures : [];
  const rest = paragraph.slice(terms[0].length);
  const waiver = rest.match(/^, and transfers over \$([1-9]\d{0,2}(?:,\d{3})+|[1-9]\d{0,7}) are fee-free\.(?=\s|$)/)
    ?? (source.currency === "PHP" && /^, however sending to GCash or other supported mobile wallets is fee-free\b/.test(rest)
      ? rest.match(/^[^.]{1,185}\. Sending NZD from New Zealand to the Philippines [^.]{1,235}\. All transfers over \$([1-9]\d{0,2}(?:,\d{3})+|[1-9]\d{0,7}) are fee-free\.(?=\s|$)/)
      : null);
  if (waiver) return [...figures, "Waiver over AUD " + waiver[1]!.replaceAll(",", "")];
  return /^\.(?:\s|$)/.test(rest) ? figures : [];
}
