"use client";

import { createContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Bell, Check, Mail } from "lucide-react";
import { Flag } from "@railor/ui";
import { ProviderLogo } from "../../app/provider-logo";
import { RailorMark } from "../../brand";
import styles from "./why-rows.module.css";

/**
 * The moving pictures beside each "Why Railor" row. Each one plays when it is
 * mostly on screen, holds so it can be read, rewinds and plays again for as
 * long as it stays in view; off screen it rests as a finished still. Figures
 * are examples, labelled as such. With reduced motion nothing is hidden or
 * animated: the finished picture is simply there.
 */

const SeenContext = createContext(false);
const prefersReducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** How long a picture holds once played, and how long its rewind takes. */
const HOLD_MS = 5200;
const REWIND_MS = 750;

/** The tinted panel a picture sits on. It arms its children, then plays them on a loop while it is on screen. */
export function Scene({ tint, label, tone, children }: { tint: string; label?: string; tone?: "dark"; children: ReactNode }) {
  const node = useRef<HTMLDivElement>(null);
  const [armed, setArmed] = useState(false);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    const element = node.current;
    if (!element || typeof IntersectionObserver === "undefined" || prefersReducedMotion()) return;
    setArmed(true);
    let timer = 0;
    let visible = false;
    const play = () => {
      setSeen(true);
      timer = window.setTimeout(rewind, HOLD_MS);
    };
    const rewind = () => {
      if (!visible) return;
      setSeen(false);
      timer = window.setTimeout(play, REWIND_MS);
    };
    const watcher = new IntersectionObserver(([entry]) => {
      const now = Boolean(entry?.isIntersecting);
      if (now === visible) return;
      visible = now;
      window.clearTimeout(timer);
      if (visible) play();
      // Leaving the screen: stop the loop on the finished picture.
      else setSeen(true);
    }, { threshold: 0.18, rootMargin: "0px 0px -6% 0px" });
    watcher.observe(element);
    return () => {
      watcher.disconnect();
      window.clearTimeout(timer);
    };
  }, []);

  return (
    <SeenContext.Provider value={seen}>
      <div ref={node} className={styles.visual} style={{ "--tint": tint } as CSSProperties} data-tone={tone} data-armed={armed || undefined} data-in={seen || undefined}>
        {label ? <span className={styles.tag}>{label}</span> : null}
        <div className={styles.stack} aria-hidden>{children}</div>
      </div>
    </SeenContext.Provider>
  );
}

/** Seamless looping Remotion showcase frame for a Why Railor chapter. */
function WhyLoopVideo({ videoSrc, posterSrc, tint }: { videoSrc: string; posterSrc: string; tint: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const element = videoRef.current;
    if (!element) return;
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (prefersReducedMotion() || saveData) return;

    setSrc(videoSrc);

    const watcher = new IntersectionObserver(
      ([entry]) => {
        if (!element) return;
        if (entry?.isIntersecting) element.play().catch(() => undefined);
        else element.pause();
      },
      { threshold: 0.15 },
    );
    watcher.observe(element);
    return () => watcher.disconnect();
  }, [videoSrc]);

  return (
    <div className={styles.videoVisual} style={{ "--tint": tint } as CSSProperties} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element -- static poster frame for looping product video */}
      <img className={styles.videoPoster} src={posterSrc} alt="Railor comparison feature preview" width={1080} height={840} loading="lazy" decoding="async" />
      <video
        ref={videoRef}
        className={styles.videoLoop}
        src={src ?? undefined}
        poster={posterSrc}
        data-playing={playing || undefined}
        muted
        loop
        playsInline
        autoPlay
        preload="metadata"
        onPlaying={() => setPlaying(true)}
      />
    </div>
  );
}

const at = (index: number) => ({ "--i": index }) as CSSProperties;

const NETWORK = [
  ["wise", "Wise"],
  ["remitly", "Remitly"],
  ["revolut", "Revolut"],
  ["paypal", "PayPal"],
  ["xoom", "Xoom"],
  ["skydo", "Skydo"],
] as const;

/** Where each provider flies in from before it settles into the grid. */
const FROM = [["-46px", "-30px", "-9deg"], ["0px", "-44px", "6deg"], ["46px", "-30px", "9deg"], ["-52px", "26px", "7deg"], ["0px", "40px", "-6deg"], ["52px", "26px", "-8deg"]];

