import "server-only";
import { ringgitSupported, ringgitTimes, type RinggitObservation, type RinggitTime } from "./ringgit";

const day = 86_400_000;
const malaysia = 8 * 3_600_000;
const dateOnly = (time: number) => new Date(time).toISOString().slice(0, 10);
const quote = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n > 0 && n < 100;

type Raw = Record<string, unknown>;
function record(v: unknown): v is Raw {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

// A missing column in the newest publication must not resurrect an older
// rate. Use the publisher's own middle rate. The 11:30 series has no middle.
export function ringgitPoint(time: RinggitTime, currency: string, data: unknown, now: number): RinggitObservation | null {
  if (!ringgitSupported(currency, time) || !Number.isFinite(now) ||
      !Array.isArray(data) || !data.length || data.length > 3 || !data.every(record)) return null;
  const first = data[0]?.date;
  if (typeof first !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(first)) return null;
  const midnight = Date.parse(first);
  if (!Number.isFinite(midnight) || dateOnly(midnight) !== first) return null;
  const local = now + malaysia;
  const observation = midnight + Number(time.slice(0, 2)) * 3_600_000 + Number(time.slice(2)) * 60_000;
  if (observation > local || local >= midnight + 4 * day) return null;
  const rates = new Map<string, number>();
  for (const entry of data) {
    if (typeof entry.date !== "string" || entry.date !== first) return null;
    const kind = entry.rate_type;
    const value = entry[currency.toLowerCase()];
    if ((kind !== "buying" && kind !== "selling" && (kind !== "middle" || time === "1130")) ||
        rates.has(kind) || !quote(value)) return null;
    rates.set(kind, value);
  }
  const buying = rates.get("buying"), selling = rates.get("selling"), middle = rates.get("middle") ?? null;
  if (!buying || !selling || selling < buying || selling / buying > 1.3) return null;
  if (time !== "1130" && (middle === null || middle < buying || middle > selling)) return null;
  return { date: first, time, buying, selling, middle };
}

// The four endpoint URLs never contain a visitor’s currency, amount or profile.
// Coalesce requests across different pairs, including when an upstream fails.
const cache = new Map<RinggitTime, { until: number; pending: Promise<unknown> }>();
async function loadTable(time: RinggitTime) {
  const cached = cache.get(time);
  const now = Date.now();
  if (cached && cached.until > now) return cached.pending;
  const url = "https://api.data.gov.my/data-catalogue/?id=exchangerates_daily_" + time +
    "&sort=-date&limit=" + (time === "1130" ? 2 : 3);
  const pending = fetch(url, {
    redirect: "error", signal: AbortSignal.timeout(5_500), headers: { Accept: "application/json" },
    next: { revalidate: 900 },
  }).then(async response => {
    if (response.status !== 200 || !response.headers.get("content-type")?.includes("application/json")) return null;
    const body = await response.text();
    if (body.length > 16_384) return null;
    return JSON.parse(body) as unknown;
  }).catch(() => null);
  const entry = { pending, until: now + 60_000 };
  cache.set(time, entry);
  const result = await pending;
  if (Array.isArray(result) && result.length) entry.until = now + 900_000;
  return result;
}

export async function ringgitRates(currency: string, now = Date.now()) {
  const points = (await Promise.all(ringgitTimes.filter(time => ringgitSupported(currency, time)).map(async time =>
    ringgitPoint(time, currency, await loadTable(time), now)
  ))).filter((p): p is RinggitObservation => !!p);
  const latest = points.reduce((date, p) => p.date > date ? p.date : date, "");
  return points.filter(p => p.date === latest);
}
