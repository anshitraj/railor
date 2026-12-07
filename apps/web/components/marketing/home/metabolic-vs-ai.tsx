"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Player, type PlayerRef } from "@remotion/player";
import { ArrowRight, Pause, Play, RotateCcw, ShieldAlert, ShieldCheck, Sparkles } from "lucide-react";
import home from "./home.module.css";
import styles from "./metabolic-vs-ai.module.css";
import {
  COMPARISON_CHAPTERS,
  COMPARISON_DURATION,
  COMPARISON_FPS,
  COMPARISON_HEIGHT,
  COMPARISON_WIDTH,
  MOBILE_VIDEO_HEIGHT,
  MOBILE_VIDEO_WIDTH,
  MetabolicComparisonVideo,
  SinglePhoneComparisonVideo,
} from "./metabolic-comparison-video";

type MobilePhoneTab = "generic" | "metabolic" | "ultron";

function activeChapterForFrame(frame: number): string {
  for (let i = COMPARISON_CHAPTERS.length - 1; i >= 0; i -= 1) {
    if (frame >= COMPARISON_CHAPTERS[i]!.frame) return COMPARISON_CHAPTERS[i]!.id;
  }
  return COMPARISON_CHAPTERS[0].id;
}

/**
 * YC-style landing page showcase built on Remotion:
 * Left: Generic AI (ChatGPT / Claude) failing on a real USD -> INR export query.
 * Right: Metabolic (live verified pricing) + Metabolic Ultron (deep Reddit & RBI investigation).
 */
