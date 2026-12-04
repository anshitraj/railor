"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { animate, useMotionValue } from "motion/react";
import { LiquidGlass, type LensRect } from "./liquid-glass";
import styles from "./liquid-glass.module.css";

export interface GlassSwitchProps {
  checked?: boolean;
  defaultChecked?: boolean;
  onChange?: (checked: boolean) => void;
  theme?: "light" | "dark";
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
}

const TRACK_W = 74;
const TRACK_H = 28;
const THUMB_W = 44;
const THUMB_H = 22;
const THUMB_PAD = (TRACK_H - THUMB_H) / 2; // 3px
const MAX_X = TRACK_W - THUMB_W - THUMB_PAD; // 27px

export function GlassSwitch({
  checked,
  defaultChecked = false,
  onChange,
  theme = "light",
  ariaLabel = "Toggle switch",
  disabled = false,
  className,
}: GlassSwitchProps) {
  const [internalChecked, setInternalChecked] = useState(defaultChecked);
  const isChecked = checked !== undefined ? checked : internalChecked;

  const targetX = isChecked ? MAX_X : THUMB_PAD;
  const mvX = useMotionValue(targetX);
  const [progress, setProgress] = useState(isChecked ? 1 : 0);
  const [lensRect, setLensRect] = useState<LensRect>({
    x: targetX,
    y: THUMB_PAD,
    width: THUMB_W,
    height: THUMB_H,
    radius: THUMB_H / 2,
  });
  const mountedRef = useRef(false);

  const toggle = useCallback(() => {
    if (disabled) return;
    const next = !isChecked;
    if (checked === undefined) {
      setInternalChecked(next);
    }
    onChange?.(next);
  }, [checked, disabled, isChecked, onChange]);

  useEffect(() => {
    const reducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (!mountedRef.current || reducedMotion) {
      mountedRef.current = true;
      mvX.jump(targetX);
      setLensRect({
        x: targetX,
        y: THUMB_PAD,
        width: THUMB_W,
        height: THUMB_H,
        radius: THUMB_H / 2,
      });
      setProgress(isChecked ? 1 : 0);
      return;
    }

    const controls = animate(mvX, targetX, {
      type: "spring",
      stiffness: 180,
      damping: 20,
      onUpdate: (latest) => {
        const clamped = Math.max(THUMB_PAD, Math.min(MAX_X, latest));
        setLensRect({
          x: clamped,
          y: THUMB_PAD,
          width: THUMB_W,
          height: THUMB_H,
          radius: THUMB_H / 2,
        });
        setProgress((clamped - THUMB_PAD) / (MAX_X - THUMB_PAD));
      },
    });

    return () => controls.stop();
  }, [isChecked, mvX, targetX]);

  const isDark = theme === "dark";
  const themeClass = isDark ? styles.themeDark : styles.themeLight;
  const wrapperClass = className ? `${themeClass} ${className}` : themeClass;

  const trackBg = `color-mix(in srgb, var(--glass-bg-4), #9896ff ${(progress * 100).toFixed(1)}%)`;

  const trackVisual = (
    <div
      className={styles.switchTrack}
      style={{ backgroundColor: trackBg }}
    />
  );

  return (
    <div className={wrapperClass} style={{ display: "inline-block" }}>
      <LiquidGlass
        lensRect={lensRect}
        containerSize={{ width: TRACK_W, height: TRACK_H }}
        refractionTarget={trackVisual}
        depth={2}
        domeDepth={6}
        splayAmount={0.4}
        scaleX={0.25}
        scaleY={0.25}
        chromaAmount={1}
        specularRotation={28}
        glowStrength={isDark ? 0.4 : 0}
        edgeStrength={isDark ? 0.5 : 0.2}
        edgeWidth={1.5}
        specularDark={!isDark}
        edgeShadow="0 2px 6px rgba(0, 0, 0, 0.16)"
        edgeInsetShadow="0 -4px 10px rgba(0, 0, 0, 0.12)"
        dark={isDark}
      >
        <button
          type="button"
          role="switch"
          aria-checked={isChecked}
          aria-disabled={disabled || undefined}
          aria-label={ariaLabel}
          disabled={disabled}
          className={styles.switchRoot}
          onClick={toggle}
        >
          {trackVisual}
        </button>
      </LiquidGlass>
    </div>
  );
}
