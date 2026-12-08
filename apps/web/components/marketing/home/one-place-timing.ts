/** Sizes and lengths shared by the card videos and their players, without loading the videos. */
export const CARD_VIDEO = {
  fps: 30,
  width: 440,
  height: 380,
  providers: { frames: 450, still: 200 },
  api: { frames: 420, still: 75 },
} as const;
