import { z } from "zod";

// https://bdt-rates.com/api-docs — one file contains all providers for a currency.
const currencies = z.enum([
  "USD", "GBP", "EUR", "CAD", "AUD", "NZD", "AED", "MYR", "SAR", "OMR", "BHD", "THB", "MVR",
]);
const archive = z.object({
  schema_version: z.literal(3),
  currency: currencies,
  unit: z.string(),
  generated_at: z.iso.datetime({ offset: true }),
  providers: z.array(z.unknown()),
});
const provider = z.object({
  provider_id: z.string(),
  provider: z.string().min(1),
  snapshots_oldest_first: z.array(z.unknown()),
});
const snapshot = z.object({
  time: z.iso.datetime({ offset: true }),
  rate: z.number().positive().finite(),
});

// Match known identifiers only. The archive does not identify a sending country.
const directory = new Map([
  // https://bdt-rates.com/currency/bhd links these IDs to bfc.com.bh and zenjex.com.
  ["bfc", "bahrain-financing-company"], ["zenj", "zenj-exchange-co"],
  ["acemoney", "ace-money-transfer"], ["deemoney", "deemoney"], ["instarem", "instarem"],
  ["moneygram", "moneygram"], ["orbitremit", "orbit-remit"], ["paysend", "paysend"],
  ["remitly", "remitly"], ["revolut", "revolut"], ["ria", "ria"], ["rocketremit", "rocket-remit"],
  ["sendwave", "sendwave"], ["taptapsend", "taptap-send"], ["western-union", "western-union"],
  ["wise", "wise"], ["worldremit", "worldremit"], ["xoom", "xoom"],
]);

export interface BdtHistory {
  providerSlug: string;
  providerName: string;
  sourceCurrency: string;
  destinationCurrency: "BDT";
  sourceUrl: string;
  observations: { date: string; observedAt: string; rate: number }[];
}

const url = (currency: string) => `https://bdt-rates.com/api/v1/history/${currency.toLowerCase()}.json`;

/** Last actual FX observation on each of the seven completed UTC days. No fees or payouts. */
export function parseBdtHistory(body: unknown, currency: string, now: Date): BdtHistory[] {
  const file = archive.safeParse(body);
  if (!file.success || file.data.currency !== currency || file.data.unit !== `BDT per 1 ${currency}`
    || !Number.isFinite(now.getTime())) return [];

  const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const start = end - 7 * 86_400_000;
  const generated = Date.parse(file.data.generated_at);
  const results: BdtHistory[] = [];
  const seen = new Set<string>();
  for (const raw of file.data.providers) {
    const entry = provider.safeParse(raw);
    if (!entry.success) continue;
    const slug = directory.get(entry.data.provider_id);
    if (!slug || seen.has(slug)) continue;
    const days = new Map<string, BdtHistory["observations"][number]>();
    for (const rawSnapshot of entry.data.snapshots_oldest_first) {
      const parsed = snapshot.safeParse(rawSnapshot);
      if (!parsed.success) continue;
      const { time, rate } = parsed.data;
      const at = Date.parse(time);
      if (!Number.isFinite(at) || at < start || at >= end || at > generated) continue;
      const date = new Date(at).toISOString().slice(0, 10);
      const previous = days.get(date);
      if (!previous || at > Date.parse(previous.observedAt)) days.set(date, { date, observedAt: time, rate });
    }
    if (days.size !== 7) continue;
    seen.add(slug);
    results.push({
      providerSlug: slug, providerName: entry.data.provider, sourceCurrency: currency,
      destinationCurrency: "BDT", sourceUrl: url(currency),
      observations: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)),
    });
  }
  return results;
}

// Remember only request times, never the source data. Use one scheduled caller across processes.
const nextRequest = new Map<string, number>();

/** Call once daily per currency. The source allows at most one poll per hour. */
export async function fetchBdtHistory(currency: string, now = new Date(), fetcher = fetch): Promise<BdtHistory[]> {
  const timestamp = Date.now();
  if (!currencies.safeParse(currency).success || !Number.isFinite(now.getTime())
    || timestamp < (nextRequest.get(currency) ?? 0)) return [];
  nextRequest.set(currency, timestamp + 3_600_000);
  try {
    const response = await fetcher(url(currency), {
      headers: { "User-Agent": "Railor/1.0 (historical exchange-rate comparison)", Accept: "application/json" },
      signal: AbortSignal.timeout(8_000), redirect: "error", cache: "no-store",
    });
    if (!response.ok) return [];
    return parseBdtHistory(await response.json(), currency, now);
  } catch {
    return [];
  }
}
