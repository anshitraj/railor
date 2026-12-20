/**
 * Short-horizon reference FX scenarios. The observed payout-to-rate ratio is
 * held fixed when projecting a payout. No provider prices or demand are inferred.
 * Method: https://otexts.com/fpp3/toolbox.html (sections 5.5 and 5.10).
 */
export const FORECAST_HORIZONS = [1, 7, 14, 30] as const;
export type ForecastHorizon = typeof FORECAST_HORIZONS[number];
type ReferenceDay = {
  date: string;
  midMarketRate?: number | null;
  midMarket?: number | null;
  reference?: number | null;
};
export type ForecastInput = {
  /** Prefer history.days for unrounded FX. report.days contains rounded reference totals. */
  days: readonly ReferenceDay[];
  amount: number;
  /** UTC market snapshot date. Never train on observations after this date. */
  asOf: string;
  /** UTC date of the live decision. Omit for a historical replay. */
  today?: string;
  horizon: ForecastHorizon;
  payout?: number | null;
};
type Band = { low: number; median: number; high: number };
export type ForecastPoint = Band & { date: string; payout: Band | null };
export type FxForecast = {
  ok: boolean;
  reason: string | null;
  asOf: string;
  referenceDate: string | null;
  horizon: ForecastHorizon;
  available: ForecastHorizon[];
  spot: number | null;
  /** Count of observed weekday changes, including genuine unchanged rates. */
  sample: number;
  paths: number;
  /** First point is the starting rate. Subsequent points are daily percentiles. */
  points: ForecastPoint[];
  /** Earlier outcomes inside the central band at this horizon. Windows can overlap. */
  coverage: { matched: number; total: number } | null;
};

const DAY = 86_400_000;
const PATHS = 4096;
// Railor eligibility rules for the available history windows, not statistical guarantees.
const MIN_CHANGES: Record<ForecastHorizon, number> = { 1: 12, 7: 15, 14: 28, 30: 45 };
const valid = (value: number | null | undefined): value is number =>
  value != null && Number.isFinite(value) && value > 0;
const iso = (day: number) => new Date(day * DAY).toISOString().slice(0, 10);
const weekday = (day: number) => (day % 7 + 10) % 7 < 5; // UTC day zero was Thursday.
function serial(date: string) {
  const n = Date.parse(date) / DAY;
  return Number.isInteger(n) && iso(n) === date ? n : NaN;
}

function readHistory(days: readonly ReferenceDay[], amount: number, end: number) {
  let start = end;
  const rates = new Map<number, number | null>();
  for (const day of days) {
    const t = serial(day.date);
    if (!Number.isFinite(t) || t > end || t < end - 89) continue;
    start = Math.min(start, t);
    const total = day.reference ?? day.midMarket;
    const rate = day.midMarketRate ?? (valid(total) ? total / amount : null);
    // A conflicting duplicate cannot silently win by arriving last.
    rates.set(t, valid(rate) && (!rates.has(t) || rates.get(t) === rate) ? rate : null);
  }
  return { start, rates };
}

function fit({ start, rates }: ReturnType<typeof readHistory>, end: number) {
  let anchor = end;
  while (!rates.get(anchor) && !weekday(anchor)) anchor--;
  const spot = rates.get(anchor) ?? null;
  let previous: number | null = null;
  let weekdays = 0;
  const moves: number[] = [];
  let lastMove: number | null = null;
  for (let t = start; t <= end; t++) {
    if (!weekday(t)) continue;
    weekdays++;
    const rate = rates.get(t) ?? null;
    if (previous && rate) {
      moves.push(Math.log(rate / previous));
      lastMove = weekdays;
    }
    // Missing Tuesday invalidates both Monday→Tuesday and Tuesday→Wednesday.
    previous = rate;
  }
  const sample = moves.length;
  const stats = { spot, sample, referenceDate: spot ? iso(anchor) : null };
  const stop = (reason: string) => ({ ...stats, reason, changes: [] as number[] });
  if (!spot) return stop("The starting exchange rate is missing. Try a more recent route.");
  if (sample < MIN_CHANGES[1]) return stop("We need at least 12 weekday rate changes. Try a longer history.");
  if (sample < 0.7 * (weekdays - 1) || !lastMove || weekdays - lastMove > 2) {
    return stop("Too many weekday rates are missing to estimate a range.");
  }
  // A unit mismatch or a sharp market break should stop the forecast, not be clipped away.
  if (moves.some(r => Math.abs(r) >= Math.log(2))
    || (previous && Math.abs(Math.log(spot / previous)) >= Math.log(2))) {
    return stop("A large rate jump makes this history unreliable. Check the reference rates.");
  }
  const ordered = [...moves].sort((a, b) => a - b);
  const tail = Math.floor(0.1 * sample);
  if (ordered[sample - 1 - tail]! - ordered[tail]! < 1e-12) {
    return stop("The recorded rate changes show too little variation to estimate a range.");
  }
  const mean = moves.reduce((sum, r) => sum + r, 0) / sample;
  // Remove the short sample's drift rather than extrapolating a recent rally or decline.
  return { ...stats, reason: null, changes: moves.map(r => r - mean) };
}

