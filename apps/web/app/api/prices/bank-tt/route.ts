import { loadTTData } from "../../../../lib/bank-tt-data";

export async function GET() {
  const result = await loadTTData();
  if (!Object.values(result.data).some(banks => banks.length)) {
    return Response.json({ error: "Rates unavailable" }, { status: 503 });
  }
  return Response.json(result, { headers: { "Cache-Control": "private, max-age=900" } });
}
