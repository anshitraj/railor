import { bdtBankRates } from "../../../../lib/bdt-bank-rates";
import { phpBankRates } from "../../../../lib/php-bank-rates";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const base = query.get("base")?.toUpperCase();
  const currency = query.get("currency")?.toUpperCase(), side = query.get("side");
  if ((base !== "BDT" && base !== "PHP") || !currency || !/^[A-Z]{3}$/.test(currency) ||
      currency === base || (side !== "buy" && side !== "sell")) {
    return Response.json({ error: "Supply the bank currency, foreign currency and buy or sell side." }, { status: 400 });
  }
  const rates = await (base === "BDT" ? bdtBankRates : phpBankRates)(currency, side);
  return Response.json({ currency, side, base, indicative: true, rates }, {
    headers: { "Cache-Control": rates.length ? "private, max-age=300" : "private, no-store" },
  });
}
