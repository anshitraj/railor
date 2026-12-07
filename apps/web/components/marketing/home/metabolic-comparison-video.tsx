"use client";

import type { CSSProperties, ReactNode } from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";

/**
 * The homepage comparison: one question, two chats. Drawn like a messaging app
 * so it reads at a glance, and paced slowly enough to follow each message.
 * The chatbot side is an illustration of a general answer, not a transcript.
 */
export const COMPARISON_FPS = 30;
export const COMPARISON_DURATION = 780; // 26s @ 30fps
export const COMPARISON_WIDTH = 1180;
export const COMPARISON_HEIGHT = 900;
export const COMPARISON_STILL_FRAME = 735; // everything said, for reduced motion

export const MOBILE_VIDEO_WIDTH = 440;
export const MOBILE_VIDEO_HEIGHT = 900;

export const COMPARISON_CHAPTERS = [
  { id: "ask", label: "Ask", frame: 40 },
  { id: "answers", label: "Two answers", frame: 285 },
  { id: "deeper", label: "Dig deeper", frame: 405 },
  { id: "verdict", label: "Verdict", frame: 700 },
] as const;

export type ComparisonPhone = "chatbot" | "railor";

const SANS = "var(--font-sans, 'Inter', -apple-system, 'Segoe UI', sans-serif)";
const HEADING = "var(--font-heading, 'Bricolage Grotesque', 'Inter', sans-serif)";
const INK = "#14130f";
const MUTED = "#8e8a83";
const GREY_BUBBLE = "#ededf0";
const BLUE = "linear-gradient(180deg, #3fa9ff 0%, #0a84ff 100%)";
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** A gentle spring that starts at `at`. */
function useEnter(at: number): number {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - at, fps, config: { damping: 200, stiffness: 90, mass: 0.9 }, durationInFrames: 24 });
}

/* ───────────────────────────── chat pieces ───────────────────────────── */

type Item =
  | { kind: "time"; at: number; text: string }
  | { kind: "me"; at: number; lines: string[]; reaction?: { at: number; emoji: string } }
  | { kind: "them"; at: number; lines: string[] }
  | { kind: "typing"; at: number; until: number }
  | { kind: "card"; at: number; height: number; node: ReactNode };

const LINE = 27;
const heightOf = (item: Item): number => {
  if (item.kind === "time") return 40;
  if (item.kind === "typing") return 54;
  if (item.kind === "card") return item.height + 10;
  return item.lines.length * LINE + 22 + 10;
};

function Tail({ side }: { side: "left" | "right" }) {
  return (
    <svg width="18" height="20" viewBox="0 0 18 20" style={{ position: "absolute", bottom: 0, [side]: -6, transform: side === "left" ? "scaleX(-1)" : undefined }}>
      <path d="M0 0C1 11 7 18 18 20C9 21 2 19 0 16Z" fill={side === "right" ? "#0a84ff" : GREY_BUBBLE} />
    </svg>
  );
}

function TypingDots() {
  const frame = useCurrentFrame();
  return (
    <div style={{ position: "relative", display: "inline-flex", gap: 6, padding: "16px 18px", borderRadius: 22, background: GREY_BUBBLE }}>
      {[0, 1, 2].map((dot) => (
        <span key={dot} style={{ width: 9, height: 9, borderRadius: 9, background: "#8e8e93", opacity: 0.35 + 0.65 * Math.max(0, Math.sin(frame / 5 - dot * 0.9)) }} />
      ))}
      <Tail side="left" />
    </div>
  );
}

