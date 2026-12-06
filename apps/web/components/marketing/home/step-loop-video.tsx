"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./home.module.css";

/**
 * Seamless looping Remotion step clip for "How it works".
 * Paints the sharp poster frame immediately, plays smoothly when scrolled into
 * view, pauses off-screen, and keeps the crisp still frame for reduced motion
 * or Save-Data preferences.
 */
export function StepLoopVideo({
  videoSrc,
  posterSrc,
}: {
  videoSrc: string;
  posterSrc: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const element = videoRef.current;
    if (!element) return;
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || saveData) return;

    setSrc(videoSrc);

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!element) return;
        if (entry?.isIntersecting) {
          element.play().catch(() => undefined);
        } else {
          element.pause();
        }
      },
      { threshold: 0.15 },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [videoSrc]);

  return (
    <div className={styles.stepStage} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element -- static poster frame for looping step video */}
      <img
        className={styles.stepPoster}
        src={posterSrc}
        alt="Step-by-step international transfer comparison preview"
        width={960}
        height={720}
        loading="lazy"
        decoding="async"
      />
      <video
        ref={videoRef}
        className={styles.stepVideo}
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
