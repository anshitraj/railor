export const ruyaBusiness = "https://ruyabank.ae/en/pages/Business-international-remittance";
export const ruyaPersonal = "https://ruyabank.ae/en/pages/international-remittance";
export const ruyaFeePages = [
  { slug: "ruya", name: "ruya · Business", url: ruyaBusiness },
  { slug: "ruya", name: "ruya · Personal", url: ruyaPersonal },
] as const;

const destinations = new Map([
  ["China","CNY"], ["The United States of America","USD"], ["The United Kingdom","GBP"], ["United Kingdom","GBP"],
  ["India","INR"], ["Sri Lanka","LKR"], ["Philippines","PHP"], ["Indonesia","IDR"], ["Europe","EUR"],
  ["Egypt","EGP"], ["Nepal","NPR"], ["Pakistan","PKR"], ["Bangladesh","BDT"],
]);

/** Both customer types use the same bank name, but have distinct fee tables.
 * Keep the tax qualifier and the country against each amount. Ignore the
 * unrelated quote board and any numbers below the remittance section. */
export function ruyaFeeFigures(url: string | undefined, text: string): string[] | null {
  if (url !== ruyaBusiness && url !== ruyaPersonal) return null;
  const business = url === ruyaBusiness;
  const parts = text.split("(Transfer fees include VAT)");
  if (parts.length !== 2) return [];
  const end = business ? "Receive Money From Overseas" : "## Send Money from the UAE to Europe";
  const section = parts[1]!.split(end);
  if (section.length !== 2) return [];
  const lines = section[0]!.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const fees = new Map<string,string>();
  for (let i = 0; i < lines.length; i += 2) {
    const row = lines[i]!;
    const value = row.match(/: AED (\d{1,3}(?:\.\d{1,2})?)$/);
    if (!value) return [];
    const country = lines[i + 1]?.match(/^### (.+)$/)?.[1];
    // The last personal card can omit the heading but explicitly names IDR.
    const code = country ? destinations.get(country) :
      (!business && i === lines.length - 1 && row.startsWith("Currency: IDR ") ? "IDR" : undefined);
    if (!code || fees.has(code)) return [];
    const header = row.slice(0, value.index).trim();
    if (business ? header !== "Fees (including VAT)"
      : header !== "Currency: " + (code === "EUR" ? "Euro" : code) + " and Fees" &&
        !(code === "LKR" && header === "Current: LKR and Fess")) return [];
    fees.set(code, code + " AED " + Number(value[1]) + " incl. VAT");
  }
  const expected = business ? ["CNY","USD","GBP","INR","LKR","PHP","IDR"]
    : ["EUR","INR","GBP","PKR","LKR","EGP","NPR","BDT","PHP","IDR"];
  return expected.length === fees.size && expected.every(code => fees.has(code)) ? expected.map(code => fees.get(code)!) : [];
}
