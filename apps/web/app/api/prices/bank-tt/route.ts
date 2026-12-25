import { loadTTData } from "../../../../lib/bank-tt-data";
import { consumeLimit, requestIdentity } from "../../../../lib/rate-limit";

export async function GET(request: Request) {
  const fresh = new URL(request.url).searchParams.get("fresh") === "1";
  // A refresh skips the shared cache and asks the source again, so it is limited per visitor.
  if (fresh && !await consumeLimit("bank-tt-fresh", requestIdentity(request), 10, 60_000)) {
    return Response.json({ error: "Too many refreshes. Try again in a minute." }, { status: 429 });
  }
  const result = await loadTTData({ fresh });
  if (!Object.values(result.data).some(banks => banks.length)) {
    return Response.json({ error: "Rates unavailable" }, { status: 503 });
  }
  return Response.json(result, {
    headers: { "Cache-Control": fresh ? "private, no-store" : "private, max-age=300" },
  });
}
