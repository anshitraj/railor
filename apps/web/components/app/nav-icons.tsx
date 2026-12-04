import React from "react";

export type NavIconKey =
  | "home"
  | "ask"
  | "convert"
  | "invoice"
  | "payroll"
  | "compare"
  | "map"
  | "saved"
  | "agent"
  | "company"
  | "find-route"
  | "activity"
  | "developers"
  | "connectors"
  | "settings"
  | "help"
  | "wallet"
  | "more"
  | "sign-in"
  | "sign-out"
  | "plan";

export type ProfileIconKey = "personal" | "freelancer" | "business";

interface Palette {
  primary: string;
  secondary: string;
  opacity: number;
}

const ACTIVE_NAV_PALETTES: Record<NavIconKey, [string, string]> = {
  home: ["#ff9c6e", "#ffd4be"],
  ask: ["#a78bfa", "#ddd6fe"],
  convert: ["#fbbf24", "#34d399"],
  invoice: ["#60a5fa", "#bfdbfe"],
  payroll: ["#fb7185", "#fecdd3"],
  compare: ["#2dd4bf", "#99f6e4"],
  map: ["#38bdf8", "#bae6fd"],
  saved: ["#f59e0b", "#fde68a"],
  agent: ["#c084fc", "#f3e8ff"],
  company: ["#94a3b8", "#fbbf24"],
  "find-route": ["#fb923c", "#fed7aa"],
  activity: ["#4ade80", "#bbf7d0"],
  developers: ["#38bdf8", "#cffafe"],
  connectors: ["#e879f9", "#f5d0fe"],
  settings: ["#ffbfa0", "#f5ebe4"],
  help: ["#7dd3fc", "#e0f2fe"],
  wallet: ["#fbbf24", "#fef08a"],
  more: ["#e9562a", "#94908b"],
  "sign-in": ["#ff9c6e", "#ffd4be"],
  "sign-out": ["#fca5a5", "#fee2e2"],
  plan: ["#c084fc", "#fde68a"],
};

const ACTIVE_PROFILE_PALETTES: Record<ProfileIconKey, [string, string]> = {
  personal: ["#ff9e74", "#ff6b35"],
  freelancer: ["#c7c6ff", "#9896ff"],
  business: ["#6ee7b7", "#10b981"],
};

function resolvePalette(
  pair: [string, string],
  active: boolean,
  tone: "dark" | "light",
): Palette {
  if (active) {
    return { primary: pair[0], secondary: pair[1], opacity: 1 };
  }
  if (tone === "dark") {
    // Softly tinted personality even at rest on dark sidebars & frosted cinema glass
    return { primary: pair[0], secondary: pair[1], opacity: 0.72 };
  }
  return { primary: "#7c7874", secondary: "#a8a39e", opacity: 0.88 };
}

export interface NavGlyphProps {
  name: NavIconKey;
  active?: boolean;
  tone?: "dark" | "light";
  size?: number;
  className?: string;
}

