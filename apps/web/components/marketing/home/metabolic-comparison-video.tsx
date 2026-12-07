"use client";

import { useId, type CSSProperties } from "react";
import { AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";

export const COMPARISON_FPS = 30;
export const COMPARISON_DURATION = 510; // 17s @ 30fps
export const COMPARISON_WIDTH = 1360;
export const COMPARISON_HEIGHT = 760;

export const MOBILE_VIDEO_WIDTH = 420;
export const MOBILE_VIDEO_HEIGHT = 690;

export const COMPARISON_CHAPTERS = [
  { id: "prompt", label: "1. Prompt & Send", frame: 96 },
  { id: "thinking", label: "2. Thinking & Reddit Scan", frame: 178 },
  { id: "generic-fails", label: "3. Generic AI Fails", frame: 235 },
  { id: "verdict", label: "4. Metabolic + Ultron", frame: 395 },
] as const;

const PROMPT_TEXT =
  "Indian freelancer getting $5,000 USD from a US client. Cheapest route with free e-FIRA & no bank holds?";

const FONT_SANS =
  "var(--font-sans, 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif)";
const FONT_DISPLAY =
  "var(--font-display, 'Space Grotesk', 'Inter', -apple-system, sans-serif)";
const FONT_MONO =
  "var(--font-mono, 'IBM Plex Mono', ui-monospace, SFMono-Regular, monospace)";

const clampOpts = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/* ─────────────────────────── inline crisp brand marks ─────────────────────────── */

function GenericAiMark({ size = 24 }: { size?: number }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: 7,
        background: "#18181b",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      <svg width={size * 0.62} height={size * 0.62} viewBox="0 0 24 24" fill="none">
        <path
          d="M12 2.5a4.5 4.5 0 0 1 3.9 2.25 4.5 4.5 0 0 1 4.2 6.45 4.5 4.5 0 0 1-1.95 6.85 4.5 4.5 0 0 1-6.15 3.45 4.5 4.5 0 0 1-6.15-3.45A4.5 4.5 0 0 1 3.9 11.2a4.5 4.5 0 0 1 4.2-6.45A4.5 4.5 0 0 1 12 2.5Z"
          stroke="#e4e4e7"
          strokeWidth="1.7"
        />
        <circle cx="12" cy="12" r="3" stroke="#a1a1aa" strokeWidth="1.6" />
      </svg>
    </div>
  );
}

function MetabolicOrbMark({ size = 24, ultron = false }: { size?: number; ultron?: boolean }) {
  const uid = useId().replace(/:/g, "");
  const gradId = `${ultron ? "rem-ultron-g" : "rem-meta-g"}-${uid}`;
  const slashId = `${ultron ? "rem-ultron-s" : "rem-meta-s"}-${uid}`;
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" style={{ flexShrink: 0 }}>
      <defs>
        <linearGradient id={gradId} x1="4" y1="6" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          {ultron ? (
            <>
              <stop offset="0%" stopColor="#ff001e" />
              <stop offset="55%" stopColor="#e10019" />
              <stop offset="100%" stopColor="#9f1239" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#0f172a" />
              <stop offset="55%" stopColor="#0369a1" />
              <stop offset="100%" stopColor="#0ea5e9" />
            </>
          )}
        </linearGradient>
        <linearGradient id={slashId} x1="8" y1="33" x2="34" y2="7" gradientUnits="userSpaceOnUse">
          {ultron ? (
            <>
              <stop offset="0%" stopColor="#b80014" />
              <stop offset="55%" stopColor="#ff001e" />
              <stop offset="100%" stopColor="#ff4d63" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#0284c7" />
              <stop offset="55%" stopColor="#2563eb" />
              <stop offset="100%" stopColor="#38bdf8" />
            </>
          )}
        </linearGradient>
      </defs>
      <rect
        x="1.5"
        y="1.5"
        width="37"
        height="37"
        rx="11"
        fill={ultron ? "#fff1f2" : "#ffffff"}
        stroke={ultron ? "rgba(225, 29, 72, 0.4)" : "rgba(14, 165, 233, 0.35)"}
        strokeWidth="1.4"
      />
      <path d="M28.6 14.3A10.2 10.2 0 1 1 25.1 10.8" stroke={`url(#${gradId})`} strokeWidth="3" strokeLinecap="round" />
      <path d="M11.2 29.6L29.8 9.8" stroke={`url(#${slashId})`} strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="30.4" cy="9.2" r="2" fill={ultron ? "#ff001e" : "#0ea5e9"} />
    </svg>
  );
}

function RedditGlyph({ size = 13 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}>
      <circle cx="12" cy="12" r="11" fill="#FF4500" />
      <circle cx="9.2" cy="12.2" r="1.3" fill="#fff" />
      <circle cx="14.8" cy="12.2" r="1.3" fill="#fff" />
      <path d="M9 15.6c.8.7 2 1 3 1s2.2-.3 3-1" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M12 8.2l1.2-3.2 2.5.6" stroke="#fff" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="16.4" cy="5.8" r="1.1" fill="#fff" />
    </svg>
  );
}

