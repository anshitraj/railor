import { ringgitSupported } from "../../../../lib/ringgit";
import { ringgitRates } from "../../../../lib/ringgit-rates";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const currency = query.get("currency")?.toUpperCase() ?? "";
  if (query.getAll("currency").length !== 1 || !ringgitSupported(currency)) {
    return Response.json({ error: "Choose a supported foreign currency." }, { status: 400 });
  }
  const observations = await ringgitRates(currency);
  return Response.json({ currency, base: "MYR", indicative: true, observations }, {
    headers: { "Cache-Control": observations.length ? "private, max-age=300" : "private, no-store" },
  });
}