export function NavGlyph({
  name,
  active = false,
  tone = "dark",
  size = 18,
  className,
}: NavGlyphProps) {
  const { primary, secondary, opacity } = resolvePalette(
    ACTIVE_NAV_PALETTES[name],
    active,
    tone,
  );

  const svgProps = {
    width: size,
    height: size,
    viewBox: "0 0 20 20",
    fill: "none" as const,
    "aria-hidden": true as const,
    className,
    style: opacity < 1 ? { opacity } : undefined,
  };

  switch (name) {
    case "home":
      return (
        <svg {...svgProps}>
          <path
            d="M3.2 9.1 9.2 3.7a1.25 1.25 0 0 1 1.6 0l6 5.4c.44.4.7.96.7 1.56v4.64a2.2 2.2 0 0 1-2.2 2.2H4.7a2.2 2.2 0 0 1-2.2-2.2v-4.64c0-.6.26-1.16.7-1.56Z"
            fill={primary}
            fillOpacity="0.28"
          />
          <path
            d="M2.6 9.6 9.15 3.65a1.28 1.28 0 0 1 1.7 0L17.4 9.6"
            stroke={primary}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="7.5" y="10.6" width="5" height="6.8" rx="2.1" fill={secondary} />
        </svg>
      );

    case "ask":
      return (
        <svg {...svgProps}>
          <rect x="2.6" y="2.6" width="14.8" height="14.8" rx="4.6" fill={primary} fillOpacity="0.26" />
          <path
            d="M10 4.5 11.45 8.55 15.5 10l-4.05 1.45L10 15.5l-1.45-4.05L4.5 10l4.05-1.45L10 4.5Z"
            fill={secondary}
          />
          <circle cx="14.6" cy="5.4" r="1.35" fill={primary} />
        </svg>
      );

    case "convert":
      return (
        <svg {...svgProps}>
          <circle cx="7.4" cy="11.6" r="5" fill={primary} />
          <circle cx="12.7" cy="8.1" r="5" fill={secondary} fillOpacity="0.92" />
          <path
            d="M11.3 8.1h2.8m-1.4-1.4v2.8"
            stroke="#1a1715"
            strokeOpacity="0.45"
            strokeWidth="1.45"
            strokeLinecap="round"
          />
          <path
            d="M4.2 5.4c1.3-1.4 3.2-2.2 5.2-2.2"
            stroke={secondary}
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      );

    case "invoice":
      return (
        <svg {...svgProps}>
          <path
            d="M4.2 4.3a2 2 0 0 1 2-2h5.3l4.3 4.3v9.1a2 2 0 0 1-2 2H6.2a2 2 0 0 1-2-2V4.3Z"
            fill={primary}
            fillOpacity="0.28"
          />
          <path d="M11.5 2.3v3.1a1.2 1.2 0 0 0 1.2 1.2h3.1" fill={primary} fillOpacity="0.65" />
          <circle cx="12.8" cy="12.8" r="3.6" fill={primary} />
          <path
            d="m11.3 12.8 1.05 1.05 2.15-2.2"
            stroke={secondary}
            strokeWidth="1.55"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="6.3" y="8" width="4.4" height="1.6" rx="0.8" fill={secondary} />
        </svg>
      );

    case "payroll":
      return (
        <svg {...svgProps}>
          <circle cx="13.4" cy="6.9" r="2.5" fill={secondary} fillOpacity="0.82" />
          <path d="M10.8 15.6c.4-2.2 2-3.4 4-3.4 1.65 0 2.9 1.05 3.15 2.95.07.5-.33.95-.84.95h-6.31v-.5Z" fill={secondary} fillOpacity="0.68" />
          <circle cx="7.4" cy="6.6" r="2.9" fill={primary} />
          <path d="M2.6 15.5c.45-2.75 2.2-4.2 4.8-4.2s4.35 1.45 4.8 4.2c.1.6-.38 1.15-.98 1.15H3.58c-.6 0-1.08-.55-.98-1.15Z" fill={primary} />
        </svg>
      );

    case "compare":
      return (
        <svg {...svgProps}>
          <rect x="3" y="9.2" width="3.8" height="7.6" rx="1.5" fill={secondary} />
          <rect x="8.1" y="3.4" width="3.8" height="13.4" rx="1.5" fill={primary} />
          <rect x="13.2" y="6.3" width="3.8" height="10.5" rx="1.5" fill={secondary} fillOpacity="0.78" />
          <circle cx="10" cy="5.6" r="1.15" fill="#1a1715" fillOpacity="0.35" />
        </svg>
      );

    case "map":
      return (
        <svg {...svgProps}>
          <circle cx="10" cy="10" r="7.2" fill={primary} fillOpacity="0.28" />
          <ellipse cx="10" cy="10" rx="3.4" ry="7.2" stroke={primary} strokeWidth="1.45" />
          <path d="M3.1 10h13.8" stroke={primary} strokeWidth="1.45" strokeLinecap="round" />
          <path
            d="M5.6 12.8c2-2.9 5.3-4.6 8.8-5.1"
            stroke={secondary}
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <circle cx="14.2" cy="7.6" r="2" fill={secondary} />
        </svg>
      );

    case "saved":
      return (
        <svg {...svgProps}>
          <path
            d="M5 4.2A2.2 2.2 0 0 1 7.2 2h5.6A2.2 2.2 0 0 1 15 4.2v13.1c0 .7-.78 1.12-1.36.73L10 15.6l-3.64 2.43A.85.85 0 0 1 5 17.3V4.2Z"
            fill={primary}
          />
          <path
            d="M10 5.5 10.95 7.4 13 7.7l-1.5 1.45.35 2.05L10 10.22 8.15 11.2l.35-2.05L7 7.7l2.05-.3L10 5.5Z"
            fill={secondary}
          />
        </svg>
      );

    case "agent":
      return (
        <svg {...svgProps}>
          <rect x="2.5" y="2.5" width="15" height="15" rx="7.5" fill={primary} fillOpacity="0.28" />
          <path d="M10 4.6 12.6 10l-2.6 5.4L7.4 10 10 4.6Z" fill={primary} />
          <path d="M10 4.6 12.6 10H7.4L10 4.6Z" fill={secondary} />
          <circle cx="10" cy="10" r="1.25" fill="#1a1715" fillOpacity="0.4" />
        </svg>
      );

    case "company":
      return (
        <svg {...svgProps}>
          <rect x="3" y="4.2" width="8.5" height="13.2" rx="2" fill={primary} />
          <rect x="11.5" y="7.5" width="5.5" height="9.9" rx="1.6" fill={secondary} fillOpacity="0.88" />
          <rect x="5.2" y="6.8" width="1.7" height="1.9" rx="0.45" fill={secondary} />
          <rect x="8.1" y="6.8" width="1.7" height="1.9" rx="0.45" fill={secondary} />
          <rect x="5.2" y="10.2" width="1.7" height="1.9" rx="0.45" fill={secondary} />
          <rect x="8.1" y="10.2" width="1.7" height="1.9" rx="0.45" fill={secondary} />
          <rect x="6.5" y="14" width="2" height="3.4" rx="0.6" fill="#1a1715" fillOpacity="0.32" />
        </svg>
      );

    case "find-route":
      return (
        <svg {...svgProps}>
          <circle cx="5.2" cy="14.5" r="2.6" fill={primary} />
          <circle cx="14.8" cy="5.5" r="2.6" fill={secondary} />
          <path
            d="M6.8 12.7c1.6-2 4.8-1 6.4-3 .5-.65.8-1.35.95-2"
            stroke={primary}
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <circle cx="14.8" cy="5.5" r="1" fill="#1a1715" fillOpacity="0.38" />
        </svg>
      );

    case "activity":
      return (
        <svg {...svgProps}>
          <rect x="2.4" y="3.2" width="15.2" height="13.6" rx="3.8" fill={primary} fillOpacity="0.26" />
          <path
            d="M4.6 10.8h2.6l1.7-4.1 2.2 6.6 1.7-3.4h2.6"
            stroke={primary}
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="15.1" cy="5.6" r="1.4" fill={secondary} />
        </svg>
      );

    case "developers":
      return (
        <svg {...svgProps}>
          <rect x="2.4" y="3.3" width="15.2" height="13.4" rx="3.6" fill={primary} fillOpacity="0.28" />
          <path
            d="m6.1 7.6 2.8 2.4-2.8 2.4"
            stroke={primary}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="10.4" y="11.6" width="4.1" height="1.9" rx="0.95" fill={secondary} />
        </svg>
      );

    case "connectors":
      return (
        <svg {...svgProps}>
          <rect x="3" y="3" width="6.8" height="6.8" rx="2.1" fill={primary} />
          <rect x="10.2" y="10.2" width="6.8" height="6.8" rx="2.1" fill={secondary} />
          <rect x="10.2" y="3" width="6.8" height="6.8" rx="3.4" fill={primary} fillOpacity="0.34" />
          <path
            d="M8.5 8.5 11.5 11.5"
            stroke="#ffffff"
            strokeOpacity="0.72"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </svg>
      );

    case "settings":
      return (
        <svg {...svgProps}>
          <rect x="2.8" y="5.6" width="14.4" height="2.4" rx="1.2" fill={secondary} fillOpacity="0.4" />
          <rect x="2.8" y="12" width="14.4" height="2.4" rx="1.2" fill={secondary} fillOpacity="0.4" />
          <circle cx="7.2" cy="6.8" r="2.7" fill={primary} />
          <circle cx="12.8" cy="13.2" r="2.7" fill={secondary} />
        </svg>
      );

    case "help":
      return (
        <svg {...svgProps}>
          <circle cx="10" cy="10" r="7.2" fill={primary} fillOpacity="0.28" />
          <path
            d="M7.9 7.8a2.2 2.2 0 0 1 4.2.7c0 1.4-2.1 1.7-2.1 3.1"
            stroke={secondary}
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="10" cy="14.4" r="1.2" fill={primary} />
        </svg>
      );

    case "wallet":
      return (
        <svg {...svgProps}>
          <rect x="4" y="3.2" width="11.2" height="4.4" rx="1.8" fill={secondary} />
          <rect x="2.4" y="5.4" width="15.2" height="11.4" rx="3.2" fill={primary} />
          <rect x="11.6" y="9.3" width="6" height="3.6" rx="1.6" fill="#1a1715" fillOpacity="0.34" />
          <circle cx="13.7" cy="11.1" r="1.05" fill={secondary} />
        </svg>
      );

    case "more":
      return (
        <svg {...svgProps}>
          <rect x="3.5" y="3.5" width="5.4" height="5.4" rx="1.8" fill={primary} />
          <rect x="11.1" y="3.5" width="5.4" height="5.4" rx="1.8" fill={secondary} />
          <rect x="3.5" y="11.1" width="5.4" height="5.4" rx="1.8" fill={secondary} />
          <rect x="11.1" y="11.1" width="5.4" height="5.4" rx="2.7" fill={primary} fillOpacity="0.78" />
        </svg>
      );

    case "plan":
      return (
        <svg {...svgProps}>
          <rect x="3" y="3" width="14" height="14" rx="4" fill={primary} fillOpacity="0.3" />
          <path d="M10 5.4 14.2 10 10 14.6 5.8 10 10 5.4Z" fill={secondary} />
        </svg>
      );

    case "sign-in":
      return (
        <svg {...svgProps}>
          <rect x="9.2" y="3.2" width="7.8" height="13.6" rx="2.5" fill={primary} fillOpacity="0.3" />
          <path
            d="M3.5 10h7.8m-2.7-2.8L11.5 10l-2.9 2.8"
            stroke={secondary}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case "sign-out":
      return (
        <svg {...svgProps}>
          <rect x="3" y="3.2" width="7.8" height="13.6" rx="2.5" fill={primary} fillOpacity="0.3" />
          <path
            d="M8.7 10h7.8m-2.7-2.8L16.7 10l-2.9 2.8"
            stroke={secondary}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
}

export interface ProfileGlyphProps {
  profile: ProfileIconKey;
  active?: boolean;
  tone?: "dark" | "light";
  size?: number;
  className?: string;
}

export function ProfileGlyph({
  profile,
  active = false,
  tone = "dark",
  size = 16,
  className,
}: ProfileGlyphProps) {
  const { primary, secondary, opacity } = resolvePalette(
    ACTIVE_PROFILE_PALETTES[profile],
    active,
    tone,
  );

  const svgProps = {
    width: size,
    height: size,
    viewBox: "0 0 20 20",
    fill: "none" as const,
    "aria-hidden": true as const,
    className,
    style: opacity < 1 ? { opacity } : undefined,
  };

  switch (profile) {
    case "personal":
      return (
        <svg {...svgProps}>
          <circle cx="10" cy="6.6" r="3.4" fill={primary} />
          <path
            d="M3.8 16.2c.55-3.1 2.75-4.8 6.2-4.8s5.65 1.7 6.2 4.8c.12.66-.38 1.25-1.05 1.25H4.85c-.67 0-1.17-.59-1.05-1.25Z"
            fill={secondary}
          />
        </svg>
      );

    case "freelancer":
      return (
        <svg {...svgProps}>
          <rect x="3.5" y="4" width="13" height="9" rx="2.2" fill={primary} />
          <rect x="5.2" y="5.6" width="9.6" height="5.8" rx="1.1" fill={secondary} fillOpacity="0.38" />
          <path
            d="M2.2 14.5h15.6c.44 0 .74.45.56.86-.32.72-1.03 1.14-1.82 1.14H3.46c-.79 0-1.5-.42-1.82-1.14a.62.62 0 0 1 .56-.86Z"
            fill={secondary}
          />
        </svg>
      );

    case "business":
      return (
        <svg {...svgProps}>
          <rect x="3.2" y="3.5" width="8.2" height="13.7" rx="2" fill={secondary} />
          <rect x="11.4" y="7" width="5.4" height="10.2" rx="1.6" fill={primary} />
          <rect x="5.3" y="6.2" width="1.7" height="2" rx="0.45" fill="#1a1715" fillOpacity="0.3" />
          <rect x="7.8" y="6.2" width="1.7" height="2" rx="0.45" fill="#1a1715" fillOpacity="0.3" />
          <rect x="5.3" y="9.8" width="1.7" height="2" rx="0.45" fill="#1a1715" fillOpacity="0.3" />
          <rect x="7.8" y="9.8" width="1.7" height="2" rx="0.45" fill="#1a1715" fillOpacity="0.3" />
        </svg>
      );
  }
}
