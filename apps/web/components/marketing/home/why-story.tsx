"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Pause, Play } from "lucide-react";
import { CompareVisual, ProductMark } from "./why-visuals";
import { toolHref } from "../../../lib/public-tools";
import s from "./why-story.module.css";

/** Films stay cached for a day or more. Raise this after re-rendering one, so visitors get the new version. */
const FILM_VERSION = "?v=2";

const products = [
  {
    id: "comparison", label: "Railor Comparison", title: "See what actually arrives.",
    body: "Compare providers side by side. Check fees, exchange rates and delivery times for your transfer.",
    action: "Compare providers", href: "/app/compare",
  },
  {
    id: "metabolic", label: "Metabolic AI", title: "Ask a cross-border question.",
    body: "Metabolic checks prices, provider documents and customer reports in parallel. Follow the sources behind its answer.",
    action: "Try Metabolic", href: "/app/ask", status: "Basic is free",
  },
  {
    id: "pay", label: "Railor Pay", title: "Get paid in stablecoins.",
    body: "Send a payment link or add checkout to your app. Customers scan and approve in their wallet, then your order updates itself.",
    action: "Visit Railor Pay", href: "https://pay.railor.xyz",
  },
  {
    id: "invoice", label: "Transfer check", title: "Check your transfer.",
    body: "Upload an invoice or a screenshot of a transfer quote to compare payouts after fees.",
    action: "Upload invoice or screenshot", href: "/app/freelancer",
  },
  // The workspace versions of these need a business account, so everyone starts at the open tool.
  {
    id: "intelligence", label: "Pricing intelligence", title: "See the gap between providers.",
    body: "Compare what each provider delivers for the same business payment. Look back to see how the gap has moved.",
    action: "See payout gaps", href: "/tools/pricing-intelligence", status: "Price history needs sign-in",
  },
  {
    id: "monitor", label: "FX monitor", title: "Watch a currency pair.",
    body: "Follow daily exchange rates and see what your payment would be worth. Set a target and get an alert when it is reached.",
    action: "Open FX monitor", href: "/tools/fx-monitor",
  },
  {
    id: "payroll", label: "Payroll pricing", title: "Price a whole pay run.",
    body: "Upload a payroll sheet to compare payouts for each person in their own currency. See what the priciest options would lose.",
    action: "Estimate a pay run", href: "/tools/payroll", status: "Sheet upload needs a business account",
  },
  {
    id: "api", label: "Railor API", title: "Put prices in your app.",
    body: "Request provider prices with one call. Or connect Railor to Claude, ChatGPT or Cursor and ask there.",
    action: "Read the quickstart", href: "/docs/quickstart", status: "Try it without a key",
  },
] as const;
const count = products.length;


export function WhyStory({ signedIn }: { signedIn: boolean }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [visible, setVisible] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [still, setStill] = useState(false);
  const [failed, setFailed] = useState(false);
  const film = useRef<HTMLVideoElement>(null);
  const section = useRef<HTMLDivElement>(null);
  const touch = useRef<[number, number] | null>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const product = products[index]!;
  const playing = visible && !paused && !reduced;
  const video = product.id !== "comparison" && !reduced && !still && !failed;

  useEffect(() => {
    setStill(Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData));
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let inView = false;
    const sync = () => {
      setVisible(inView && !document.hidden);
      setReduced(motion.matches);
    };
    const observer = new IntersectionObserver(([entry]) => {
      inView = (entry?.intersectionRatio ?? 0) >= 0.25;
      sync();
    }, { threshold: [0, 0.25] });
    sync();
    observer.observe(section.current!);
    document.addEventListener("visibilitychange", sync);
    motion.addEventListener("change", sync);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
      motion.removeEventListener("change", sync);
    };
  }, []);

  useEffect(() => {
    const element = film.current;
    if (!element || !video || !playing) return;
    let active = true;
    void element.play().catch(() => { if (active) setFailed(true); });
    return () => { active = false; element.pause(); };
  }, [index, video, playing]);

  function select(i: number) {
    if (i === index) return;
    setFailed(false);
    setIndex(i);
  }
  const href = toolHref(product.href, signedIn);
  return (
    <div ref={section} className={s.story} data-playing={playing} data-paused={paused} data-product={product.id}>
      <div className={s.menu}>
        <h2 id="why-title">Railor products</h2>
        <div role="tablist" aria-labelledby="why-title" className={s.tabs}>
          {products.map((item, i) => (
            <button key={item.id} type="button" ref={el => { buttons.current[i] = el; }}
              role="tab" aria-selected={index === i} id={"product-" + item.id}
              aria-controls="product-demo" tabIndex={index === i ? 0 : -1}
              onClick={() => select(i)}
              onKeyDown={event => {
                const destinations: Record<string, number> = {
                  ArrowLeft: (i + count - 1) % count, ArrowUp: (i + count - 1) % count, ArrowRight: (i + 1) % count,
                  ArrowDown: (i + 1) % count, Home: 0, End: count - 1,
                };
                const next = destinations[event.key];
                if (next === undefined) return;
                event.preventDefault();
                select(next);
                buttons.current[next]?.focus();
              }}>
              <ProductMark id={item.id} />{item.label}
            </button>
          ))}
        </div>
      </div>
      <div className={s.panel} role="tabpanel" id="product-demo" aria-labelledby={"product-" + product.id}
        onFocus={event => { if (event.target instanceof HTMLAnchorElement) setPaused(true); }}>
        <div className={s.picture}
          onTouchStart={event => { const t = event.touches[0]; touch.current = t ? [t.clientX, t.clientY] : null; }}
          onTouchEnd={event => {
            const end = event.changedTouches[0];
            if (!end || !touch.current) return;
            const dx = end.clientX - touch.current[0];
            if (Math.abs(dx) > Math.max(45, Math.abs(end.clientY - touch.current[1]) * 1.5)) select((index + (dx > 0 ? count - 1 : 1)) % count);
            touch.current = null;
          }}>
          <div key={product.id} className={s.scene} aria-hidden>
            {product.id === "comparison" ? <CompareVisual /> : video ? (
              <video ref={film} muted playsInline preload="none" poster={`/video/products/${product.id}.jpg${FILM_VERSION}`}
                src={`/video/products/${product.id}.mp4${FILM_VERSION}`}
                onEnded={() => select((index + 1) % count)}
                onError={() => setFailed(true)} />
            ) : <img src={`/video/products/${product.id}.jpg${FILM_VERSION}`} alt="" />}
          </div>
          <span className={s.caption}>{String(index + 1).padStart(2, "0")} / {String(count).padStart(2, "0")} &nbsp; · &nbsp; Example</span>
          {!reduced && <button type="button" className={s.play} aria-label={paused ? "Play product tour" : "Pause product tour"}
            onClick={() => setPaused(value => !value)}>{paused ? <Play /> : <Pause />}</button>}
          {!video && <span key={"progress-" + product.id} className={s.progress} aria-hidden
            onAnimationIteration={() => { if (playing) select((index + 1) % count); }} />}
        </div>
        <div className={s.copy}>
          <h3>{product.title}</h3>
          <p>{product.body}</p>
          <div><Link href={href} prefetch={false}>{!signedIn && product.id === "invoice" ? "Check a transfer" : product.action} <ArrowRight size={17} aria-hidden /></Link>
            {"status" in product && <small>{product.status}</small>}
          </div>
        </div>
      </div>
    </div>
  );
}