function ChatItem({ item }: { item: Item }) {
  const frame = useCurrentFrame();
  const enter = useEnter(item.at);
  const reaction = useEnter(item.kind === "me" && item.reaction ? item.reaction.at : 1e6);
  const gone = item.kind === "typing" && frame >= item.until;
  if (frame < item.at || gone) return null;

  const mine = item.kind === "me";
  const box: CSSProperties = {
    height: heightOf(item) * enter,
    flexShrink: 0,
    display: "flex",
    justifyContent: item.kind === "time" ? "center" : mine ? "flex-end" : "flex-start",
    alignItems: "flex-start",
  };
  const pop: CSSProperties = {
    opacity: interpolate(enter, [0, 0.6], [0, 1], clamp),
    transform: `scale(${0.88 + 0.12 * enter})`,
    transformOrigin: mine ? "right bottom" : "left bottom",
  };

  if (item.kind === "time") {
    return <div style={box}><span style={{ ...pop, paddingTop: 10, fontSize: 14, fontWeight: 600, color: MUTED }}>{item.text}</span></div>;
  }
  if (item.kind === "typing") return <div style={box}><div style={pop}><TypingDots /></div></div>;
  if (item.kind === "card") return <div style={box}><div style={{ ...pop, height: item.height, width: 312 }}>{item.node}</div></div>;

  return (
    <div style={box}>
      <div style={{ ...pop, position: "relative", maxWidth: 304, padding: "11px 17px", borderRadius: 22, background: mine ? BLUE : GREY_BUBBLE, color: mine ? "#fff" : INK, fontSize: 18.5, lineHeight: `${LINE}px`, letterSpacing: "-0.008em" }}>
        {item.lines.map((line) => <div key={line} style={{ whiteSpace: "nowrap" }}>{line}</div>)}
        <Tail side={mine ? "right" : "left"} />
        {item.kind === "me" && item.reaction ? (
          <span style={{ position: "absolute", left: -20, top: -22, width: 40, height: 40, borderRadius: 40, background: "#e9e9ee", border: "3px solid #fff", display: "grid", placeItems: "center", fontSize: 19, transform: `scale(${reaction})` }}>{item.reaction.emoji}</span>
        ) : null}
      </div>
    </div>
  );
}

/* ───────────────────────────── cards in chat ───────────────────────────── */

function Logo({ src, alt, size = 40 }: { src: string; alt: string; size?: number }) {
  return (
    <span style={{ width: size, height: size, borderRadius: size * 0.28, background: "#fff", border: "1px solid #e7e4dd", display: "grid", placeItems: "center", overflow: "hidden", flexShrink: 0 }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- local brand asset drawn inside the Remotion canvas */}
      <img src={src} alt={alt} style={{ width: "74%", height: "74%", objectFit: "contain" }} />
    </span>
  );
}

const cardShell: CSSProperties = { height: "100%", borderRadius: 22, background: "#fff", border: "1px solid #e6e3dc", boxShadow: "0 10px 24px -18px rgba(20,19,15,.45)", overflow: "hidden" };

function PriceCard() {
  const rows = [
    { logo: "/brand/providers/dashx.webp", name: "DashX", note: "No GST · free e-FIRA", fee: "$17.50", best: true },
    { logo: "/brand/providers/payglocal.webp", name: "PayGlocal", note: "$18 + GST", fee: "$21.24", best: false },
    { logo: "/brand/providers/infinity.webp", name: "Infinity", note: "0.50%, GST included", fee: "$25.00", best: false },
  ];
  return (
    <div style={cardShell}>
      {rows.map((row, index) => (
        <div key={row.name} style={{ display: "flex", alignItems: "center", gap: 12, height: 66, padding: "0 14px", borderTop: index ? "1px solid #f0ede7" : undefined, background: row.best ? "#effaf2" : "#fff" }}>
          <Logo src={row.logo} alt={row.name} />
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: "block", fontSize: 17, fontWeight: 650, color: INK }}>{row.name}{row.best ? " 🏆" : ""}</span>
            <span style={{ display: "block", fontSize: 12.5, color: MUTED }}>{row.note}</span>
          </span>
          <span style={{ fontFamily: HEADING, fontSize: 21, fontWeight: 700, letterSpacing: "-0.03em", color: row.best ? "#0b7a43" : INK }}>{row.fee}</span>
        </div>
      ))}
    </div>
  );
}

function ResearchCard({ start }: { start: number }) {
  const frame = useCurrentFrame();
  const steps = [
    { emoji: "💬", text: "Reading r/developersIndia" },
    { emoji: "🏛️", text: "Checking RBI payment rules" },
    { emoji: "🧊", text: "Looking for fund-hold reports" },
  ];
  return (
    <div style={{ ...cardShell, padding: "12px 16px" }}>
      <div style={{ fontFamily: HEADING, fontSize: 17, fontWeight: 700, letterSpacing: "-0.02em", color: INK, marginBottom: 6 }}>Ultron is digging in 🕵️</div>
      {steps.map((step, index) => {
        const done = frame >= start + 36 + index * 28;
        return (
          <div key={step.text} style={{ display: "flex", alignItems: "center", gap: 10, height: 30, fontSize: 15, color: done ? INK : MUTED, opacity: interpolate(frame, [start + index * 28, start + index * 28 + 14], [0.25, 1], clamp) }}>
            <span style={{ fontSize: 16 }}>{step.emoji}</span>
            <span style={{ flex: 1 }}>{step.text}</span>
            <span>{done ? "✅" : "⏳"}</span>
          </div>
        );
      })}
    </div>
  );
}

