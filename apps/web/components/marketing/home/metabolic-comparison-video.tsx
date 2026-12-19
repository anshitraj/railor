"use client";

import type { CSSProperties, ReactNode } from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { ULTRON_START_FRAME, type ComparisonPhone } from "./metabolic-comparison-timing";

/**
 * The homepage comparison: one question, two chats. Drawn like a messaging app
 * so it reads at a glance, and paced slowly enough to follow each message.
 * The Claude / ChatGPT side is an illustration of a general answer, not a transcript.
 * When "Dig deeper" triggers at frame 345, the Railor phone transitions into
 * Ultron crimson overdrive mode.
 */
export * from "./metabolic-comparison-timing";

const SANS = "var(--font-sans, 'Inter', -apple-system, 'Segoe UI', sans-serif)";
const HEADING = "var(--font-heading, 'Bricolage Grotesque', 'Inter', sans-serif)";
const INK = "#14130f";
const MUTED = "#8e8a83";
const GREY_BUBBLE = "#ededf0";
const BLUE = "linear-gradient(180deg, #3fa9ff 0%, #0a84ff 100%)";
const ULTRON_BUBBLE = "linear-gradient(180deg, #ff334b 0%, #c8102e 100%)";
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** A gentle spring that starts at `at`. */
function useEnter(at: number): number {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - at, fps, config: { damping: 200, stiffness: 90, mass: 0.9 }, durationInFrames: 24 });
}

/** 0 before Ultron engages, smoothly easing to 1 when Ultron overdrive takes over the Railor phone. */
function useUltron(enabled: boolean): { level: number; scanPulse: number; sheenX: number } {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (!enabled || frame < ULTRON_START_FRAME) {
    return { level: 0, scanPulse: 0, sheenX: -120 };
  }
  const level = spring({
    frame: frame - ULTRON_START_FRAME,
    fps,
    config: { damping: 26, stiffness: 120, mass: 0.85 },
    durationInFrames: 30,
  });
  const scanActive = interpolate(frame, [ULTRON_START_FRAME, 370, 500, 560], [0, 1, 1, 0.35], clamp);
  const wave = 0.5 + 0.5 * Math.sin((frame - ULTRON_START_FRAME) / 7);
  const sheenX = interpolate(frame, [ULTRON_START_FRAME + 2, ULTRON_START_FRAME + 38], [-120, 160], clamp);
  return { level, scanPulse: scanActive * wave, sheenX };
}

/* ───────────────────────────── brand marks ───────────────────────────── */

