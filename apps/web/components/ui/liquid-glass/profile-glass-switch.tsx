"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { animate, useMotionValue } from "motion/react";
import { ProfileGlyph, type ProfileIconKey } from "../../app/nav-icons";
import { LiquidGlass, type LensRect } from "./liquid-glass";
import styles from "./liquid-glass.module.css";

export type ProfileSwitchValue = ProfileIconKey;

export interface ProfileGlassSwitchProps {
  value: ProfileSwitchValue;
  onChange: (value: ProfileSwitchValue) => void;
  /** "glass" renders the dark translucent cinema-card finish; "light" renders the light canvas pill. */
  surface?: "glass" | "light";
  ariaLabel?: string;
  className?: string;
}

const PROFILE_OPTIONS: Array<{ value: ProfileSwitchValue; label: string }> = [
  { value: "personal", label: "Personal" },
  { value: "freelancer", label: "Freelancer" },
  { value: "business", label: "Business" },
];

const GLIDE_SPRING = {
  type: "spring" as const,
  stiffness: 50,
  damping: 13,
};

const DEFORM_STIFFNESS = 66;
const DEFORM_DAMPING = 4.5;

export function ProfileGlassSwitch({
  value,
  onChange,
  surface = "glass",
  ariaLabel = "Account profile",
  className,
}: ProfileGlassSwitchProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });
  const [lensRect, setLensRect] = useState<LensRect | null>(null);
  const [squish, setSquish] = useState({ x: 1, y: 1 });
  const hasInitializedRef = useRef(false);

  const mvX = useMotionValue(0);
  const mvY = useMotionValue(0);
  const mvW = useMotionValue(0);
  const mvH = useMotionValue(0);
  const deformPosRef = useRef(0);
  const deformVelRef = useRef(0);
  const rafRef = useRef<number | null>(null);

  const radiusFor = useCallback(
    (height: number) => (surface === "glass" ? 11 : height / 2),
    [surface],
  );

  const measureActiveBox = useCallback(() => {
    const containerEl = containerRef.current;
    if (!containerEl) {
      return { box: null, container: { width: 0, height: 0 } };
    }
    const activeIndex = Math.max(
      0,
      PROFILE_OPTIONS.findIndex((opt) => opt.value === value),
    );
    const activeEl = itemRefs.current[activeIndex];
    const container = {
      width: containerEl.offsetWidth,
      height: containerEl.offsetHeight,
    };
    if (!activeEl) {
      return { box: null, container };
    }
    return {
      box: {
        x: activeEl.offsetLeft,
        y: activeEl.offsetTop,
        width: activeEl.offsetWidth,
        height: activeEl.offsetHeight,
      },
      container,
    };
  }, [value]);

  const stopPhysicsLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const syncWithTarget = useCallback(
    (immediate: boolean) => {
      const { box, container } = measureActiveBox();
      setContainerSize(container);
      if (!box) return;

      const reducedMotion =
        typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      if (immediate || reducedMotion || !hasInitializedRef.current) {
        hasInitializedRef.current = true;
        mvX.jump(box.x);
        mvY.jump(box.y);
        mvW.jump(box.width);
        mvH.jump(box.height);
        deformPosRef.current = 0;
        deformVelRef.current = 0;
        setSquish({ x: 1, y: 1 });
        setLensRect({
          x: box.x,
          y: box.y,
          width: box.width,
          height: box.height,
          radius: radiusFor(box.height),
        });
        return;
      }

      animate(mvX, box.x, GLIDE_SPRING);
      animate(mvY, box.y, GLIDE_SPRING);
      animate(mvW, box.width, GLIDE_SPRING);
      animate(mvH, box.height, GLIDE_SPRING);

      stopPhysicsLoop();
      let lastTime = performance.now();

      const tick = (now: number) => {
        const dt = Math.min(0.032, Math.max(0.004, (now - lastTime) / 1000));
        lastTime = now;

        const velX = mvX.getVelocity();
        const targetDeform = Math.min(0.3, Math.sqrt(Math.abs(velX)) * 0.134);

        const springForce = -DEFORM_STIFFNESS * (deformPosRef.current - targetDeform);
        const dampingForce = -DEFORM_DAMPING * deformVelRef.current;
        const accel = springForce + dampingForce;

        deformVelRef.current += accel * dt;
        deformPosRef.current += deformVelRef.current * dt;

        const d = deformPosRef.current;
        const curX = mvX.get();
        const curY = mvY.get();
        const curW = mvW.get();
        const curH = mvH.get();

        const wStretch = curW * (1 + d * 0.24);
        const hExpand = curH * (1 + d * 0.08);
        const xCentered = curX - (wStretch - curW) / 2;
        const yCentered = curY - (hExpand - curH) / 2;

        setLensRect({
          x: xCentered,
          y: yCentered,
          width: wStretch,
          height: hExpand,
          radius: radiusFor(hExpand),
        });
        setSquish({
          x: 1 + d * 0.45,
          y: Math.max(0.78, 1 - d * 0.28),
        });

        const settled =
          Math.abs(curX - box.x) < 0.15 &&
          Math.abs(curW - box.width) < 0.15 &&
          Math.abs(velX) < 1 &&
          Math.abs(d) < 0.003 &&
          Math.abs(deformVelRef.current) < 0.01;

        if (settled) {
          deformPosRef.current = 0;
          deformVelRef.current = 0;
          setSquish({ x: 1, y: 1 });
          setLensRect({
            x: box.x,
            y: box.y,
            width: box.width,
            height: box.height,
            radius: radiusFor(box.height),
          });
          rafRef.current = null;
          return;
        }

        rafRef.current = requestAnimationFrame(tick);
      };

      rafRef.current = requestAnimationFrame(tick);
    },
    [measureActiveBox, mvH, mvW, mvX, mvY, radiusFor, stopPhysicsLoop],
  );

  useLayoutEffect(() => {
    syncWithTarget(false);
    return () => stopPhysicsLoop();
  }, [syncWithTarget, stopPhysicsLoop]);

  useEffect(() => {
    const containerEl = containerRef.current;
    if (!containerEl || typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver(() => {
      syncWithTarget(true);
    });
    observer.observe(containerEl);
    return () => observer.disconnect();
  }, [syncWithTarget]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") {
      nextIndex = (index + 1) % PROFILE_OPTIONS.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (index - 1 + PROFILE_OPTIONS.length) % PROFILE_OPTIONS.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = PROFILE_OPTIONS.length - 1;
    }
    if (nextIndex !== null) {
      event.preventDefault();
      const target = PROFILE_OPTIONS[nextIndex];
      if (target) {
        onChange(target.value);
        itemRefs.current[nextIndex]?.focus();
      }
    }
  };

  const isGlass = surface === "glass";
  const trackClass = isGlass ? styles.profileTrackGlass : styles.profileTrackLight;
  const glyphTone = isGlass ? "dark" : "light";

  const renderTrack = (overlay: boolean) => (
    <div
      ref={overlay ? undefined : containerRef}
      role={overlay ? undefined : "group"}
      aria-label={overlay ? undefined : ariaLabel}
      className={trackClass}
    >
      {PROFILE_OPTIONS.map((option, idx) => {
        const active = value === option.value;
        const btnClass = overlay
          ? `${styles.profileButton} ${styles.profileButtonOverlay}`
          : styles.profileButton;

        if (overlay) {
          return (
            <span key={option.value} className={btnClass}>
              <ProfileGlyph profile={option.value} active={true} tone={glyphTone} size={15} />
              <span className={styles.profileButtonLabel}>{option.label}</span>
            </span>
          );
        }

        return (
          <button
            key={option.value}
            ref={(el) => {
              itemRefs.current[idx] = el;
            }}
            type="button"
            aria-pressed={active}
            className={btnClass}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => handleKeyDown(event, idx)}
          >
            <ProfileGlyph profile={option.value} active={active} tone={glyphTone} size={15} />
            <span className={styles.profileButtonLabel}>{option.label}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className={className} style={{ width: "100%" }}>
      <LiquidGlass
        fullWidth
        rimVariant={isGlass ? "frosted" : "pill"}
        lensRect={lensRect}
        containerSize={containerSize}
        refractionTarget={renderTrack(true)}
        depth={2.5}
        domeDepth={0}
        splayAmount={1}
        scaleX={0.045}
        scaleY={0.025}
        safariScaleY={0.075}
        chromaAmount={0.1}
        specularRotation={28}
        glowStrength={isGlass ? 0.5 : 0}
        edgeStrength={isGlass ? 0.6 : 0.16}
        edgeWidth={1.5}
        specularDark={!isGlass}
        squishX={squish.x}
        squishY={squish.y}
        dark={isGlass}
      >
        {renderTrack(false)}
      </LiquidGlass>
    </div>
  );
}