/* ───────────────────────────── the two scripts ───────────────────────────── */

const QUESTION: Item[] = [
  { kind: "time", at: 8, text: "Today 9:41 AM" },
  { kind: "me", at: 24, lines: ["client's sending me $5,000 💸", "cheapest way to get it to India?"] },
];

const CHATBOT: Item[] = [
  ...QUESTION,
  { kind: "typing", at: 66, until: 120 },
  { kind: "them", at: 120, lines: ["Great question! 😊 PayPal is", "the easiest (about 4.4% fee)"] },
  { kind: "typing", at: 168, until: 216 },
  { kind: "them", at: 216, lines: ["Or try Wise, or ask your", "bank about a SWIFT wire."] },
  { kind: "me", at: 318, lines: ["will they hold my money? 👀"] },
  { kind: "typing", at: 354, until: 402 },
  { kind: "them", at: 402, lines: ["Holds are usually rare.", "You should be fine! 👍"] },
  { kind: "me", at: 660, lines: ["…you should be fine?? 🫠"] },
];

const RAILOR: Item[] = [
  ...QUESTION,
  { kind: "typing", at: 66, until: 150 },
  { kind: "them", at: 150, lines: ["checked today's fee pages 🔎"] },
  { kind: "card", at: 186, height: 200, node: <PriceCard /> },
  { kind: "me", at: 318, lines: ["any holds? dig deeper 👀"] },
  { kind: "card", at: 360, height: 140, node: <ResearchCard start={366} /> },
  { kind: "typing", at: 462, until: 492 },
  { kind: "them", at: 492, lines: ["heads up ⚠️ above $6,100", "PayGlocal gets cheaper"] },
  { kind: "them", at: 564, lines: ["send invoice + code P0802", "+ your LUT to avoid delays ✅"] },
  { kind: "me", at: 636, lines: ["LET'S GOOO"], reaction: { at: 672, emoji: "🎉" } },
];

/* ───────────────────────────── the phone ───────────────────────────── */

function StatusBar() {
  return (
    <div style={{ position: "relative", height: 50, padding: "0 28px", display: "flex", alignItems: "center", justifyContent: "space-between", color: INK }}>
      <span style={{ fontSize: 17, fontWeight: 700 }}>9:41</span>
      <span style={{ position: "absolute", left: "50%", top: 11, width: 112, height: 32, marginLeft: -56, borderRadius: 20, background: "#000" }} />
      <svg width="70" height="14" viewBox="0 0 70 14" fill={INK}>
        <rect x="0" y="9" width="3.5" height="5" rx="1" /><rect x="5" y="6" width="3.5" height="8" rx="1" /><rect x="10" y="3" width="3.5" height="11" rx="1" /><rect x="15" y="0" width="3.5" height="14" rx="1" />
        <path d="M33 2c3.2 0 6.1 1.2 8.3 3.2l-1.6 1.8C37.9 5.4 35.6 4.5 33 4.5s-4.9.9-6.7 2.5l-1.6-1.8C26.9 3.2 29.8 2 33 2Zm0 5c1.9 0 3.6.7 4.9 1.9L33 14l-4.9-5.1C29.4 7.7 31.1 7 33 7Z" />
        <rect x="45" y="1" width="22" height="12" rx="3.5" fill="none" stroke={INK} strokeOpacity=".4" /><rect x="47" y="3" width="18" height="8" rx="2" /><rect x="68" y="5" width="2" height="4" rx="1" fillOpacity=".4" />
      </svg>
    </div>
  );
}

/** Makes room at the foot of a chat so the closing verdict covers no message. */
function VerdictRoom() {
  const room = useEnter(690);
  return <div style={{ flexShrink: 0, height: 66 * room }} />;
}

const roundButton: CSSProperties = { width: 46, height: 46, borderRadius: 46, background: "#fff", boxShadow: "0 4px 16px -6px rgba(20,19,15,.25)", border: "1px solid #eeeae3", display: "grid", placeItems: "center" };

