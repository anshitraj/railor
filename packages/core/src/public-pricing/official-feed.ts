// PROFECO's public comparison is a weekly survey. Keep it separate from
// executable quotes, from hourly refreshes and from historical World Bank data.
const sourceUrl = "https://qqed.profeco.gob.mx/Index.php";
const resultsUrl = "https://qqed.profeco.gob.mx/Calcular.php";
const amount = 400; // The reference principal on PROFECO's published Chicago comparison.
const city = "Chicago";

// Exact brand or service names only. No matching on substrings, payout
// partners, co-branded products or network names in the service description.
const providerSlugs = new Map([
  ["moneygram", "moneygram"], ["pangea money transfer", "pangea"],
  ["remitly", "remitly"], ["ria money transfer", "ria"],
  ["sendwave", "sendwave"], ["sharemoney", "sharemoney"],
  ["taptap send", "taptap-send"], ["wells fargo expresssend", "wells-fargo"],
  ["wise", "wise"], ["worldremit", "worldremit"], ["xoom", "xoom"],
]);

export interface ProfecoObservation {
  kind: "weekly_comparison";
  provider: string;
  publishedName: string;
  service: string;
  offer: "first_send" | "unmarked";
  observedOn: string;
  retrievedAt: string;
  sourceUrl: string;
  sourceCountry: "USA";
  sourceCity: string;
  destinationCountry: "MEX";
  sourceCurrency: "USD";
  destinationCurrency: "MXN";
  principal: number;
  fee: number;
  senderTotal: number;
  exchangeRate: number;
  payout: number;
}

function plain(html: string) {
  return html.replace(/<[^>]+>/g, " ").replace(/&#36;/g, "$").replace(/&nbsp;/gi, " ").replace(/\s+/g, " ").trim();
}

function value(html: string) {
  const digits = plain(html).replace(/^\$\s*/, "");
  return /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,8})?$/.test(digits) ? Number(digits.replace(/,/g, "")) : NaN;
}

function observationDay(summary: string, retrievedAt: Date) {
  const match = /Información actualizada al lunes,?\s+(\d{1,2}) de ([a-z]+) de (\d{4})\b/i.exec(summary);
  if (!match) return;
  const months = "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split(" ");
  const month = months.indexOf(match[2]!.toLowerCase());
  const day = new Date(Date.UTC(Number(match[3]), month, Number(match[1])));
  if (day.getUTCMonth() !== month || day.getUTCDay() !== 1) return;
  const mexicoDay = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Mexico_City" }).format(retrievedAt);
  const age = Date.parse(mexicoDay) - day.getTime();
  if (!(age >= 0 && age < 7 * 86_400_000)) return;
  return day.toISOString().slice(0, 10);
}

export function parseProfecoComparison(html: string, retrievedAt: Date): ProfecoObservation[] {
  const summary = plain(/<div class=["']qq-resumen["']>([\s\S]*?)<\/div>/i.exec(html)?.[1] ?? "");
  const observedOn = observationDay(summary, retrievedAt);
  if (!observedOn || !summary.startsWith("USD $" + amount + " desde " + city + " ")) return [];
  const table = /<table class=["']qq-tabla["']>([\s\S]*?)<\/table>/i.exec(html)?.[1] ?? "";
  const headers = [...table.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/gi)].map(m => plain(m[1]!));
  if (headers.join("|") !== "Empresa y tipo de servicio|Comisión cobrada (USD)|* Tipo de cambio (MXN)|Monto a recibir (MXN)") return [];
  const observations: ProfecoObservation[] = [];
  for (const row of table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...row[1]!.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(m => m[1]!);
    if (cells.length !== 4) continue;
    const first = cells[0]!;
    const publishedName = plain(/<span class=["']qq-empresa["']>([^<]+)<\/span>/i.exec(first)?.[1] ?? "");
    const service = plain(/<span class=["']qq-servicio["']>([^<]+)<\/span>/i.exec(first)?.[1] ?? "");
    const provider = providerSlugs.get(publishedName.toLowerCase());
    if (!provider || !service) continue;
    const intro = /Promo primer envío/i.test(plain(first));
    if (!intro && /qq-etiqueta|promo|primer envío/i.test(first)) continue;
    const fee = value(cells[1]!);
    const exchangeRate = value(cells[2]!);
    const payout = value(cells[3]!);
    // This table converts the full principal. Do not apply the commission
    // twice or treat the quoted principal as an all-inclusive budget.
    if (![fee, exchangeRate, payout].every(Number.isFinite) || fee < 0 || exchangeRate <= 0 || payout <= 0 ||
        Math.abs(amount * exchangeRate - payout) > 0.005001) continue;
    observations.push({
      kind: "weekly_comparison", provider, publishedName, service, offer: intro ? "first_send" : "unmarked",
      observedOn, retrievedAt: retrievedAt.toISOString(), sourceUrl, sourceCity: city,
      sourceCountry: "USA", destinationCountry: "MEX", sourceCurrency: "USD", destinationCurrency: "MXN",
      principal: amount, fee, senderTotal: Math.round((amount + fee) * 100) / 100, exchangeRate, payout,
    });
  }
  return observations;
}

/** Run once after Monday publication. A retrieval failure is not an empty survey. */
export async function fetchProfecoComparison(fetcher: typeof fetch = fetch): Promise<ProfecoObservation[]> {
  const response = await fetcher(resultsUrl, {
    method: "POST",
    body: new URLSearchParams({ monto: String(amount), select1: "1" }),
    redirect: "error",
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new Error("PROFECO comparison unavailable (HTTP " + response.status + ")");
  const html = await response.text();
  const records = parseProfecoComparison(html, new Date());
  if (!records.length) throw new Error("PROFECO comparison is stale or could not be verified");
  return records;
}