/** 1. Every provider in one list: the services you would otherwise check one by one gather into one Railor comparison. */
export function CompareVisual() {
  return (
    <Scene tint="radial-gradient(ellipse at 72% 85%, #6d362b 0%, #341f1a 48%, #211815 88%)" tone="dark">
      <div className={styles.network}>
        <ul className={styles.converge}>
          {NETWORK.map(([slug, name], index) => (
            <li
              key={slug}
              className={`${styles.pchip} ${styles.item}`}
              style={{ "--i": index, "--fx": FROM[index]![0], "--fy": FROM[index]![1], "--fr": FROM[index]![2] } as CSSProperties}
            >
              <ProviderLogo slug={slug} name={name} size={24} loading="eager" />
              <span>{name}</span>
            </li>
          ))}
        </ul>
        <div className={`${styles.wire} ${styles.item}`} style={at(7)}><i /><i /><i /></div>
        <div className={`${styles.result} ${styles.item}`} style={at(9)}>
          <span className={styles.resultMark}><RailorMark size={28} /></span>
          <span className={styles.resultText}><strong>One comparison</strong><small>Price · speed · eligibility</small></span>
          <span className={styles.resultCheck}><Check size={15} strokeWidth={3} /></span>
        </div>
      </div>
    </Scene>
  );
}

/** 2. The real cost, not just the fee. Remotion seamless loop comparing upfront fees vs hidden FX spread. */
export function CostVisual() {
  return (
    <WhyLoopVideo
      videoSrc="/video/why-railor/why-cost.mp4"
      posterSrc="/video/why-railor/why-cost.jpg"
      tint="#f4e5d8"
    />
  );
}

/** 3. Only the prices you can use. Remotion seamless loop switching live between Personal and Business profiles. */
export function EligibilityVisual() {
  return (
    <WhyLoopVideo
      videoSrc="/video/why-railor/why-eligibility.mp4"
      posterSrc="/video/why-railor/why-eligibility.jpg"
      tint="#e3ece0"
    />
  );
}

/** 4. Know when it is worth sending. A saved pair, its target, and the email that arrives when the rate gets there. */
export function AlertVisual() {
  return (
    <Scene tint="#dde8f6" label="Illustrative figures">
      <div className={styles.stage}>
        <div className={styles.card}>
          <div className={styles.cardTop}>
            <span className={styles.pair}><span className={styles.flags}><Flag code="US" size={22} round /><Flag code="IN" size={22} round /></span>USD to INR</span>
            <span className={styles.pill} data-tone="blue"><Bell size={12} aria-hidden />Alert at 93.00</span>
          </div>
          <div className={styles.rateRow}><b>93.04</b><span className={styles.up}>+0.9% this week</span></div>
          <svg className={`${styles.chart} ${styles.item}`} style={at(1)} viewBox="0 0 340 152" role="presentation">
            <defs><linearGradient id="alert-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2f6fd6" stopOpacity=".2" /><stop offset="1" stopColor="#2f6fd6" stopOpacity="0" /></linearGradient></defs>
            {[130, 100, 70, 40].map((y) => <line key={y} className={styles.grid} x1="34" y1={y} x2="334" y2={y} />)}
            {[["92.0", 130], ["92.5", 100], ["93.0", 70], ["93.5", 40]].map(([label, y]) => <text key={label} className={styles.axis} x="0" y={Number(y) + 3.5}>{label}</text>)}
            <line className={styles.target} x1="34" y1="70" x2="334" y2="70" />
            <path className={styles.area} d="M34 112 C56 110 62 104 78 106 S98 116 110 114 S134 94 150 94 S176 102 190 100 S212 84 226 82 S248 78 262 76 S280 66 292 64 S316 54 334 52 L334 130 L34 130 Z" fill="url(#alert-fill)" />
            <path className={styles.line} pathLength="1" d="M34 112 C56 110 62 104 78 106 S98 116 110 114 S134 94 150 94 S176 102 190 100 S212 84 226 82 S248 78 262 76 S280 66 292 64 S316 54 334 52" />
            <circle className={styles.hit} cx="277" cy="70" r="5" />
            <circle className={styles.pulse} cx="277" cy="70" r="5" />
            <text className={styles.axis} x="34" y="148">7 days ago</text>
            <text className={styles.axis} x="334" y="148" textAnchor="end">Today</text>
          </svg>
        </div>
        <div className={`${styles.toast} ${styles.push} ${styles.item}`} style={at(6)}>
          <span className={styles.pushMark}><RailorMark size={22} /></span>
          <span className={styles.pushText}>
            <span className={styles.pushMeta}><b>Railor</b><Mail size={11} aria-hidden />Email · just now</span>
            <strong>USD to INR reached 93.00</strong>
            <small>1,000 USD would be ₹93,000 today.</small>
          </span>
        </div>
      </div>
    </Scene>
  );
}

/** 5. Get paid, then check the money arrived. Remotion seamless loop of invoice-to-bank reconciliation. */
export function MatchVisual() {
  return (
    <WhyLoopVideo
      videoSrc="/video/why-railor/why-match.mp4"
      posterSrc="/video/why-railor/why-match.jpg"
      tint="#eae4f5"
    />
  );
}