function CheckGlyph({ color = "#16a34a", size = 12 }: { color?: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" style={{ flexShrink: 0 }}>
      <circle cx="8" cy="8" r="7" fill={color} fillOpacity="0.15" />
      <path d="M4.8 8.2L7 10.4L11.4 5.8" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CrossGlyph({ color = "#dc2626", size = 12 }: { color?: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" style={{ flexShrink: 0 }}>
      <circle cx="8" cy="8" r="7" fill={color} fillOpacity="0.16" />
      <path d="M5.4 5.4L10.6 10.6M10.6 5.4L5.4 10.6" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function SpinnerGlyph({ color = "#2563eb", frame, size = 12 }: { color?: string; frame: number; size?: number }) {
  const rot = (frame * 14) % 360;
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" style={{ flexShrink: 0, transform: `rotate(${rot}deg)` }}>
      <circle cx="8" cy="8" r="6" stroke={color} strokeOpacity="0.22" strokeWidth="2" />
      <path d="M8 2a6 6 0 0 1 6 6" stroke={color} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function ProviderTile({ src, label }: { src: string; label: string }) {
  return (
    <div
      style={{
        width: 24,
        height: 24,
        borderRadius: 7,
        background: "#ffffff",
        border: "1px solid rgba(21, 19, 16, 0.1)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        flexShrink: 0,
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- local static brand asset inside Remotion canvas */}
      <img src={src} alt={label} style={{ width: 17, height: 17, objectFit: "contain" }} />
    </div>
  );
}

/* ─────────────────────────── shared iPhone frame shell ─────────────────────────── */

function MobileChatFrame({
  title,
  subtitle,
  badge,
  badgeBg,
  badgeColor,
  accentBorder,
  headerMark,
  typedChars,
  sent,
  sendPressed,
  sendRipple,
  showCursor,
  cursorProgress,
  children,
}: {
  title: string;
  subtitle: string;
  badge: string;
  badgeBg: string;
  badgeColor: string;
  accentBorder: string;
  headerMark: React.ReactNode;
  typedChars: number;
  sent: boolean;
  sendPressed: number;
  sendRipple: number;
  showCursor: boolean;
  cursorProgress: number;
  children: React.ReactNode;
}) {
  const frame = useCurrentFrame();
  const caretOn = !sent && typedChars > 0 && Math.floor(frame / 10) % 2 === 0;
  const composerText = sent ? "" : PROMPT_TEXT.slice(0, typedChars);

  const cursorX = interpolate(cursorProgress, [0, 1], [186, 308], clampOpts);
  const cursorY = interpolate(cursorProgress, [0, 1], [456, 514], clampOpts);
  const cursorOpacity = showCursor
    ? interpolate(cursorProgress, [0, 0.15, 0.88, 1], [0, 1, 1, 0], clampOpts)
    : 0;

  return (
    <div
      style={{
        position: "relative",
        width: 368,
        height: 566,
        borderRadius: 42,
        padding: 9,
        background: "linear-gradient(180deg, #272421 0%, #151311 100%)",
        boxShadow:
          "0 28px 58px -24px rgba(21, 19, 16, 0.34), 0 0 0 1px rgba(255,255,255,0.08) inset",
        display: "flex",
        flexDirection: "column",
        fontFamily: FONT_SANS,
      }}
    >
      {/* Inner iOS Screen */}
      <div
        style={{
          position: "relative",
          flex: 1,
          borderRadius: 34,
          background: "#FFFFFF",
          border: `1.5px solid ${accentBorder}`,
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {/* iOS Status Bar + Dynamic Island */}
        <div
          style={{
            height: 30,
            padding: "0 20px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            fontSize: 10.5,
            fontWeight: 700,
            color: "#1c1917",
            flexShrink: 0,
          }}
        >
          <span>9:41</span>
          <div style={{ width: 78, height: 18, borderRadius: 999, background: "#141210" }} />
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <div style={{ width: 12, height: 7, borderRadius: 2, border: "1.2px solid #1c1917", padding: 1 }}>
              <div style={{ width: "80%", height: "100%", background: "#1c1917", borderRadius: 1 }} />
            </div>
          </div>
        </div>

        {/* Chat App Header */}
        <div
          style={{
            padding: "6px 14px 9px",
            borderBottom: "1px solid rgba(21, 19, 16, 0.08)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
            background: "#FCFBF9",
            flexShrink: 0,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
            {headerMark}
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 760, color: "#151310", lineHeight: 1.15 }}>
                {title}
              </div>
              <div style={{ fontSize: 10, fontWeight: 560, color: "#78716c", marginTop: 1 }}>
                {subtitle}
              </div>
            </div>
          </div>
          <span
            style={{
              padding: "3px 8px",
              borderRadius: 999,
              background: badgeBg,
              color: badgeColor,
              fontSize: 9.5,
              fontWeight: 760,
              letterSpacing: "0.04em",
              textTransform: "uppercase",
              whiteSpace: "nowrap",
            }}
          >
            {badge}
          </span>
        </div>

        {/* Chat Thread Body */}
        <div
          style={{
            flex: 1,
            padding: "10px 12px 8px",
            display: "flex",
            flexDirection: "column",
            gap: 8,
            overflow: "hidden",
            background: "#FAF9F6",
          }}
        >
          {sent ? (
            <div
              style={{
                alignSelf: "flex-end",
                maxWidth: "90%",
                padding: "8px 11px",
                borderRadius: "14px 14px 4px 14px",
                background: "#171412",
                color: "#F9F7F4",
                fontSize: 10.8,
                lineHeight: 1.38,
                fontWeight: 520,
              }}
            >
              {PROMPT_TEXT}
            </div>
          ) : (
            <div
              style={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
                opacity: 0.55,
              }}
            >
              {headerMark}
              <span style={{ fontSize: 11, fontWeight: 620, color: "#78716c" }}>
                Ask about USD → INR payouts
              </span>
            </div>
          )}

          {sent ? children : null}
        </div>

        {/* Mobile Chat Composer */}
        <div
          style={{
            padding: "8px 10px 12px",
            borderTop: "1px solid rgba(21, 19, 16, 0.08)",
            background: "#FFFFFF",
            flexShrink: 0,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 7,
              minHeight: 38,
              padding: "5px 6px 5px 11px",
              borderRadius: 18,
              border: "1px solid rgba(21, 19, 16, 0.14)",
              background: "#FAF8F4",
            }}
          >
            <div
              style={{
                flex: 1,
                fontSize: 10.2,
                lineHeight: 1.32,
                color: composerText ? "#151310" : "#a8a29e",
                fontWeight: composerText ? 540 : 480,
                maxHeight: 28,
                overflow: "hidden",
              }}
            >
              {composerText || "Ask a follow-up…"}
              {caretOn ? (
                <span
                  style={{
                    display: "inline-block",
                    width: 1.5,
                    height: 11,
                    background: "#ea580c",
                    marginLeft: 1,
                    verticalAlign: "middle",
                  }}
                />
              ) : null}
            </div>

            <div style={{ position: "relative", width: 26, height: 26, flexShrink: 0 }}>
              {sendRipple > 0 ? (
                <div
                  style={{
                    position: "absolute",
                    inset: -8,
                    borderRadius: "50%",
                    border: "2px solid #ea580c",
                    opacity: 1 - sendRipple,
                    transform: `scale(${0.65 + sendRipple * 0.9})`,
                  }}
                />
              ) : null}
              <div
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: "50%",
                  background: composerText ? "#151310" : "#d6d3d1",
                  color: "#ffffff",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  transform: `scale(${1 - sendPressed * 0.16})`,
                }}
              >
                <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
                  <path
                    d="M8 12.5V3.5M8 3.5L4.2 7.3M8 3.5L11.8 7.3"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
            </div>
          </div>
        </div>

        {/* Animated Touch / Cursor Clicking Send */}
        {cursorOpacity > 0.01 ? (
          <div
            style={{
              position: "absolute",
              left: cursorX,
              top: cursorY,
              opacity: cursorOpacity,
              pointerEvents: "none",
              zIndex: 20,
              transform: `scale(${1 - sendPressed * 0.14})`,
              filter: "drop-shadow(0 4px 8px rgba(0,0,0,0.32))",
            }}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
              <path
                d="M5.5 3.5L18.5 11.2L12.6 12.9L10.3 18.8L5.5 3.5Z"
                fill="#151310"
                stroke="#ffffff"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/* ─────────────────────────── phone content panels ─────────────────────────── */

function GenericAiPhone({ frame, fps }: { frame: number; fps: number }) {
  const thinking = frame >= 138 && frame < 164;
  const answerReady = frame >= 164;
  const answerFade = interpolate(frame, [164, 184], [0, 1], clampOpts);

  const errorTags = [
    { start: 212, text: "Stale FX rate guessed (~₹83/USD)" },
    { start: 228, text: "PayPal / SWIFT loses ~$220+ on $5K" },
    { start: 244, text: "Wise Personal breaks export e-FIRA" },
    { start: 260, text: "Missed DashX (0.35%) & PayGlocal" },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, flex: 1 }}>
      {thinking ? (
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            padding: "7px 10px",
            borderRadius: 12,
            background: "#FFFFFF",
            border: "1px solid rgba(21, 19, 16, 0.08)",
            width: "fit-content",
            fontSize: 10.5,
            color: "#78716c",
          }}
        >
          <SpinnerGlyph color="#78716c" frame={frame} />
          <span>Thinking from training memory…</span>
        </div>
      ) : null}

      {answerReady ? (
        <div
          style={{
            opacity: answerFade,
            transform: `translateY(${(1 - answerFade) * 8}px)`,
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          <div
            style={{
              padding: "10px 11px",
              borderRadius: "4px 14px 14px 14px",
              background: "#FFFFFF",
              border: "1px solid rgba(220, 38, 38, 0.22)",
              fontSize: 10.6,
              lineHeight: 1.44,
              color: "#292524",
              display: "flex",
              flexDirection: "column",
              gap: 6,
            }}
          >
            <div style={{ fontWeight: 650 }}>
              For receiving $5,000 USD in India, here are the top options:
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <ProviderTile src="/brand/providers/paypal.webp" label="PayPal" />
              <span>
                <strong>PayPal</strong> — easiest setup (~4.4% fee, ~₹83/USD)
              </span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <ProviderTile src="/brand/providers/wise.png" label="Wise" />
              <span>
                <strong>Wise Personal</strong> — ~0.4% fee, automatic free FIRC
              </span>
            </div>
            <div style={{ color: "#57534e", fontSize: 10 }}>
              Or request a standard SWIFT wire directly to your Indian bank.
            </div>
          </div>

          {/* Crisp Red Audit Flags exposing why ChatGPT/Claude failed */}
          <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
            {errorTags.map((err) => {
              const pop = spring({
                fps,
                frame: Math.max(0, frame - err.start),
                config: { damping: 16, stiffness: 200 },
              });
              if (frame < err.start) return null;
              return (
                <div
                  key={err.text}
                  style={{
                    opacity: pop,
                    transform: `translateY(${(1 - pop) * 6}px) scale(${0.96 + pop * 0.04})`,
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "5px 9px",
                    borderRadius: 9,
                    background: "#FEF2F2",
                    border: "1px solid #FECACA",
                    color: "#B91C1C",
                    fontSize: 10,
                    fontWeight: 680,
                  }}
                >
                  <CrossGlyph color="#dc2626" size={13} />
                  <span>{err.text}</span>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function MetabolicPhone({ frame, fps }: { frame: number; fps: number }) {
  const steps = [
    { start: 140, done: 168, label: "Querying 300+ verified providers" },
    { start: 164, done: 192, label: "Reading USD → INR fee schedules" },
    { start: 188, done: 214, label: "Checking e-FIRA & 18% GST rules" },
  ];

  const showAnswer = frame >= 218;
  const rows = [
    {
      start: 224,
      rank: "#1 BEST",
      name: "DashX",
      logo: "/brand/providers/dashx.webp",
      fee: "0.35% flat · $17.50",
      meta: "0% GST · Free e-FIRA · <24h",
      highlight: true,
    },
    {
      start: 242,
      rank: "#2 FLAT",
      name: "PayGlocal",
      logo: "/brand/providers/payglocal.webp",
      fee: "$18 + GST · $21.24",
      meta: "Auto FIRA · <24h settlement",
      highlight: false,
    },
    {
      start: 260,
      rank: "#3 ALL-IN",
      name: "Infinity",
      logo: "/brand/providers/infinity.webp",
      fee: "0.50% incl. · $25.00",
      meta: "GST incl. · Free FIRA · 1–2d",
      highlight: false,
    },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 7, flex: 1 }}>
      {/* Live Thinking Trace */}
      {frame >= 138 ? (
        <div
          style={{
            padding: showAnswer ? "6px 9px" : "8px 10px",
            borderRadius: 12,
            background: showAnswer ? "#EFF6FF" : "#FFFFFF",
            border: "1px solid rgba(37, 99, 235, 0.22)",
            display: "flex",
            flexDirection: "column",
            gap: 5,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              fontSize: 9.8,
              fontWeight: 740,
              color: "#1D4ED8",
            }}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
              {showAnswer ? <CheckGlyph color="#2563eb" size={12} /> : <SpinnerGlyph color="#2563eb" frame={frame} />}
              {showAnswer ? "Verified 300+ rails · Published schedules" : "Metabolic thinking…"}
            </span>
            <span style={{ fontFamily: FONT_MONO, fontSize: 9, opacity: 0.78 }}>LIVE</span>
          </div>

          {!showAnswer ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              {steps.map((s) => {
                if (frame < s.start) return null;
                const isDone = frame >= s.done;
                const alpha = interpolate(frame, [s.start, s.start + 10], [0, 1], clampOpts);
                return (
                  <div
                    key={s.label}
                    style={{
                      opacity: alpha,
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      fontSize: 10,
                      color: isDone ? "#1e3a8a" : "#475569",
                      fontWeight: isDone ? 620 : 520,
                    }}
                  >
                    {isDone ? <CheckGlyph color="#16a34a" size={11} /> : <SpinnerGlyph color="#2563eb" frame={frame} size={11} />}
                    <span>{s.label}</span>
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Verified Ranked Providers */}
      {showAnswer ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {rows.map((item) => {
            if (frame < item.start) return null;
            const pop = spring({
              fps,
              frame: Math.max(0, frame - item.start),
              config: { damping: 17, stiffness: 180 },
            });
            return (
              <div
                key={item.name}
                style={{
                  opacity: pop,
                  transform: `translateY(${(1 - pop) * 8}px)`,
                  padding: "8px 10px",
                  borderRadius: 12,
                  background: item.highlight ? "linear-gradient(135deg, #FFFFFF 0%, #F0FDF4 100%)" : "#FFFFFF",
                  border: item.highlight ? "1.4px solid #86EFAC" : "1px solid rgba(21, 19, 16, 0.1)",
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <ProviderTile src={item.logo} label={item.name} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 4 }}>
                    <strong style={{ fontSize: 11.4, color: "#151310" }}>{item.name}</strong>
                    <span
                      style={{
                        fontFamily: FONT_MONO,
                        fontSize: 10.2,
                        fontWeight: 760,
                        color: item.highlight ? "#15803d" : "#292524",
                      }}
                    >
                      {item.fee}
                    </span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 2 }}>
                    <span style={{ fontSize: 9.5, color: "#57534e" }}>{item.meta}</span>
                    {item.highlight ? (
                      <span
                        style={{
                          padding: "1px 6px",
                          borderRadius: 999,
                          background: "#15803d",
                          color: "#ffffff",
                          fontSize: 8.5,
                          fontWeight: 780,
                        }}
                      >
                        {item.rank}
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}

          {frame >= 280 ? (
            <div
              style={{
                opacity: interpolate(frame, [280, 296], [0, 1], clampOpts),
                padding: "7px 10px",
                borderRadius: 10,
                background: "#ECFDF5",
                border: "1px solid #A7F3D0",
                display: "flex",
                alignItems: "center",
                gap: 6,
                fontSize: 9.8,
                fontWeight: 680,
                color: "#065F46",
              }}
            >
              <CheckGlyph color="#059669" size={13} />
              <span>Saves ~$200+ on $5,000 vs PayPal / SWIFT</span>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function UltronPhone({ frame, fps }: { frame: number; fps: number }) {
  const steps = [
    { start: 150, done: 186, icon: "reddit", label: "Scanning r/developersIndia & r/freelanceIndia" },
    { start: 180, done: 214, icon: "shield", label: "Auditing RBI PA-CB & FEMA compliance" },
    { start: 208, done: 240, icon: "alert", label: "Checking fund-hold & outage reports" },
    { start: 234, done: 264, icon: "doc", label: "Verifying break-even & P0802 / LUT" },
  ];

  const showReport = frame >= 268;
  const findings = [
    {
      start: 274,
      tone: "ok" as const,
      title: "Break-even alert ($6,100)",
      body: "DashX ($17.50) wins at $5K. Above $6,100, flat-fee PayGlocal ($21.24) overtakes 0.35%.",
    },
    {
      start: 296,
      tone: "warn" as const,
      title: "Reddit & FEMA traps caught",
      body: "Wise Personal triggers B2B e-FIRA gaps; Dodo Payments discontinued INR payouts.",
    },
    {
      start: 318,
      tone: "info" as const,
      title: "Zero-hold compliance checklist",
      body: "Attach US invoice + RBI purpose code P0802 + GST LUT → 24h AD-I bank credit.",
    },
  ];

  const sources = ["r/developersIndia", "dashx.xyz", "payglocal.in", "rbi.org.in"];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 7, flex: 1 }}>
      {/* Ultron Multi-Agent Deep Scan Trace */}
      {frame >= 146 ? (
        <div
          style={{
            padding: showReport ? "6px 9px" : "8px 10px",
            borderRadius: 12,
            background: showReport ? "#FFF1F2" : "#181315",
            border: showReport ? "1px solid rgba(225, 29, 72, 0.28)" : "1px solid rgba(255, 31, 58, 0.36)",
            display: "flex",
            flexDirection: "column",
            gap: 5,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              fontSize: 9.8,
              fontWeight: 760,
              color: showReport ? "#BE123C" : "#FF5A6A",
            }}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
              {showReport ? <CheckGlyph color="#e11d48" size={12} /> : <SpinnerGlyph color="#ff2940" frame={frame} />}
              {showReport ? "Deep audit · 4 sources cross-checked" : "Ultron investigating…"}
            </span>
            <span style={{ fontFamily: FONT_MONO, fontSize: 8.8, opacity: 0.85 }}>ULTRON</span>
          </div>

          {!showReport ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 4.5 }}>
              {steps.map((s) => {
                if (frame < s.start) return null;
                const isDone = frame >= s.done;
                const alpha = interpolate(frame, [s.start, s.start + 10], [0, 1], clampOpts);
                return (
                  <div
                    key={s.label}
                    style={{
                      opacity: alpha,
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      fontSize: 9.7,
                      color: isDone ? "#FFE4E6" : "#CBD5E1",
                      fontWeight: isDone ? 620 : 500,
                    }}
                  >
                    {s.icon === "reddit" ? (
                      <RedditGlyph size={12} />
                    ) : isDone ? (
                      <CheckGlyph color="#4ade80" size={11} />
                    ) : (
                      <SpinnerGlyph color="#ff4d63" frame={frame} size={11} />
                    )}
                    <span style={{ flex: 1 }}>{s.label}</span>
                    {s.icon === "reddit" && isDone ? <CheckGlyph color="#4ade80" size={11} /> : null}
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Ultron Deep Investigation Verdict Cards */}
      {showReport ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {findings.map((f) => {
            if (frame < f.start) return null;
            const pop = spring({
              fps,
              frame: Math.max(0, frame - f.start),
              config: { damping: 17, stiffness: 185 },
            });
            const palette =
              f.tone === "ok"
                ? { bg: "#F0FDF4", border: "#BBF7D0", title: "#166534" }
                : f.tone === "warn"
                  ? { bg: "#FFF7ED", border: "#FED7AA", title: "#C2410C" }
                  : { bg: "#FFFFFF", border: "rgba(21,19,16,0.1)", title: "#151310" };
            return (
              <div
                key={f.title}
                style={{
                  opacity: pop,
                  transform: `translateY(${(1 - pop) * 8}px)`,
                  padding: "7px 10px",
                  borderRadius: 11,
                  background: palette.bg,
                  border: `1px solid ${palette.border}`,
                  display: "flex",
                  flexDirection: "column",
                  gap: 2,
                }}
              >
                <strong style={{ fontSize: 10.4, color: palette.title, fontWeight: 740 }}>{f.title}</strong>
                <span style={{ fontSize: 9.6, color: "#44403c", lineHeight: 1.38 }}>{f.body}</span>
              </div>
            );
          })}

          {frame >= 338 ? (
            <div
              style={{
                opacity: interpolate(frame, [338, 354], [0, 1], clampOpts),
                display: "flex",
                flexWrap: "wrap",
                gap: 4,
                marginTop: 1,
              }}
            >
              {sources.map((src) => (
                <span
                  key={src}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 4,
                    padding: "2px 7px",
                    borderRadius: 999,
                    background: "#FFFFFF",
                    border: "1px solid rgba(21,19,16,0.11)",
                    fontSize: 8.8,
                    fontFamily: FONT_MONO,
                    fontWeight: 620,
                    color: "#57534e",
                  }}
                >
                  {src.startsWith("r/") ? <RedditGlyph size={9} /> : null}
                  {src}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/* ─────────────────────────── timing helper shared by desktop & mobile ─────────────────────────── */

function useTimeline(frame: number) {
  const typedChars = Math.round(
    interpolate(frame, [34, 114], [0, PROMPT_TEXT.length], {
      ...clampOpts,
      easing: Easing.linear,
    }),
  );
  const sent = frame >= 134;
  const cursorProgress = interpolate(frame, [106, 144], [0, 1], {
    ...clampOpts,
    easing: Easing.out(Easing.cubic),
  });
  const sendPressed =
    frame >= 126 && frame <= 136
      ? interpolate(frame, [126, 131, 136], [0, 1, 0], clampOpts)
      : 0;
  const sendRipple =
    frame >= 129 && frame <= 146 ? interpolate(frame, [129, 146], [0, 1], clampOpts) : 0;
  const showCursor = frame >= 106 && frame <= 146;
  const loopFade = interpolate(frame, [492, 510], [1, 0], clampOpts);

  return { typedChars, sent, cursorProgress, sendPressed, sendRipple, showCursor, loopFade };
}

/* ─────────────────────────── main 1360x760 YC desktop Remotion composition ─────────────────────────── */

export function MetabolicComparisonVideo() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { typedChars, sent, cursorProgress, sendPressed, sendRipple, showCursor, loopFade } =
    useTimeline(frame);

  const phone1In = spring({ fps, frame, config: { damping: 18, stiffness: 120 } });
  const phone2In = spring({ fps, frame: Math.max(0, frame - 7), config: { damping: 18, stiffness: 120 } });
  const phone3In = spring({ fps, frame: Math.max(0, frame - 14), config: { damping: 18, stiffness: 120 } });
  const footerIn = spring({ fps, frame: Math.max(0, frame - 365), config: { damping: 18, stiffness: 140 } });

  const stageStyle: CSSProperties = {
    background: "linear-gradient(180deg, #FDFBF7 0%, #F4EFE6 100%)",
    backgroundImage:
      "radial-gradient(rgba(21, 19, 16, 0.085) 1px, transparent 1px), linear-gradient(180deg, #FDFBF7 0%, #F4EFE6 100%)",
    backgroundSize: "22px 22px, 100% 100%",
    fontFamily: FONT_SANS,
    padding: "22px 28px 20px",
    display: "flex",
    flexDirection: "column",
    justifyContent: "space-between",
    boxSizing: "border-box",
    opacity: loopFade,
  };

  return (
    <AbsoluteFill style={stageStyle}>
      {/* Top 2-Section Zone Labels */}
      <div style={{ display: "grid", gridTemplateColumns: "392px 1fr", gap: 22, alignItems: "center" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "8px 16px",
            borderRadius: 999,
            background: "rgba(255, 255, 255, 0.85)",
            border: "1px solid rgba(21, 19, 16, 0.1)",
          }}
        >
          <span style={{ fontSize: 12, fontWeight: 760, letterSpacing: "0.06em", textTransform: "uppercase", color: "#57534e" }}>
            Section 1 · Generic AI
          </span>
          <span style={{ fontSize: 11.5, fontWeight: 620, color: "#a8a29e" }}>ChatGPT / Claude</span>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "8px 18px",
            borderRadius: 999,
            background: "#151310",
            color: "#FFFFFF",
          }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12, fontWeight: 760, letterSpacing: "0.06em", textTransform: "uppercase" }}>
            <span style={{ width: 7, height: 7, borderRadius: "50%", background: "#ea580c" }} />
            Section 2 · Railor Intelligence
          </span>
          <span style={{ fontSize: 11.5, fontWeight: 600, color: "#d6d3d1" }}>
            Metabolic (Verified) &nbsp;→&nbsp; Metabolic Ultron (Deep Audit)
          </span>
        </div>
      </div>

      {/* 3 Synchronized Mobile Phones */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "392px 1fr",
          gap: 22,
          alignItems: "center",
          marginTop: 12,
        }}
      >
        {/* Left Zone: ChatGPT / Claude Phone */}
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            padding: "12px 10px",
            borderRadius: 34,
            background: "rgba(255, 255, 255, 0.55)",
            border: "1px solid rgba(21, 19, 16, 0.08)",
            opacity: phone1In,
            transform: `translateY(${(1 - phone1In) * 26}px)`,
          }}
        >
          <MobileChatFrame
            title="ChatGPT / Claude"
            subtitle="General-purpose LLM"
            badge="No live rails"
            badgeBg="#F5F5F4"
            badgeColor="#78716C"
            accentBorder="rgba(21, 19, 16, 0.1)"
            headerMark={<GenericAiMark size={26} />}
            typedChars={typedChars}
            sent={sent}
            sendPressed={sendPressed}
            sendRipple={sendRipple}
            showCursor={showCursor}
            cursorProgress={cursorProgress}
          >
            <GenericAiPhone frame={frame} fps={fps} />
          </MobileChatFrame>
        </div>

        {/* Right Zone: Metabolic + Metabolic Ultron Phones Side-by-Side */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 14,
            padding: "12px 18px",
            borderRadius: 34,
            background: "linear-gradient(135deg, rgba(239, 246, 255, 0.65) 0%, rgba(255, 255, 255, 0.85) 50%, rgba(255, 241, 242, 0.68) 100%)",
            border: "1px solid rgba(21, 19, 16, 0.1)",
          }}
        >
          <div style={{ opacity: phone2In, transform: `translateY(${(1 - phone2In) * 26}px)` }}>
            <MobileChatFrame
              title="Metabolic"
              subtitle="Live verified pricing"
              badge="Verified"
              badgeBg="#DBEAFE"
              badgeColor="#1D4ED8"
              accentBorder="rgba(37, 99, 235, 0.28)"
              headerMark={<MetabolicOrbMark size={26} ultron={false} />}
              typedChars={typedChars}
              sent={sent}
              sendPressed={sendPressed}
              sendRipple={sendRipple}
              showCursor={false}
              cursorProgress={cursorProgress}
            >
              <MetabolicPhone frame={frame} fps={fps} />
            </MobileChatFrame>
          </div>

          {/* Animated Escalation Arrow between Metabolic & Ultron */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 6,
              width: 46,
              flexShrink: 0,
              opacity: interpolate(frame, [145, 165], [0.35, 1], clampOpts),
            }}
          >
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: "50%",
                background: frame >= 150 ? "#151310" : "#ffffff",
                border: frame >= 150 ? "1.5px solid #e11d48" : "1px solid rgba(21,19,16,0.12)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: frame >= 150 ? "#ff4d63" : "#78716c",
                boxShadow: frame >= 150 ? "0 8px 20px -8px rgba(225,29,72,0.5)" : "none",
              }}
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <span
              style={{
                fontSize: 8.5,
                fontWeight: 780,
                letterSpacing: "0.06em",
                textTransform: "uppercase",
                color: "#9f1239",
                textAlign: "center",
                lineHeight: 1.2,
              }}
            >
              Deep
              <br />
              Audit
            </span>
          </div>

          <div style={{ opacity: phone3In, transform: `translateY(${(1 - phone3In) * 26}px)` }}>
            <MobileChatFrame
              title="Metabolic Ultron"
              subtitle="Reddit · RBI · Compliance"
              badge="Ultron"
              badgeBg="#FFE4E6"
              badgeColor="#BE123C"
              accentBorder="rgba(225, 29, 72, 0.34)"
              headerMark={<MetabolicOrbMark size={26} ultron />}
              typedChars={typedChars}
              sent={sent}
              sendPressed={sendPressed}
              sendRipple={sendRipple}
              showCursor={false}
              cursorProgress={cursorProgress}
            >
              <UltronPhone frame={frame} fps={fps} />
            </MobileChatFrame>
          </div>
        </div>
      </div>

      {/* Bottom Executive Verdict Strip */}
      <div
        style={{
          marginTop: 10,
          opacity: frame >= 365 ? footerIn : 0,
          transform: `translateY(${(1 - (frame >= 365 ? footerIn : 0)) * 12}px)`,
          display: "grid",
          gridTemplateColumns: "392px 1fr",
          gap: 22,
        }}
      >
        <div
          style={{
            padding: "10px 16px",
            borderRadius: 14,
            background: "#FEF2F2",
            border: "1px solid #FECACA",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            fontSize: 12.5,
            fontWeight: 700,
            color: "#991B1B",
            fontFamily: FONT_DISPLAY,
          }}
        >
          <CrossGlyph color="#dc2626" size={15} />
          Guesses stale rates &amp; misses export compliance
        </div>

        <div
          style={{
            padding: "10px 18px",
            borderRadius: 14,
            background: "#151310",
            color: "#FFFFFF",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            fontSize: 12.5,
            fontWeight: 660,
            fontFamily: FONT_DISPLAY,
          }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
            <CheckGlyph color="#4ade80" size={15} />
            Metabolic ranks verified fees (0.35% DashX)
          </span>
          <span
            style={{
              width: 1,
              height: 16,
              background: "rgba(255, 255, 255, 0.22)",
              flexShrink: 0,
            }}
          />
          <span style={{ display: "inline-flex", alignItems: "center", gap: 7, color: "#FDA4AF" }}>
            <RedditGlyph size={14} />
            Ultron catches Reddit holds, FEMA &amp; $6.1K break-even
          </span>
        </div>
      </div>
    </AbsoluteFill>
  );
}

/* ─────────────────────────── mobile single-phone 420x690 composition ─────────────────────────── */

export function SinglePhoneComparisonVideo({ phone }: { phone: "generic" | "metabolic" | "ultron" }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { typedChars, sent, cursorProgress, sendPressed, sendRipple, showCursor, loopFade } =
    useTimeline(frame);

  return (
    <AbsoluteFill
      style={{
        background: "linear-gradient(180deg, #FDFBF7 0%, #F4EFE6 100%)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
        opacity: loopFade,
        fontFamily: FONT_SANS,
      }}
    >
      {phone === "generic" ? (
        <MobileChatFrame
          title="ChatGPT / Claude"
          subtitle="General-purpose LLM"
          badge="No live rails"
          badgeBg="#F5F5F4"
          badgeColor="#78716C"
          accentBorder="rgba(21, 19, 16, 0.1)"
          headerMark={<GenericAiMark size={26} />}
          typedChars={typedChars}
          sent={sent}
          sendPressed={sendPressed}
          sendRipple={sendRipple}
          showCursor={showCursor}
          cursorProgress={cursorProgress}
        >
          <GenericAiPhone frame={frame} fps={fps} />
        </MobileChatFrame>
      ) : phone === "metabolic" ? (
        <MobileChatFrame
          title="Metabolic"
          subtitle="Live verified pricing"
          badge="Verified"
          badgeBg="#DBEAFE"
          badgeColor="#1D4ED8"
          accentBorder="rgba(37, 99, 235, 0.28)"
          headerMark={<MetabolicOrbMark size={26} ultron={false} />}
          typedChars={typedChars}
          sent={sent}
          sendPressed={sendPressed}
          sendRipple={sendRipple}
          showCursor={showCursor}
          cursorProgress={cursorProgress}
        >
          <MetabolicPhone frame={frame} fps={fps} />
        </MobileChatFrame>
      ) : (
        <MobileChatFrame
          title="Metabolic Ultron"
          subtitle="Reddit · RBI · Compliance"
          badge="Ultron"
          badgeBg="#FFE4E6"
          badgeColor="#BE123C"
          accentBorder="rgba(225, 29, 72, 0.34)"
          headerMark={<MetabolicOrbMark size={26} ultron />}
          typedChars={typedChars}
          sent={sent}
          sendPressed={sendPressed}
          sendRipple={sendRipple}
          showCursor={showCursor}
          cursorProgress={cursorProgress}
        >
          <UltronPhone frame={frame} fps={fps} />
        </MobileChatFrame>
      )}
    </AbsoluteFill>
  );
}
