import { NextRequest, NextResponse } from "next/server";
import { getSession } from "../../../../../lib/auth";
import { importPayroll, importRequest } from "../../../../../lib/payroll-import";
import { canConnectPayroll, payrollConfig, PayrollError, payrollSession } from "../../../../../lib/payroll-oauth";
import { consumeLimit } from "../../../../../lib/rate-limit";
import { requestOrigin } from "../../../../../lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ provider: string }> };
const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers });

async function authorize(request: NextRequest, context: Context) {
  const { provider } = await context.params;
  if (provider !== "deel" && provider !== "remote") throw new PayrollError("Unknown payroll platform.", 404);
  const session = await getSession();
  if (!session?.organization) throw new PayrollError("Sign in to a workspace first.", 401);
  if (!canConnectPayroll(session)) throw new PayrollError("Only business owners and admins can connect payroll.", 403);
  const config = payrollConfig(provider);
  if (!config) throw new PayrollError("Connection unavailable. Upload an export instead.", 503);
  if (requestOrigin(request) !== config.origin || (request.method === "POST" && request.headers.get("origin") !== config.origin)) {
    throw new PayrollError("Open Payroll pricing on the main Railor site.", 403);
  }
  if (!await consumeLimit("payroll-connect", session.organization.id + ":" + session.user.id, 60, 600_000)) {
    throw new PayrollError("Too many requests. Try again in a few minutes.", 429);
  }
  return { config, auth: payrollSession(request, session, config) };
}

export async function POST(request: NextRequest, context: Context) {
  try {
    const { config, auth } = await authorize(request, context);
    const parsed = importRequest.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return json({ error: "Invalid payroll request." }, 400);
    if (parsed.data.action === "start") {
      const start = auth.start();
      const response = json({ step: "authorize", url: start.url });
      start.setCookie(response);
      return response;
    }
    if (parsed.data.action === "close") {
      const response = json({ step: "closed" });
      auth.clear(response);
      return response;
    }
    const result = await importPayroll(config.provider, auth.connection(), parsed.data);
    const response = json(result);
    if (result.step === "ready") auth.clear(response);
    return response;
  } catch (error) {
    if (error instanceof PayrollError) return json({ error: error.message }, error.status);
    console.warn("Payroll import failed", error instanceof Error ? error.name : "UnknownError");
    return json({ error: "Couldn’t read the payroll report. Try again or upload an export." }, 502);
  }
}

// Only a fixed status reaches the app. Never forward a code, state or provider error.
export async function GET(request: NextRequest, context: Context) {
  try {
    const { config, auth } = await authorize(request, context);
    const back = (status: string) => NextResponse.redirect(config.origin + "/app/payroll#payroll-" + status, { status: 303, headers });
    const response = back(config.provider);
    try {
      if (await auth.finish(response)) return response;
      const denied = back("cancelled");
      auth.clear(denied);
      return denied;
    } catch {
      const failed = back("failed");
      auth.clear(failed);
      return failed;
    }
  } catch {
    return new NextResponse(null, { status: 303, headers: { ...headers, Location: "/app/payroll#payroll-failed" } });
  }
}
