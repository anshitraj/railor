import { NextResponse } from "next/server";
import { consumeMagicLink } from "../../../lib/auth";
import { finishEmailLogin } from "../../../lib/finish-email-login";
import { requestOrigin } from "../../../lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Consumes a magic link, creates the workspace on first sign-in, and returns
 * the visitor to whatever they were doing — the question they typed before
 * signing up is never lost.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const here = requestOrigin(request);
  const token = url.searchParams.get("token");
  if (!token) return NextResponse.redirect(new URL("/login?error=missing_token", here));

  const result = await consumeMagicLink(token);
  if (!result) return NextResponse.redirect(new URL("/login?error=expired", here));

  return NextResponse.redirect(await finishEmailLogin(request, result));
}
