"use client";

import { useEffect, useId, useState } from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { Player } from "@remotion/player";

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
          ? "drop-shadow(0 0 10px rgba(239, 68, 68, 0.72))"
          : "drop-shadow(0 0 8px rgba(255, 255, 255, 0.22))",
      }}
    >
      <defs>
        <linearGradient id={gradId} x1="4" y1="6" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          {ultron ? (
            <>
              <stop offset="0%" stopColor="#fecaca" />
              <stop offset="48%" stopColor="#ef4444" />
              <stop offset="100%" stopColor="#991b1b" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="55%" stopColor="#d4d4d8" />
              <stop offset="100%" stopColor="#71717a" />
            </>
          )}
        </linearGradient>
        <linearGradient id={slashId} x1="8" y1="33" x2="34" y2="7" gradientUnits="userSpaceOnUse">
          {ultron ? (
            <>
              <stop offset="0%" stopColor="#b91c1c" />
              <stop offset="52%" stopColor="#ff453a" />
              <stop offset="100%" stopColor="#fff1f2" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#a1a1aa" />
              <stop offset="50%" stopColor="#ffffff" />
              <stop offset="100%" stopColor="#e4e4e7" />
            </>
          )}
        </linearGradient>
        <radialGradient id={glowId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={ultron ? "rgba(239,68,68,0.42)" : "rgba(255,255,255,0.2)"} />
          <stop offset="100%" stopColor="rgba(0,0,0,0)" />
        </radialGradient>
      </defs>

      {/* Soft translucent obsidian capsule */}
      <rect
        x="1.5"
        y="1.5"
        width="37"
        height="37"
        rx="11"
        fill={ultron ? "rgba(38, 10, 14, 0.92)" : "rgba(22, 23, 29, 0.92)"}
        stroke={ultron ? "rgba(248, 113, 113, 0.55)" : "rgba(255, 255, 255, 0.16)"}
        strokeWidth="1.25"
      />
      <circle cx="20" cy="20" r="14" fill={`url(#${glowId})`} />

      {/* Grok-style tilted orbital ring / black-hole crescent */}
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
        stroke={ultron ? "#fca5a5" : "#e4e4e7"}
        strokeWidth="1.35"
        strokeLinecap="round"
        opacity="0.72"
      />
      {/* Active singularity spark at slash apex */}
      <circle cx="30.4" cy="9.2" r="1.7" fill={ultron ? "#fecaca" : "#ffffff"} />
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

  const primaryStroke = ultron ? "rgba(254, 202, 202, 0.92)" : "rgba(248, 250, 252, 0.88)";
  const secondaryStroke = ultron ? "rgba(239, 68, 68, 0.82)" : "rgba(196, 181, 253, 0.58)";
  const tertiaryStroke = ultron ? "rgba(255, 92, 92, 0.75)" : "rgba(125, 211, 252, 0.58)";
  const coreInner = ultron ? "#fff1f2" : "#ffffff";
  const coreMid = ultron ? "rgba(239, 68, 68, 0.82)" : "rgba(226, 232, 240, 0.72)";
  const coreOuter = ultron ? "rgba(153, 27, 27, 0)" : "rgba(148, 163, 184, 0)";
  const auraColor = ultron ? "rgba(220, 38, 38, 0.68)" : "rgba(203, 213, 225, 0.42)";

  return (
    <AbsoluteFill style={{ backgroundColor: "transparent", alignItems: "center", justifyContent: "center" }}>
      <svg width="160" height="160" viewBox="0 0 160 160" fill="none">
        <defs>
          <radialGradient id={auraId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={auraColor} />
            <stop offset="55%" stopColor={ultron ? "rgba(185, 28, 28, 0.24)" : "rgba(148, 163, 184, 0.14)"} />
            <stop offset="100%" stopColor="rgba(0, 0, 0, 0)" />
          </radialGradient>
          <radialGradient id={coreId} cx="46%" cy="44%" r="54%">
            <stop offset="0%" stopColor={coreInner} />
            <stop offset="46%" stopColor={coreMid} />
            <stop offset="100%" stopColor={coreOuter} />
          </radialGradient>
          <radialGradient id={fillId} cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor={ultron ? "rgba(254, 202, 202, 0.26)" : "rgba(255, 255, 255, 0.22)"} />
            <stop offset="65%" stopColor={ultron ? "rgba(220, 38, 38, 0.1)" : "rgba(148, 163, 184, 0.08)"} />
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
                  fill={ultron ? "#fecaca" : "#ffffff"}
                  opacity={0.9}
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
              fill={ultron ? (i % 3 === 0 ? "#fca5a5" : "#ef4444") : i % 3 === 0 ? "#ffffff" : "#94a3b8"}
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
            fill={ultron ? "rgba(239,68,68,0.22)" : "rgba(255,255,255,0.12)"}
            stroke={ultron ? "rgba(254,202,202,0.9)" : "rgba(255,255,255,0.78)"}
            strokeWidth="1.4"
          />
          <circle
            cx="25"
            cy="24"
            r="10"
            fill={ultron ? "rgba(220,38,38,0.18)" : "rgba(203,213,225,0.12)"}
            stroke={ultron ? "rgba(239,68,68,0.8)" : "rgba(203,213,225,0.6)"}
            strokeWidth="1.3"
          />
          <circle cx="22" cy="22" r="4.5" fill={ultron ? "#fecaca" : "#ffffff"} opacity="0.88" />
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
              background: ultron ? "#ef4444" : "rgba(255,255,255,0.55)",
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
