"use client";

import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Landmark } from "lucide-react";
import { Flag } from "@railor/ui";
import { ProviderLogo } from "../../app/provider-logo";
import { CARD_VIDEO } from "./one-place-timing";

/**
 * The two animated cards in "Everything in one place". No prices are drawn:
 * amounts are shown as bars, so nothing here can go out of date. The API card
 * mirrors /v1/prices and the `eligibility` field of /v1/corridors/search.
 */
const SANS = "var(--font-sans, 'Inter', -apple-system, 'Segoe UI', sans-serif)";
const MONO = "var(--font-mono, ui-monospace, 'SFMono-Regular', monospace)";
const INK = "#16130f";
const MUTED = "#7d766b";
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/* ───────────────────────────── providers ───────────────────────────── */

const ROWS = [
  ["wise", "remitly", "western-union", "revolut", "paypal", "payoneer", "moneygram", "xe"],
  ["airwallex", "nium", "thunes", "rapyd", "stripe", "dlocal", "currencycloud", "banking-circle"],
  ["razorpay", "cashfree", "skydo", "xflow", "briskpe", "payglocal", "infinity", "dashx"],
  ["circle", "bridge", "bvnk", "bitso", "transak", "moonpay", "lemfi", "nala"],
] as const;

const TILE = 54;
const GAP = 10;
const ROW_WIDTH = ROWS[0].length * (TILE + GAP);
/** Each kind with one well-known example mark; banks get the building. */
const KINDS = [
  ["Banks", null],
  ["Transfer apps", "wise"],
  ["Payment platforms", "paypal"],
  ["Stablecoin rails", "circle"],
] as const;