function ClaudeBadge({ size = 34, radius }: { size?: number; radius?: number }) {
  return (
    <span
      style={{
        width: size,
        height: size,
        borderRadius: radius ?? Math.round(size * 0.28),
        background: "#fff5f0",
        border: "1.5px solid #f0d7c9",
        boxShadow: "0 4px 12px -6px rgba(217,119,87,.35)",
        display: "grid",
        placeItems: "center",
        overflow: "hidden",
        flexShrink: 0,
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- local official SVG inside Remotion canvas */}
      <img src="/brand/technology/claude.svg" alt="Claude" style={{ width: "68%", height: "68%", objectFit: "contain" }} />
    </span>
  );
}

function ChatGptBadge({ size = 34, radius }: { size?: number; radius?: number }) {
  return (
    <span
      style={{
        width: size,
        height: size,
        borderRadius: radius ?? Math.round(size * 0.28),
        background: "#ffffff",
        border: "1.5px solid #e2dfd7",
        boxShadow: "0 4px 12px -6px rgba(20,19,15,.22)",
        display: "grid",
        placeItems: "center",
        overflow: "hidden",
        flexShrink: 0,
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- local official SVG inside Remotion canvas */}
      <img src="/brand/technology/chatgpt.svg" alt="ChatGPT" style={{ width: "68%", height: "68%", objectFit: "contain" }} />
    </span>
  );
}

function RailorBadge({ size = 34, radius, ultron = 0 }: { size?: number; radius?: number; ultron?: number }) {
  const r = radius ?? Math.round(size * 0.28);
  return (
    <span
      style={{
        position: "relative",
        width: size,
        height: size,
        borderRadius: r,
        background: "#5a0f23",
        boxShadow: ultron > 0.01
          ? `0 0 ${Math.round(18 * ultron)}px rgba(255,31,58,${(0.55 * ultron).toFixed(2)}), 0 4px 12px -6px rgba(90,15,35,.4)`
          : "0 4px 12px -6px rgba(90,15,35,.4)",
        display: "grid",
        placeItems: "center",
        overflow: "hidden",
        flexShrink: 0,
      }}
    >
      <span
        style={{
          position: "absolute",
          inset: 0,
          background: "linear-gradient(135deg, #ff1f3a 0%, #c8102e 55%, #7f0c1b 100%)",
          opacity: ultron,
        }}
      />
      {/* eslint-disable-next-line @next/next/no-img-element -- bundled brand artwork */}
      <img src="/brand/railor-r.png" alt="Railor" style={{ position: "relative", height: Math.round(size * 0.68), objectFit: "contain" }} />
    </span>
  );
}

/* ───────────────────────────── chat pieces ───────────────────────────── */

type Item =
  | { kind: "time"; at: number; text: string }
  | { kind: "me"; at: number; lines: string[]; reaction?: { at: number; emoji: string }; ultronStyled?: boolean }
  | { kind: "them"; at: number; lines: string[]; ultronStyled?: boolean }
  | { kind: "typing"; at: number; until: number; ultronStyled?: boolean }
  | { kind: "card"; at: number; height: number; node: ReactNode };

const LINE = 27;
const heightOf = (item: Item): number => {
  if (item.kind === "time") return 40;
  if (item.kind === "typing") return 54;
  if (item.kind === "card") return item.height + 10;
  return item.lines.length * LINE + 22 + 10;
};

function Tail({ side, fill }: { side: "left" | "right"; fill: string }) {
  return (
    <svg width="18" height="20" viewBox="0 0 18 20" style={{ position: "absolute", bottom: 0, [side]: -6, transform: side === "left" ? "scaleX(-1)" : undefined }}>
      <path d="M0 0C1 11 7 18 18 20C9 21 2 19 0 16Z" fill={fill} />
    </svg>
  );
}

function TypingDots({ ultron = false }: { ultron?: boolean }) {
  const frame = useCurrentFrame();
  const bg = ultron ? "#ffe4e8" : GREY_BUBBLE;
  const dotColor = ultron ? "#dc2626" : "#8e8e93";
  return (
    <div style={{ position: "relative", display: "inline-flex", gap: 6, padding: "16px 18px", borderRadius: 22, background: bg, border: ultron ? "1px solid rgba(220,38,38,.28)" : undefined }}>
      {[0, 1, 2].map((dot) => (
        <span key={dot} style={{ width: 9, height: 9, borderRadius: 9, background: dotColor, opacity: 0.35 + 0.65 * Math.max(0, Math.sin(frame / 5 - dot * 0.9)) }} />
      ))}
      <Tail side="left" fill={bg} />
    </div>
  );
}

function ChatItem({ item, ultronLevel = 0 }: { item: Item; ultronLevel?: number }) {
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
    return (
      <div style={box}>
        <span style={{ ...pop, paddingTop: 10, fontSize: 14, fontWeight: 600, color: ultronLevel > 0.5 ? "#9f1239" : MUTED }}>
          {item.text}
        </span>
      </div>
    );
  }
  if (item.kind === "typing") return <div style={box}><div style={pop}><TypingDots ultron={Boolean(item.ultronStyled)} /></div></div>;
  if (item.kind === "card") return <div style={box}><div style={{ ...pop, height: item.height, width: 312 }}>{item.node}</div></div>;

  const isUltronMine = mine && Boolean(item.ultronStyled);
  const isUltronThem = !mine && Boolean(item.ultronStyled);
  const bg = mine ? (isUltronMine ? ULTRON_BUBBLE : BLUE) : isUltronThem ? "#ffffff" : GREY_BUBBLE;
  const tailFill = mine ? (isUltronMine ? "#c8102e" : "#0a84ff") : isUltronThem ? "#ffffff" : GREY_BUBBLE;

  return (
    <div style={box}>
      <div
        style={{
          ...pop,
          position: "relative",
          maxWidth: 304,
          padding: "11px 17px",
          borderRadius: 22,
          background: bg,
          border: isUltronThem ? "1.5px solid rgba(220,38,38,.30)" : undefined,
          boxShadow: isUltronThem
            ? "0 8px 20px -14px rgba(185,28,28,.38)"
            : isUltronMine
              ? "0 10px 22px -12px rgba(220,38,38,.55)"
              : undefined,
          color: mine ? "#fff" : INK,
          fontSize: 18.5,
          lineHeight: `${LINE}px`,
          letterSpacing: "-0.008em",
        }}
      >
        {item.lines.map((line) => <div key={line} style={{ whiteSpace: "nowrap" }}>{line}</div>)}
        <Tail side={mine ? "right" : "left"} fill={tailFill} />
        {item.kind === "me" && item.reaction ? (
          <span
            style={{
              position: "absolute",
              left: -20,
              top: -22,
              width: 40,
              height: 40,
              borderRadius: 40,
              background: isUltronMine ? "#fff1f2" : "#e9e9ee",
              border: isUltronMine ? "3px solid #dc2626" : "3px solid #fff",
              display: "grid",
              placeItems: "center",
              fontSize: 19,
              transform: `scale(${reaction})`,
            }}
          >
            {item.reaction.emoji}
          </span>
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
            <span style={{ display: "inline-flex", alignItems: "center", fontSize: 17, fontWeight: 650, color: INK }}>
              {row.name}
              {row.best ? (
                <span
                  style={{
                    marginLeft: 7,
                    padding: "2px 7px",
                    borderRadius: 999,
                    background: "#0b7a43",
                    color: "#ffffff",
                    fontSize: 10.5,
                    fontWeight: 700,
                    letterSpacing: "0.02em",
                  }}
                >
                  Best
                </span>
              ) : null}
            </span>
            <span style={{ display: "block", fontSize: 12.5, color: MUTED }}>{row.note}</span>
          </span>
          <span style={{ fontFamily: HEADING, fontSize: 21, fontWeight: 700, letterSpacing: "-0.03em", color: row.best ? "#0b7a43" : INK }}>{row.fee}</span>
        </div>
      ))}
    </div>
  );
}

function RedditIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}>
      <circle cx="12" cy="12" r="11" fill="#FF4500" />
      <circle cx="8.1" cy="12" r="1.4" fill="#FFFFFF" />
      <circle cx="15.9" cy="12" r="1.4" fill="#FFFFFF" />
      <ellipse cx="12" cy="13.2" rx="5.2" ry="3.8" fill="#FFFFFF" />
      <path d="M12 9.4 13.4 5.4l2.7.6" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="16.9" cy="6.2" r="1.15" fill="#FFFFFF" />
      <circle cx="10.1" cy="12.9" r="0.85" fill="#FF4500" />
      <circle cx="13.9" cy="12.9" r="0.85" fill="#FF4500" />
      <path d="M10.1 14.9c.6.55 1.25.8 1.9.8s1.3-.25 1.9-.8" stroke="#FF4500" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

function BankRuleIcon() {
  return (
    <span
      style={{
        width: 18,
        height: 18,
        borderRadius: 5,
        background: "rgba(255,255,255,0.12)",
        border: "1px solid rgba(255,255,255,0.2)",
        display: "grid",
        placeItems: "center",
        flexShrink: 0,
      }}
    >
      <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
        <path d="M2 6h12L8 2.4 2 6Z" stroke="#FFFFFF" strokeWidth="1.3" strokeLinejoin="round" />
        <path d="M4 6v5.2M8 6v5.2M12 6v5.2M2.4 12.8h11.2" stroke="#FFFFFF" strokeWidth="1.3" strokeLinecap="round" />
      </svg>
    </span>
  );
}

function HoldShieldIcon() {
  return (
    <span
      style={{
        width: 18,
        height: 18,
        borderRadius: 5,
        background: "rgba(255,46,76,0.22)",
        border: "1px solid rgba(255,107,129,0.4)",
        display: "grid",
        placeItems: "center",
        flexShrink: 0,
      }}
    >
      <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
        <path d="M8 2.2 13 4.1v3.7c0 3-2.1 5.1-5 6-2.9-.9-5-3-5-6V4.1L8 2.2Z" stroke="#FECDD3" strokeWidth="1.3" strokeLinejoin="round" />
        <path d="M8 5.6v2.9M8 10.6h.01" stroke="#FECDD3" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    </span>
  );
}