function Phone({ who, items }: { who: ComparisonPhone; items: Item[] }) {
  const railor = who === "railor";
  return (
    <div style={{ width: 392, height: 804, padding: 11, borderRadius: 62, background: "#101010", boxShadow: "0 40px 70px -40px rgba(20,19,15,.55), inset 0 0 0 2px #3a3a3a", fontFamily: SANS }}>
      <div style={{ height: "100%", borderRadius: 52, background: "#fff", overflow: "hidden", display: "flex", flexDirection: "column" }}>
        <StatusBar />
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", padding: "4px 16px 8px", borderBottom: "1px solid #f1eee8" }}>
          <span style={roundButton}><svg width="12" height="20" viewBox="0 0 12 20" fill="none"><path d="M10 2 2 10l8 8" stroke={INK} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
          <span style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
            <span style={{ ...roundButton, width: 56, height: 56, background: railor ? "#5a0f23" : "#f1f1f4" }}>
              {railor
                // eslint-disable-next-line @next/next/no-img-element -- bundled brand artwork
                ? <img src="/brand/railor-r.png" alt="Railor" style={{ height: 38 }} />
                : <span style={{ fontSize: 30 }}>🤖</span>}
            </span>
            <span style={{ marginTop: -6, padding: "3px 14px", borderRadius: 20, background: "#fff", border: "1px solid #eeeae3", boxShadow: "0 4px 14px -8px rgba(20,19,15,.3)", fontSize: 14.5, fontWeight: 650, color: INK, position: "relative" }}>
              {railor ? "Railor" : "Chatbot"} <span style={{ color: MUTED }}>›</span>
            </span>
          </span>
          <span style={roundButton}><svg width="22" height="16" viewBox="0 0 22 16" fill="none" stroke={INK} strokeWidth="1.9"><rect x="1" y="2" width="13" height="12" rx="3.5" /><path d="m14 7 6-4v10l-6-4Z" strokeLinejoin="round" /></svg></span>
        </div>
        <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", justifyContent: "flex-end", overflow: "hidden", padding: "0 18px 6px" }}>
          {items.map((item) => <ChatItem key={`${item.kind}-${item.at}`} item={item} />)}
          <VerdictRoom />
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 16px 8px" }}>
          <span style={{ ...roundButton, width: 38, height: 38, fontSize: 24, color: "#6b6b70", fontWeight: 300 }}>+</span>
          <span style={{ flex: 1, height: 40, borderRadius: 24, border: "1px solid #dedbd4", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 14px", fontSize: 16, color: "#b4b1aa" }}>Message <span style={{ fontSize: 15 }}>🎙️</span></span>
        </div>
        <span style={{ alignSelf: "center", width: 130, height: 5, borderRadius: 5, background: "#000", marginBottom: 8 }} />
      </div>
    </div>
  );
}

function Column({ who }: { who: ComparisonPhone }) {
  const railor = who === "railor";
  const verdict = useEnter(690);
  const title = useEnter(0);
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
      <div style={{ fontFamily: HEADING, fontSize: 34, fontWeight: 700, letterSpacing: "-0.035em", color: INK, opacity: title }}>
        {railor ? <>Ask <span style={{ color: "#c84420" }}>Railor</span> ⚡</> : <>Ask a chatbot 🤷</>}
      </div>
      <div style={{ position: "relative" }}>
        <Phone who={who} items={railor ? RAILOR : CHATBOT} />
        <div style={{ position: "absolute", left: "50%", bottom: 80, transform: `translate(-50%, ${(1 - verdict) * 18}px) rotate(${railor ? -2 : 2}deg)`, opacity: verdict, whiteSpace: "nowrap", padding: "12px 20px", borderRadius: 18, background: railor ? "#14130f" : "#fff", color: railor ? "#fff" : INK, border: railor ? "0" : "2px solid #14130f", boxShadow: "0 18px 34px -18px rgba(20,19,15,.6)", fontFamily: HEADING, fontSize: 22, fontWeight: 700, letterSpacing: "-0.025em" }}>
          {railor ? "$17.50 fee, paperwork sorted ✅" : "Costs $220+ and still guessing 💸"}
        </div>
      </div>
    </div>
  );
}

export function MetabolicComparisonVideo() {
  return (
    <AbsoluteFill style={{ background: "#f6f2ea", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 120 }}>
      <Column who="chatbot" />
      <Column who="railor" />
    </AbsoluteFill>
  );
}

export function SinglePhoneComparisonVideo({ phone = "railor" }: { phone?: ComparisonPhone }) {
  return (
    <AbsoluteFill style={{ background: "#f6f2ea", alignItems: "center", justifyContent: "center" }}>
      <Column who={phone} />
    </AbsoluteFill>
  );
}
