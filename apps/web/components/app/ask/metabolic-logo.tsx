"use client";

import { useId } from "react";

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
