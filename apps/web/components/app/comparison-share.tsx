"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Copy, Download, Share2, X } from "lucide-react";
import type { GatewayMatchup } from "../../lib/gateway-matchup";
import type { PriceRow } from "@railor/core";
import { comparisonGap, priceLabel, type QuoteInput } from "../../lib/provider-quote";
import { formatCurrencyMoney } from "../../lib/format-provider-facts";
import { formatFeeAmountCell } from "../../lib/compare-presets";
import { deliveryDuration, providerDelivery } from "../../lib/delivery-window";
import { providerFacts } from "../../lib/provider-facts";
import { providerMark } from "./provider-logo";
import s from "./provider-workspace.module.css";

type Snapshot = { input: QuoteInput; rows: PriceRow[]; checkedAt: string };

type CardSide = {
  providerName: string; providerSlug: string; logoUrl?: string;
  value: string; detail: string; timing: string; source: string; winner: boolean;
};
type ShareCard = {
  fileName: string; context: string; headline: string; caption: string; footer: string;
  sides: CardSide[];
};

function transferCard({ input, rows, checkedAt }: Snapshot): ShareCard {
  const { from, to, amount } = input;
  const gap = comparisonGap(rows, to);
  const winner = gap?.winner == null ? null : rows[gap.winner];
  return {
    fileName: `railor-${from}-${to}.png`,
    context: `${formatCurrencyMoney(Number(amount), from)} ${from}  →  ${to}`,
    headline: winner ? "+" + gap!.amount : gap ? "Same payout" : "Payout estimates",
    caption: winner ? `Higher estimated payout with ${winner.providerName}` : rows.map(row => row.providerName).join("  vs  "),
    footer: new Date(checkedAt).toISOString().slice(0,16).replace("T"," ") + " UTC   ·   Estimates may change",
    sides: rows.map((row, index) => ({
      providerName: row.providerName, providerSlug: row.providerSlug, logoUrl: row.logoUrl,
      value: formatCurrencyMoney(row.recipientAmount!, to),
      detail: row.feeAmount == null ? "Confirm fees" : "Fee  " + formatFeeAmountCell(row, from),
      timing: deliveryDuration(providerDelivery(row, providerFacts(row.providerSlug, { from, to })?.delivery?.label)) ?? "Timing not published",
      source: priceLabel(row), winner: gap?.winner === index,
    })),
  };
}

function gatewayCard({ brands, names, example, checkedOn, card, markets }: GatewayMatchup): ShareCard {
  const winner = example?.winner;
  const fact = (label: string, index: number) => card.find(row => row.label.startsWith(label))?.[index === 0 ? "a" : "b"];
  return {
    fileName: "railor-" + brands.map(b => b.slug).join("-vs-") + ".png",
    context: example ? example.where + "  ·  " + example.amount : "Payment gateways",
    headline: !example ? "Gateway coverage" : winner == null ? "Same fee" : example.gap + " less",
    caption: winner == null ? names.join("  vs  ") : "Lower processing fee with " + names[winner],
    footer: "Rates checked " + checkedOn + "   ·   Contract pricing may vary",
    sides: brands.map((brand, i) => ({
      providerSlug: brand.slug, providerName: brand.name, winner: winner === i,
      value: example?.fees[i] ?? markets[i]!,
      detail: example ? "Processing fee" : fact("Fee", i) ?? "Check with gateway",
      timing: example?.settlement[i] ?? fact("Money arrives", i) ?? "Check with gateway",
      source: "Published terms",
    })),
  };
}

async function loadMark(row: CardSide) {
  const { url } = providerMark(row.providerSlug, row.logoUrl);
  if (!url) return null;
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.src = url;
  try {
    await image.decode();
    return image.naturalWidth > 1 ? image : null;
  } catch {
    return null;
  }
}

