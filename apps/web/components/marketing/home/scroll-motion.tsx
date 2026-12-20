"use client";

import { useEffect } from "react";
import styles from "./home.module.css";

/**
 * What rises into place as it scrolls into view: section headings, card grids
 * and product pictures. Children of a group arrive one after another. Nothing
 * rotates or replays: one calm rise per element, once.
 */
const REVEAL = [
  styles.head, styles.steps, styles.provider, styles.audiences,
  styles.devCode, styles.basis, styles.faqList, styles.final, styles.logos,
].map((className) => `.${className}`).concat("[data-home-reveal]").join(",");

/** Grids whose children arrive one after another. */
const GROUPS = [styles.steps, styles.audiences, styles.faqList].map((className) => `.${className}`).concat("[data-rail]").join(",");

function attachReveals(home: HTMLElement) {
  const root = document.documentElement;
  const targets = [...home.querySelectorAll<HTMLElement>(REVEAL)];
  home.querySelectorAll<HTMLElement>(GROUPS).forEach((group) => {
    [...group.children].forEach((child, index) => {
      if (!(child instanceof HTMLElement)) return;
      child.dataset.reveal = "";
      child.style.setProperty("--reveal-i", String(Math.min(index, 6)));
      targets.push(child);
    });
  });
  const observer = new IntersectionObserver((entries) => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting || !(target instanceof HTMLElement)) continue;
      target.dataset.revealed = "";
      observer.unobserve(target);
    }
  }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
  // Every position is measured before any is written, so setting up costs one layout, not one per element.
  const above = targets.map((target) => target.getBoundingClientRect().top < window.innerHeight * 0.92);
  targets.forEach((target, index) => {
    if (above[index]) target.dataset.revealed = "";
    target.dataset.reveal ??= "";
    observer.observe(target);
  });
  root.dataset.revealReady = "";
  return () => {
    observer.disconnect();
    delete root.dataset.revealReady;
  };
}

/** One shared scroll/resize listener and one animation frame for every scroll-linked effect on the page. */
interface FrameTask {
  /** Skipped while false, so an effect nobody can see costs nothing. */
  active: () => boolean;
  /** Measure only. Returns the write to apply, or nothing when nothing changed. */
  read: () => (() => void) | void;
}

interface FrameLoop {
  add: (task: FrameTask) => () => void;
  request: () => void;
  stop: () => void;
}

function createFrameLoop(): FrameLoop {
  const tasks = new Set<FrameTask>();
  let frame = 0;
  const run = () => {
    frame = 0;
    // All measuring first, all writing second: no layout is forced between them.
    const writes: Array<() => void> = [];
    for (const task of tasks) {
      if (!task.active()) continue;
      const write = task.read();
      if (write) writes.push(write);
    }
    for (const write of writes) write();
  };
  const request = () => {
    if (!frame) frame = requestAnimationFrame(run);
  };
  window.addEventListener("scroll", request, { passive: true });
  window.addEventListener("resize", request, { passive: true });
  return {
    add(task) {
      tasks.add(task);
      request();
      return () => { tasks.delete(task); };
    },
    request,
    stop() {
      window.removeEventListener("scroll", request);
      window.removeEventListener("resize", request);
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      tasks.clear();
    },
  };
}

/** Tracks whether an element is near the screen. */
function watchVisible(element: Element, rootMargin: string, onChange?: (visible: boolean) => void) {
  const state = { visible: true };
  const observer = new IntersectionObserver((entries) => {
    const entry = entries[entries.length - 1];
    if (!entry) return;
    state.visible = entry.isIntersecting;
    onChange?.(state.visible);
  }, { rootMargin });
  observer.observe(element);
  return { state, stop: () => observer.disconnect() };
}

/**
 * GetOn's opening scroll choreography: the full-bleed sticky hero video clips
 * inward into a floating rounded cinema card (`inset(...) round 32px`), gently
 * eases video zoom from 1.05 -> 1.0, and subtly scales the copy over the
 * 360px sticky runway before releasing into the rest of the page.
 *
 * `--settle` is written straight onto the few elements that read it (`data-settle`),
 * never onto the hero, so the browser doesn't re-style the whole calculator subtree
 * on every scroll tick. It stops writing the moment the runway is over.
 */