export function ProvidersVideo({ count }: { count: number }) {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const loop = frame / durationInFrames;
  const counted = Math.round(interpolate(frame, [6, 66], [0, count], { ...clamp, easing: (t) => 1 - Math.pow(1 - t, 3) }));
  const badge = spring({ frame, fps, config: { damping: 18, stiffness: 120 } });

  return (
    <AbsoluteFill style={{ fontFamily: SANS, overflow: "hidden" }}>
      <div style={{ position: "absolute", inset: "6px 0 0", display: "grid", alignContent: "start", gap: GAP }}>
        {ROWS.map((row, r) => {
          // Each row travels exactly one set of logos per loop, so it never jumps.
          const shift = (r % 2 ? loop - 1 : -loop) * ROW_WIDTH;
          return (
            <div key={r} style={{ display: "flex", gap: GAP, width: "max-content", transform: `translateX(${shift - r * 18}px)` }}>
              {[...row, ...row, ...row].map((slug, i) => (
                <span key={`${slug}-${i}`} style={{ display: "grid", width: TILE, height: TILE, placeItems: "center", borderRadius: 16, background: "#fff", boxShadow: "0 0 0 1px rgb(21 19 16 / .07), 0 10px 18px -14px rgb(21 19 16 / .45)" }}>
                  <ProviderLogo slug={slug} name={slug} size={37} loading="eager" localOnly />
                </span>
              ))}
            </div>
          );
        })}
      </div>

      <AbsoluteFill style={{ background: "radial-gradient(48% 40% at 50% 41%, rgb(255 254 251 / .96) 40%, rgb(255 254 251 / 0) 100%)" }} />
      <AbsoluteFill style={{ background: "linear-gradient(90deg, #fffefb 0%, rgb(255 254 251 / 0) 14%, rgb(255 254 251 / 0) 86%, #fffefb 100%)" }} />

      <div style={{ position: "absolute", left: "50%", top: 130, transform: `translate(-50%, -50%) scale(${0.86 + 0.14 * badge})`, display: "grid", justifyItems: "center", padding: "16px 34px 18px", borderRadius: 26, background: INK, color: "#fff", boxShadow: "0 30px 50px -24px rgb(21 19 16 / .65)" }}>
        <span style={{ fontSize: 62, fontWeight: 750, letterSpacing: "-0.045em", lineHeight: 1, fontVariantNumeric: "tabular-nums" }}>{counted}+</span>
        <span style={{ marginTop: 4, color: "rgb(255 255 255 / .72)", fontSize: 15, fontWeight: 600 }}>providers tracked</span>
      </div>

      <div style={{ position: "absolute", left: "50%", bottom: 18, transform: "translateX(-50%)", display: "grid", gridTemplateColumns: "repeat(2, max-content)", justifyItems: "stretch", gap: 8, textAlign: "center", whiteSpace: "nowrap" }}>
        {KINDS.map(([kind, slug], i) => {
          const enter = spring({ frame: frame - 54 - i * 8, fps, config: { damping: 200 } });
          return (
            <span key={kind} style={{ opacity: enter, transform: `translateY(${(1 - enter) * 12}px)`, display: "inline-flex", alignItems: "center", gap: 8, padding: "6px 14px 6px 8px", borderRadius: 999, background: "#fff", color: INK, fontSize: 15, fontWeight: 650, boxShadow: "0 0 0 1px rgb(21 19 16 / .09), 0 8px 16px -12px rgb(21 19 16 / .4)" }}>
              {slug ? (
                <ProviderLogo slug={slug} name={kind} size={22} loading="eager" localOnly />
              ) : (
                <span style={{ display: "grid", width: 22, height: 22, placeItems: "center", borderRadius: 7, background: INK, color: "#fff" }}><Landmark size={13} aria-hidden /></span>
              )}
              {kind}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
}

/* ───────────────────────────── one API ───────────────────────────── */

const ROUTES = [
  { code: "INR", country: "IN" },
  { code: "PHP", country: "PH" },
  { code: "MXN", country: "MX" },
  { code: "EUR", country: "EU" },
] as const;
/** Named companies only ever show as supported; the "no" case stays unnamed, so nothing is claimed about anyone. */
const ANSWERS = [["wise", "Wise"], ["remitly", "Remitly"], ["western-union", "Western Union"], [null, "Another provider"]] as const;
/** How long each currency stays on screen. */
const BEAT = CARD_VIDEO.api.frames / ROUTES.length;

export function ApiVideo({ currencyCount }: { currencyCount: number }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const index = Math.floor(frame / BEAT) % ROUTES.length;
  const local = frame % BEAT;
  const route = ROUTES[index]!;
  const typed = route.code.slice(0, Math.round(interpolate(local, [2, 14], [0, 3], clamp)));
  const leaving = interpolate(local, [BEAT - 8, BEAT - 1], [1, 0], clamp);
  const status = spring({ frame: local - 18, fps, config: { damping: 200 } });
  const ok = { opacity: status, padding: "0 8px", borderRadius: 999, background: "rgb(74 222 128 / .16)", color: "#7ee2a8", fontSize: 11.5, fontWeight: 700 };
  const call = { display: "flex", alignItems: "center", justifyContent: "space-between" } as const;
  const value = { color: "#ffd28a" };

  return (
    <AbsoluteFill style={{ fontFamily: SANS, padding: "0 20px" }}>
      {/* The two requests: what it costs, and who can do it */}
      <div style={{ marginTop: 2, padding: "10px 16px", borderRadius: 16, background: "#15110e", color: "#e9e2d8", fontFamily: MONO, fontSize: 13.5, lineHeight: 1.6, boxShadow: "0 28px 44px -28px rgb(21 19 16 / .7)", textAlign: "left" }}>
        <div style={call}>
          <span><b style={{ color: "#ff9b73" }}>POST</b> /v1/prices</span>
          <span style={ok}>200 OK</span>
        </div>
        <div style={call}>
          <span><b style={{ color: "#ff9b73" }}>POST</b> /v1/corridors/search</span>
          <span style={ok}>200 OK</span>
        </div>
        <div style={{ whiteSpace: "nowrap" }}>
          destination_currency: <span style={value}>&quot;{typed}</span>
          {local < 16 && Math.floor(local / 4) % 2 === 0 ? <span style={{ color: "#ff9b73" }}>▍</span> : null}
          <span style={value}>&quot;</span>
        </div>
      </div>

      {/* The answer: a price (drawn as a bar) and the eligibility verdict */}
      <div style={{ display: "grid", gap: 6, marginTop: 10 }}>
        {ANSWERS.map(([slug, name], i) => {
          const enter = spring({ frame: local - 20 - i * 6, fps, config: { damping: 22, stiffness: 150 } });
          return (
            <div key={name} style={{ opacity: enter * leaving, transform: `translateY(${(1 - enter) * 16}px)`, display: "flex", alignItems: "center", gap: 10, height: 40, padding: "0 12px", borderRadius: 13, background: "#fff", boxShadow: "0 0 0 1px rgb(21 19 16 / .07), 0 12px 20px -16px rgb(21 19 16 / .5)" }}>
              {slug ? <ProviderLogo slug={slug} name={name} size={26} loading="eager" localOnly /> : <span style={{ width: 26, height: 26, borderRadius: 8, background: "#ece7dd" }} />}
              <span style={{ flex: 1, color: slug ? INK : MUTED, fontSize: 14.5, fontWeight: 650, textAlign: "left" }}>{name}</span>
              {slug ? <span style={{ width: 54 - i * 9, height: 8, borderRadius: 8, background: i ? "#e9e4da" : "#cdeeda" }} /> : null}
              <span style={{ padding: "3px 9px", borderRadius: 999, background: slug ? "#e2f4e8" : "#f0ece4", color: slug ? "#17703a" : MUTED, fontSize: 12, fontWeight: 700 }}>
                {slug ? "✓ Supported" : "✕ Unavailable"}
              </span>
            </div>
          );
        })}
      </div>

      {/* Which currency, and where else it works */}
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 12, display: "grid", justifyItems: "center", gap: 8 }}>
        <div style={{ display: "flex", gap: 8 }}>
          {ROUTES.map((item, i) => (
            <span key={item.code} style={{ display: "inline-flex", alignItems: "center", gap: 7, padding: "6px 12px 6px 7px", borderRadius: 999, background: i === index ? INK : "#fff", color: i === index ? "#fff" : INK, fontSize: 14, fontWeight: 700, boxShadow: "0 0 0 1px rgb(21 19 16 / .09)" }}>
              <Flag code={item.country} size={20} round />
              {item.code}
            </span>
          ))}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, color: MUTED, fontSize: 14, fontWeight: 600 }}>
          {currencyCount} currencies · also in
          {/* eslint-disable-next-line @next/next/no-img-element -- local official technology mark */}
          <img src="/brand/technology/claude.svg" alt="Claude" style={{ width: 20, height: 20 }} />
          {/* eslint-disable-next-line @next/next/no-img-element -- local official technology mark */}
          <img src="/brand/technology/chatgpt.svg" alt="ChatGPT" style={{ width: 20, height: 20 }} />
        </div>
      </div>
    </AbsoluteFill>
  );
}
