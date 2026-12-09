import { notFound } from "next/navigation";
import { matchupDate } from "../../../components/price/matchup-view";
import { gatewayMatchup, parseMatchup } from "../../../lib/gateway-matchup";
import { renderMatchupCard } from "../../../lib/matchup-card";
import { SHARE_CARD_SIZE } from "../../../lib/share-card";

export const runtime = "nodejs";
export const alt = "Payment gateway comparison on Railor";
export const size = SHARE_CARD_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ pair: string }> }) {
  const pair = parseMatchup((await params).pair);
  if (!pair) notFound();
  const matchup = gatewayMatchup(...pair);
  return renderMatchupCard({
    names: matchup.names,
    brands: matchup.brands,
    verdict: matchup.verdict,
    rows: matchup.card,
    footnote: `Published rates, checked ${matchupDate(matchup.checkedOn)}`,
  });
}
