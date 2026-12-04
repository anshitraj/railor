"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Pause, Play } from "lucide-react";
import styles from "./guides.module.css";

interface GuideVideoProps {
  src: string;
  poster: string;
  badge?: string;
  title: string;
  caption: string;
  cta?: { label: string; href: string };
}

/**
 * Editorial looping Remotion walkthrough player for guides.
 * Shows the sharp poster immediately, plays smoothly when scrolled into view,
 * pauses off-screen, respects reduced-motion / Save-Data, and lets the reader
 * pause or resume manually on any frame.
 */
export function GuideVideo({ src, poster, badge = "Railor walkthrough", title, caption, cta }: GuideVideoProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [userPaused, setUserPaused] = useState(false);

  useEffect(() => {
    const element = videoRef.current;
    if (!element) return;
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || saveData) return;

    setLoadedSrc(src);

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!element) return;
        if (entry?.isIntersecting && !userPaused) {
          element.play().catch(() => undefined);
        } else {
          element.pause();
        }
      },
      { threshold: 0.2 },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [src, userPaused]);

  function togglePlayback() {
    const element = videoRef.current;
    if (!element) return;
    if (!loadedSrc) {
      setLoadedSrc(src);
      setUserPaused(false);
      requestAnimationFrame(() => {
        element.play().catch(() => undefined);
      });
      return;
    }
    if (element.paused) {
      setUserPaused(false);
      element.play().catch(() => undefined);
    } else {
      setUserPaused(true);
      element.pause();
      setPlaying(false);
    }
  }

  return (
    <figure className={styles.mediaCard}>
      <div className={styles.videoStage}>
        {/* eslint-disable-next-line @next/next/no-img-element -- static poster frame for instant paint */}
        <img
          className={styles.videoPoster}
          src={poster}
          alt={title}
          width={960}
          height={600}
          loading="lazy"
          decoding="async"
        />
        <video
          ref={videoRef}
          className={styles.videoEl}
          src={loadedSrc ?? undefined}
          poster={poster}
          data-playing={playing || undefined}
          muted
          loop
          playsInline
          preload="metadata"
          aria-label={title}
          onPlaying={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
        />
        <span className={styles.mediaBadge}>{badge}</span>
        <button
          type="button"
          className={styles.videoControl}
          onClick={togglePlayback}
          aria-label={playing ? `Pause ${title}` : `Play ${title}`}
        >
          {playing ? <Pause size={14} aria-hidden /> : <Play size={14} aria-hidden />}
          <span>{playing ? "Pause" : "Play clip"}</span>
        </button>
      </div>
      <figcaption className={styles.mediaFooter}>
        <div className={styles.mediaCaption}>
          <strong>{title}</strong>
          <span>{caption}</span>
        </div>
        {cta ? (
          <Link href={cta.href} className={`${styles.mediaCta} press`}>
            {cta.label}
            <ArrowRight size={14} aria-hidden />
          </Link>
        ) : null}
      </figcaption>
    </figure>
  );
}
