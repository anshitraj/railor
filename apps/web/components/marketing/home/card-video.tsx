"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { PlayerRef } from "@remotion/player";
import { CARD_VIDEO } from "./one-place-timing";
import styles from "./one-place.module.css";

/** The player and the drawing code, fetched together once a card is close. */
async function loadVideos() {
  const [player, videos] = await Promise.all([import("@remotion/player"), import("./one-place-videos")]);
  return { Player: player.Player, providers: videos.ProvidersVideo, api: videos.ApiVideo };
}

type Props = { label: string; children: ReactNode } & (
  | { kind: "providers"; count: number }
  | { kind: "api"; currencyCount: number }
);

/**
 * One looping Remotion drawing inside a card. It plays only while visible and
 * holds a finished frame for reduced motion. `children` is the still picture
 * shown until the drawing arrives, so a slow or failed download never leaves
 * the card empty.
 */
export function CardVideo(props: Props) {
  const box = useRef<HTMLDivElement>(null);
  const player = useRef<PlayerRef>(null);
  const [videos, setVideos] = useState<Awaited<ReturnType<typeof loadVideos>> | null>(null);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(max-width: 767px)").matches) return;
    setReduced(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    const element = box.current;
    if (!element) return;
    let live = true;
    let retry: number | undefined;
    const load = (attempt = 0) => {
      loadVideos().then(
        (loaded) => { if (live) setVideos(loaded); },
        () => { if (live && attempt < 2) retry = window.setTimeout(() => load(attempt + 1), 2000 * (attempt + 1)); },
      );
    };
    const stop = () => { live = false; window.clearTimeout(retry); };
    if (typeof IntersectionObserver === "undefined") { load(); return stop; }
    // Watch the whole section: a card still off to the side of the rail never
    // "intersects", and would only start downloading after the swipe.
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      observer.disconnect();
      load();
    }, { rootMargin: "500px 0px" });
    observer.observe(element.closest("section") ?? element);
    return () => { stop(); observer.disconnect(); };
  }, []);

  useEffect(() => {
    const element = box.current;
    if (!videos || !element || reduced || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) player.current?.play();
      else player.current?.pause();
    }, { threshold: 0.35 });
    observer.observe(element);
    return () => observer.disconnect();
  }, [videos, reduced]);

  const timing = CARD_VIDEO[props.kind];
  const shared = {
    ref: player,
    durationInFrames: timing.frames,
    fps: CARD_VIDEO.fps,
    compositionWidth: CARD_VIDEO.width,
    compositionHeight: CARD_VIDEO.height,
    initialFrame: reduced ? timing.still : 0,
    loop: true,
    // Silent drawings. With sound on, the player waits for the browser's audio to start,
    // which Chrome holds back until a click, so the picture stays on its first frame.
    initiallyMuted: true,
    numberOfSharedAudioTags: 0,
    acknowledgeRemotionLicense: true,
    style: { width: "100%", height: "100%" },
  } as const;

  return (
    <div ref={box} className={styles.video} role="img" aria-label={props.label}>
      {!videos ? props.children : props.kind === "providers" ? (
        <videos.Player {...shared} component={videos.providers} inputProps={{ count: props.count }} />
      ) : (
        <videos.Player {...shared} component={videos.api} inputProps={{ currencyCount: props.currencyCount }} />
      )}
    </div>
  );
}
