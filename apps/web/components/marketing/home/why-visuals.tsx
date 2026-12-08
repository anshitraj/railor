"use client";

import { createContext, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Bell, Check, FileText, Hourglass, Landmark, Mail, X, Zap } from "lucide-react";
import { Flag } from "@railor/ui";
import { ProviderLogo } from "../../app/provider-logo";
import { RailorMark } from "../../brand";
import styles from "./why-rows.module.css";

/**
 * The moving pictures beside each "Why Railor" row. Each one plays when it is
 * the chapter being read and on screen, holds so it can be read, rewinds and
 * plays again; otherwise it rests. Figures
 * are examples, labelled as such. With reduced motion nothing is hidden or
 * animated: the finished picture is simply there.
 */

/** False for the pinned pictures that are hidden behind the chapter being read. */
export const SceneActiveContext = createContext(true);
const prefersReducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** How long a picture holds once played, and how long its rewind takes. */
const HOLD_MS = 6400;
const REWIND_MS = 750;

/** The tinted panel a picture sits on. It arms its children, then plays them on a loop while it is on screen. */
export function Scene({ tint, label, tone, children }: { tint: string; label?: string; tone?: "dark"; children: ReactNode }) {
  const node = useRef<HTMLDivElement>(null);
  const [armed, setArmed] = useState(false);
  const [seen, setSeen] = useState(false);
  const active = useContext(SceneActiveContext);

  useEffect(() => {
    const element = node.current;
    if (!element || typeof IntersectionObserver === "undefined" || prefersReducedMotion()) return;
    setArmed(true);
    if (!active) return;
    // Start the story from the top each time this chapter comes up.
    setSeen(false);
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
      if (visible) timer = window.setTimeout(play, 180);
      // Leaving the screen: stop the loop on the finished picture.
      else setSeen(true);
    }, { threshold: 0.18, rootMargin: "0px 0px -6% 0px" });
    watcher.observe(element);
    return () => {
      watcher.disconnect();
      window.clearTimeout(timer);
    };
  }, [active]);

  return (
      <div ref={node} className={styles.visual} style={{ "--tint": tint } as CSSProperties} data-tone={tone} data-armed={armed || undefined} data-in={seen || undefined}>
        {label ? <span className={styles.tag}>{label}</span> : null}
        <div className={styles.stack} aria-hidden>{children}</div>
      </div>
  );
}

const at = (index: number) => ({ "--i": index }) as CSSProperties;

/** The top half of a picture: how it goes by hand. */
function Without({ children }: { children: ReactNode }) {
  return (
    <div className={`${styles.without} ${styles.item}`} style={at(0)}>
      <p className={styles.sideHead}><span>Without Railor</span><span className={styles.pace}><Hourglass size={11} aria-hidden />Slow</span></p>
      {children}
    </div>
  );
}

/** The bottom half: the same job with Railor. */
function WithRailor({ children }: { children: ReactNode }) {
  return (
    <div className={`${styles.card} ${styles.answer}`}>
      <p className={styles.sideHead}><span><RailorMark size={15} />With Railor</span><span className={styles.pace} data-fast><Zap size={11} aria-hidden />Fast</span></p>
      {children}
    </div>
  );
}

const Pair = () => <span className={styles.pair}><span className={styles.flags}><Flag code="US" size={22} round /><Flag code="IN" size={22} round /></span>USD to INR</span>;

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

/** 2. The real cost, not just the fee: what "$0 fee" shows, then what each option really delivers. */
export function CostVisual() {
  return (
    <Scene tint="#f4e5d9" label="Illustrative figures">
      <div className={styles.versus}>
        <Without>
          <p className={`${styles.claim} ${styles.beat}`} style={at(1)}><b>“$0 fee”</b>Looks free. The weak rate stays out of sight.</p>
        </Without>
        <WithRailor>
          <div className={styles.cardTop}><Pair /><span className={styles.pill}>Mid-market 93.00</span></div>
          <ul className={styles.quotes}>
            <li className={`${styles.quote} ${styles.item}`} style={at(1)}>
              <div className={styles.quoteRow}>
                <span className={styles.tile} data-tone="grey">A</span>
                <span className={styles.rowText}><strong>“$0 fee” app</strong><small>No fee · rate 91.00</small></span>
                <span className={styles.amount}><b>₹91,000</b><small data-tone="down">−₹2,000</small></span>
              </div>
              <div className={styles.track}><i className={styles.seg} data-kind="rate" style={{ "--w": 1, "--i": 2 } as CSSProperties} /></div>
            </li>
            <li className={`${styles.quote} ${styles.item}`} style={at(3)} data-best>
              <div className={styles.quoteRow}>
                <span className={styles.tile} data-tone="ink">B</span>
                <span className={styles.rowText}><strong>$5 fee app <em className={styles.best}>Best</em></strong><small>$5 fee · rate 92.60</small></span>
                <span className={styles.amount}><b>₹92,137</b><small data-tone="down">−₹863</small></span>
              </div>
              <div className={styles.track}>
                <i className={styles.seg} data-kind="fee" style={{ "--w": 0.2325, "--i": 4 } as CSSProperties} />
                <i className={styles.seg} data-kind="rate" style={{ "--w": 0.199, "--i": 5 } as CSSProperties} />
              </div>
            </li>
          </ul>
          <div className={`${styles.legend} ${styles.item}`} style={at(5)}><span data-kind="fee">Fee</span><span data-kind="rate">Hidden in the exchange rate</span></div>
        </WithRailor>
      </div>
    </Scene>
  );
}

