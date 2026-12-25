import { publicWatchEnabled } from "../../../../lib/watched-fees";
import { bdtBankRates } from "../../../../lib/bdt-bank-rates";
import { phpBankRates } from "../../../../lib/php-bank-rates";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const base = query.get("base")?.toUpperCase();
  const currency = query.get("currency")?.toUpperCase(), side = query.get("side");
  if ((base !== "BDT" && base !== "PHP" && base !== "PKR" && base !== "LKR" && base !== "AED" && base !== "GHS" && base !== "DOP" && base !== "SGD") ||
      !currency || !/^[A-Z]{3}$/.test(currency) ||
      currency === base || (side !== "buy" && side !== "sell")) {
    return Response.json({ error: "Supply the bank currency, foreign currency and buy or sell side." }, { status: 400 });
  }
  // Dashboard traffic reads saved sheets only. A bank feed outage should
  // not prevent a different bank's direct rates from being displayed.
  const [direct, stored] = await Promise.all([
    base === "BDT" ? bdtBankRates(currency, side) : base === "PHP" ? phpBankRates(currency, side) : [],
    base === "BDT" || !publicWatchEnabled() ? [] : import("../../../../lib/scheduled-public-prices")
      .then(({ storedBankRates }) => storedBankRates(base, currency, side)).catch(() => []),
  ]);
  const rates = [...direct, ...stored].sort((a, b) => b.date.localeCompare(a.date) ||
    (side === "sell" ? a.rate - b.rate : b.rate - a.rate));
  return Response.json({ currency, side, base, indicative: true, rates }, {
    headers: { "Cache-Control": rates.length ? "private, max-age=300" : "private, no-store" },
  });
}
