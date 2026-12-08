/** Frame numbers shared by the comparison video and the section around it, without loading the video. */
export const COMPARISON_FPS = 30;
export const COMPARISON_DURATION = 780; // 26s @ 30fps
export const COMPARISON_WIDTH = 1180;
export const COMPARISON_HEIGHT = 900;
export const COMPARISON_STILL_FRAME = 735; // everything said, for reduced motion
export const ULTRON_START_FRAME = 345; // right after "any holds? dig deeper"
export const QUOTE_REVEAL_FRAME = 186; // when DashX $17.50 price card lands

// Phones show the same two chats, drawn closer together so each is larger.
export const MOBILE_VIDEO_WIDTH = 832;
export const MOBILE_VIDEO_HEIGHT = 900;

export const COMPARISON_CHAPTERS = [
  { id: "ask", label: "Ask", frame: 40 },
  { id: "answers", label: "Two answers", frame: 285 },
  { id: "deeper", label: "Dig deeper", frame: 405 },
  { id: "verdict", label: "Verdict", frame: 700 },
] as const;

export type ComparisonPhone = "chatbot" | "railor";
