import { loadChangeFeed, parseSince } from "@railor/core";
import { ApiError, authenticate, recordUsage, normalizeApiError, type PublicApiContext } from "../../../lib/api-auth";
import { hideDemoProvider } from "../../../lib/demo-providers";
import { apiJson } from "../../../lib/v1";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /v1/changes — reviewed changes and edited provider pages, newest first. Unreviewed detections stay internal. */
export async function GET(request: Request) {
  const started = Date.now();
  let context: PublicApiContext | null = null;
  try {
    context = await authenticate(request, { anonymous: true });
    const url = new URL(request.url);
    const limit = Math.min(Number(url.searchParams.get("limit") ?? 25) || 25, 100);
    const provider = url.searchParams.get("provider");
    const sinceRaw = url.searchParams.get("since");

    let since: Date | undefined;
    if (sinceRaw) {
      const parsed = parseSince(sinceRaw);
      if (!parsed) {
        throw new ApiError(
          400,
          "invalid_request",
          `Could not parse \`since\` value "${sinceRaw}". Use a duration like "7d", "24h", "30m" or an ISO date.`,
        );
      }
      since = parsed;
    }

    const feed = await loadChangeFeed({
      limit,
      providerSlugs: provider ? [provider] : undefined,
      since,
      publishedOnly: true,
      excludeDemo: hideDemoProvider(true),
    });

    await recordUsage(context, "/v1/changes", "GET", 200, Date.now() - started);
    return apiJson(context, {
      object: "list",
      request_id: context.requestId,
      data: feed.map(({ change, providerName, providerSlug }) => ({
        object: "change_event",
        id: change.id,
        provider: { slug: providerSlug, name: providerName },
        kind: change.kind,
        field: change.field,
        previous_value: change.previousValue,
        current_value: change.currentValue,
        summary: change.summary,
        detected_at: change.detectedAt.toISOString(),
        confidence: Number(change.confidence),
        review_status: change.reviewStatus,
        affects: change.affects,
      })),
      has_more: feed.length === limit,
    });
  } catch (error) {
    const { status, code, message } = normalizeApiError(error, context?.requestId);
    await recordUsage(context, "/v1/changes", "GET", status, Date.now() - started);
    return apiJson(context, 
      { object: "error", request_id: context?.requestId, error: { code, message } },
      { status }, error);
  }
}
