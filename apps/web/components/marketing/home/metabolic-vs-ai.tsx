"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Player, type PlayerRef } from "@remotion/player";
import { ArrowRight, Pause, Play, RotateCcw } from "lucide-react";
import home from "./home.module.css";
import styles from "./metabolic-vs-ai.module.css";
import {
  COMPARISON_CHAPTERS,
  COMPARISON_DURATION,
  COMPARISON_FPS,
  COMPARISON_HEIGHT,
  COMPARISON_STILL_FRAME,
  COMPARISON_WIDTH,
  MOBILE_VIDEO_HEIGHT,
  MOBILE_VIDEO_WIDTH,
  QUOTE_REVEAL_FRAME,
  ULTRON_START_FRAME,
  MetabolicComparisonVideo,
  SinglePhoneComparisonVideo,
  type ComparisonPhone,
} from "./metabolic-comparison-video";

function activeChapterForFrame(frame: number): string {
  for (let i = COMPARISON_CHAPTERS.length - 1; i >= 0; i -= 1) {
    if (frame >= COMPARISON_CHAPTERS[i]!.frame) return COMPARISON_CHAPTERS[i]!.id;
  }
  return COMPARISON_CHAPTERS[0].id;
}

/**
 * One question, two chats: a general chatbot and Railor, played by Remotion.
 */
