import "server-only";
import { createHash } from "node:crypto";
import { and, desc, gte, inArray, like } from "drizzle-orm";
import { getDb, pricingSourceReads as reads, pricingSourceRuns as runs, type RailorDb } from "@railor/database";
import { ttCurrencies, type TTCurrency, type TTPoint } from "./bank-tt";
import { fetchSources, type IntelSource } from "./intel-exa";
import { extractReading } from "./intel-sources";
import { feeBatchSize, publicWatchEnabled, watchedFees } from "./watched-fees";
import {
  expectedSheetKind, nbpDirectory, parsePublicSheet, publishedBankRates, publishedNbpSheet, scheduledSheetBanks,
  sheetBanks, sheetGroup, sheetGroups, sheetSlot, verifiedBankRate, type SheetBase, type SheetGroup,
} from "./public-rate-sheets";

type Result = { requested: number; fetched: number; priced: number };
const idle = { requested: 0, fetched: 0, priced: 0 };
const digest = (text: string) => createHash("sha256").update(text).digest("hex");

// The existing ledger uses a text key. A date alone still denotes the original
// daily scan. Namespaced keys keep new reads independent and append-only.
async function reserve(db: RailorDb, day: string, requested: number) {
  const claimed = await db.insert(runs).values({ day, requested }).onConflictDoNothing().returning({ day: runs.day });
  return claimed.length > 0;
}

// One page can contain both an FX board and a fee table. Share its in-flight
// read across the two reservations within this invocation only. A missing
// page still consumes its reservation. Never retry it or use an older page.
function perRunReader(): typeof fetchSources {
  const pending = new Map<string, Promise<IntelSource[]>>();
  return async (urls, size = 40_000) => {
    const fresh = [...new Set(urls)].filter(url => !pending.has(url));
    if (fresh.length) {
      const bank = fresh.some(url => sheetBanks.some(source => source.url === url));
      const batch = fetchSources(fresh, bank ? 80_000 : size).catch(() => []);
      for (const url of fresh) pending.set(url, batch);
    }
    const pages = await Promise.all(urls.map(async url => (await pending.get(url)!).find(page => page.url === url)));
    return pages.filter((page): page is IntelSource => !!page);
  };
}

async function watchFees(db: RailorDb, date: string, batch: number, read: typeof fetchSources): Promise<Result> {
  const day = date + ":fees:" + batch;
  const pages = watchedFees.slice(batch * feeBatchSize, (batch + 1) * feeBatchSize);
  if (!pages.length || !await reserve(db, day, pages.length)) return idle;
  const sources = await read(pages.map(p => p.url));
  const checkedAt = new Date();
  const rows = pages.map(({ url }) => ({ day, url, checkedAt,
    reading: extractReading(sources.find(p => p.url === url)) }));
  await db.insert(reads).values(rows);
  return { requested: pages.length, fetched: sources.length, priced: rows.filter(r => r.reading.state === "priced").length };
}

async function watchBanks(db: RailorDb, now: Date, read: typeof fetchSources, group: SheetGroup): Promise<Result> {
  const day = sheetSlot(now.toISOString(), group);
  const active = scheduledSheetBanks().filter(bank => sheetGroup(bank) === group);
  const maximum = active.length + Number(active.some(bank => bank.url === nbpDirectory));
  if (maximum > 10) throw new Error("Bank page budget exceeded");
  if (!maximum || !await reserve(db, day, maximum)) return idle;
  // BankCom publishes the current table after a long archive of fund prices.
  const sources = await read(active.map(bank => bank.url), 80_000);
  const directory = sources.find(p => p.url === nbpDirectory);
  const pdf = directory && publishedNbpSheet(directory.text, now.getTime());
  // Never accept a URL extracted from the page. The date fixes the exact
  // path on the bank's public host. A failed lookup cannot advance a rate.
  const pages = pdf ? [...sources, ...await read([pdf])] : sources;
  const checkedAt = new Date();
  let priced = 0;
  const rows = active.map(bank => {
    const url = bank.url === nbpDirectory && pdf ? pdf : bank.url;
    const page = pages.find(p => p.url === url);
    const sheet = page && url !== nbpDirectory ? parsePublicSheet(bank, url, page.text, now.getTime()) : null;
    if (sheet) priced++;
    return { day, url, checkedAt, reading: sheet && page
      ? { ...sheet, digest: digest(page.text) }
      : { kind: "bank-missing", slug: bank.slug } };
  });
  await db.insert(reads).values(rows);
  return { requested: active.length + Number(!!pdf), fetched: pages.length, priced };
}

