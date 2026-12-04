"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { animate, useMotionValue } from "motion/react";
import { LiquidGlass, type LensRect } from "./liquid-glass";
import styles from "./liquid-glass.module.css";

export interface GlassSliderProps {
  value?: number;
  defaultValue?: number;
  min?: number;
  max?: number;
  step?: number;
  onChange?: (value: number) => void;
  theme?: "light" | "dark";
  ariaLabel?: string;
  className?: string;
}

const SLIDER_W = 240;
const SLIDER_H = 22;
const THUMB_W = 44;
const THUMB_H = 22;

function snapAndClamp(raw: number, min: number, max: number, step: number): number {
  const safeStep = step > 0 ? step : 1;
  const stepped = Math.round((raw - min) / safeStep) * safeStep + min;
  return Math.max(min, Math.min(max, Number(stepped.toFixed(6))));
}

export function GlassSlider({
  value,
  defaultValue = 50,
  min = 0,
  max = 100,
  step = 1,
  onChange,
  theme = "light",
  ariaLabel = "Slider",
  className,
}: GlassSliderProps) {
  const [internalValue, setInternalValue] = useState(() =>
    snapAndClamp(defaultValue, min, max, step),
  );
  const currentValue = snapAndClamp(
    value !== undefined ? value : internalValue,
    min,
    max,
    step,
  );

  const range = Math.max(1e-6, max - min);
  const ratio = (currentValue - min) / range;
  const targetX = ratio * (SLIDER_W - THUMB_W);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const mvX = useMotionValue(targetX);
  const [lensRect, setLensRect] = useState<LensRect>({
    x: targetX,
    y: 0,
    width: THUMB_W,
    height: THUMB_H,
    radius: THUMB_H / 2,
  });

  const commitValue = useCallback(
    (nextRaw: number) => {
      const next = snapAndClamp(nextRaw, min, max, step);
      if (value === undefined) {
        setInternalValue(next);
      }
      onChange?.(next);
    },
    [max, min, onChange, step, value],
  );

  useEffect(() => {
    const reducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (draggingRef.current || reducedMotion) {
      mvX.jump(targetX);
      setLensRect({
        x: targetX,
        y: 0,
        width: THUMB_W,
        height: THUMB_H,
        radius: THUMB_H / 2,
      });
      return;
    }

    const controls = animate(mvX, targetX, {
      type: "spring",
      stiffness: 240,
      damping: 26,
      onUpdate: (latest) => {
        setLensRect({
          x: Math.max(0, Math.min(SLIDER_W - THUMB_W, latest)),
          y: 0,
          width: THUMB_W,
          height: THUMB_H,
          radius: THUMB_H / 2,
        });
      },
    });
    return () => controls.stop();
  }, [mvX, targetX]);

  const updateFromClientX = useCallback(
    (clientX: number) => {
      const el = rootRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const usableW = Math.max(1, rect.width - THUMB_W);
      const localX = clientX - rect.left - THUMB_W / 2;
      const nextRatio = Math.max(0, Math.min(1, localX / usableW));
      commitValue(min + nextRatio * range);
    },
    [commitValue, min, range],
  );

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    updateFromClientX(event.clientX);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    updateFromClientX(event.clientX);
  };

  const handlePointerUp = () => {
    draggingRef.current = false;
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowRight" || event.key === "ArrowUp") {
      event.preventDefault();
      commitValue(currentValue + step);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
      event.preventDefault();
      commitValue(currentValue - step);
    } else if (event.key === "Home") {
      event.preventDefault();
      commitValue(min);
    } else if (event.key === "End") {
      event.preventDefault();
      commitValue(max);
    }
  };

  const isDark = theme === "dark";
  const themeClass = isDark ? styles.themeDark : styles.themeLight;
  const wrapperClass = className ? `${themeClass} ${className}` : themeClass;

  const renderTrack = (overlay: boolean) => (
    <div
      ref={overlay ? undefined : rootRef}
      role={overlay ? undefined : "slider"}
      aria-label={overlay ? undefined : ariaLabel}
      aria-valuemin={overlay ? undefined : min}
      aria-valuemax={overlay ? undefined : max}
      aria-valuenow={overlay ? undefined : currentValue}
      tabIndex={overlay ? undefined : 0}
      className={styles.sliderRoot}
      onPointerDown={overlay ? undefined : handlePointerDown}
      onPointerMove={overlay ? undefined : handlePointerMove}
      onPointerUp={overlay ? undefined : handlePointerUp}
      onPointerCancel={overlay ? undefined : handlePointerUp}
      onKeyDown={overlay ? undefined : handleKeyDown}
    >
      <div className={styles.sliderTrack}>
        <div
          className={styles.sliderFill}
          style={{ width: `${(ratio * 100).toFixed(2)}%` }}
        />
      </div>
    </div>
  );

  return (
    <div className={wrapperClass} style={{ display: "inline-block" }}>
      <LiquidGlass
        lensRect={lensRect}
        containerSize={{ width: SLIDER_W, height: SLIDER_H }}
        refractionTarget={renderTrack(true)}
        depth={2}
        domeDepth={5}
        splayAmount={0.5}
        scaleX={0.1}
        scaleY={0.1}
        chromaAmount={0.65}
        specularRotation={28}
        glowStrength={isDark ? 0.35 : 0}
        edgeStrength={isDark ? 0.5 : 0.18}
        edgeWidth={1.5}
        specularDark={!isDark}
        edgeShadow="0 2px 6px rgba(0, 0, 0, 0.14)"
        dark={isDark}
      >
        {renderTrack(false)}
      </LiquidGlass>
    </div>
  );
}