export function MetabolicVsAiSection({ signedIn = false }: { signedIn?: boolean }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const desktopPlayerRef = useRef<PlayerRef>(null);
  const mobilePlayerRef = useRef<PlayerRef>(null);

  const [mounted, setMounted] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [mobilePhone, setMobilePhone] = useState<ComparisonPhone>("railor");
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
        setCurrentFrame(COMPARISON_STILL_FRAME);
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
  const quoteRevealed = currentFrame >= QUOTE_REVEAL_FRAME;
  const ultronActive = currentFrame >= ULTRON_START_FRAME;

  return (
    <section className={`${home.section} ${styles.section}`} aria-labelledby="metabolic-vs-ai-title">
      <div className={home.container}>
        <div className={styles.header}>
          <div className={styles.headerLeft}>
            <span className={styles.eyebrow}>Same question, two answers</span>
            <h2 id="metabolic-vs-ai-title" className={styles.title}>
              ChatGPT guesses.
              <br />
              <span>Metabolic verifies. Ultron investigates.</span>
            </h2>
          </div>
          <div className={styles.headerRight}>
            <p className={styles.lead}>
              Ask a chatbot how to get $5,000 into India and you get a guess. Ask Railor and you get today’s published fees, the catch at higher amounts, and the paperwork to send.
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
        <div ref={stageRef} className={styles.stageCard} data-ultron={ultronActive || undefined}>
          {/* Before / After · Cost Saved Strip */}
          <div className={styles.beforeAfterBar} aria-label="Before and after fee savings on $5,000 USD to INR">
            <div className={styles.baSide} data-kind="before">
              <div className={styles.baTop}>
                <span className={styles.baTag} data-tone="before">Before</span>
                <span className={styles.baLogos} aria-hidden>
                  {/* eslint-disable-next-line @next/next/no-img-element -- local official technology mark */}
                  <img src="/brand/technology/claude.svg" alt="" className={styles.baLogoTile} data-brand="claude" />
                  {/* eslint-disable-next-line @next/next/no-img-element -- local official technology mark */}
                  <img src="/brand/technology/chatgpt.svg" alt="" className={styles.baLogoTile} data-brand="chatgpt" />
                </span>
                <span className={styles.baBrand}>Claude / ChatGPT</span>
              </div>
              <div className={styles.baMetricRow}>
                <span className={styles.baFee} data-struck={quoteRevealed || undefined}>~$220.00</span>
                <span className={styles.baMeta}>~4.4% PayPal guess on $5,000 · unverified</span>
              </div>
            </div>

            <div className={styles.baCenter} data-revealed={quoteRevealed || undefined}>
              <span className={styles.baArrowRow} aria-hidden>
                <span>Before</span>
                <ArrowRight size={13} />
                <span>After</span>
              </span>
              <span className={styles.baSavedAmount}>$202.50 saved</span>
              <span className={styles.baSavedSub}>92% lower fee · per $5,000</span>
            </div>

            <div className={styles.baSide} data-kind="after" data-ultron={ultronActive || undefined}>
              <div className={styles.baTop}>
                <span className={styles.baTag} data-tone={ultronActive ? "ultron" : "after"}>
                  {ultronActive ? (
                    <>
                      <span className={styles.ultronPulseDot} aria-hidden />
                      Ultron
                    </>
                  ) : (
                    "After"
                  )}
                </span>
                <span className={styles.baRailorMark} data-ultron={ultronActive || undefined} aria-hidden>
                  {/* eslint-disable-next-line @next/next/no-img-element -- local Railor brand mark */}
                  <img src="/brand/railor-r.png" alt="" />
                </span>
                <span className={styles.baBrand}>Railor</span>
              </div>
              <div className={styles.baMetricRow}>
                <span className={styles.baFee} data-tone="after">$17.50</span>
                <span className={styles.baMeta}>DashX 0.35% · free e-FIRA · P0802 + LUT</span>
              </div>
            </div>
          </div>

          {isMobile ? (
            <div className={styles.mobileTabs} role="tablist" aria-label="Switch comparison phone">
              <button
                type="button"
                role="tab"
                aria-selected={mobilePhone === "chatbot"}
                data-active={mobilePhone === "chatbot" || undefined}
                data-tone="chatbot"
                onClick={() => setMobilePhone("chatbot")}
              >
                <span className={styles.tabIconStack} aria-hidden>
                  {/* eslint-disable-next-line @next/next/no-img-element -- local brand mark */}
                  <img src="/brand/technology/claude.svg" alt="" />
                  {/* eslint-disable-next-line @next/next/no-img-element -- local brand mark */}
                  <img src="/brand/technology/chatgpt.svg" alt="" />
                </span>
                Claude / ChatGPT
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mobilePhone === "railor"}
                data-active={mobilePhone === "railor" || undefined}
                data-tone={ultronActive ? "ultron" : "railor"}
                onClick={() => setMobilePhone("railor")}
              >
                <span className={styles.tabRailorBadge} data-ultron={ultronActive || undefined} aria-hidden>
                  {/* eslint-disable-next-line @next/next/no-img-element -- local brand mark */}
                  <img src="/brand/railor-r.png" alt="" />
                </span>
                {ultronActive ? "Railor · Ultron" : "Railor"}
              </button>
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
                initialFrame={reducedMotion ? COMPARISON_STILL_FRAME : 0}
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
                initialFrame={reducedMotion ? COMPARISON_STILL_FRAME : 0}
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
                  data-ultron={(chapter.id === "deeper" && ultronActive) || (chapter.id === "verdict" && activeChapter === "verdict") ? "true" : undefined}
                  onClick={() => jumpToFrame(chapter.frame)}
                >
                  {chapter.id === "deeper" ? (
                    <span className={styles.chapterUltronDot} data-live={ultronActive || undefined} aria-hidden />
                  ) : null}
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
            <span className={styles.summaryIcon} aria-hidden>🤖</span>
            <h3>Why generic AI gets it wrong</h3>
            <p>
              ChatGPT and Claude answer from stale training text — guessing old ₹83/USD rates, suggesting PayPal (~4.4%), and missing Indian export e-FIRA rules.
            </p>
          </article>

          <article className={styles.summaryCard} data-tone="metabolic">
            <span className={styles.summaryIcon} aria-hidden>✅</span>
            <h3>Metabolic · Verified first-party fees</h3>
            <p>
              Reads Railor’s 300+ tracked providers, GST rules, and published fee schedules — ranking DashX (0.35%, $17.50), PayGlocal ($18 + GST), and Infinity (0.50% all-in) cleanly.
            </p>
          </article>

          <article className={styles.summaryCard} data-tone="ultron">
            <span className={styles.summaryIcon} aria-hidden>🕵️</span>
            <h3>Metabolic Ultron · Deep investigation</h3>
            <p>
              Scans r/developersIndia, RBI PA-CB notices, and provider docs in parallel — catching fund-hold risks, discontinued INR payouts, exact $6,100 break-evens, and P0802 / LUT paperwork.
            </p>
          </article>
        </div>

        <p className={styles.footnote}>
          Published fee comparison illustration using Railor’s verified first-party India receiving schedules (DashX 0.35% flat no GST, PayGlocal $18 + 18% GST up to $7,500, Infinity 0.50% GST included). The chatbot replies are an illustration of a general answer, not a transcript. Confirm live FX quotes before sending.
        </p>
      </div>
    </section>
  );
}
