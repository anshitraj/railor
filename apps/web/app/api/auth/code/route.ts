import { NextResponse } from "next/server";
import { z } from "zod";
import { consumeLoginCode } from "../../../../lib/auth";
import { finishEmailLogin } from "../../../../lib/finish-email-login";
import { consumeLimit, requestIdentity } from "../../../../lib/rate-limit";

const Body = z.object({
  challenge: z.string().regex(/^[a-f0-9]{32}$/),
  code: z.string().regex(/^[0-9]{6}$/),
});

export async function POST(request: Request) {
  const input = Body.safeParse(await request.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: "invalid_code" }, { status: 400 });
  const { challenge, code } = input.data;
  try {
    if (!await consumeLimit("login-code-ip", requestIdentity(request), 30, 900_000) ||
        !await consumeLimit("login-code", challenge, 5, 1_800_000)) {
      return NextResponse.json({ error: "rate_limited" }, { status: 429 });
    }
    const result = await consumeLoginCode(challenge, code);
    if (!result) return NextResponse.json({ error: "invalid_code" }, { status: 400 });
    const destination = await finishEmailLogin(request, result);
    return NextResponse.json({ destination: destination.href }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "sign_in_unavailable" }, { status: 503 });
  }
}
