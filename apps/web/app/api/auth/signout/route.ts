import { NextResponse } from "next/server";
import { signOut } from "../../../../lib/auth";
import { isAdminHost } from "../../../../lib/admin-host";
import { appOrigin, requestOrigin, safeReturnPath } from "../../../../lib/security";

export const runtime = "nodejs";

/** Signs out, then returns home — or to a same-origin `next` path (e.g. switching accounts or returning to /login on admin.railor.xyz). */
export async function POST(request: Request) {
  await signOut();
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const onAdminHost = isAdminHost(host);
  let next = onAdminHost ? "/login" : "/";
  try {
    const form = await request.formData();
    next = safeReturnPath(form.get("next"), next);
  } catch {
    /* no body: go home */
  }
  const destOrigin = onAdminHost ? requestOrigin(request) : appOrigin();
  return NextResponse.redirect(new URL(next, destOrigin), { status: 303 });
}