/** Only authenticated server jobs may enter. No user amount or account data
 * goes to Exa. Retry of a claimed slot cannot spend the same credits twice. */
export async function refreshPublicPrices(now = new Date()) {
  if (!publicWatchEnabled()) return { state: "disabled" as const };
  if (!process.env.EXA_API_KEY?.trim()) return { state: "unconfigured" as const };
  const db = await getDb();
  const date = now.toISOString().slice(0, 10);
  const read = perRunReader();
  const batches = await Promise.allSettled([
    ...sheetGroups.map(group => watchBanks(db, now, read, group)),
    ...Array.from({ length: Math.ceil(watchedFees.length / feeBatchSize) }, (_, i) => watchFees(db, date, i, read)),
  ]);
  const totals = { ...idle, failed: 0, bankSheets: 0, feePages: 0 };
  for (const [i, r] of batches.entries()) {
    if (r.status === "rejected") { totals.failed++; continue; }
    totals.requested += r.value.requested;
    totals.fetched += r.value.fetched;
    totals.priced += r.value.priced;
    if (i < sheetGroups.length) totals.bankSheets += r.value.priced;
    else totals.feePages += r.value.priced;
    if (r.value.requested && !r.value.priced) totals.failed++;
  }
  const state = totals.failed ? "degraded" : totals.requested ? "checked" : "already_checked";
  return { state, ...totals };
}

/** One bounded read per base. Prefer the newest publication even if an
 * earlier edition is fetched later in the day. Never mix editions. */
async function storedSheets(base: SheetBase, now: number) {
  if (!publicWatchEnabled()) return [];
  const banks = sheetBanks.filter(bank => bank.base === base);
  if (!banks.length) return [];
  const db = await getDb();
  // Do not revive an older quote if a newer valid table omits the currency.
  // A missed crawl leaves the bank's prior publication date and expiry intact.
  const urls = banks.map(b => b.url);
  const recent = await db.select({ url: reads.url, checkedAt: reads.checkedAt, reading: reads.reading })
    .from(reads).where(and(like(reads.day, "%:banks:__"),
      gte(reads.checkedAt, new Date(now - 24 * 3_600_000)),
      base === "PKR" ? like(reads.url, "https://www.nbp.com.pk/RateSheetFiles/%") : inArray(reads.url, urls)))
    .orderBy(desc(reads.checkedAt)).limit(24 * banks.length);
  const published = (reading: unknown) => {
    const { date, time } = (reading ?? {}) as { date?: string; time?: string };
    if (!date || typeof date !== "string") return -Infinity;
    return Date.parse(time ? date + " " + time + " GMT" : date);
  };
  return banks.flatMap(bank => {
    const entry = recent.filter(r => r.checkedAt.getTime() <= now && (r.reading as { kind?: string })?.kind === expectedSheetKind(bank)
      && (base === "PKR" || r.url === bank.url)).sort((a,b) => published(b.reading) - published(a.reading))[0];
    return entry ? [{ bank, entry }] : [];
  });
}

export async function storedBankRates(base: SheetBase, currency: string, side: "buy" | "sell", now = Date.now()) {
  if (!/^[A-Z]{3}$/.test(currency) || currency === base) return [];
  const rows = (await storedSheets(base, now)).flatMap(({ bank, entry }) =>
    publishedBankRates(bank, entry.url, entry.reading, currency, side, now));
  return rows.sort((a, b) => b.date.localeCompare(a.date) || (side === "sell" ? a.rate - b.rate : b.rate - a.rate));
}

/** Supply the official card to the existing Indian wire comparison. The
 * independently reviewed bank fee is never inferred from this table. */
export async function storedBarodaSheet(now = Date.now()) {
  const point: Partial<Record<TTCurrency, TTPoint>> = {};
  const latest = (await storedSheets("INR", now)).find(s => s.bank.slug === "bank-of-baroda");
  if (!latest) return point;
  const { bank, entry } = latest;
  for (const currency of ttCurrencies) {
    const read = (side: "buy" | "sell") => verifiedBankRate(bank, entry.url, entry.reading, currency, side, now);
    const buy = read("buy"), sell = read("sell");
    if (buy && sell) point[currency] = { date: buy.date, time: buy.time, source: buy.source,
      rate: buy.rate, sellingRate: sell.rate };
  }
  return point;
}
