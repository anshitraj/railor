import { notFound } from "next/navigation";
import { renderMatchupCard } from "../../../lib/matchup-card";
import { SHARE_CARD_SIZE } from "../../../lib/share-card";
import { loadSharedComparisonCard } from "../../../lib/shared-comparison-card";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const alt = "Provider comparison on Railor";
export const size = SHARE_CARD_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const card = await loadSharedComparisonCard((await params).id);
  if (!card) notFound();
  return renderMatchupCard(card);
}
