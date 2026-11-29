import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { SITE_NAME, SITE_TAGLINE } from "./seo";

export const SHARE_CARD_SIZE = { width: 1200, height: 630 } as const;
export const SHARE_CARD_ALT = `${SITE_NAME}: ${SITE_TAGLINE}`;

/**
 * The one image Railor shares everywhere (Open Graph and Twitter/X), 1200x630:
 * the real logo lockup on the brand burgundy with the product line beneath it.
 * No figures, no provider names and no claims, so it never goes stale.
 */
export async function renderShareCard(): Promise<ImageResponse> {
  const logo = await readFile(path.join(process.cwd(), "public", "brand", "railor-r.png"));
  const logoSrc = `data:image/png;base64,${logo.toString("base64")}`;
  const tile = 132;
  const lift = 20;
  return new ImageResponse(
    (
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: "100%", height: "100%", padding: "68px 80px", background: "#f6f3ed", color: "#151310" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
          <div style={{ display: "flex", position: "relative", width: tile + lift, height: tile + lift }}>
            <div style={{ position: "absolute", left: lift, top: lift, width: tile, height: tile, borderRadius: 32, background: "#e9562a" }} />
            <div style={{ position: "absolute", left: 0, top: 0, width: tile, height: tile, borderRadius: 32, background: "#5a0124", display: "flex", alignItems: "center", justifyContent: "center" }}>
              {/* eslint-disable-next-line @next/next/no-img-element -- rendered by the image generator, not the browser */}
              <img src={logoSrc} width={Math.round(tile * 0.72 * 0.78)} height={Math.round(tile * 0.72)} alt="" />
            </div>
          </div>
          <div style={{ display: "flex", fontSize: 76, fontWeight: 700, letterSpacing: -2 }}>{SITE_NAME}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ display: "flex", fontSize: 80, fontWeight: 700, lineHeight: 1.04, letterSpacing: -3, maxWidth: 980 }}>Compare USD to INR rates, fees and payouts.</div>
          <div style={{ display: "flex", fontSize: 32, color: "#5d564d", maxWidth: 900 }}>See what actually arrives through banks, transfer apps and stablecoin rails.</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 28, color: "#5d564d" }}>
          <div style={{ display: "flex" }}>www.railor.xyz</div>
          <div style={{ display: "flex", padding: "10px 22px", borderRadius: 999, background: "#5a0124", color: "#ffffff", fontWeight: 600 }}>A comparison platform, not a bank</div>
        </div>
      </div>
    ),
    { ...SHARE_CARD_SIZE },
  );
}
