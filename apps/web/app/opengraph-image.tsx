import { SHARE_CARD_ALT, SHARE_CARD_SIZE, renderShareCard } from "../lib/share-card";

export const runtime = "nodejs";
export const alt = SHARE_CARD_ALT;
export const size = SHARE_CARD_SIZE;
export const contentType = "image/png";

export default function OpenGraphImage() {
  return renderShareCard();
}
