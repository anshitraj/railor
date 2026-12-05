"use client";

import { useEffect, useId, useState } from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { Player } from "@remotion/player";
import type { AgentMode } from "../../../lib/agent/brand";

export type OrbPhase = "thinking" | "parallel" | "writing";

/**
 * Metabolic's Grok-inspired orbital slash bot mark.
 * Crisp monochrome platinum in Standard/Deep mode; incandescent crimson plasma in Ultron mode.
 */
export function MetabolicLogo({
  size = 32,
  ultron = false,
  className = "",
}: {
  size?: number;
  ultron?: boolean;
  className?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const gradId = `metabolic-grad-${uid}`;
  const slashId = `metabolic-slash-${uid}`;
  const glowId = `metabolic-glow-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={className}
      data-ultron={ultron ? "true" : "false"}
      style={{
        display: "inline-block",
        flexShrink: 0,
        filter: ultron
          ? "drop-shadow(0 0 8px rgba(220, 38, 38, 0.32))"
          : "drop-shadow(0 2px 6px rgba(21, 19, 16, 0.1))",
      }}
    >
      <defs>
        <linearGradient id={gradId} x1="4" y1="6" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          {ultron ? (
            <>
              <stop offset="0%" stopColor="#ef4444" />
              <stop offset="52%" stopColor="#dc2626" />
              <stop offset="100%" stopColor="#991b1b" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#151310" />
              <stop offset="55%" stopColor="#44403c" />
              <stop offset="100%" stopColor="#78716c" />
            </>
          )}
        </linearGradient>
        <linearGradient id={slashId} x1="8" y1="33" x2="34" y2="7" gradientUnits="userSpaceOnUse">
          {ultron ? (
            <>
              <stop offset="0%" stopColor="#991b1b" />
              <stop offset="52%" stopColor="#ef4444" />
              <stop offset="100%" stopColor="#dc2626" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#57534e" />
              <stop offset="52%" stopColor="#151310" />
              <stop offset="100%" stopColor="#e9562a" />
            </>
          )}
        </linearGradient>
        <radialGradient id={glowId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={ultron ? "rgba(239,68,68,0.18)" : "rgba(233,86,42,0.12)"} />
          <stop offset="100%" stopColor="rgba(255,255,255,0)" />
        </radialGradient>
      </defs>

      {/* Crisp light porcelain / rose capsule */}
      <rect
        x="1.5"
        y="1.5"
        width="37"
        height="37"
        rx="11"
        fill={ultron ? "#fff1f2" : "#ffffff"}
        stroke={ultron ? "rgba(220, 38, 38, 0.35)" : "rgba(21, 19, 16, 0.14)"}
        strokeWidth="1.25"
      />
      <circle cx="20" cy="20" r="14" fill={`url(#${glowId})`} />

      {/* Grok-style tilted orbital ring / crescent */}
      <path
        d="M28.6 14.3A10.2 10.2 0 1 1 25.1 10.8"
        stroke={`url(#${gradId})`}
        strokeWidth="2.9"
        strokeLinecap="round"
      />
      {/* Sweeping diagonal slash bisecting the orbital ring */}
      <path
        d="M11.2 29.6L29.8 9.8"
        stroke={`url(#${slashId})`}
        strokeWidth="3.1"
        strokeLinecap="round"
      />
      {/* Precision inner orbital arc */}
      <path
        d="M15.8 17.6A5.2 5.2 0 0 1 23.4 14.7"
        stroke={ultron ? "#dc2626" : "#44403c"}
        strokeWidth="1.35"
        strokeLinecap="round"
        opacity="0.72"
      />
      {/* Active singularity spark at slash apex */}
      <circle cx="30.4" cy="9.2" r="1.7" fill={ultron ? "#ef4444" : "#e9562a"} />
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* Remotion Siri / Jarvis Luminous Dual-Ring Orb                              */
/* -------------------------------------------------------------------------- */

type OrbInputProps = {
  ultron: boolean;
  phase: OrbPhase;
};

/**
 * Seamless 30fps Remotion composition for Metabolic's Siri/Jarvis luminous orb.
 * Renders overlapping translucent glass refraction rings that breathe and orbit
 * smoothly, turning fierce crimson plasma in Ultron mode and splitting into
 * tri-axis resonance when 3 parallel agents run simultaneously.
 */
export function MetabolicOrbComposition({ ultron, phase }: OrbInputProps) {
  const uid = useId().replace(/:/g, "");
  const auraId = `orb-aura-${uid}`;
  const coreId = `orb-core-${uid}`;
  const fillId = `orb-fill-${uid}`;
  const blurId = `orb-blur-${uid}`;
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();

  // Exact periodic phase [0, 2π) so the Remotion loop is 100% seamless.
  const t = (frame / durationInFrames) * Math.PI * 2;
  const speed = ultron ? 2 : phase === "parallel" ? 1.5 : 1;
  const a1 = t * speed;
  const a2 = -t * speed + Math.PI * 0.72;
  const a3 = t * (speed * 1.5) + Math.PI * 1.3;

  const orbitR = phase === "writing" ? 6 : phase === "parallel" ? 13 : 11;
  const r1x = 80 + Math.cos(a1) * orbitR;
  const r1y = 80 + Math.sin(a1 * 0.92) * (orbitR * 0.84);
  const r2x = 80 + Math.cos(a2) * (orbitR * 1.05);
  const r2y = 80 + Math.sin(a2) * (orbitR * 0.9);
  const r3x = 80 + Math.cos(a3) * (orbitR * 1.15);
  const r3y = 80 + Math.sin(a3) * (orbitR * 0.85);

  const pulse = 0.5 + 0.5 * Math.sin(t * (ultron ? 4 : 2));
  const coreScale = interpolate(pulse, [0, 1], [0.92, ultron ? 1.16 : 1.08]);
  const haloOpacity = interpolate(pulse, [0, 1], [ultron ? 0.52 : 0.34, ultron ? 0.85 : 0.62]);

  const primaryStroke = ultron ? "rgba(220, 38, 38, 0.88)" : "rgba(21, 19, 16, 0.72)";
  const secondaryStroke = ultron ? "rgba(239, 68, 68, 0.72)" : "rgba(233, 86, 42, 0.62)";
  const tertiaryStroke = ultron ? "rgba(220, 38, 38, 0.65)" : "rgba(124, 58, 237, 0.52)";
  const coreInner = ultron ? "#dc2626" : "#e9562a";
  const coreMid = ultron ? "rgba(239, 68, 68, 0.45)" : "rgba(233, 86, 42, 0.34)";
  const coreOuter = ultron ? "rgba(220, 38, 38, 0)" : "rgba(233, 86, 42, 0)";
  const auraColor = ultron ? "rgba(239, 68, 68, 0.28)" : "rgba(233, 86, 42, 0.22)";

  return (
    <AbsoluteFill style={{ backgroundColor: "transparent", alignItems: "center", justifyContent: "center" }}>
      <svg width="160" height="160" viewBox="0 0 160 160" fill="none">
        <defs>
          <radialGradient id={auraId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={auraColor} />
            <stop offset="55%" stopColor={ultron ? "rgba(220, 38, 38, 0.1)" : "rgba(124, 58, 237, 0.08)"} />
            <stop offset="100%" stopColor="rgba(255, 255, 255, 0)" />
          </radialGradient>
          <radialGradient id={coreId} cx="46%" cy="44%" r="54%">
            <stop offset="0%" stopColor={coreInner} />
            <stop offset="46%" stopColor={coreMid} />
            <stop offset="100%" stopColor={coreOuter} />
          </radialGradient>
          <radialGradient id={fillId} cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor={ultron ? "rgba(239, 68, 68, 0.14)" : "rgba(21, 19, 16, 0.08)"} />
            <stop offset="65%" stopColor={ultron ? "rgba(220, 38, 38, 0.06)" : "rgba(233, 86, 42, 0.05)"} />
            <stop offset="100%" stopColor="rgba(255, 255, 255, 0.02)" />
          </radialGradient>
          <filter id={blurId} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="8" />
          </filter>
        </defs>

        {/* Atmospheric halo */}
        <circle cx="80" cy="80" r="68" fill={`url(#${auraId})`} opacity={haloOpacity} filter={`url(#${blurId})`} />

        {/* Luminous intersection core */}
        <g transform={`translate(80 80) scale(${coreScale}) translate(-80 -80)`}>
          <circle cx={(r1x + r2x) / 2} cy={(r1y + r2y) / 2} r={phase === "writing" ? 30 : 25} fill={`url(#${coreId})`} filter={`url(#${blurId})`} />
        </g>

        {/* Ring A (Primary frosted translucent sphere) */}
        <circle
          cx={r1x}
          cy={r1y}
          r={38}
          fill={`url(#${fillId})`}
          stroke={primaryStroke}
          strokeWidth={ultron ? 2.8 : 2.2}
          opacity={0.92}
        />

        {/* Ring B (Counter-orbiting overlapping refraction sphere) */}
        <circle
          cx={r2x}
          cy={r2y}
          r={35}
          fill={`url(#${fillId})`}
          stroke={secondaryStroke}
          strokeWidth={ultron ? 2.5 : 2}
          opacity={0.86}
        />

        {/* Ring C (Tri-agent parallel resonance ring + 3 orbiting agent sparks) */}
        {(phase === "parallel" || ultron) && (
          <g opacity={phase === "parallel" ? 0.92 : 0.6}>
            <circle
              cx={r3x}
              cy={r3y}
              r={32}
              fill="none"
              stroke={tertiaryStroke}
              strokeWidth={1.6}
              strokeDasharray="16 10"
            />
            {[0, 1, 2].map((idx) => {
              const sparkAngle = a1 + (idx * Math.PI * 2) / 3;
              const sx = 80 + Math.cos(sparkAngle) * 44;
              const sy = 80 + Math.sin(sparkAngle) * 44;
              return (
                <circle
                  key={idx}
                  cx={sx}
                  cy={sy}
                  r={ultron ? 3.8 : 3}
                  fill={ultron ? "#dc2626" : "#151310"}
                  opacity={0.85}
                />
              );
            })}
          </g>
        )}

        {/* Specular white-hot crescent shimmer at core */}
        <circle
          cx={(r1x + r2x) / 2}
          cy={(r1y + r2y) / 2}
          r={ultron ? 11.5 : 9.5}
          fill={coreInner}
          opacity={interpolate(pulse, [0, 1], [0.55, 0.92])}
        />
      </svg>
    </AbsoluteFill>
  );
}

/* -------------------------------------------------------------------------- */
/* Remotion Parallel 3-Agent Sync Wave (shown inside parallel activity card)  */
/* -------------------------------------------------------------------------- */

type WaveInputProps = {
  ultron: boolean;
  activeCount: number;
};

export function MetabolicParallelWave({ ultron, activeCount }: WaveInputProps) {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const t = (frame / durationInFrames) * Math.PI * 2;
  const lanes = Math.max(1, Math.min(3, activeCount || 3));
  const bars = 24;

  return (
    <AbsoluteFill style={{ backgroundColor: "transparent", justifyContent: "center", padding: "0 4px" }}>
      <svg width="240" height="24" viewBox="0 0 240 24" fill="none">
        {Array.from({ length: bars }, (_, i) => {
          const x = 6 + i * 9.8;
          const wave =
            Math.sin(t * (ultron ? 3 : 2) + i * 0.42) * 0.55 +
            Math.cos(t * 2 - i * 0.28 + lanes) * 0.45;
          const h = interpolate(wave, [-1, 1], [4, ultron ? 20 : 16]);
          const y = (24 - h) / 2;
          const opacity = interpolate(wave, [-1, 1], [0.28, 0.96]);
          return (
            <rect
              key={i}
              x={x}
              y={y}
              width={4.2}
              height={h}
              rx={2.1}
              fill={ultron ? (i % 3 === 0 ? "#ef4444" : "#dc2626") : i % 3 === 0 ? "#151310" : "#8c857d"}
              opacity={opacity}
            />
          );
        })}
      </svg>
    </AbsoluteFill>
  );
}

/**
 * Client-mounted Remotion Player wrapper for the Siri/Jarvis orb with an
 * instant matching SVG fallback during SSR / static test rendering.
 */
export function MetabolicOrbPlayer({
  size = 44,
  ultron = false,
  phase = "thinking",
  className = "",
}: {
  size?: number;
  ultron?: boolean;
  phase?: OrbPhase;
  className?: string;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <span
        className={className}
        data-metabolic-orb="fallback"
        data-ultron={ultron ? "true" : "false"}
        data-phase={phase}
        style={{
          width: size,
          height: size,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        }}
        aria-hidden="true"
      >
        <svg width={size} height={size} viewBox="0 0 44 44" fill="none">
          <circle
            cx="19"
            cy="20"
            r="11"
            fill={ultron ? "rgba(239,68,68,0.14)" : "rgba(21,19,16,0.06)"}
            stroke={ultron ? "rgba(220,38,38,0.82)" : "rgba(21,19,16,0.72)"}
            strokeWidth="1.4"
          />
          <circle
            cx="25"
            cy="24"
            r="10"
            fill={ultron ? "rgba(220,38,38,0.1)" : "rgba(233,86,42,0.1)"}
            stroke={ultron ? "rgba(239,68,68,0.72)" : "rgba(233,86,42,0.68)"}
            strokeWidth="1.3"
          />
          <circle cx="22" cy="22" r="4.5" fill={ultron ? "#dc2626" : "#e9562a"} opacity="0.9" />
        </svg>
      </span>
    );
  }

  return (
    <span
      className={className}
      data-metabolic-orb="remotion"
      data-ultron={ultron ? "true" : "false"}
      data-phase={phase}
      style={{
        width: size,
        height: size,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
        pointerEvents: "none",
      }}
      aria-hidden="true"
    >
      <Player
        component={MetabolicOrbComposition}
        inputProps={{ ultron, phase }}
        durationInFrames={120}
        fps={30}
        compositionWidth={160}
        compositionHeight={160}
        loop
        autoPlay
        controls={false}
        style={{ width: size, height: size, background: "transparent" }}
      />
    </span>
  );
}

/** Client-mounted Remotion wave player indicating active parallel agent synchronization. */
export function MetabolicParallelWavePlayer({
  ultron = false,
  activeCount = 3,
}: {
  ultron?: boolean;
  activeCount?: number;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <span
        aria-hidden="true"
        data-metabolic-wave="fallback"
        style={{ width: 96, height: 14, display: "inline-flex", alignItems: "center", gap: 3 }}
      >
        {[8, 13, 10, 14, 9, 12, 7].map((h, i) => (
          <span
            key={i}
            style={{
              width: 3,
              height: h,
              borderRadius: 99,
              background: ultron ? "#dc2626" : "rgba(21,19,16,0.45)",
            }}
          />
        ))}
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      data-metabolic-wave="remotion"
      style={{ width: 120, height: 16, display: "inline-flex", alignItems: "center", pointerEvents: "none" }}
    >
      <Player
        component={MetabolicParallelWave}
        inputProps={{ ultron, activeCount }}
        durationInFrames={90}
        fps={30}
        compositionWidth={240}
        compositionHeight={24}
        loop
        autoPlay
        controls={false}
        style={{ width: 120, height: 16, background: "transparent" }}
      />
    </span>
  );
}

/**
 * Distinct vector model emblems for Metabolic's model selector menu & chat tags:
 *   - `standard` (Metabolic Fast): iridescent 4-point velocity spark
 *   - `deep` (Metabolic Deep): sapphire-violet faceted prism
 *   - `ultron_plus` / `ultron` (Ultron Plus): radiant coral-amber 10-ray sunburst
 *   - `ultron_pro` (Ultron Pro): crimson-gold 12-ray High Reasoning supernova
 */
export function ModelTierMark({
  mode,
  size = 18,
}: {
  mode: AgentMode;
  size?: number;
}) {
  const uid = useId().replace(/:/g, "");
  const gradId = `tier-grad-${uid}`;

  if (mode === "ultron_pro") {
    const rays = Array.from({ length: 12 }, (_, idx) => {
      const angle = (idx * 30 * Math.PI) / 180;
      const inner = idx % 2 === 0 ? 2.6 : 3.4;
      const outer = idx % 2 === 0 ? 9.6 : 7.4;
      return {
        x1: 12 + Math.cos(angle) * inner,
        y1: 12 + Math.sin(angle) * inner,
        x2: 12 + Math.cos(angle) * outer,
        y2: 12 + Math.sin(angle) * outer,
        w: idx % 2 === 0 ? 1.85 : 1.35,
      };
    });
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" data-tier-logo="ultron_pro" style={{ flexShrink: 0 }}>
        <defs>
          <linearGradient id={gradId} x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fde047" />
            <stop offset="48%" stopColor="#f97316" />
            <stop offset="100%" stopColor="#ef4444" />
          </linearGradient>
        </defs>
        {rays.map((r, i) => (
          <line key={i} x1={r.x1} y1={r.y1} x2={r.x2} y2={r.y2} stroke={`url(#${gradId})`} strokeWidth={r.w} strokeLinecap="round" />
        ))}
        <circle cx="12" cy="12" r="2.6" fill="#fef08a" />
      </svg>
    );
  }

  if (mode === "ultron_plus" || mode === "ultron") {
    const rays = Array.from({ length: 10 }, (_, idx) => {
      const angle = (idx * 36 * Math.PI) / 180;
      return {
        x1: 12 + Math.cos(angle) * 2.8,
        y1: 12 + Math.sin(angle) * 2.8,
        x2: 12 + Math.cos(angle) * 9.2,
        y2: 12 + Math.sin(angle) * 9.2,
      };
    });
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" data-tier-logo="ultron_plus" style={{ flexShrink: 0 }}>
        <defs>
          <linearGradient id={gradId} x1="4" y1="4" x2="20" y2="20" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fb923c" />
            <stop offset="55%" stopColor="#f97316" />
            <stop offset="100%" stopColor="#dc2626" />
          </linearGradient>
        </defs>
        {rays.map((r, i) => (
          <line key={i} x1={r.x1} y1={r.y1} x2={r.x2} y2={r.y2} stroke={`url(#${gradId})`} strokeWidth="1.75" strokeLinecap="round" />
        ))}
        <circle cx="12" cy="12" r="2.2" fill="#fdba74" />
      </svg>
    );
  }

  if (mode === "deep") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" data-tier-logo="deep" style={{ flexShrink: 0 }}>
        <defs>
          <linearGradient id={gradId} x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="50%" stopColor="#6366f1" />
            <stop offset="100%" stopColor="#a855f7" />
          </linearGradient>
        </defs>
        <path
          d="M12 2.4C12.7 7.2 16.8 11.3 21.6 12C16.8 12.7 12.7 16.8 12 21.6C11.3 16.8 7.2 12.7 2.4 12C7.2 11.3 11.3 7.2 12 2.4Z"
          fill={`url(#${gradId})`}
        />
        <circle cx="18.4" cy="5.8" r="1.5" fill="#38bdf8" />
      </svg>
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" data-tier-logo="standard" style={{ flexShrink: 0 }}>
      <defs>
        <linearGradient id={gradId} x1="3" y1="4" x2="21" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34d399" />
          <stop offset="48%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#fbbf24" />
        </linearGradient>
      </defs>
      <path
        d="M12 2.6C12.6 7.5 16.5 11.4 21.4 12C16.5 12.6 12.6 16.5 12 21.4C11.4 16.5 7.5 12.6 2.6 12C7.5 11.4 11.4 7.5 12 2.6Z"
        fill={`url(#${gradId})`}
      />
    </svg>
  );
}