/** 3. Only the prices you can use: finding out after signing up, then knowing before. */
export function EligibilityVisual() {
  const rows = [
    // Real services, with what is true for a personal sender: Skydo serves businesses and exporters only.
    { slug: "wise", name: "Wise", ok: true, note: "Can serve you" },
    { slug: "skydo", name: "Skydo", ok: false, note: "Business accounts only" },
    { slug: null, name: "Your bank", ok: true, note: "Can serve you" },
  ];
  return (
    <Scene tint="linear-gradient(160deg, #e9ebe3, #d3dac8)" label="Example">
      <div className={styles.versus}>
        <Without>
          <p className={styles.steps}>
            <span className={styles.beat} style={at(1)}>Sign up</span>
            <span className={styles.beat} style={at(2)}>Upload ID</span>
            <span className={styles.beat} style={at(3)}>Wait</span>
            <span className={styles.beat} style={at(4)} data-bad><X size={12} strokeWidth={3} aria-hidden />Not for you</span>
          </p>
        </Without>
        <WithRailor>
          <div className={styles.chips}><span data-on>Personal</span><span>Freelancer</span><span>Business</span></div>
          <ul className={styles.list}>
            {rows.map((row, index) => (
              <li key={row.name} className={`${styles.row} ${styles.item}`} style={at(index + 1)} data-out={!row.ok || undefined}>
                {row.slug
                  ? <span className={styles.logo}><ProviderLogo slug={row.slug} name={row.name} size={34} loading="eager" /></span>
                  : <span className={styles.avatar} data-tone="2"><Landmark size={17} aria-hidden /></span>}
                <span className={styles.rowText}><strong>{row.name}</strong><small>{row.note}</small></span>
                {row.ok
                  ? <span className={styles.mark}><Check size={15} strokeWidth={3} /></span>
                  : <span className={styles.stamp}><X size={12} strokeWidth={3} />Hidden for you</span>}
              </li>
            ))}
          </ul>
        </WithRailor>
      </div>
    </Scene>
  );
}

/** 4. Know when it is worth sending: checking by hand, then one target and the email that arrives. */
export function AlertVisual() {
  return (
    <Scene tint="#dde8f6" label="Illustrative figures">
      <div className={styles.versus}>
        <Without>
          <p className={styles.steps}>
            <span className={styles.beat} style={at(1)}>Mon: check</span>
            <span className={styles.beat} style={at(2)}>Tue: check</span>
            <span className={styles.beat} style={at(3)} data-bad><X size={12} strokeWidth={3} aria-hidden />Wed: forgot</span>
            <span className={styles.beat} style={at(4)}>Thu: gone</span>
          </p>
        </Without>
        <div className={styles.stage}>
        <WithRailor>
          <div className={styles.cardTop}>
            <Pair />
            <span className={styles.pill} data-tone="blue"><Bell size={12} aria-hidden />Alert at 93.00</span>
          </div>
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
        </WithRailor>
        <div className={`${styles.toast} ${styles.push} ${styles.item}`} style={at(6)}>
          <span className={styles.pushMark}><RailorMark size={22} /></span>
          <span className={styles.pushText}>
            <span className={styles.pushMeta}><b>Railor</b><Mail size={11} aria-hidden />Email · just now</span>
            <strong>USD to INR reached 93.00</strong>
            <small>1,000 USD would be ₹93,000 today.</small>
          </span>
        </div>
        </div>
      </div>
    </Scene>
  );
}

/** 5. Get paid, then check the money arrived: a bare bank line, then the same credit matched to its invoice. */
export function MatchVisual() {
  return (
    <Scene tint="#e8e2f4" label="Illustrative figures">
      <div className={styles.versus}>
        <Without>
          <p className={`${styles.statement} ${styles.beat}`} style={at(1)}><span>NEFT CR · INWARD REM</span><b>₹91,677</b></p>
          <p className={styles.steps}>
            <span className={styles.beat} style={at(2)} data-bad>Which invoice?</span>
            <span className={styles.beat} style={at(3)} data-bad>Why short?</span>
          </p>
        </Without>
        <WithRailor>
          <div className={styles.cardTop}>
            <span className={styles.invoice}><span className={styles.tile} data-tone="lilac"><FileText size={15} aria-hidden /></span><span><strong>Invoice 1042</strong><small>Acme Studio · $1,000</small></span></span>
            <span className={styles.pill} data-tone="green"><Check size={12} strokeWidth={3} aria-hidden />Matched</span>
          </div>
          <ul className={styles.ledger}>
            <li className={styles.item} style={at(1)}><span>Expected</span><b>₹92,137</b></li>
            <li className={styles.item} data-tone="down" style={at(2)}><span>Exchange rate moved</span><b>−₹310</b></li>
            <li className={styles.item} data-tone="down" style={at(3)}><span>Provider fee</span><b>−₹150</b></li>
            <li className={`${styles.total} ${styles.item}`} style={at(4)}><span>Arrived in your bank</span><b>₹91,677</b></li>
          </ul>
        </WithRailor>
      </div>
    </Scene>
  );
}
