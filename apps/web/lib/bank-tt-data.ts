import { z } from "zod";
import { ttCurrencies, type TTBank, type TTCurrency, type TTPoint } from "./bank-tt";
import { publicWatchEnabled } from "./watched-fees";
import { loadIobSheet } from "./iob-rates";

// Standard personal inward credits to an existing account. Only include reviewed
// schedules with a flat reference amount. An absent fee must never mean zero.
const banks = [
  ["State Bank of India", "state-bank-of-india", null],
  ["HDFC Bank", "hdfc-bank", "www.hdfc.bank.in"],
  ["ICICI Bank", "icici-bank", "www.icici.bank.in"],
  ["Axis Bank", "axis-bank", "www.axis.bank.in"],
  ["Canara Bank", "canara-bank", "www.canarabank.bank.in"],
  ["Bank of Baroda", "bank-of-baroda", "bankofbaroda.bank.in"],
  ["Indian Overseas Bank", "indian-overseas-bank", "www.iob.bank.in"],
  ["IDFC FIRST Bank", "idfc-first-bank", "www.idfcfirst.bank.in"],
] as const;

const point = z.object({
  date: z.iso.date(),
  publishedAt: z.string().regex(/^\d{1,2}:\d{2} [AP]M$/).nullish(),
  ttbuy: z.number().positive().max(1000),
});
const fee = z.object({
  bank: z.string(), checked_at: z.iso.date(), source_url: z.url(),
  fee_inr: z.number().nonnegative().max(100000).nullable(),
});
const dictionary = z.record(z.string(), z.unknown()).catch({});

function timeOfDay(time: string | null) {
  const parts = time?.match(/^(\d{1,2}):(\d{2}) ([AP]M)$/);
  if (!parts || Number(parts[1]) < 1 || Number(parts[1]) > 12 || Number(parts[2]) > 59) return -1;
  return (Number(parts[1]) % 12 + (parts[3] === "PM" ? 12 : 0)) * 60 + Number(parts[2]);
}

export function parseTTData(rates: unknown, fees: unknown, today: string,
  official: Partial<Record<TTCurrency, TTPoint>> = {}, baroda: Partial<Record<TTCurrency, TTPoint>> = {}) {
  const schedules = dictionary.parse(fees);
  const feed = dictionary.parse(rates);
  const result = {} as Record<TTCurrency, TTBank[]>;
  for (const currency of ttCurrencies) {
    const series = dictionary.parse(feed[currency]);
    result[currency] = banks.flatMap(([name, slug, host]) => {
      const raw = ["USD", "GBP", "EUR", "AED"].includes(currency) ? series[name] : undefined;
      const history: TTPoint[] = (Array.isArray(raw) ? raw : []).slice(-65).flatMap(item => {
        const parsed = point.safeParse(item);
        if (!parsed.success || parsed.data.date > today) return [];
        const { date, ttbuy, publishedAt } = parsed.data;
        return [{ date, rate: ttbuy, time: publishedAt ?? null }];
      }).sort((a, b) => a.date.localeCompare(b.date) || timeOfDay(a.time) - timeOfDay(b.time));
      // Prefer a newer observation. A same-day card supersedes a secondary
      // observation only when the bank has published it at least as recently.
      const card = slug === "indian-overseas-bank" ? official[currency]
        : slug === "bank-of-baroda" ? baroda[currency] : undefined;
      const previous = history.at(-1);
      if (card && card.date <= today && (!previous || previous.date < card.date ||
          (previous.date === card.date && timeOfDay(card.time) >= timeOfDay(previous.time)))) {
        if (previous?.date === card.date) history[history.length - 1] = card;
        else history.push(card);
      }
      const latest = history.at(-1);
      if (!latest) return [];
      const schedule = fee.safeParse(schedules[name]).data;
      const url = schedule && new URL(schedule.source_url);
      const verified = Array.isArray(raw) && schedule?.bank === name && schedule.checked_at <= today &&
        url?.protocol === "https:" && url.host === host ? schedule : null;
      return [{ name, slug, history: history.slice(-30), latest, fee: verified?.fee_inr ?? null,
        feeSource: verified?.source_url ?? null, checked: verified?.checked_at ?? null }];
    });
  }
  return result;
}

async function loadFile(file: "rates" | "fees", fresh = false) {
  try {
    const response = await fetch(`https://ttbuyrates.rakshithnettar.com/data/${file}.json`, {
      ...(fresh ? { cache: "no-store" as const } : { next: { revalidate: 3600 } }),
      signal: AbortSignal.timeout(7000),
    });
    if (response.ok) return await response.json() as unknown;
  } catch {
    // Keep the rate history usable if the independent fee feed is unavailable.
  }
  return null;
}

export async function loadTTData(options?: { fresh?: boolean }) {
  const fresh = Boolean(options?.fresh);
  const [rates, fees, official, baroda] = await Promise.all([
    loadFile("rates", fresh), loadFile("fees", fresh), loadIobSheet(),
    publicWatchEnabled() ? import("./scheduled-public-prices").then(m => m.storedBarodaSheet()).catch(() => ({})) : {},
  ]);
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(new Date());
  return { data: parseTTData(rates, fees, today, official, baroda), today };
}
