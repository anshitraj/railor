"use client";

import { useEffect, useRef, useState } from "react";
import type { PlayerRef } from "@remotion/player";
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
  ULTRON_START_FRAME,
} from "./metabolic-comparison-timing";

/** The player and the drawing code, fetched together once the section is close. */
async function loadComparison() {
  const [player, video] = await Promise.all([import("@remotion/player"), import("./metabolic-comparison-video")]);
  return { Player: player.Player, Desktop: video.MetabolicComparisonVideo, Paired: video.PairedPhoneComparisonVideo };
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
  const [ultronActive, setUltronActive] = useState(false);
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
    const mqMotion = window.matchMedia("(max-width: 767px), (prefers-reduced-motion: reduce)");
    const mqMobile = window.matchMedia("(max-width: 767px)");
    const sync = () => {
      setReducedMotion(mqMotion.matches);
      setIsMobile(mqMobile.matches);
      if (mqMotion.matches) {
        setUltronActive(COMPARISON_STILL_FRAME >= ULTRON_START_FRAME);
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
  }, [mounted, comparison, isMobile, reducedMotion]);

  // Track current frame for the Ultron state of the stage and tabs.
  useEffect(() => {
    if (!mounted) return;
    const player = activePlayer();
    if (!player) return;
    const onFrame = (e: { detail: { frame: number } }) => setUltronActive(e.detail.frame >= ULTRON_START_FRAME);
    player.addEventListener("frameupdate", onFrame);
    return () => {
      player.removeEventListener("frameupdate", onFrame);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, comparison, isMobile]);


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
          <div className={styles.playerFrame} data-mobile={isMobile ? "true" : undefined}>
            {!mounted || !comparison ? (
              <div className={styles.playerPlaceholder} aria-hidden>
                <span>Loading Railor Intelligence comparison…</span>
              </div>
            ) : isMobile ? (
              <comparison.Player
                key="mobile"
                ref={mobilePlayerRef}
                component={comparison.Paired}
                durationInFrames={COMPARISON_DURATION}
                compositionWidth={MOBILE_VIDEO_WIDTH}
                compositionHeight={MOBILE_VIDEO_HEIGHT}
                fps={COMPARISON_FPS}
                initialFrame={reducedMotion ? COMPARISON_STILL_FRAME : 0}
                loop
                autoPlay={false}
                initiallyMuted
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
                autoPlay={false}
                initiallyMuted
                numberOfSharedAudioTags={0}
                acknowledgeRemotionLicense
                style={{ width: "100%", height: "100%" }}
              />
            )}
          </div>
        </div>

        <p className={styles.note}>Example chat and AI costs · Transfer fees checked December 2026</p>
      </div>
    </section>
  );
}
