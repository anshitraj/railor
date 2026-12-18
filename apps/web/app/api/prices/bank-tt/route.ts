import { loadTTData } from "../../../../lib/bank-tt-data";

export async function GET(request: Request) {
  const fresh = new URL(request.url).searchParams.get("fresh") === "1";
  const result = await loadTTData({ fresh });
  if (!Object.values(result.data).some(banks => banks.length)) {
    return Response.json({ error: "Rates unavailable" }, { status: 503 });
  }
  return Response.json(result, {
    headers: { "Cache-Control": fresh ? "private, no-store" : "private, max-age=300" },
  });
}