function StepStatusGlyph({ done, frame }: { done: boolean; frame: number }) {
  if (done) {
    return (
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none" style={{ flexShrink: 0 }}>
        <circle cx="9" cy="9" r="7.5" fill="rgba(16, 185, 129, 0.22)" stroke="rgba(52, 211, 153, 0.6)" strokeWidth="1.2" />
        <path d="m5.7 9.2 2.2 2.2 4.4-4.5" stroke="#4ADE80" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  const rot = (frame * 14) % 360;
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" style={{ flexShrink: 0, transform: `rotate(${rot}deg)` }}>
      <circle cx="9" cy="9" r="6.8" stroke="rgba(255,255,255,0.18)" strokeWidth="1.8" />
      <path d="M9 2.2A6.8 6.8 0 0 1 15.8 9" stroke="#FF4D63" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function ResearchCard({ start }: { start: number }) {
  const frame = useCurrentFrame();
  const steps: { icon: "reddit" | "rbi" | "hold"; text: string }[] = [
    { icon: "reddit", text: "Reading r/developersIndia" },
    { icon: "rbi", text: "Checking RBI payment rules" },
    { icon: "hold", text: "Looking for fund-hold reports" },
  ];
  const progress = interpolate(frame, [start, start + 104], [8, 100], clamp);
  const pulse = 0.55 + 0.45 * Math.sin((frame - start) / 4.5);
  return (
    <div
      style={{
        position: "relative",
        height: "100%",
        borderRadius: 22,
        padding: "13px 16px 12px",
        background: "linear-gradient(155deg, #2b040b 0%, #520715 58%, #2e040c 100%)",
        border: "1.5px solid rgba(255, 62, 85, 0.72)",
        boxShadow: "0 16px 32px -14px rgba(220, 38, 38, 0.65), inset 0 1px 0 rgba(255, 148, 162, 0.3)",
        overflow: "hidden",
      }}
    >
      {/* Top crimson laser progress bar */}
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 3, background: "rgba(255,255,255,.08)" }}>
        <div style={{ height: "100%", width: `${progress}%`, background: "linear-gradient(90deg, #ff1f3a 0%, #ff758f 100%)", boxShadow: "0 0 10px #ff1f3a" }} />
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 7 }}>
        <span style={{ fontFamily: HEADING, fontSize: 16.5, fontWeight: 700, letterSpacing: "-0.02em", color: "#ffffff", display: "inline-flex", alignItems: "center", gap: 7 }}>
          <span style={{ width: 8, height: 8, borderRadius: 8, background: "#ff2e4c", boxShadow: `0 0 ${Math.round(8 + 6 * pulse)}px #ff2e4c`, opacity: pulse }} />
          Ultron is digging in
        </span>
        <span style={{ fontSize: 10, fontWeight: 750, letterSpacing: "0.08em", color: "#fecdd3", background: "rgba(255,31,58,.24)", border: "1px solid rgba(255,107,129,.45)", borderRadius: 999, padding: "2px 8px" }}>
          RED MODE
        </span>
      </div>
      {steps.map((step, index) => {
        const done = frame >= start + 36 + index * 28;
        return (
          <div
            key={step.text}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              height: 30,
              fontSize: 14.5,
              fontWeight: done ? 600 : 450,
              color: done ? "#ffffff" : "#fda4af",
              opacity: interpolate(frame, [start + index * 28, start + index * 28 + 14], [0.28, 1], clamp),
            }}
          >
            {step.icon === "reddit" ? (
              <RedditIcon />
            ) : step.icon === "rbi" ? (
              <BankRuleIcon />
            ) : (
              <HoldShieldIcon />
            )}
            <span style={{ flex: 1 }}>{step.text}</span>
            <StepStatusGlyph done={done} frame={frame} />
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
  { kind: "card", at: 360, height: 144, node: <ResearchCard start={366} /> },
  { kind: "typing", at: 462, until: 492, ultronStyled: true },
  { kind: "them", at: 492, lines: ["heads up ⚠️ above $6,100", "PayGlocal gets cheaper"], ultronStyled: true },
  { kind: "them", at: 564, lines: ["send invoice + code P0802", "+ your LUT to avoid delays ✅"], ultronStyled: true },
  { kind: "me", at: 636, lines: ["LET'S GOOO"], reaction: { at: 672, emoji: "🎉" }, ultronStyled: true },
];

/* ───────────────────────────── the phone ───────────────────────────── */

function StatusBar({ ultron = 0, pulse = 0 }: { ultron?: number; pulse?: number }) {
  const inkColor = ultron > 0.5 ? "#5c0917" : INK;
  return (
    <div style={{ position: "relative", height: 50, padding: "0 28px", display: "flex", alignItems: "center", justifyContent: "space-between", color: inkColor, zIndex: 2 }}>
      <span style={{ fontSize: 17, fontWeight: 700 }}>9:41</span>
      {/* Dynamic Island — widens slightly and pulses crimson in Ultron mode */}
      <span
        style={{
          position: "absolute",
          left: "50%",
          top: 11,
          width: 112 + Math.round(30 * ultron),
          height: 32,
          transform: "translateX(-50%)",
          borderRadius: 20,
          background: ultron > 0.25 ? "#1c0308" : "#000",
          boxShadow: ultron > 0.05 ? `0 0 ${Math.round(14 * ultron + 6 * pulse)}px rgba(255,31,58,${(0.7 * ultron).toFixed(2)}), inset 0 0 0 1px rgba(255,80,104,${(0.55 * ultron).toFixed(2)})` : undefined,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 6,
          overflow: "hidden",
        }}
      >
        {ultron > 0.15 ? (
          <span style={{ opacity: ultron, display: "inline-flex", alignItems: "center", gap: 5, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.1em", color: "#ffccd5" }}>
            <span style={{ width: 6.5, height: 6.5, borderRadius: 6.5, background: "#ff1f3a", boxShadow: "0 0 8px #ff1f3a", opacity: 0.65 + 0.35 * pulse }} />
            ULTRON
          </span>
        ) : null}
      </span>
      <svg width="70" height="14" viewBox="0 0 70 14" fill={inkColor}>
        <rect x="0" y="9" width="3.5" height="5" rx="1" /><rect x="5" y="6" width="3.5" height="8" rx="1" /><rect x="10" y="3" width="3.5" height="11" rx="1" /><rect x="15" y="0" width="3.5" height="14" rx="1" />
        <path d="M33 2c3.2 0 6.1 1.2 8.3 3.2l-1.6 1.8C37.9 5.4 35.6 4.5 33 4.5s-4.9.9-6.7 2.5l-1.6-1.8C26.9 3.2 29.8 2 33 2Zm0 5c1.9 0 3.6.7 4.9 1.9L33 14l-4.9-5.1C29.4 7.7 31.1 7 33 7Z" />
        <rect x="45" y="1" width="22" height="12" rx="3.5" fill="none" stroke={inkColor} strokeOpacity=".4" /><rect x="47" y="3" width="18" height="8" rx="2" /><rect x="68" y="5" width="2" height="4" rx="1" fillOpacity=".4" />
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

function Phone({ who, items, ultron, pulse, sheenX }: { who: ComparisonPhone; items: Item[]; ultron: number; pulse: number; sheenX: number }) {
  const railor = who === "railor";
  const red = railor ? ultron : 0;
  const iconStroke = red > 0.5 ? "#b91c1c" : INK;
  const navBtnStyle: CSSProperties = red > 0.05
    ? {
        ...roundButton,
        background: `rgba(255, 255, 255, ${(0.95).toFixed(2)})`,
        border: `1px solid rgba(220, 38, 38, ${(0.12 + 0.28 * red).toFixed(2)})`,
        boxShadow: `0 4px 16px -6px rgba(220, 38, 38, ${(0.18 + 0.25 * red).toFixed(2)})`,
      }
    : roundButton;

  return (
    <div style={{ position: "relative" }}>
      {/* Ambient Ultron crimson halo behind the right phone */}
      {railor && red > 0.01 ? (
        <div
          style={{
            position: "absolute",
            inset: -34,
            borderRadius: 88,
            background: "radial-gradient(closest-side, rgba(255, 31, 58, 0.42) 0%, rgba(220, 38, 38, 0.20) 56%, rgba(220, 38, 38, 0) 100%)",
            opacity: red * (0.72 + 0.28 * pulse),
            transform: `scale(${0.96 + 0.04 * red + 0.018 * pulse})`,
            pointerEvents: "none",
          }}
        />
      ) : null}

      {/* Outer iPhone Chassis (black -> anodized metallic Ultron red!) */}
      <div
        style={{
          position: "relative",
          width: 392,
          height: 800,
          padding: 12,
          borderRadius: 62,
          background: "#101010",
          boxShadow: red > 0.02
            ? `0 42px 80px -28px rgba(200, 16, 46, ${(0.58 * red + 0.12).toFixed(2)}), 0 0 ${Math.round(32 * red + 14 * pulse)}px rgba(255, 31, 58, ${(0.42 * red).toFixed(2)}), inset 0 0 0 2px #3a3a3a`
            : "0 40px 70px -40px rgba(20,19,15,.55), inset 0 0 0 2px #3a3a3a",
          fontFamily: SANS,
          overflow: "hidden",
        }}
      >
        {/* Cross-fading Product(RED) / Ultron anodized crimson metal shell */}
        {railor ? (
          <div
            style={{
              position: "absolute",
              inset: 0,
              borderRadius: 62,
              background: "linear-gradient(150deg, #5e0512 0%, #c8102e 26%, #ff2a46 48%, #a60c22 72%, #3d030b 100%)",
              boxShadow: "inset 0 0 0 2.5px rgba(255, 134, 150, 0.85), inset 0 0 18px rgba(255, 31, 58, 0.55)",
              opacity: red,
              pointerEvents: "none",
            }}
          />
        ) : null}

        {/* One-shot metallic light sheen sweeping across bezel on Ultron activation */}
        {railor && sheenX > -115 && sheenX < 155 ? (
          <div
            style={{
              position: "absolute",
              inset: -40,
              background: "linear-gradient(115deg, transparent 38%, rgba(255,214,220,0.62) 50%, transparent 62%)",
              transform: `translateX(${sheenX}%)`,
              pointerEvents: "none",
            }}
          />
        ) : null}

        {/* Inner Phone Screen */}
        <div
          style={{
            position: "relative",
            height: "100%",
            borderRadius: 51,
            background: "#fff",
            overflow: "hidden",
            display: "flex",
            flexDirection: "column",
            boxShadow: red > 0.05 ? `inset 0 0 0 2px rgba(220, 38, 38, ${(0.48 * red).toFixed(2)})` : undefined,
          }}
        >
          {/* Cross-fading warm crimson-rose Ultron Overdrive screen surface */}
          {railor ? (
            <div
              style={{
                position: "absolute",
                inset: 0,
                background:
                  "radial-gradient(360px 260px at 50% 0%, rgba(239, 68, 68, 0.34), transparent 72%), linear-gradient(180deg, #ffd6db 0%, #fff0f2 34%, #ffe2e6 78%, #ffd2d8 100%)",
                opacity: red,
                pointerEvents: "none",
              }}
            />
          ) : null}

          <StatusBar ultron={red} pulse={pulse} />

          {/* Contact header bar */}
          <div
            style={{
              position: "relative",
              zIndex: 2,
              display: "flex",
              alignItems: "flex-start",
              justifyContent: "space-between",
              padding: "4px 16px 8px",
              borderBottom: red > 0.2 ? `1px solid rgba(220,38,38,${(0.24 * red).toFixed(2)})` : "1px solid #f1eee8",
            }}
          >
            <span style={navBtnStyle}>
              <svg width="12" height="20" viewBox="0 0 12 20" fill="none">
                <path d="M10 2 2 10l8 8" stroke={iconStroke} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>

            <span style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
              {railor ? (
                <span style={{ position: "relative", display: "grid", placeItems: "center" }}>
                  {red > 0.05 ? (
                    <span
                      style={{
                        position: "absolute",
                        inset: -6,
                        borderRadius: 999,
                        border: `2px solid rgba(255, 31, 58, ${(0.65 * red * (0.6 + 0.4 * pulse)).toFixed(2)})`,
                        boxShadow: `0 0 ${Math.round(16 * red)}px rgba(255, 31, 58, 0.45)`,
                      }}
                    />
                  ) : null}
                  <RailorBadge size={56} radius={56} ultron={red} />
                </span>
              ) : (
                <span style={{ display: "inline-flex", alignItems: "center", height: 56 }}>
                  <span style={{ zIndex: 2, borderRadius: 56, boxShadow: "0 0 0 3px #fff" }}>
                    <ClaudeBadge size={44} radius={44} />
                  </span>
                  <span style={{ marginLeft: -12, zIndex: 1, borderRadius: 56, boxShadow: "0 0 0 3px #fff" }}>
                    <ChatGptBadge size={44} radius={44} />
                  </span>
                </span>
              )}
              <span
                style={{
                  marginTop: -6,
                  padding: "3px 13px",
                  borderRadius: 20,
                  background: red > 0.5 ? "#fff5f6" : "#fff",
                  border: red > 0.3 ? `1.5px solid rgba(220,38,38,${(0.45 * red).toFixed(2)})` : "1px solid #eeeae3",
                  boxShadow: "0 4px 14px -8px rgba(20,19,15,.3)",
                  fontSize: 13.5,
                  fontWeight: 680,
                  color: red > 0.5 ? "#b91c1c" : INK,
                  position: "relative",
                  zIndex: 3,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                  whiteSpace: "nowrap",
                }}
              >
                {railor ? (
                  red > 0.5 ? (
                    <>
                      <span style={{ width: 6.5, height: 6.5, borderRadius: 6.5, background: "#ff1f3a", boxShadow: "0 0 6px #ff1f3a" }} />
                      Railor · Ultron <span style={{ color: "#e11d48" }}>›</span>
                    </>
                  ) : (
                    <>Railor <span style={{ color: MUTED }}>›</span></>
                  )
                ) : (
                  <>Claude / ChatGPT <span style={{ color: MUTED }}>›</span></>
                )}
              </span>
            </span>

            <span
              style={{
                position: "absolute",
                right: 72,
                top: 12,
                width: 64,
                height: 30,
                display: "grid",
                placeItems: "center",
                borderRadius: 999,
                background: railor ? "#e8f7ee" : "#f6f5f2",
                border: `1px solid ${railor ? "#bfe8ce" : "#e7e4de"}`,
                color: railor ? "#096738" : "#45423c",
                fontSize: 18,
                fontWeight: 750,
                fontVariantNumeric: "tabular-nums",
                letterSpacing: "-0.035em",
                lineHeight: 1,
              }}
            >
              {railor ? "$0.10" : "$0.50"}
            </span>

            <span style={navBtnStyle}>
              <svg width="22" height="16" viewBox="0 0 22 16" fill="none" stroke={iconStroke} strokeWidth="1.9">
                <rect x="1" y="2" width="13" height="12" rx="3.5" />
                <path d="m14 7 6-4v10l-6-4Z" strokeLinejoin="round" />
              </svg>
            </span>
          </div>

          {/* Chat messages */}
          <div style={{ position: "relative", zIndex: 2, flex: 1, minHeight: 0, display: "flex", flexDirection: "column", justifyContent: "flex-end", overflow: "hidden", padding: "0 18px 6px" }}>
            {items.map((item) => <ChatItem key={`${item.kind}-${item.at}`} item={item} ultronLevel={red} />)}
            <VerdictRoom />
          </div>

          {/* Composer bar */}
          <div style={{ position: "relative", zIndex: 2, display: "flex", alignItems: "center", gap: 10, padding: "8px 16px 8px" }}>
            <span style={{ ...navBtnStyle, width: 38, height: 38, fontSize: 24, color: red > 0.5 ? "#dc2626" : "#6b6b70", fontWeight: 300 }}>+</span>
            <span
              style={{
                flex: 1,
                height: 40,
                borderRadius: 24,
                background: red > 0.3 ? "rgba(255,255,255,0.88)" : "transparent",
                border: red > 0.3 ? `1.5px solid rgba(220,38,38,${(0.45 * red).toFixed(2)})` : "1px solid #dedbd4",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "0 14px",
                fontSize: 15,
                color: red > 0.5 ? "#b91c1c" : "#b4b1aa",
                fontWeight: red > 0.5 ? 600 : 400,
              }}
            >
              {red > 0.5 ? (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13.5 }}>
                  <span style={{ width: 7, height: 7, borderRadius: 7, background: "#ff1f3a", boxShadow: "0 0 6px #ff1f3a", opacity: 0.6 + 0.4 * pulse }} />
                  Ultron mode active
                </span>
              ) : (
                "Message"
              )}
              <span style={{ fontSize: 15 }}>🎙️</span>
            </span>
          </div>

          <span style={{ position: "relative", zIndex: 2, alignSelf: "center", width: 130, height: 5, borderRadius: 5, background: red > 0.5 ? "#9f1239" : "#000", marginBottom: 8 }} />
        </div>
      </div>
    </div>
  );
}

const HEADER_HEIGHT = 44;
const HEADER_GAP = 14;

function Column({ who }: { who: ComparisonPhone }) {
  const railor = who === "railor";
  const verdict = useEnter(690);
  const title = useEnter(0);
  const { level: ultron, scanPulse, sheenX } = useUltron(railor);

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: HEADER_GAP }}>
      {/* Column Header with Real Brand Logos */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 10,
          height: HEADER_HEIGHT,
          opacity: title,
          whiteSpace: "nowrap",
        }}
      >
        {railor ? (
          <>
            <RailorBadge size={36} radius={10} ultron={ultron} />
            <span style={{ fontFamily: HEADING, fontSize: 31, fontWeight: 700, letterSpacing: "-0.035em", color: ultron > 0.5 ? "#b91c1c" : INK }}>
              Railor
            </span>
            {ultron > 0.08 ? (
              <span
                style={{
                  opacity: ultron,
                  transform: `scale(${0.82 + 0.18 * ultron})`,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "4px 11px",
                  borderRadius: 999,
                  background: "linear-gradient(135deg, #ff1f3a 0%, #b91c1c 100%)",
                  color: "#ffffff",
                  fontSize: 11.5,
                  fontWeight: 800,
                  letterSpacing: "0.08em",
                  boxShadow: `0 6px 18px -6px rgba(220,38,38,${(0.75 * ultron).toFixed(2)})`,
                }}
              >
                <span style={{ width: 6.5, height: 6.5, borderRadius: 6.5, background: "#fff", opacity: 0.6 + 0.4 * scanPulse }} />
                ULTRON
              </span>
            ) : (
              <span
                style={{
                  padding: "4px 10px",
                  borderRadius: 999,
                  background: "#e8f7ee",
                  border: "1px solid #bfe8ce",
                  color: "#0b7a43",
                  fontSize: 11.5,
                  fontWeight: 750,
                  letterSpacing: "0.06em",
                }}
              >
                AFTER
              </span>
            )}
          </>
        ) : (
          <>
            <span style={{ display: "inline-flex", alignItems: "center" }}>
              <ClaudeBadge size={34} radius={10} />
              <span style={{ marginLeft: -7 }}>
                <ChatGptBadge size={34} radius={10} />
              </span>
            </span>
            <span style={{ fontFamily: HEADING, fontSize: 28, fontWeight: 700, letterSpacing: "-0.035em", color: INK }}>
              Claude <span style={{ color: MUTED, fontWeight: 500 }}>/</span> ChatGPT
            </span>
          </>
        )}
      </div>

      {/* Phone + Floating Verdict Pill */}
      <div style={{ position: "relative" }}>
        <Phone who={who} items={railor ? RAILOR : CHATBOT} ultron={ultron} pulse={scanPulse} sheenX={sheenX} />
        <div
          style={{
            position: "absolute",
            left: "50%",
            bottom: 80,
            transform: `translate(-50%, ${(1 - verdict) * 18}px) rotate(${railor ? -2 : 2}deg)`,
            opacity: verdict,
            whiteSpace: "nowrap",
            padding: "11px 18px",
            borderRadius: 18,
            background: railor ? "#24040a" : "#ffffff",
            color: railor ? "#ffffff" : INK,
            border: railor ? "2px solid #ff3b52" : "2px solid #e11d48",
            boxShadow: railor
              ? "0 20px 38px -14px rgba(200,16,46,.72)"
              : "0 18px 34px -18px rgba(20,19,15,.45)",
            fontFamily: HEADING,
            fontSize: 20,
            fontWeight: 700,
            letterSpacing: "-0.025em",
            zIndex: 5,
          }}
        >
          {railor ? (
            <>
              <span style={{ color: "#4ade80" }}>$17.50</span> fee on DashX ✅
            </>
          ) : (
            <>$220 on PayPal · is that it? 💸</>
          )}
        </div>
      </div>
    </div>
  );
}

function PhoneComparison({ compact = false }: { compact?: boolean }) {
  return (
    <AbsoluteFill style={{ background: "#f6f2ea", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: compact ? 6 : 26 }}>
      <Column who="chatbot" />
      <span
        style={{
          ...roundButton,
          width: 60,
          height: 60,
          flexShrink: 0,
          // Center on the phones, excluding the brand labels above them.
          marginTop: HEADER_HEIGHT + HEADER_GAP,
          position: "relative",
          zIndex: 1,
          color: INK,
          fontFamily: HEADING,
          fontWeight: 800,
          fontSize: 26,
          letterSpacing: "-0.04em",
          lineHeight: 1,
        }}
      >
        VS
      </span>
      <Column who="railor" />
    </AbsoluteFill>
  );
}

export function MetabolicComparisonVideo() {
  return <PhoneComparison />;
}

export function PairedPhoneComparisonVideo() {
  return <PhoneComparison compact />;
}
