import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 512 * 1024;

/**
 * Sentry's browser SDK posts its reports here instead of to sentry.io, so the page's
 * Content Security Policy needs no extra host and blockers don't drop them. Only
 * reports for Railor's own project are forwarded: the envelope's DSN must match ours,
 * so this can't be used to send traffic anywhere else.
 */
export async function POST(request: Request) {
  const configured = process.env.NEXT_PUBLIC_SENTRY_DSN ?? process.env.SENTRY_DSN;
  if (!configured) return new NextResponse(null, { status: 404 });
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BYTES) return new NextResponse(null, { status: 413 });
  try {
    const own = new URL(configured);
    const projectId = own.pathname.replace(/^\/+/, "");
    const body = await request.text();
    if (body.length > MAX_BYTES) return new NextResponse(null, { status: 413 });
    let sent: URL | null = null;
    try {
      const header = JSON.parse(body.split("\n", 1)[0] || "{}") as { dsn?: string };
      sent = header.dsn ? new URL(header.dsn) : null;
    } catch {
      return new NextResponse(null, { status: 400 });
    }
    if (!sent || sent.host !== own.host || sent.pathname.replace(/^\/+/, "") !== projectId || !/^\d+$/.test(projectId)) {
      return new NextResponse(null, { status: 400 });
    }
    const upstream = await fetch(`https://${own.host}/api/${projectId}/envelope/`, {
      method: "POST",
      headers: { "Content-Type": "application/x-sentry-envelope" },
      body,
      signal: AbortSignal.timeout(8_000),
    });
    return new NextResponse(null, { status: upstream.ok ? 200 : 202 });
  } catch {
    // Error reporting must never produce an error of its own.
    return new NextResponse(null, { status: 202 });
  }
}
