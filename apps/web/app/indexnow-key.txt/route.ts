import { getIndexNowKey } from "../../lib/indexnow";

export const dynamic = "force-dynamic";

/** Public IndexNow ownership verification file served at /indexnow-key.txt. */
export function GET() {
  const key = getIndexNowKey();
  if (!key) {
    return new Response("IndexNow key not configured.\n", {
      status: 404,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "private, no-store",
      },
    });
  }

  return new Response(key, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
}