function attachHeroSettle(home: HTMLElement, loop: FrameLoop) {
  const hero = home.querySelector<HTMLElement>("[data-home-hero]");
  if (!hero) return () => undefined;
  const targets = [...hero.querySelectorAll<HTMLElement>("[data-settle]")];
  let top = 0;
  let runway = 240;
  let last = "";
  const measure = () => {
    top = hero.getBoundingClientRect().top + window.scrollY;
    runway = Math.max(240, hero.offsetHeight - window.innerHeight);
    last = "";
    loop.request();
  };
  measure();
  const resize = new ResizeObserver(measure);
  resize.observe(hero);
  const remove = loop.add({
    active: () => true,
    read: () => {
      const raw = Math.min(1, Math.max(0, (window.scrollY - top) / runway));
      // Smooth ease-out curve for the clip-path card settle
      const value = (1 - Math.pow(1 - raw, 1.65)).toFixed(4);
      if (value === last) return;
      last = value;
      return () => { for (const target of targets) target.style.setProperty("--settle", value); };
    },
  });
  return () => {
    remove();
    resize.disconnect();
    for (const target of targets) target.style.removeProperty("--settle");
  };
}

/**
 * GetOn's "Built for lives that cross borders" parallax: alternating collage
 * photos translate vertically in opposite directions as the section crosses
 * the viewport. Only measured while the collage is on screen.
 */
function attachCollageParallax(home: HTMLElement, loop: FrameLoop) {
  const stage = home.querySelector<HTMLElement>("[data-collage-stage]");
  if (!stage) return () => undefined;
  const items = [...stage.querySelectorAll<HTMLElement>("[data-collage-speed]")].map((item) => ({ item, speed: Number(item.dataset.collageSpeed || 0) }));
  if (!items.length) return () => undefined;
  const desktop = matchMedia("(min-width: 768px)");
  const clear = () => { for (const { item } of items) item.style.removeProperty("--py"); };
  const watch = watchVisible(stage, "25% 0px", () => loop.request());
  let last = Number.NaN;
  const onViewport = () => {
    last = Number.NaN;
    if (!desktop.matches) clear();
    loop.request();
  };
  desktop.addEventListener("change", onViewport);
  const remove = loop.add({
    active: () => watch.state.visible && desktop.matches,
    read: () => {
      const rect = stage.getBoundingClientRect();
      const vh = window.innerHeight || 900;
      // Normalized -1 (below viewport) to +1 (above viewport), 0 when centered
      const progress = Math.round(Math.max(-1.2, Math.min(1.2, (vh * 0.5 - (rect.top + rect.height * 0.5)) / (vh * 0.85))) * 1000) / 1000;
      if (progress === last) return;
      last = progress;
      return () => { for (const { item, speed } of items) item.style.setProperty("--py", `${(progress * speed).toFixed(1)}px`); };
    },
  });
  return () => {
    remove();
    watch.stop();
    desktop.removeEventListener("change", onViewport);
    clear();
  };
}

/** The footer trails the scroll as it comes up, so the rounded main page lifts off it. */
function attachFooterReveal(home: HTMLElement, loop: FrameLoop) {
  const footer = home.nextElementSibling instanceof HTMLElement && home.dataset.curtain !== undefined ? home.nextElementSibling : null;
  if (!footer) return () => undefined;
  // One last frame runs as the footer leaves, so it settles back to its resting offset.
  let flush = false;
  const watch = watchVisible(footer, "0px", (visible) => {
    if (!visible) flush = true;
    loop.request();
  });
  let last = "";
  const remove = loop.add({
    active: () => watch.state.visible || flush,
    read: () => {
      flush = false;
      const top = footer.getBoundingClientRect().top;
      const seen = Math.min(1, Math.max(0, (window.innerHeight - top) / Math.min(window.innerHeight, footer.offsetHeight || 1)));
      const value = ((1 - seen) * Math.min(window.innerHeight * 0.4, 320)).toFixed(1);
      if (value === last) return;
      last = value;
      return () => footer.style.setProperty("--footer-lag", value);
    },
  });
  return () => {
    remove();
    watch.stop();
    footer.style.removeProperty("--footer-lag");
  };
}