export function MetabolicVsAiSection({ signedIn = false }: { signedIn?: boolean }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const desktopPlayerRef = useRef<PlayerRef>(null);
  const mobilePlayerRef = useRef<PlayerRef>(null);

  const [mounted, setMounted] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [mobilePhone, setMobilePhone] = useState<MobilePhoneTab>("metabolic");
  const [playing, setPlaying] = useState(true);
  const [currentFrame, setCurrentFrame] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    setMounted(true);
    const mqMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mqMobile = window.matchMedia("(max-width: 767px)");
    const sync = () => {
      setReducedMotion(mqMotion.matches);
      setIsMobile(mqMobile.matches);
      if (mqMotion.matches) {
        setPlaying(false);
        setCurrentFrame(395);
      }
    };
    sync();
    mqMotion.addEventListener("change", sync);
    mqMobile.addEventListener("change", sync);
    return () => {
      mqMotion.removeEventListener("change", sync);
      mqMobile.removeEventListener("change", sync);
    };
  }, []);

  const activePlayer = () => (isMobile ? mobilePlayerRef.current : desktopPlayerRef.current);

  // Autoplay when scrolled into view; pause off-screen so CPU stays quiet.
  useEffect(() => {
    const el = stageRef.current;
    if (!mounted || !el || reducedMotion || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        const player = activePlayer();
        if (!player) return;
        if (entry?.isIntersecting) {
          player.play();
          setPlaying(true);
        } else {
          player.pause();
          setPlaying(false);
        }
      },
      { threshold: 0.2 },
    );
    observer.observe(el);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, isMobile, mobilePhone, reducedMotion]);

  // Track current frame for chapter pill highlighting.
  useEffect(() => {
    if (!mounted) return;
    const player = activePlayer();
    if (!player) return;
    const onFrame = (e: { detail: { frame: number } }) => setCurrentFrame(e.detail.frame);
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    player.addEventListener("frameupdate", onFrame);
    player.addEventListener("play", onPlay);
    player.addEventListener("pause", onPause);
    return () => {
      player.removeEventListener("frameupdate", onFrame);
      player.removeEventListener("play", onPlay);
      player.removeEventListener("pause", onPause);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, isMobile, mobilePhone]);

  const jumpToFrame = (frame: number) => {
    const player = activePlayer();
    if (!player) return;
    player.seekTo(frame);
    setCurrentFrame(frame);
    if (!reducedMotion) {
      player.play();
      setPlaying(true);
    }
  };

  const togglePlay = () => {
    const player = activePlayer();
    if (!player) return;
    if (playing) {
      player.pause();
      setPlaying(false);
    } else {
      player.play();
      setPlaying(true);
    }
  };

  const activeChapter = activeChapterForFrame(currentFrame);

  return (
    <section className={`${home.section} ${styles.section}`} aria-labelledby="metabolic-vs-ai-title">
      <div className={home.container}>
        <div className={styles.header}>
          <div className={styles.headerLeft}>
            <span className={styles.eyebrow}>
              <Sparkles size={13} aria-hidden />
              Why Railor Intelligence
            </span>
            <h2 id="metabolic-vs-ai-title" className={styles.title}>
              ChatGPT guesses.
              <br />
              <span>Metabolic verifies. Ultron investigates.</span>
            </h2>
          </div>
          <div className={styles.headerRight}>
            <p className={styles.lead}>
              Ask a general AI how to move $5,000 USD to India and it repeats stale rates, PayPal, and broken export advice. Watch the exact same prompt run on Railor — backed by live verified schedules, Reddit hold reports, and RBI compliance rules.
            </p>
            <div className={styles.headerCtas}>
              <Link href="/prices?from=USD&to=INR&amount=5000" className={styles.ctaPrimary}>
                Compare $5,000 USD → INR <ArrowRight size={15} aria-hidden />
              </Link>
              <Link href={signedIn ? "/app/prices" : "/login?intent=start"} className={styles.ctaSecondary}>
                {signedIn ? "Open workspace" : "Start free"}
              </Link>
            </div>
          </div>
        </div>

        {/* Interactive Remotion Stage */}
        <div ref={stageRef} className={styles.stageCard}>
          {isMobile ? (
            <div className={styles.mobileTabs} role="tablist" aria-label="Switch comparison phone">
              {([
                { id: "generic", label: "ChatGPT / Claude" },
                { id: "metabolic", label: "Metabolic" },
                { id: "ultron", label: "Metabolic Ultron" },
              ] as const).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={mobilePhone === tab.id}
                  data-active={mobilePhone === tab.id || undefined}
                  data-tone={tab.id}
                  onClick={() => setMobilePhone(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          ) : null}

          <div className={styles.playerFrame} data-mobile={isMobile ? "true" : undefined}>
            {!mounted ? (
              <div className={styles.playerPlaceholder} aria-hidden>
                <span>Loading Railor Intelligence comparison…</span>
              </div>
            ) : isMobile ? (
              <Player
                key={`mobile-${mobilePhone}`}
                ref={mobilePlayerRef}
                component={SinglePhoneComparisonVideo}
                inputProps={{ phone: mobilePhone }}
                durationInFrames={COMPARISON_DURATION}
                compositionWidth={MOBILE_VIDEO_WIDTH}
                compositionHeight={MOBILE_VIDEO_HEIGHT}
                fps={COMPARISON_FPS}
                initialFrame={reducedMotion ? 395 : 0}
                loop
                autoPlay={!reducedMotion}
                numberOfSharedAudioTags={0}
                acknowledgeRemotionLicense
                style={{ width: "100%", height: "100%" }}
              />
            ) : (
              <Player
                ref={desktopPlayerRef}
                component={MetabolicComparisonVideo}
                durationInFrames={COMPARISON_DURATION}
                compositionWidth={COMPARISON_WIDTH}
                compositionHeight={COMPARISON_HEIGHT}
                fps={COMPARISON_FPS}
                initialFrame={reducedMotion ? 395 : 0}
                loop
                autoPlay={!reducedMotion}
                numberOfSharedAudioTags={0}
                acknowledgeRemotionLicense
                style={{ width: "100%", height: "100%" }}
              />
            )}
          </div>

          {/* Interactive Chapter & Playback Controls */}
          <div className={styles.controlBar}>
            <div className={styles.chapters} role="group" aria-label="Jump to video step">
              {COMPARISON_CHAPTERS.map((chapter) => (
                <button
                  key={chapter.id}
                  type="button"
                  className={styles.chapterBtn}
                  data-active={activeChapter === chapter.id || undefined}
                  onClick={() => jumpToFrame(chapter.frame)}
                >
                  {chapter.label}
                </button>
              ))}
            </div>

            <div className={styles.playbackActions}>
              <button
                type="button"
                className={styles.iconBtn}
                onClick={togglePlay}
                aria-label={playing ? "Pause comparison video" : "Play comparison video"}
              >
                {playing ? <Pause size={14} aria-hidden /> : <Play size={14} aria-hidden />}
                <span>{playing ? "Pause" : "Play"}</span>
              </button>
              <button
                type="button"
                className={styles.iconBtn}
                onClick={() => jumpToFrame(0)}
                aria-label="Replay comparison video"
              >
                <RotateCcw size={13.5} aria-hidden />
                <span>Replay</span>
              </button>
            </div>
          </div>
        </div>

        {/* 3 Crisp Takeaway Cards */}
        <div className={styles.summaryGrid}>
          <article className={styles.summaryCard} data-tone="generic">
            <span className={styles.summaryIcon} aria-hidden>
              <ShieldAlert size={16} />
            </span>
            <h3>Why generic AI gets it wrong</h3>
            <p>
              ChatGPT and Claude answer from stale training text — guessing old ₹83/USD rates, suggesting PayPal (~4.4%), and missing Indian export e-FIRA rules.
            </p>
          </article>

          <article className={styles.summaryCard} data-tone="metabolic">
            <span className={styles.summaryIcon} aria-hidden>
              <ShieldCheck size={16} />
            </span>
            <h3>Metabolic · Verified first-party fees</h3>
            <p>
              Reads Railor’s 300+ tracked providers, GST rules, and published fee schedules — ranking DashX (0.35%, $17.50), PayGlocal ($18 + GST), and Infinity (0.50% all-in) cleanly.
            </p>
          </article>

          <article className={styles.summaryCard} data-tone="ultron">
            <span className={styles.summaryIcon} aria-hidden>
              <Sparkles size={16} />
            </span>
            <h3>Metabolic Ultron · Deep investigation</h3>
            <p>
              Scans r/developersIndia, RBI PA-CB notices, and provider docs in parallel — catching fund-hold risks, discontinued INR payouts, exact $6,100 break-evens, and P0802 / LUT paperwork.
            </p>
          </article>
        </div>

        <p className={styles.footnote}>
          Published fee comparison illustration using Railor’s verified first-party India receiving schedules (DashX 0.35% flat no GST, PayGlocal $18 + 18% GST up to $7,500, Infinity 0.50% GST included). Confirm live FX quotes before sending.
        </p>
      </div>
    </section>
  );
}
