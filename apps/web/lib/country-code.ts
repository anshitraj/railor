/** Everyday names and short forms that differ from the standard English country name. */
const ALIASES: Record<string, string> = {
  usa: "US", "united states of america": "US", america: "US",
  "great britain": "GB", britain: "GB", england: "GB", scotland: "GB", wales: "GB", "northern ireland": "GB",
  uae: "AE", emirates: "AE", "hong kong": "HK", macau: "MO", macao: "MO", korea: "KR", "republic of korea": "KR",
  turkey: "TR", "czech republic": "CZ", "ivory coast": "CI", holland: "NL", "viet nam": "VN",
  "russian federation": "RU", myanmar: "MM", burma: "MM", swaziland: "SZ", "cape verde": "CV", palestine: "PS",
};

// Codes the browser can name that are not countries.
const NOT_COUNTRIES = new Set(["EU", "EZ", "UN", "QO", "XA", "XB", "ZZ"]);

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").replace(/\./g, "").replace(/&/g, " and ")
  .replace(/[^\p{L}]+/gu, " ").trim().toLowerCase().replace(/^the /, "");

let names: Map<string, string> | undefined;

/** Names from the browser's own country list, leaving out retired codes such as SU and UK. */
function countryNames(): Map<string, string> {
  if (names) return names;
  const display = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" });
  const letters = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
  names = new Map();
  for (const code of letters.flatMap((first) => letters.map((second) => first + second))) {
    const name = display.of(code);
    if (name && !NOT_COUNTRIES.has(code) && new Intl.Locale(`und-${code}`).region === code) names.set(plain(name), code);
  }
  for (const [name, code] of Object.entries(ALIASES)) names.set(name, code);
  return names;
}

/** The two-letter code for a country written as "IN", "India" or "U.S.A.". Null when it isn't one. */
export function countryCode(text: string): string | null {
  const known = countryNames();
  const key = plain(text);
  if (!/^[a-z]{2}$/.test(key)) return known.get(key) ?? null;
  const code = key === "uk" ? "GB" : key.toUpperCase();
  return [...known.values()].includes(code) ? code : null;
}
