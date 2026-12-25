import "server-only";
import type { TrmInterval, TrmReport } from "./colombia";

const endpoint = "https://www.datos.gov.co/resource/32sa-8pi3.json?$limit=8&$order=vigenciadesde%20DESC";
const day = 86_400_000;
const offset = 5 * 3_600_000; // Colombia is UTC-5 year round.
const localDay = (instant: number) => new Date(instant - offset).toISOString().slice(0, 10);

function parseDate(value: unknown) {
  if (typeof value !== "string" || !/^20\d\d-\d\d-\d\dT00:00:00\.000$/.test(value)) return null;
  const time = Date.parse(value + "Z");
  return Number.isFinite(time) && new Date(time).toISOString() === value + "Z" ? value.slice(0, 10) : null;
}

// The publisher can issue tomorrow's TRM before today's expires. Retain
// original values and date ranges, never extrapolate across an expired one.
export function parseTrm(data: unknown, modified: string | null, now: number): TrmReport | null {
  const last = Date.parse(modified ?? "");
  if (!modified || !Number.isFinite(last) || new Date(last).toUTCString() !== modified ||
      !Number.isFinite(now) || last > now || now - last > 10 * day ||
      !Array.isArray(data) || !data.length || data.length > 8) return null;
  const today = localDay(now);
  const intervals: TrmInterval[] = [];
  let previous: string | undefined;
  for (const item of data) {
    if (typeof item !== "object" || !item || Array.isArray(item) || item.unidad !== "COP") return null;
    const from = parseDate(item.vigenciadesde), through = parseDate(item.vigenciahasta);
    const rate: unknown = item.valor;
    if (!from || !through || through < from || Date.parse(through) - Date.parse(from) >= 10 * day ||
        (previous && through >= previous) || typeof rate !== "string" ||
        !/^[1-9]\d{2,4}(?:\.\d{1,2})?$/.test(rate)) return null;
    previous = from;
    if (from <= today) intervals.push({ from, through, rate });
  }
  const current = intervals[0];
  if (!current || current.through < today) return null;
  return { updated: localDay(last), intervals: intervals.slice(0, 5),
    expiresAt: Date.parse(current.through) + day + offset };
}

// One fixed anonymous request serves all amounts and directions, including
// simultaneous visitors. A failure expires quickly and never extends a rate.
let cached: { until: number; pending: Promise<TrmReport | null> } | undefined;
async function readReport() {
  const response = await fetch(endpoint, {
    redirect: "error", cache: "no-store", signal: AbortSignal.timeout(5_500), headers: { Accept: "application/json" },
  });
  if (response.status !== 200 || !/^application\/json(?:;|$)/i.test(response.headers.get("content-type") ?? "") ||
      !response.body || Number(response.headers.get("content-length")) > 16_384) return null;
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0, text = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 16_384) return null;
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
  } finally { await reader.cancel().catch(() => {}); }
  return parseTrm(JSON.parse(text), response.headers.get("last-modified"), Date.now());
}

export async function colombiaTrm() {
  const now = Date.now();
  if (!cached || cached.until <= now) {
    const entry = { until: now + 60_000, pending: readReport().catch(() => null) };
    cached = entry;
    void entry.pending.then(report => {
      if (report) entry.until = Math.min(now + 900_000, report.expiresAt);
    });
  }
  const report = await cached.pending;
  return report && Date.now() < report.expiresAt ? report : null;
}
