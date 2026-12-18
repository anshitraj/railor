"use client";
import Image from "next/image";
import { useLayoutEffect, useRef, useState } from "react";
import { AppWindow, Maximize2, X, ZoomIn, ZoomOut } from "lucide-react";

const screens = {
  history: [1551, 546, "History filters, search box and recent price checks with a Resume link"],
  activity: [1551, 660, "Activity and payments expanded to show seven days of price checks and provider visits"],
  prices: [1380, 1536, "Business profile set to Getting paid, with USD sent and INR received"],
  results: [1380, 990, "Prices sorted by Highest payout with Fastest and Lowest fee available"],
  details: [1734, 1152, "Provider estimate with payout, total cost, delivery time and identity check tabs"],
  saved: [1566, 525, "Popular corridors with a Save button on each currency pair"],
  watch: [1566, 254, "Saved USD to INR route with Compare and Updates actions"],
  alerts: [600, 932, "Rate update choices for daily, weekly or threshold alerts"],
  corridors: [1566, 651, "Company route form showing company country, customer type, destination, asset and currency"],
  keys: [1545, 528, "Developers, API keys tab with the Create live key button"],
  usage: [1545, 567, "Usage overview showing request counts, error rate and latency"],
  ai: [1530, 902, "Connect via AI setup with a list of clients and a Continue button"],
} as const;
export type ScreenName = keyof typeof screens;

const labels: Record<ScreenName, string> = {
  history: "History", activity: "Weekly activity", details: "Provider details", prices: "Convert currencies",
  results: "Provider prices", saved: "Popular corridors", watch: "Saved routes", alerts: "Rate updates",
  corridors: "Why this route", keys: "API keys", usage: "Usage", ai: "Connect via AI",
};

const levels = [1, 1.5, 2, 3, 4] as const;

export function Screen({ name, children, eager = false }: { name: ScreenName; children?: React.ReactNode; eager?: boolean }) {
  const [width, height, alt] = screens[name];
  const src = "/images/docs/" + name + ".webp";
  const dialog = useRef<HTMLDialogElement>(null);
  const viewer = useRef<HTMLDivElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const focus = useRef({ x: 0.5, y: 0.5 });
  const [level, setLevel] = useState(0);
  const zoom = levels[level] ?? 1;

  function change(next: number, point?: { clientX: number; clientY: number }) {
    const frame = viewer.current?.getBoundingClientRect();
    const picture = image.current?.getBoundingClientRect();
    if (!frame || !picture || next < 0 || next >= levels.length) return;
    focus.current = {
      x: ((point?.clientX ?? frame.left + frame.width / 2) - picture.left) / picture.width,
      y: ((point?.clientY ?? frame.top + frame.height / 2) - picture.top) / picture.height,
    };
    setLevel(next);
  }

  useLayoutEffect(() => {
    const box = viewer.current;
    const img = image.current;
    if (!box || !img || !dialog.current?.open) return;
    // Keep keyboard zoom and scrolling available when a control reaches its limit.
    if (!level || level === levels.length - 1) box.focus({ preventScroll: true });
    box.scrollTo(img.offsetLeft + focus.current.x * img.width - box.clientWidth / 2,
      img.offsetTop + focus.current.y * img.height - box.clientHeight / 2);
  }, [level]);
  return (
    <figure className="manual-shot" data-portrait={height > width}>
      <button type="button" aria-label={"Enlarge screenshot of " + alt} aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
        <span><AppWindow size={15} />{labels[name]}<Maximize2 size={14} />Expand</span>
        <Image src={src} width={width} height={height} alt={alt} unoptimized priority={eager} />
      </button>
      {children && <figcaption>{children}</figcaption>}
      <dialog ref={dialog} className="manual-zoom" aria-label={alt} onClose={() => setLevel(0)}
        onKeyDown={e => {
          if (e.ctrlKey || e.metaKey || e.altKey) return;
          if (e.key === "+" || e.key === "=") change(level + 1);
          else if (e.key === "-") change(level - 1);
          else if (e.key === "0") change(0);
          else return;
          e.preventDefault();
        }}
        onClick={e => { if (e.target === dialog.current) dialog.current.close(); }}>
        <header>
          <span>{labels[name]}</span>
          <button type="button" aria-label="Zoom out" disabled={!level} onClick={() => change(level - 1)}><ZoomOut size={19} /></button>
          <button type="button" aria-label="Fit to window" title="Fit to window (0)" onClick={() => change(0)}>
            <output>{zoom * 100}%</output>
          </button>
          <button type="button" aria-label="Zoom in" disabled={level === levels.length - 1} onClick={() => change(level + 1)}><ZoomIn size={19} /></button>
          <button type="button" aria-label="Close screenshot" onClick={() => dialog.current?.close()}><X size={20} /></button>
        </header>
        <div ref={viewer} tabIndex={0} role="region" aria-label="Screenshot. Use plus and minus to zoom, zero to fit and arrow keys to scroll.">
          <div>
            <Image ref={image} src={src} width={width} height={height} alt={alt} unoptimized
              style={{ width: `calc(min(100cqw, 100cqh * ${width / height}) * ${zoom})`, cursor: zoom === 4 ? "zoom-out" : "zoom-in" }}
              onClick={e => change(zoom === 4 ? 0 : level + 1, e)} />
          </div>
        </div>
      </dialog>
    </figure>
  );
}
