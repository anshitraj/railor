import "server-only";
import { changeStatus } from "./provider-updates";
import { loadChangeFeed } from "@railor/core";
import { CHANGE_KIND_LABEL } from "@railor/types";
import type { FeedItem } from "../components/app/change-feed";

/** Server → client shape for the change timeline (dates as ISO, labels resolved). */
export async function loadFeedItems(limit: number): Promise<{ items: FeedItem[]; providersMonitored: number; now: string }> {
  const feed = await loadChangeFeed({ limit: limit * 4, excludeDemo: true });
  const seen = new Set<string>();
  const changes = feed.filter(({ change, providerSlug }) => {
    if (changeStatus(change) === "rejected") return false;
    // Combine repeat document checks and duplicate events for a provider on the same UTC day.
    const key = JSON.stringify([providerSlug, change.detectedAt.toISOString().slice(0, 10), change.kind,
      ...(change.field === "content_hash" ? [] : [change.field, change.previousValue, change.currentValue])]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, limit);
  return {
    now: new Date().toISOString(),
    providersMonitored: new Set(changes.map(row => row.providerSlug)).size,
    items: changes.map(({ change, providerName, providerSlug }) => ({
      id: change.id,
      kind: change.kind,
      label: CHANGE_KIND_LABEL[change.kind] ?? change.kind,
      previous: /^(content_hash$|network:|asset:)/i.test(change.field) ? null : change.previousValue,
      current: /^(content_hash$|network:|asset:)/i.test(change.field) ? null : change.currentValue,
      summary: change.field === "content_hash" ? "Provider documentation changed. Check the latest terms before relying on earlier details."
        : /^(network|asset):/i.test(change.field)
          ? `${change.field.startsWith("asset:") ? "Asset" : "Network"} coverage changed for ${change.field.split(":")[1]}.`
          : change.summary,
      detectedAt: change.detectedAt.toISOString(),
      confidence: Number(change.confidence),
      status: changeStatus(change),
      providerName,
      providerSlug,
    })),
  };
}
