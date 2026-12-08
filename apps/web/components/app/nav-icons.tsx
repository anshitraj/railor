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
  | "directory"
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
  size = 18,
  className,
}: NavGlyphProps) {
  const sw = active ? 1.9 : 1.65;
  const svgProps = {
    width: size,
    height: size,
    viewBox: "0 0 20 20",
    fill: "none" as const,
    stroke: "currentColor",
    strokeWidth: sw,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
    className,
  };

  switch (name) {
    case "home":
      return (
        <svg {...svgProps}>
          <path d="M2.75 9.2 10 3l7.25 6.2" />
          <path d="M4.5 7.9v8.1a1.25 1.25 0 0 0 1.25 1.25h8.5A1.25 1.25 0 0 0 15.5 16V7.9" />
          <path d="M8.25 17.25v-4.75a1 1 0 0 1 1-1h1.5a1 1 0 0 1 1 1v4.75" />
        </svg>
      );

    case "ask":
      return (
        <svg {...svgProps}>
          <path d="M10 2.75 11.75 8.25 17.25 10l-5.5 1.75L10 17.25l-1.75-5.5L2.75 10l5.5-1.75L10 2.75Z" />
        </svg>
      );

    case "convert":
      return (
        <svg {...svgProps}>
          <path d="M4.25 7h11.5" />
          <path d="m12.75 4 3 3-3 3" />
          <path d="M15.75 13H4.25" />
          <path d="m7.25 10-3 3 3 3" />
        </svg>
      );

    case "invoice":
      return (
        <svg {...svgProps}>
          <path d="M5 3.75A1.5 1.5 0 0 1 6.5 2.25h5l3.75 3.75v10.25a1.5 1.5 0 0 1-1.5 1.5h-7.25a1.5 1.5 0 0 1-1.5-1.5V3.75Z" />
          <path d="M11.5 2.25V6h3.75" />
          <path d="m7.75 11.75 1.65 1.65 3.1-3.3" />
        </svg>
      );

    case "payroll":
      return (
        <svg {...svgProps}>
          <circle cx="8" cy="7" r="2.75" />
          <path d="M3.25 16.5a4.75 4.75 0 0 1 9.5 0" />
          <circle cx="14.25" cy="7.75" r="2" />
          <path d="M14.75 12.1a3.75 3.75 0 0 1 2.75 4.4" />
        </svg>
      );

    case "compare":
      return (
        <svg {...svgProps}>
          <rect x="3" y="3" width="14" height="14" rx="2.5" />
          <path d="M7 13.25v-3" />
          <path d="M10 13.25V6.75" />
          <path d="M13 13.25V9" />
        </svg>
      );

    case "map":
      return (
        <svg {...svgProps}>
          <circle cx="10" cy="10" r="7" />
          <ellipse cx="10" cy="10" rx="3.1" ry="7" />
          <path d="M3.25 10h13.5" />
        </svg>
      );

    case "saved":
      return (
        <svg {...svgProps}>
          <path d="M5.5 3.75a1.25 1.25 0 0 1 1.25-1.25h6.5a1.25 1.25 0 0 1 1.25 1.25v13.5L10 14.1l-4.5 3.15V3.75Z" />
        </svg>
      );

    case "agent":
      return (
        <svg {...svgProps}>
          <circle cx="10" cy="10" r="7" />
          <polygon points="12.75,7.25 11,11 7.25,12.75 9,9" />
        </svg>
      );

    case "company":
      return (
        <svg {...svgProps}>
          <path d="M4 17V4.25A1.25 1.25 0 0 1 5.25 3h6.5A1.25 1.25 0 0 1 13 4.25V17" />
          <path d="M13 8.25h2.25a1.25 1.25 0 0 1 1.25 1.25V17" />
          <path d="M2.5 17h15" />
          <path d="M7 6.5h3" />
          <path d="M7 9.75h3" />
          <path d="M7 13h3" />
        </svg>
      );

    case "directory":
      return (
        <svg {...svgProps}>
          <rect x="3" y="3" width="5.75" height="5.75" rx="1.4" />
          <rect x="11.25" y="3" width="5.75" height="5.75" rx="1.4" />
          <rect x="3" y="11.25" width="5.75" height="5.75" rx="1.4" />
          <rect x="11.25" y="11.25" width="5.75" height="5.75" rx="1.4" />
        </svg>
      );

    case "find-route":
      return (
        <svg {...svgProps}>
          <circle cx="5.25" cy="14.75" r="2.25" />
          <circle cx="14.75" cy="5.25" r="2.25" />
          <path d="M7 13c1.5-2 4.5-1 6-3 .5-.65.8-1.45.95-2.5" />
        </svg>
      );

    case "activity":
      return (
        <svg {...svgProps}>
          <rect x="2.75" y="3.5" width="14.5" height="13" rx="2.5" />
          <path d="M5 10.5h2.4l1.5-3.5 2.2 6 1.5-2.5H15" />
        </svg>
      );

    case "developers":
      return (
        <svg {...svgProps}>
          <rect x="2.75" y="3.5" width="14.5" height="13" rx="2.5" />
          <path d="m6.25 8 2.4 2-2.4 2" />
          <path d="M10.75 12.25h3" />
        </svg>
      );

    case "connectors":
      return (
        <svg {...svgProps}>
          <path d="M8.5 11.5 11.5 8.5" />
          <path d="M7.5 13.75a3.2 3.2 0 0 1-1.25-6.15l1.6-1.6a3.2 3.2 0 0 1 4.5 4.5" />
          <path d="M12.5 6.25a3.2 3.2 0 0 1 1.25 6.15l-1.6 1.6a3.2 3.2 0 0 1-4.5-4.5" />
        </svg>
      );

    case "settings":
      return (
        <svg {...svgProps}>
          <circle cx="10" cy="10" r="2.6" />
          <path d="M10 3.1v1.45M10 15.45V16.9M3.1 10h1.45M15.45 10H16.9M5.12 5.12l1.02 1.02M13.86 13.86l1.02 1.02M14.88 5.12l-1.02 1.02M6.14 13.86l-1.02 1.02" />
          <circle cx="10" cy="10" r="5.4" strokeDasharray="2.2 1.7" />
        </svg>
      );

    case "help":
      return (
        <svg {...svgProps}>
          <path d="M10 3a7 7 0 1 1-4.95 11.95L2.75 16.5l1.1-2.75A7 7 0 0 1 10 3Z" />
          <path d="M8.1 7.9a2 2 0 0 1 3.85.75c0 1.25-1.95 1.55-1.95 2.75" />
          <circle cx="10" cy="14" r="0.65" fill="currentColor" stroke="none" />
        </svg>
      );

    case "wallet":
      return (
        <svg {...svgProps}>
          <rect x="2.75" y="4.5" width="14.5" height="11.5" rx="2.25" />
          <path d="M12.5 9h4.75v3H12.5a1.5 1.5 0 0 1 0-3Z" />
          <circle cx="13" cy="10.5" r="0.6" fill="currentColor" stroke="none" />
        </svg>
      );

    case "more":
      return (
        <svg {...svgProps}>
          <rect x="3.5" y="3.5" width="5" height="5" rx="1.25" />
          <rect x="11.5" y="3.5" width="5" height="5" rx="1.25" />
          <rect x="3.5" y="11.5" width="5" height="5" rx="1.25" />
          <rect x="11.5" y="11.5" width="5" height="5" rx="1.25" />
        </svg>
      );

    case "plan":
      return (
        <svg {...svgProps}>
          <rect x="3" y="3" width="14" height="14" rx="2.75" />
          <path d="M10 6 13.75 10 10 14 6.25 10 10 6Z" />
        </svg>
      );

    case "sign-in":
      return (
        <svg {...svgProps}>
          <path d="M11 3.5h4.25a1.25 1.25 0 0 1 1.25 1.25v10.5a1.25 1.25 0 0 1-1.25 1.25H11" />
          <path d="M3.5 10h8.75" />
          <path d="m9.25 7 3 3-3 3" />
        </svg>
      );

    case "sign-out":
      return (
        <svg {...svgProps}>
          <path d="M9 3.5H4.75A1.25 1.25 0 0 0 3.5 4.75v10.5A1.25 1.25 0 0 0 4.75 16.5H9" />
          <path d="M8.25 10H17" />
          <path d="m14 7 3 3-3 3" />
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
  size = 16,
  className,
}: ProfileGlyphProps) {
  const sw = active ? 1.9 : 1.65;
  const svgProps = {
    width: size,
    height: size,
    viewBox: "0 0 20 20",
    fill: "none" as const,
    stroke: "currentColor",
    strokeWidth: sw,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
    className,
  };

  switch (profile) {
    case "personal":
      return (
        <svg {...svgProps}>
          <circle cx="10" cy="6.75" r="3" />
          <path d="M4.25 16.5a5.75 5.75 0 0 1 11.5 0" />
        </svg>
      );

    case "freelancer":
      return (
        <svg {...svgProps}>
          <rect x="4" y="4.25" width="12" height="8.5" rx="1.5" />
          <path d="M2.5 15.25h15" />
        </svg>
      );

    case "business":
      return (
        <svg {...svgProps}>
          <path d="M4 17V4.25A1.25 1.25 0 0 1 5.25 3h6.5A1.25 1.25 0 0 1 13 4.25V17" />
          <path d="M13 8.25h2.25a1.25 1.25 0 0 1 1.25 1.25V17" />
          <path d="M2.5 17h15" />
          <path d="M7 7h3M7 10.25h3" />
        </svg>
      );
  }
}