// Render only the quote fields shown in the preview. Never capture the workspace or user details.
async function drawCard(canvas: HTMLCanvasElement, { sides: rows, context, headline, caption, footer }: ShareCard) {
  const logo = new Image();
  logo.src = "/brand/railor-r.png";
  const [marks] = await Promise.all([Promise.all(rows.map(loadMark)), logo.decode().catch(() => null), document.fonts.ready]);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Image export unavailable");
  const bg = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  bg.addColorStop(0, "#161218");
  bg.addColorStop(.62, "#380c20");
  bg.addColorStop(1, "#a5351b");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 36; i++) {
    ctx.strokeStyle = "rgba(255,153,98,.24)";
    ctx.beginPath();
    ctx.moveTo(540 + i * 12, -15);
    ctx.bezierCurveTo(850, 100 + i * 4, 905 + i * 6, 370 - i * 10, 1210, 200 + i * 4);
    ctx.stroke();
  }
  const text = (label: string, x: number, y: number, size: number, color = "#fff9ef", weight = 500, max = 1060) => {
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size}px "Inter Variable", Arial, sans-serif`;
    ctx.fillText(label, x, y, max);
  };
  if (logo.naturalWidth) ctx.drawImage(logo, 65, 53, 41, 51);
  text("Railor", logo.naturalWidth ? 119 : 64, 96, 48, undefined, 700);
  text(context, 64, 178, 32);
  text(headline, 60, 299, 100, "#ffb48a", 700);
  text(caption, 64, 357, 34);
  ctx.fillStyle = "#fffaf3";
  ctx.beginPath();
  ctx.roundRect(60, 405, 1080, 355, 24);
  ctx.fill();
  ctx.fillStyle = "#ded3cc";
  ctx.fillRect(600, 443, 2, 278);
  rows.forEach((row, i) => {
    const x = 99 + i * 540;
    const mark = marks[i];
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, 433, 54, 54, 14);
    ctx.fillStyle = "#fff";
    ctx.fill();
    ctx.strokeStyle = "#e6dfd9";
    ctx.stroke();
    ctx.clip();
    if (mark) {
      const scale = 44 / Math.max(mark.naturalWidth, mark.naturalHeight);
      const w = mark.naturalWidth * scale, h = mark.naturalHeight * scale;
      ctx.drawImage(mark, x + (54 - w) / 2, 433 + (54 - h) / 2, w, h);
    } else {
      text(row.providerName.charAt(0), x + 15, 471, 31, "#63203a", 700);
    }
    ctx.restore();
    text(row.providerName, x + 70, 472, 33, "#221a1e", 650, 384);
    text(row.value, x, 553, 57, row.winner ? "#087346" : "#221a1e", 700, 454);
    text(row.detail, x, 601, 28, "#403736", 500, 454);
    text("Delivery", x, 646, 26, "#403736");
    // Keep ranges and conditions such as the bank receipt cutoff together.
    const words = row.timing.split(/\s+/);
    let split = words.length;
    while (split > 1 && ctx.measureText(words.slice(0, split).join(" ")).width > 336) split--;
    if (split > 1 && split < words.length && /^(after|from|within|of|in)$/i.test(words[split - 1]!)) split--;
    text(words.slice(0, split).join(" "), x + 118, 646, 26, "#221a1e", 600, 336);
    if (split < words.length) text(words.slice(split).join(" "), x, 681, 24, "#403736", 500, 454);
    text(row.source, x, 729, 24, "#716862", 500, 454);
  });
  text(footer, 64, 842, 24, "#ffe1d5", 450, 805);
  text("railor.xyz", 971, 842, 32, undefined, 660);
  return new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(), "image/png"));
}

export function ComparisonShare({ input, rows, checkedAt, close }: Snapshot & { close: () => void }) {
  const card = useMemo(() => transferCard({ input, rows, checkedAt }), [input, rows, checkedAt]);
  return <ShareDialog card={card} close={close} />;
}

export function GatewayShare({ matchup, close }: { matchup: GatewayMatchup; close: () => void }) {
  const card = useMemo(() => gatewayCard(matchup), [matchup]);
  return <ShareDialog card={card} close={close} />;
}

function ShareDialog({ card, close }: { card: ShareCard; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [file, setFile] = useState<File>();
  const [message, setMessage] = useState("");
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    let active = true;
    drawCard(canvas.current!, card).then(blob => {
      if (active) setFile(new File([blob], card.fileName, { type: "image/png" }));
    }).catch(() => { if (active) setMessage("Could not create the card. Close and try again."); });
    return () => { active = false; el.close(); };
  }, [card]);

  function download() {
    if (!file) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  async function copy() {
    if (!file) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": file })]);
      setMessage("Image copied.");
    } catch { setMessage("Copy unavailable. Download the PNG instead."); }
  }
  async function send() {
    if (!file) return;
    try { await navigator.share({ title: "Railor comparison", files: [file] }); }
    catch (error) {
      if (!(error instanceof Error && error.name === "AbortError")) setMessage("Sharing unavailable. Download the PNG instead.");
    }
  }
  return <dialog ref={dialog} aria-labelledby="share-title" className={s.dialog} onCancel={close}
    onClick={e => { if (e.target === e.currentTarget) close(); }}>
    <div>
      <header><h2 id="share-title">Share comparison</h2><button aria-label="Close" onClick={close}><X size={20} /></button></header>
      <canvas width={1200} height={900} ref={canvas} aria-label={card.sides.map(r => r.providerName + " " + r.value + ", " + r.detail + ", " + r.timing).join(" vs ")} />
      <footer>
        <button onClick={download} disabled={!file}><Download size={16} /> Download PNG</button>
        {typeof ClipboardItem !== "undefined" && <button onClick={copy} disabled={!file}><Copy size={16} /> Copy image</button>}
        {file && navigator.canShare?.({ files: [file] }) && <button onClick={send}><Share2 size={16} /> Share</button>}
      </footer>
      {message && <p role="status">{message}</p>}
    </div>
  </dialog>;
}