/** Independent draws from centered weekday log changes. Assumes recent variability persists. */
function simulate(changes: number[], start: number, horizon: ForecastHorizon, endpointOnly = false) {
  // Fixed seed keeps the same paths as users change their payout, horizon or view.
  let seed = 81277;
  const paths = new Float64Array(PATHS);
  let band = { low: 1, median: 1, high: 1 };
  const bands = [band];
  for (let step = 1; step <= horizon; step++) {
    if (weekday(start + step)) {
      for (let i = 0; i < PATHS; i++) {
        seed = (seed * 48271) % 2147483647;
        paths[i] = paths[i]! + changes[Math.floor(seed / 2147483647 * changes.length)]!;
      }
      if (!endpointOnly || step === horizon) {
        const sorted = paths.slice().sort();
        const at = (p: number) => Math.exp(sorted[Math.ceil(p * PATHS) - 1]!);
        band = { low: at(0.1), median: at(0.5), high: at(0.9) };
      }
    }
    // The model does not assume a new market observation on Saturday or Sunday.
    bands.push(band);
  }
  return bands;
}

function coverage(history: ReturnType<typeof readHistory>, end: number, horizon: ForecastHorizon) {
  let total = 0;
  let matched = 0;
  // Fixed evaluation budget. Only assess dates with an actual weekday observation.
  for (let t = end; t - horizon >= history.start && total < 12; t--) {
    const origin = t - horizon;
    const actual = history.rates.get(t);
    if (!actual || !weekday(t) || !weekday(origin)) continue;
    const past = fit(history, origin);
    if (!past.spot || past.reason || past.sample < MIN_CHANGES[horizon]) continue;
    const { low, high } = simulate(past.changes, origin, horizon, true).at(-1)!;
    if (actual >= low * past.spot && actual <= high * past.spot) matched++;
    total++;
  }
  return total >= 3 ? { total, matched } : null;
}

const scale = (band: Band, base: number): Band => ({
  low: band.low * base, median: band.median * base, high: band.high * base,
});

/** Empirical 10th, 50th and 90th percentiles, not a guarantee of future coverage. */
export function forecastFx({ days, amount, asOf, today = asOf, horizon, payout }: ForecastInput): FxForecast {
  const result: FxForecast = {
    ok: false, reason: null, asOf, horizon, referenceDate: null, available: [],
    spot: null, sample: 0, paths: 0, points: [], coverage: null,
  };
  const stop = (reason: string) => ({ ...result, reason });
  const end = serial(asOf);
  const now = serial(today);
  if (!Number.isFinite(end) || !Number.isFinite(now) || end > now || end + 30 >= Date.UTC(10000, 0, 1) / DAY) {
    return stop("Check the snapshot date before forecasting.");
  }
  if (!valid(amount)) return stop("Choose a positive transfer amount.");
  const history = readHistory(days, amount, end);
  const { spot, sample, referenceDate, reason, changes } = fit(history, end);
  Object.assign(result, { spot, sample, referenceDate });
  if (reason || !spot || !referenceDate) return stop(reason ?? "No starting rate.");
  const observed = serial(referenceDate);
  let age = 0;
  for (let t = observed + 1; t <= now && age < 2; t++) if (weekday(t)) age++;
  if (age > 1 || now - observed > 3) {
    return stop("The latest price is out of date. Refresh the market before forecasting.");
  }
  result.available = FORECAST_HORIZONS.filter(h => sample >= MIN_CHANGES[h]
    && end + h > now && (h !== 1 || weekday(end + 1)));
  if (!FORECAST_HORIZONS.includes(horizon)) return stop("Choose a supported forecast period.");
  if (!result.available.includes(horizon)) {
    if (horizon === 1 && !weekday(end + 1)) return stop("Tomorrow is a weekend. Choose a longer forecast.");
    if (end + horizon <= now) return stop("This period has already ended. Choose a longer forecast.");
    return stop(`A ${horizon}-day forecast needs ${MIN_CHANGES[horizon]} weekday changes. Try a longer history.`);
  }
  if (payout != null && !valid(payout)) return stop("Enter a positive payout to see the projected range.");
  const points = simulate(changes, end, horizon).map((band, offset) => ({
    date: iso(end + offset), ...scale(band, spot), payout: payout ? scale(band, payout) : null,
  }));
  if (points.some(p => !valid(p.low) || !valid(p.high) || (p.payout && (!valid(p.payout.low) || !valid(p.payout.high))))) {
    return stop("This rate or payout is outside the supported range.");
  }
  return { ...result, ok: true, paths: PATHS, points, coverage: coverage(history, end, horizon) };
}
