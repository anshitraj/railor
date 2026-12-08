import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { SHARE_CARD_SIZE } from "./share-card";
import type { MatchupRow } from "./gateway-matchup";

export interface MatchupCardInput {
  names: [string, string];
  verdict: string;
  rows: MatchupRow[];
  /** e.g. "Published rates, checked 9 December 2026" */
  footnote: string;
}

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);
// The image generator's built-in font has no rupee or naira sign.
const plain = (text: string) => text.replace(/₹/g, "INR ").replace(/₦/g, "NGN ").replace(/₵/g, "GHS ").replace(/→/g, "to");

/** The card people send each other: who is compared, the main difference, and that it is from Railor. */
export async function renderMatchupCard({ names, verdict, rows, footnote }: MatchupCardInput): Promise<ImageResponse> {
  const logo = await readFile(path.join(process.cwd(), "public", "brand", "railor-logo.png"));
  const logoSrc = `data:image/png;base64,${logo.toString("base64")}`;
  const label = 210;
  const column = (1200 - 112 - label - 32) / 2;
  const title = `${names[0]} vs ${names[1]}`;
  return new ImageResponse(
    (
      <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", padding: "30px 56px", background: "#f6f3ed", color: "#151310" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- rendered by the image generator, not the browser */}
          <img src={logoSrc} width={Math.round(64 * 748 / 240)} height={64} alt="Railor" />
          <div style={{ display: "flex", padding: "8px 20px", borderRadius: 999, background: "#5a0124", color: "#ffffff", fontSize: 22 }}>Compared on Railor</div>
        </div>
        <div style={{ display: "flex", marginTop: 14, fontSize: title.length > 28 ? 46 : 60, letterSpacing: -2 }}>{title}</div>
        <div style={{ display: "flex", marginTop: 4, fontSize: 25, lineHeight: 1.3, color: "#5a0124" }}>{plain(clip(verdict, 150))}</div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 14, padding: "0 16px", borderRadius: 18, background: "#ffffff", border: "1px solid #e4ded3" }}>
          <div style={{ display: "flex", padding: "10px 0", fontSize: 22 }}>
            <div style={{ display: "flex", width: label }} />
            <div style={{ display: "flex", width: column, paddingRight: 16 }}>{clip(names[0], 28)}</div>
            <div style={{ display: "flex", width: column }}>{clip(names[1], 28)}</div>
          </div>
          {rows.slice(0, 3).map((row) => (
            <div key={row.label} style={{ display: "flex", padding: "9px 0", borderTop: "1px solid #eee9df", fontSize: 21, lineHeight: 1.3 }}>
              <div style={{ display: "flex", width: label, color: "#6f675c", paddingRight: 12 }}>{plain(clip(row.label, 36))}</div>
              <div style={{ display: "flex", width: column, paddingRight: 16 }}>{plain(clip(row.a, 72))}</div>
              <div style={{ display: "flex", width: column }}>{plain(clip(row.b, 72))}</div>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", marginTop: "auto", justifyContent: "space-between", fontSize: 22, color: "#5d564d" }}>
          <div style={{ display: "flex" }}>{footnote}</div>
          <div style={{ display: "flex" }}>www.railor.xyz</div>
        </div>
      </div>
    ),
    { ...SHARE_CARD_SIZE },
  );
}
