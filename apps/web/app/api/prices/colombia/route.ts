import { trmSource } from "../../../../lib/colombia";
import { colombiaTrm } from "../../../../lib/colombia-trm";

export async function GET() {
  const report = await colombiaTrm();
  const now = Date.now();
  return Response.json({
    base: "COP", currency: "USD", indicative: true, source: trmSource,
    report: report && report.expiresAt > now ? report : null,
    serverTime: now,
  }, { headers: { "Cache-Control": "private, no-store" } });
}
