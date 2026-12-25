export const bankText = (html: string) => html.replace(/<[^>]*>/g, " ")
  .replace(/(?:&#0?39;|&#x27;|&apos;|’)/gi, "'").replace(/(?:&nbsp;|&#160;|\s)+/gi, " ").trim();
export const bankRows = (table: string) =>
  [...table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(row =>
    [...row[1]!.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(cell => bankText(cell[1]!)));

export function bankTables(html: string) {
  if (html.length > 1_500_000) return [];
  const clean = html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>|<!--[\s\S]*?-->/gi, " ");
  return [...clean.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)].map(match => {
    const rows = bankRows(match[1]!);
    return {
      heading: bankText(clean.slice(Math.max(0, match.index - 4000), match.index)),
      header: rows.shift()?.join("|"), rows,
    };
  });
}

// One request per bank for all amounts, currencies and directions. Keep only
// validated numbers and timestamps in memory. Back off on malformed responses.
export function bankCardLoader<T extends object>(url: string, parse: (html: string, now: number) => T, empty: T) {
  let pending: { until: number; value: Promise<T> } | undefined;
  async function load() {
    const response = await fetch(url, { redirect: "error", cache: "no-store", signal: AbortSignal.timeout(4_000) });
    if (!response.ok || !response.headers.get("content-type")?.includes("text/html") ||
        Number(response.headers.get("content-length")) > 1_500_000) return empty;
    return parse(await response.text(), Date.now());
  }
  return function get(): Promise<T> {
    if (pending && Date.now() < pending.until) return pending.value;
    const value = load().catch(() => empty);
    pending = { value, until: Date.now() + 60_000 };
    void value.then(sheet => {
      if (pending?.value === value && Object.keys(sheet).length) pending.until = Date.now() + 30 * 60_000;
    });
    return value;
  };
}
