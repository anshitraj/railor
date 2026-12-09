import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { brandLogoUri, type LogoBrand } from "./brand-logo";
import { SHARE_CARD_SIZE } from "./share-card";
import type { MatchupRow } from "./gateway-matchup";

export interface MatchupCardInput {
  names: [string, string];
  /** Who is compared, so each column can carry the company's logo. */
  brands?: [LogoBrand, LogoBrand];
  verdict: string;
  rows: MatchupRow[];
  /** e.g. "Published rates, checked 9 December 2026" */
  footnote: string;
}

/** Cuts at a word, never inside one. */
const clip = (text: string, max: number) => {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.·-]+$/, "")}…`;
};
// The image generator's built-in font has no rupee or naira sign.
const plain = (text: string) => text.replace(/₹/g, "INR ").replace(/₦/g, "NGN ").replace(/₵/g, "GHS ").replace(/→/g, "to");
const TILE = 44;

/** A company's mark in a white tile, or its initial when no drawable logo was found. */
function Mark({ name, uri }: { name: string; uri: string | null }) {
  if (!uri) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: TILE, height: TILE, borderRadius: 12, background: "#5a0124", color: "#ffffff", fontSize: 24 }}>
        {name.trim().charAt(0).toUpperCase() || "?"}
      </div>
    );
  }
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: TILE, height: TILE, borderRadius: 12, background: "#ffffff", border: "1px solid #e4ded3" }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- rendered by the image generator, not the browser */}
      <img src={uri} width={TILE - 12} height={TILE - 12} alt="" style={{ objectFit: "contain" }} />
    </div>
  );
}

/** The card people send each other: who is compared, the main difference, and that it is from Railor. */
export async function renderMatchupCard(input: MatchupCardInput): Promise<Response> {
  // Flags are drawn from an emoji set fetched while rendering. If that fetch fails, send the card with currency codes alone.
  try {
    return await draw(input);
  } catch {
    const plainChip = (chip: string) => chip.replace(/^(?:\p{Regional_Indicator}{2}|\p{Extended_Pictographic})\s*/u, "");
    return draw({ ...input, rows: input.rows.map((row) => (row.chips ? { ...row, chips: [row.chips[0].map(plainChip), row.chips[1].map(plainChip)] } : row)) });
  }
}

async function draw({ names, brands, verdict, rows, footnote }: MatchupCardInput): Promise<Response> {
  const [logo, markA, markB] = await Promise.all([
    readFile(path.join(process.cwd(), "public", "brand", "railor-logo.png")),
    brands ? brandLogoUri(brands[0]) : null,
    brands ? brandLogoUri(brands[1]) : null,
  ]);
  const logoSrc = `data:image/png;base64,${logo.toString("base64")}`;
  const label = 190;
  const column = (1200 - 112 - label - 32) / 2;
  const title = `${names[0]} vs ${names[1]}`;
  const shown = rows.slice(0, 5);
  const cell = shown.length > 4 ? 19 : 23;
  const image = new ImageResponse(
    (
      <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", padding: "26px 56px", background: "#f6f3ed", color: "#151310" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- rendered by the image generator, not the browser */}
          <img src={logoSrc} width={Math.round(56 * 748 / 240)} height={56} alt="Railor" />
          <div style={{ display: "flex", padding: "8px 20px", borderRadius: 999, background: "#5a0124", color: "#ffffff", fontSize: 22 }}>Compared on Railor</div>
        </div>
        <div style={{ display: "flex", marginTop: 10, fontSize: title.length > 28 ? 42 : 52, letterSpacing: -2 }}>{title}</div>
        <div style={{ display: "flex", marginTop: 2, fontSize: 22, lineHeight: 1.3, color: "#5a0124" }}>{plain(clip(verdict, 140))}</div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 10, padding: "0 16px", borderRadius: 18, background: "#ffffff", border: "1px solid #e4ded3" }}>
          <div style={{ display: "flex", alignItems: "center", padding: "8px 0", fontSize: 24 }}>
            <div style={{ display: "flex", width: label }} />
            <div style={{ display: "flex", alignItems: "center", width: column, paddingRight: 16 }}>
              {brands ? <Mark name={names[0]} uri={markA} /> : null}
              <div style={{ display: "flex", marginLeft: brands ? 12 : 0 }}>{clip(names[0], 22)}</div>
            </div>
            <div style={{ display: "flex", alignItems: "center", width: column }}>
              {brands ? <Mark name={names[1]} uri={markB} /> : null}
              <div style={{ display: "flex", marginLeft: brands ? 12 : 0 }}>{clip(names[1], 22)}</div>
            </div>
          </div>
          {shown.map((row) => (
            <div key={row.label} style={{ display: "flex", alignItems: "center", padding: shown.length > 4 ? "7px 0" : "9px 0", borderTop: "1px solid #eee9df", fontSize: cell, lineHeight: 1.25 }}>
              <div style={{ display: "flex", width: label, color: "#6f675c", paddingRight: 12 }}>{plain(clip(row.label, 30))}</div>
              {[0, 1].map((side) => (
                <div key={side} style={{ display: "flex", flexWrap: "wrap", width: side === 0 ? column : column - 16, paddingRight: side === 0 ? 16 : 0 }}>
                  {row.chips ? (
                    row.chips[side]!.length ? (
                      row.chips[side]!.map((chip) => (
                        <div key={chip} style={{ display: "flex", margin: "2px 8px 2px 0", padding: "3px 12px", borderRadius: 999, background: "#f3eee4", border: "1px solid #e4ded3", fontSize: cell - 2 }}>{plain(clip(chip, 26))}</div>
                      ))
                    ) : (
                      <div style={{ display: "flex", color: "#6f675c" }}>Not checked yet</div>
                    )
                  ) : (
                    plain(clip(side === 0 ? row.a : row.b, 100))
                  )}
                </div>
              ))}
            </div>
          ))}
        </div>
        <div style={{ display: "flex", marginTop: "auto", justifyContent: "space-between", fontSize: 20, color: "#5d564d" }}>
          <div style={{ display: "flex" }}>{footnote}</div>
          <div style={{ display: "flex" }}>www.railor.xyz</div>
        </div>
      </div>
    ),
    { ...SHARE_CARD_SIZE },
  );
  // Read it now so a failed emoji fetch is caught here and not while the response streams.
  return new Response(await image.arrayBuffer(), { headers: image.headers });
}
