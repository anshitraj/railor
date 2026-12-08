"use client";

import { useEffect, useRef, useState } from "react";
import type { PlayerRef } from "@remotion/player";
import { ArrowRight } from "lucide-react";
import { MetabolicLogo } from "../../app/ask/metabolic-logo";
import home from "./home.module.css";
import styles from "./metabolic-vs-ai.module.css";
import {
  COMPARISON_DURATION,
  COMPARISON_FPS,
  COMPARISON_HEIGHT,
  COMPARISON_STILL_FRAME,
  COMPARISON_WIDTH,
  MOBILE_VIDEO_HEIGHT,
  MOBILE_VIDEO_WIDTH,
  QUOTE_REVEAL_FRAME,
  ULTRON_START_FRAME,
  type ComparisonPhone,
} from "./metabolic-comparison-timing";

/** The player and the drawing code, fetched together once the section is close. */
async function loadComparison() {
  const [player, video] = await Promise.all([import("@remotion/player"), import("./metabolic-comparison-video")]);
  return { Player: player.Player, Desktop: video.MetabolicComparisonVideo, Single: video.SinglePhoneComparisonVideo };
}

/**
 * One question, two chats: a general chatbot and Railor, played by Remotion.
 */
export function MetabolicVsAiSection({ signedIn: _signedIn = false }: { signedIn?: boolean }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const desktopPlayerRef = useRef<PlayerRef>(null);
  const mobilePlayerRef = useRef<PlayerRef>(null);

  const [mounted, setMounted] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [mobilePhone, setMobilePhone] = useState<ComparisonPhone>("railor");
  const [currentFrame, setCurrentFrame] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [comparison, setComparison] = useState<Awaited<ReturnType<typeof loadComparison>> | null>(null);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    let live = true;
    const load = () => { void loadComparison().then((loaded) => { if (live) setComparison(loaded); }); };
    if (typeof IntersectionObserver === "undefined") { load(); return () => { live = false; }; }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      observer.disconnect();
      load();
    }, { rootMargin: "600px 0px" });
    observer.observe(el);
    return () => { live = false; observer.disconnect(); };
  }, []);

  useEffect(() => {
    setMounted(true);
    const mqMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mqMobile = window.matchMedia("(max-width: 767px)");
    const sync = () => {
      setReducedMotion(mqMotion.matches);
      setIsMobile(mqMobile.matches);
      if (mqMotion.matches) {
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
        } else {
          player.pause();
        }
      },
      { threshold: 0.2 },
    );
    observer.observe(el);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, comparison, isMobile, mobilePhone, reducedMotion]);

  // Track current frame for Before/After fee & Ultron state sync.
  useEffect(() => {
    if (!mounted) return;
    const player = activePlayer();
    if (!player) return;
    const onFrame = (e: { detail: { frame: number } }) => setCurrentFrame(e.detail.frame);
    player.addEventListener("frameupdate", onFrame);
    return () => {
      player.removeEventListener("frameupdate", onFrame);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, comparison, isMobile, mobilePhone]);

  const quoteRevealed = currentFrame >= QUOTE_REVEAL_FRAME;
  const ultronActive = currentFrame >= ULTRON_START_FRAME;

  return (
    <section className={`${home.section} ${styles.section}`} aria-labelledby="metabolic-vs-ai-title">
      <div className={home.container}>
        <div className={styles.header}>
          <MetabolicLogo size={36} ultron={false} className={styles.headerLogo} />
          <h2 id="metabolic-vs-ai-title" className={styles.title}>
            Introducing <span>Metabolic</span>
          </h2>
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
            {!mounted || !comparison ? (
              <div className={styles.playerPlaceholder} aria-hidden>
                <span>Loading Railor Intelligence comparison…</span>
              </div>
            ) : isMobile ? (
              <comparison.Player
                key={`mobile-${mobilePhone}`}
                ref={mobilePlayerRef}
                component={comparison.Single}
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
              <comparison.Player
                ref={desktopPlayerRef}
                component={comparison.Desktop}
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
        </div>

        {/* 3 Crisp Takeaway Cards */}
        <div className={styles.summaryGrid}>
          <article className={styles.summaryCard} data-tone="generic">
            <div className={styles.summaryHead}>
              <span className={styles.summaryLogoStack} aria-hidden>
                {/* eslint-disable-next-line @next/next/no-img-element -- local official technology mark */}
                <img src="/brand/technology/claude.svg" alt="" className={styles.summaryLogoClaude} />
                {/* eslint-disable-next-line @next/next/no-img-element -- local official technology mark */}
                <img src="/brand/technology/chatgpt.svg" alt="" className={styles.summaryLogoChatgpt} />
              </span>
              <span className={styles.summaryPill} data-tone="generic">Guesses</span>
            </div>
            <h3>ChatGPT / Claude</h3>
            <p>Stale ~₹83 rate, ~4.4% PayPal guess, misses e-FIRA.</p>
          </article>

          <article className={styles.summaryCard} data-tone="metabolic">
            <div className={styles.summaryHead}>
              <MetabolicLogo size={28} ultron={false} className={styles.summaryLogoMark} />
              <span className={styles.summaryPill} data-tone="metabolic">Verified</span>
            </div>
            <h3>Metabolic</h3>
            <p>Live published fees — DashX 0.35% ($17.50) &amp; PayGlocal.</p>
          </article>

          <article className={styles.summaryCard} data-tone="ultron">
            <div className={styles.summaryHead}>
              <MetabolicLogo size={28} ultron className={styles.summaryLogoMark} />
              <span className={styles.summaryPill} data-tone="ultron">Deep audit</span>
            </div>
            <h3>Metabolic Ultron</h3>
            <p>Reddit hold reports, RBI P0802/LUT &amp; $6.1K break-even.</p>
          </article>
        </div>

        <p className={styles.footnote}>
          Published-fee illustration (DashX 0.35%, PayGlocal $18 + GST, Infinity 0.50%); chatbot reply is illustrative, not a transcript. Confirm live FX before sending.
        </p>
      </div>
    </section>
  );
}