/**
 * A pinned rail on phones: the section holds still while its cards slide
 * sideways as you scroll down, then lets go.
 */
function attachPinnedRails(home: HTMLElement, loop: FrameLoop) {
  const stops: Array<() => void> = [];
  home.querySelectorAll<HTMLElement>("[data-pin-rail]").forEach((section) => {
    const track = section.querySelector<HTMLElement>("[data-pin-track]");
    if (!track) return;
    let distance = 0;
    let last = "";
    let removeTask: (() => void) | null = null;
    const watch = watchVisible(section, "10% 0px", () => loop.request());
    const detach = () => {
      removeTask?.();
      removeTask = null;
      track.style.transform = "";
    };
    const layout = () => {
      detach();
      section.style.removeProperty("--rail-travel");
      delete section.dataset.pinned;
      distance = Math.ceil(track.scrollWidth - track.clientWidth);
      if (distance < 40) return;
      section.dataset.pinned = "";
      section.style.setProperty("--rail-travel", `${Math.ceil(distance / 1.4)}px`);
      last = "";
      removeTask = loop.add({
        active: () => watch.state.visible,
        read: () => {
          const travel = section.offsetHeight - window.innerHeight;
          const progress = travel > 0 ? Math.min(1, Math.max(0, -section.getBoundingClientRect().top / travel)) : 0;
          const value = `translate3d(${(-progress * distance).toFixed(1)}px, 0, 0)`;
          if (value === last) return;
          last = value;
          return () => { track.style.transform = value; };
        },
      });
    };
    layout();
    const resize = new ResizeObserver(() => layout());
    resize.observe(track);
    stops.push(() => {
      resize.disconnect();
      watch.stop();
      detach();
      section.style.removeProperty("--rail-travel");
      delete section.dataset.pinned;
    });
  });
  return () => stops.forEach((stop) => stop());
}

/**
 * Sections that are off screen keep their endless loops paused (see globals.css),
 * so the GPU and main thread only ever animate what can be seen. Layout never changes.
 */
function attachOffscreenPause(home: HTMLElement) {
  const sections = [...home.children, ...(home.nextElementSibling ? [home.nextElementSibling] : [])].filter((node): node is HTMLElement => node instanceof HTMLElement);
  const observer = new IntersectionObserver((entries) => {
    for (const { isIntersecting, target } of entries) {
      if (isIntersecting) target.removeAttribute("data-offscreen");
      else target.setAttribute("data-offscreen", "");
    }
  }, { rootMargin: "160px 0px" });
  for (const section of sections) observer.observe(section);
  return () => {
    observer.disconnect();
    for (const section of sections) section.removeAttribute("data-offscreen");
  };
}

export function HomeScrollMotion() {
  useEffect(() => {
    const home = document.getElementById("main");
    if (!home || !("IntersectionObserver" in window)) return;

    const motion = matchMedia("(min-width: 768px) and (prefers-reduced-motion: no-preference)");
    const mobile = matchMedia("(max-width: 719px)");
    const wide = matchMedia("(min-width: 960px)");
    let detach: (() => void) | undefined;

    const sync = () => {
      detach?.();
      detach = undefined;
      if (!motion.matches) return;
      const loop = createFrameLoop();
      const stops = [
        attachReveals(home),
        attachOffscreenPause(home),
        ...(wide.matches ? [attachHeroSettle(home, loop)] : []),
        attachCollageParallax(home, loop),
        attachFooterReveal(home, loop),
      ];
      if (mobile.matches) stops.push(attachPinnedRails(home, loop));
      detach = () => {
        stops.forEach((stop) => stop());
        loop.stop();
      };
    };

    sync();
    motion.addEventListener("change", sync);
    mobile.addEventListener("change", sync);
    wide.addEventListener("change", sync);
    return () => {
      motion.removeEventListener("change", sync);
      mobile.removeEventListener("change", sync);
      wide.removeEventListener("change", sync);
      detach?.();
    };
  }, []);
  return null;
}
