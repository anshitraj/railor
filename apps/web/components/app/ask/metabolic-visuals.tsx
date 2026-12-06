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
          ? "drop-shadow(0 0 10px rgba(255, 0, 30, 0.42))"
          : "drop-shadow(0 2px 8px rgba(14, 165, 233, 0.22))",
      }}
    >
      <defs>
        <linearGradient id={gradId} x1="4" y1="6" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          {ultron ? (
            <>
              <stop offset="0%" stopColor="#ff001e" />
              <stop offset="52%" stopColor="#e10019" />
              <stop offset="100%" stopColor="#a80014" />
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
              <stop offset="52%" stopColor="#ff001e" />
              <stop offset="100%" stopColor="#ff2940" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#0284c7" />
              <stop offset="52%" stopColor="#2563eb" />
              <stop offset="100%" stopColor="#38bdf8" />
            </>
          )}
        </linearGradient>
        <radialGradient id={glowId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={ultron ? "rgba(255,0,30,0.24)" : "rgba(14,165,233,0.18)"} />
          <stop offset="100%" stopColor="rgba(255,255,255,0)" />
        </radialGradient>
      </defs>

      {/* Crisp light porcelain / pure-crimson capsule */}
      <rect
        x="1.5"
        y="1.5"
        width="37"
        height="37"
        rx="11"
        fill={ultron ? "#fff0f2" : "#ffffff"}
        stroke={ultron ? "rgba(255, 0, 30, 0.42)" : "rgba(14, 165, 233, 0.28)"}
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
        stroke={ultron ? "#ff001e" : "#0ea5e9"}
        strokeWidth="1.35"
        strokeLinecap="round"
        opacity="0.78"
      />
      {/* Active singularity spark at slash apex */}
      <circle cx="30.4" cy="9.2" r="1.7" fill={ultron ? "#ff001e" : "#0ea5e9"} />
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

  const pulse = 0.5 + 0.5 * Math.sin(t * (ultron ? 4 : 2.5));
  const coreScale = interpolate(pulse, [0, 1], [0.92, ultron ? 1.18 : 1.12]);
  const haloOpacity = interpolate(pulse, [0, 1], [ultron ? 0.62 : 0.48, ultron ? 0.94 : 0.8]);
  const hudDeg = (frame / durationInFrames) * 360 * (ultron ? 2 : 1);
  const hudRevDeg = -hudDeg * 1.5;

  // Jarvis Holographic Electric Blue for Normal/Deep; 100% Pure Vivid Red for Ultron.
  const primaryStroke = ultron ? "rgba(255, 0, 30, 0.95)" : "rgba(14, 165, 233, 0.92)";
  const secondaryStroke = ultron ? "rgba(230, 0, 25, 0.82)" : "rgba(37, 99, 235, 0.82)";
  const tertiaryStroke = ultron ? "rgba(255, 26, 51, 0.78)" : "rgba(56, 189, 248, 0.78)";
  const coreInner = ultron ? "#ff001e" : "#0ea5e9";
  const coreHot = ultron ? "#ff4d5e" : "#7dd3fc";
  const coreMid = ultron ? "rgba(255, 0, 30, 0.52)" : "rgba(14, 165, 233, 0.44)";
  const coreOuter = ultron ? "rgba(255, 0, 30, 0)" : "rgba(14, 165, 233, 0)";
  const auraColor = ultron ? "rgba(255, 0, 30, 0.36)" : "rgba(14, 165, 233, 0.32)";

  return (
    <AbsoluteFill style={{ backgroundColor: "transparent", alignItems: "center", justifyContent: "center" }}>
      <svg width="160" height="160" viewBox="0 0 160 160" fill="none">
        <defs>
          <radialGradient id={auraId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={auraColor} />
            <stop offset="55%" stopColor={ultron ? "rgba(220, 0, 22, 0.16)" : "rgba(37, 99, 235, 0.14)"} />
            <stop offset="100%" stopColor="rgba(255, 255, 255, 0)" />
          </radialGradient>
          <radialGradient id={coreId} cx="46%" cy="44%" r="54%">
            <stop offset="0%" stopColor={coreHot} />
            <stop offset="32%" stopColor={coreInner} />
            <stop offset="68%" stopColor={coreMid} />
            <stop offset="100%" stopColor={coreOuter} />
          </radialGradient>
          <radialGradient id={fillId} cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor={ultron ? "rgba(255, 0, 30, 0.18)" : "rgba(14, 165, 233, 0.15)"} />
            <stop offset="65%" stopColor={ultron ? "rgba(210, 0, 20, 0.08)" : "rgba(37, 99, 235, 0.07)"} />
            <stop offset="100%" stopColor="rgba(255, 255, 255, 0.02)" />
          </radialGradient>
          <filter id={blurId} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="8" />
          </filter>
        </defs>

        {/* Atmospheric halo */}
        <circle cx="80" cy="80" r="70" fill={`url(#${auraId})`} opacity={haloOpacity} filter={`url(#${blurId})`} />

        {/* Outer Jarvis / Ultron rotating holographic segmented HUD ring */}
        <g transform={`rotate(${hudDeg} 80 80)`}>
          <circle
            cx="80"
            cy="80"
            r="60"
            fill="none"
            stroke={tertiaryStroke}
            strokeWidth="2.2"
            strokeDasharray="24 10 8 10"
            strokeLinecap="round"
            opacity="0.88"
          />
        </g>
        <g transform={`rotate(${hudRevDeg} 80 80)`}>
          <circle
            cx="80"
            cy="80"
            r="51"
            fill="none"
            stroke={secondaryStroke}
            strokeWidth="1.5"
            strokeDasharray="10 14 4 14"
            strokeLinecap="round"
            opacity="0.72"
          />
        </g>

        {/* Luminous intersection core */}
        <g transform={`translate(80 80) scale(${coreScale}) translate(-80 -80)`}>
          <circle cx={(r1x + r2x) / 2} cy={(r1y + r2y) / 2} r={phase === "writing" ? 32 : 26} fill={`url(#${coreId})`} filter={`url(#${blurId})`} />
        </g>

        {/* Ring A (Primary frosted holographic sphere) */}
        <circle
          cx={r1x}
          cy={r1y}
          r={36}
          fill={`url(#${fillId})`}
          stroke={primaryStroke}
          strokeWidth={ultron ? 2.8 : 2.4}
          opacity={0.94}
        />

        {/* Ring B (Counter-orbiting overlapping refraction sphere) */}
        <circle
          cx={r2x}
          cy={r2y}
          r={33}
          fill={`url(#${fillId})`}
          stroke={secondaryStroke}
          strokeWidth={ultron ? 2.5 : 2.2}
          opacity={0.88}
        />

        {/* Ring C (Tri-agent parallel resonance ring + 3 orbiting agent sparks) */}
        <g opacity={phase === "parallel" ? 0.96 : 0.72}>
          <circle
            cx={r3x}
            cy={r3y}
            r={30}
            fill="none"
            stroke={tertiaryStroke}
            strokeWidth={1.8}
            strokeDasharray="14 9"
          />
          {[0, 1, 2].map((idx) => {
            const sparkAngle = a1 + (idx * Math.PI * 2) / 3;
            const sx = 80 + Math.cos(sparkAngle) * 46;
            const sy = 80 + Math.sin(sparkAngle) * 46;
            return (
              <circle
                key={idx}
                cx={sx}
                cy={sy}
                r={ultron ? 4 : 3.4}
                fill={ultron ? "#ff001e" : "#0ea5e9"}
                opacity={0.92}
              />
            );
          })}
        </g>

        {/* Specular hot core */}
        <circle
          cx={(r1x + r2x) / 2}
          cy={(r1y + r2y) / 2}
          r={ultron ? 11.5 : 10}
          fill={coreInner}
          opacity={interpolate(pulse, [0, 1], [0.65, 0.96])}
        />
        <circle
          cx={(r1x + r2x) / 2}
          cy={(r1y + r2y) / 2}
          r={4.5}
          fill="#ffffff"
          opacity={interpolate(pulse, [0, 1], [0.55, 0.92])}
        />
      </svg>
    </AbsoluteFill>
  );
}

/* -------------------------------------------------------------------------- */
/* Remotion Live Ambient HUD Backdrop (Jarvis Blue vs Pure Red Ultron)        */
/* -------------------------------------------------------------------------- */

type BackdropInputProps = {
  ultron: boolean;
  phase: OrbPhase;
};

/**
 * Full-bleed live animated background for the thinking/generating card:
 * - Normal / Metabolic: Jarvis-style electric blue holographic HUD rings, radar sweep,
 *   and flowing cyan-blue energy ribbons.
 * - Ultron Plus / Ultron Pro: 100% pure vivid crimson-red live plasma waves, rotating
 *   sharp Ultron reactor arcs, and pulsing neural energy filaments.
 */
export function MetabolicLiveBackdropComposition({ ultron, phase }: BackdropInputProps) {
  const uid = useId().replace(/:/g, "");
  const auraAId = `bg-aura-a-${uid}`;
  const auraBId = `bg-aura-b-${uid}`;
  const sweepId = `bg-sweep-${uid}`;
  const waveGradId = `bg-wave-${uid}`;
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();

  const t = (frame / durationInFrames) * Math.PI * 2;
  const speed = ultron ? 2 : phase === "parallel" ? 1.5 : 1;
  const rot1 = (frame / durationInFrames) * 360 * (ultron ? 1 : 0.5);
  const rot2 = -(frame / durationInFrames) * 360 * (ultron ? 1.5 : 0.75);
  const sweepAngle = (frame / durationInFrames) * 360 * (ultron ? 2 : 1);

  const auraAx = 160 + Math.cos(t * speed) * 75;
  const auraAy = 80 + Math.sin(t * speed) * 36;
  const auraBx = 720 + Math.sin(t * speed * 0.85) * 65;
  const auraBy = 150 + Math.cos(t * speed * 0.85) * 42;
  const pulse = 0.5 + 0.5 * Math.sin(t * (ultron ? 4 : 2));

  // Build 3 live-rippling neural wave paths across the 960x360 canvas
  const buildWave = (baseY: number, amp: number, freq: number, phaseOffset: number) => {
    const pts: string[] = [];
    for (let x = 0; x <= 960; x += 30) {
      const y =
        baseY +
        Math.sin((x / 960) * Math.PI * 2 * freq + t * speed + phaseOffset) * amp +
        Math.cos((x / 960) * Math.PI * 3 - t * speed * 1.2 + phaseOffset) * (amp * 0.45);
      pts.push(`${x === 0 ? "M" : "L"}${x} ${y.toFixed(1)}`);
    }
    return pts.join(" ");
  };

  const wave1 = buildWave(215, ultron ? 22 : 18, 2.2, 0);
  const wave2 = buildWave(248, ultron ? 18 : 14, 1.8, 1.9);
  const wave3 = buildWave(178, ultron ? 14 : 11, 2.7, 3.6);

  const primary = ultron ? "#ff001e" : "#0ea5e9";
  const secondary = ultron ? "#d90018" : "#2563eb";
  const bright = ultron ? "#ff3347" : "#38bdf8";

  return (
    <AbsoluteFill style={{ backgroundColor: "transparent" }}>
      <svg
        width="100%"
        height="100%"
        viewBox="0 0 960 360"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <defs>
          <radialGradient id={auraAId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={ultron ? "rgba(255, 0, 30, 0.24)" : "rgba(14, 165, 233, 0.22)"} />
            <stop offset="55%" stopColor={ultron ? "rgba(220, 0, 22, 0.09)" : "rgba(37, 99, 235, 0.08)"} />
            <stop offset="100%" stopColor="rgba(255, 255, 255, 0)" />
          </radialGradient>
          <radialGradient id={auraBId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={ultron ? "rgba(255, 17, 34, 0.28)" : "rgba(56, 189, 248, 0.24)"} />
            <stop offset="60%" stopColor={ultron ? "rgba(190, 0, 20, 0.08)" : "rgba(2, 132, 199, 0.08)"} />
            <stop offset="100%" stopColor="rgba(255, 255, 255, 0)" />
          </radialGradient>
          <linearGradient id={waveGradId} x1="0" y1="0" x2="960" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={primary} stopOpacity="0" />
            <stop offset="28%" stopColor={bright} stopOpacity={ultron ? "0.55" : "0.48"} />
            <stop offset="62%" stopColor={primary} stopOpacity={ultron ? "0.68" : "0.52"} />
            <stop offset="100%" stopColor={secondary} stopOpacity="0" />
          </linearGradient>
          <linearGradient id={sweepId} x1="780" y1="120" x2="930" y2="120" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={primary} stopOpacity="0.28" />
            <stop offset="100%" stopColor={primary} stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Drifting volumetric ambient glow clouds */}
        <circle cx={auraAx} cy={auraAy} r={220} fill={`url(#${auraAId})`} opacity={interpolate(pulse, [0, 1], [0.72, 1])} />
        <circle cx={auraBx} cy={auraBy} r={250} fill={`url(#${auraBId})`} opacity={interpolate(pulse, [0, 1], [0.78, 1])} />

        {/* Live flowing neural wave ribbons */}
        <path d={wave1} stroke={`url(#${waveGradId})`} strokeWidth={ultron ? 2.2 : 1.9} fill="none" />
        <path d={wave2} stroke={`url(#${waveGradId})`} strokeWidth={ultron ? 1.5 : 1.3} opacity="0.72" fill="none" />
        <path d={wave3} stroke={`url(#${waveGradId})`} strokeWidth={1.1} opacity="0.52" fill="none" />

        {/* Jarvis / Ultron Holographic Concentric HUD Reactor on the right side */}
        <g transform="translate(790, 128)" opacity={ultron ? 0.42 : 0.36}>
          {/* Radar sweep sector */}
          <g transform={`rotate(${sweepAngle})`}>
            <path d="M0 0 L155 -28 A158 158 0 0 1 155 28 Z" fill={`url(#${sweepId})`} />
          </g>

          {/* Outer segmented telemetry arc */}
          <g transform={`rotate(${rot1})`}>
            <circle cx="0" cy="0" r="144" stroke={primary} strokeWidth="2" strokeDasharray="36 16 10 16" />
            <circle cx="0" cy="0" r="126" stroke={bright} strokeWidth="1.2" strokeDasharray="4 10" opacity="0.8" />
          </g>

          {/* Mid counter-rotating reactor arc */}
          <g transform={`rotate(${rot2})`}>
            <circle cx="0" cy="0" r="98" stroke={secondary} strokeWidth="2.4" strokeDasharray="52 22 14 22" strokeLinecap="round" />
            <circle cx="0" cy="0" r="74" stroke={primary} strokeWidth="1.4" strokeDasharray="18 12" />
            {[0, 1, 2, 3].map((idx) => {
              const ang = (idx * Math.PI) / 2;
              return <circle key={idx} cx={Math.cos(ang) * 98} cy={Math.sin(ang) * 98} r="3.5" fill={bright} />;
            })}
          </g>

          {/* Pulsing inner core ring */}
          <circle
            cx="0"
            cy="0"
            r={interpolate(pulse, [0, 1], [38, 46])}
            stroke={bright}
            strokeWidth="1.6"
            opacity={interpolate(pulse, [0, 1], [0.45, 0.9])}
          />
        </g>
      </svg>
    </AbsoluteFill>
  );
}

/** Client-mounted full-bleed live animated background for the thinking card (Jarvis Blue / Pure Red Ultron). */
export function MetabolicLiveBackdrop({
  ultron = false,
  phase = "thinking",
  className = "",
}: {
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
      <div
        aria-hidden="true"
        className={className}
        data-metabolic-backdrop="fallback"
        data-theme={ultron ? "ultron-red" : "jarvis-blue"}
        data-phase={phase}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={className}
      data-metabolic-backdrop="remotion"
      data-theme={ultron ? "ultron-red" : "jarvis-blue"}
      data-phase={phase}
    >
      <Player
        component={MetabolicLiveBackdropComposition}
        inputProps={{ ultron, phase }}
        durationInFrames={180}
        fps={30}
        compositionWidth={960}
        compositionHeight={360}
        loop
        autoPlay
        controls={false}
        style={{ width: "100%", height: "100%", background: "transparent" }}
      />
    </div>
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
              fill={ultron ? (i % 3 === 0 ? "#ff001e" : "#d90018") : i % 3 === 0 ? "#0ea5e9" : "#2563eb"}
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
            cx="22"
            cy="22"
            r="17"
            fill="none"
            stroke={ultron ? "rgba(255,0,30,0.55)" : "rgba(14,165,233,0.55)"}
            strokeWidth="1.2"
            strokeDasharray="8 4 3 4"
          />
          <circle
            cx="19"
            cy="20"
            r="11"
            fill={ultron ? "rgba(255,0,30,0.16)" : "rgba(14,165,233,0.14)"}
            stroke={ultron ? "rgba(255,0,30,0.9)" : "rgba(14,165,233,0.88)"}
            strokeWidth="1.4"
          />
          <circle
            cx="25"
            cy="24"
            r="10"
            fill={ultron ? "rgba(217,0,24,0.12)" : "rgba(37,99,235,0.12)"}
            stroke={ultron ? "rgba(255,26,51,0.8)" : "rgba(37,99,235,0.78)"}
            strokeWidth="1.3"
          />
          <circle cx="22" cy="22" r="4.5" fill={ultron ? "#ff001e" : "#0ea5e9"} opacity="0.95" />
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
              background: ultron ? "#ff001e" : "#0ea5e9",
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
            <stop offset="0%" stopColor="#ff3347" />
            <stop offset="48%" stopColor="#ff001e" />
            <stop offset="100%" stopColor="#b80014" />
          </linearGradient>
        </defs>
        {rays.map((r, i) => (
          <line key={i} x1={r.x1} y1={r.y1} x2={r.x2} y2={r.y2} stroke={`url(#${gradId})`} strokeWidth={r.w} strokeLinecap="round" />
        ))}
        <circle cx="12" cy="12" r="2.6" fill="#ff001e" />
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
            <stop offset="0%" stopColor="#ff2940" />
            <stop offset="55%" stopColor="#ff001e" />
            <stop offset="100%" stopColor="#c40014" />
          </linearGradient>
        </defs>
        {rays.map((r, i) => (
          <line key={i} x1={r.x1} y1={r.y1} x2={r.x2} y2={r.y2} stroke={`url(#${gradId})`} strokeWidth="1.75" strokeLinecap="round" />
        ))}
        <circle cx="12" cy="12" r="2.2" fill="#ff001e" />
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
