"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { animate, useMotionValue } from "motion/react";
import { LiquidGlass, type LensRect } from "./liquid-glass";
import styles from "./liquid-glass.module.css";

export interface GlassToggleOption<T extends string = string> {
  value: T;
  label: string;
  /** Default monochrome/muted icon shown on the base layer. */
  icon?: React.ReactNode;
  /** Color icon revealed inside the refracting glass pill overlay. Falls back to `icon`. */
  activeIcon?: React.ReactNode;
}

export interface GlassToggleGroupProps<T extends string = string> {
  options: GlassToggleOption<T>[];
  value?: T;
  defaultValue?: T;
  onChange?: (value: T) => void;
  theme?: "light" | "dark";
  ariaLabel?: string;
  className?: string;
}

interface MeasuredBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

const GLIDE_SPRING = {
  type: "spring" as const,
  stiffness: 50,
  damping: 13,
};

const DEFORM_STIFFNESS = 66;
const DEFORM_DAMPING = 4.5;

export function GlassToggleGroup<T extends string = string>({
  options,
  value,
  defaultValue,
  onChange,
  theme = "light",
  ariaLabel = "Options",
  className,
}: GlassToggleGroupProps<T>) {
  const firstValue = options[0]?.value;
  const [internalValue, setInternalValue] = useState<T | undefined>(defaultValue ?? firstValue);
  const selectedValue = value !== undefined ? value : internalValue ?? firstValue;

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

  const selectOption = useCallback(
    (next: T) => {
      if (value === undefined) {
        setInternalValue(next);
      }
      onChange?.(next);
    },
    [value, onChange],
  );

  const measureActiveBox = useCallback((): {
    box: MeasuredBox | null;
    container: { width: number; height: number };
  } => {
    const containerEl = containerRef.current;
    if (!containerEl) {
      return { box: null, container: { width: 0, height: 0 } };
    }

    const activeIndex = Math.max(
      0,
      options.findIndex((opt) => opt.value === selectedValue),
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
  }, [options, selectedValue]);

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
          radius: box.height / 2,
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

        // Expand slightly along velocity axis and compress orthogonally for liquid squish
        const wStretch = curW * (1 + d * 0.28);
        const hExpand = curH * (1 + d * 0.1);
        const xCentered = curX - (wStretch - curW) / 2;
        const yCentered = curY - (hExpand - curH) / 2;

        setLensRect({
          x: xCentered,
          y: yCentered,
          width: wStretch,
          height: hExpand,
          radius: hExpand / 2,
        });
        setSquish({
          x: 1 + d * 0.5,
          y: Math.max(0.76, 1 - d * 0.3),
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
            radius: box.height / 2,
          });
          rafRef.current = null;
          return;
        }

        rafRef.current = requestAnimationFrame(tick);
      };

      rafRef.current = requestAnimationFrame(tick);
    },
    [measureActiveBox, mvH, mvW, mvX, mvY, stopPhysicsLoop],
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
    if (options.length === 0) return;
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      nextIndex = (index + 1) % options.length;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      nextIndex = (index - 1 + options.length) % options.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = options.length - 1;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      const targetOption = options[nextIndex];
      if (targetOption) {
        selectOption(targetOption.value);
        itemRefs.current[nextIndex]?.focus();
      }
    }
  };

  const isDark = theme === "dark";
  const themeClass = isDark ? styles.themeDark : styles.themeLight;
  const rootClasses = className ? `${themeClass} ${className}` : themeClass;

  const renderTrack = (overlay: boolean) => (
    <div
      ref={overlay ? undefined : containerRef}
      role={overlay ? undefined : "radiogroup"}
      aria-label={overlay ? undefined : ariaLabel}
      className={styles.toggleGroup}
    >
      {options.map((opt, idx) => {
        const isSelected = opt.value === selectedValue;
        const iconNode = overlay ? (opt.activeIcon ?? opt.icon) : opt.icon;
        const itemClass = overlay
          ? `${styles.toggleItem} ${styles.toggleItemOverlay}`
          : styles.toggleItem;

        if (overlay) {
          return (
            <span key={opt.value} className={itemClass}>
              {iconNode && <span className={styles.toggleIcon}>{iconNode}</span>}
              <span>{opt.label}</span>
            </span>
          );
        }

        return (
          <button
            key={opt.value}
            ref={(el) => {
              itemRefs.current[idx] = el;
            }}
            type="button"
            role="radio"
            aria-checked={isSelected}
            tabIndex={isSelected ? 0 : -1}
            className={itemClass}
            onClick={() => selectOption(opt.value)}
            onKeyDown={(event) => handleKeyDown(event, idx)}
          >
            {iconNode && <span className={styles.toggleIcon}>{iconNode}</span>}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className={rootClasses} style={{ display: "inline-block" }}>
      <LiquidGlass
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
        glowStrength={isDark ? 0.5 : 0}
        edgeStrength={isDark ? 0.6 : 0.15}
        edgeWidth={1.5}
        specularDark={!isDark}
        squishX={squish.x}
        squishY={squish.y}
        dark={isDark}
      >
        {renderTrack(false)}
      </LiquidGlass>
    </div>
  );
}

function HubsIcon({ active }: { active: boolean }) {
  const top = active ? "#00aeff" : "currentColor";
  const bottom = active ? "#008aff" : "currentColor";
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path d="M10 2.5L16.5 6.25V13.75L10 17.5L3.5 13.75V6.25L10 2.5Z" fill={top} fillOpacity={active ? 0.9 : 0.35} />
      <circle cx="10" cy="10" r="3.4" fill={bottom} />
    </svg>
  );
}

function SpokesIcon({ active }: { active: boolean }) {
  const outer = active ? "#bdbbff" : "currentColor";
  const core = active ? "#9896ff" : "currentColor";
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <circle cx="10" cy="10" r="6.5" stroke={outer} strokeWidth="2" strokeDasharray="2.5 2.5" strokeOpacity={active ? 1 : 0.55} />
      <circle cx="10" cy="10" r="2.75" fill={core} fillOpacity={active ? 1 : 0.65} />
    </svg>
  );
}

function ReservesIcon({ active }: { active: boolean }) {
  const front = active ? "#39beb7" : "currentColor";
  const back = active ? "#00827b" : "currentColor";
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <circle cx="11.5" cy="11.25" r="5" fill={back} fillOpacity={active ? 0.9 : 0.38} />
      <circle cx="8.25" cy="8.75" r="5" fill={front} fillOpacity={active ? 0.95 : 0.55} />
    </svg>
  );
}

function AssetsIcon({ active }: { active: boolean }) {
  const top = active ? "#ff8130" : "currentColor";
  const base = active ? "#ff0000" : "currentColor";
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <ellipse cx="10" cy="13.5" rx="6" ry="2.5" fill={base} fillOpacity={active ? 0.9 : 0.38} />
      <ellipse cx="10" cy="10" rx="6" ry="2.5" fill={top} fillOpacity={active ? 0.85 : 0.48} />
      <ellipse cx="10" cy="6.5" rx="6" ry="2.5" fill={top} fillOpacity={active ? 1 : 0.65} />
    </svg>
  );
}

function ChainsIcon({ active }: { active: boolean }) {
  const light = active ? "#ffd400" : "currentColor";
  const deep = active ? "#ffb400" : "currentColor";
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path d="M6.5 6.5L13.5 10L6.5 13.5" stroke={deep} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" strokeOpacity={active ? 1 : 0.5} />
      <circle cx="6.25" cy="6.5" r="2.25" fill={light} fillOpacity={active ? 1 : 0.55} />
      <circle cx="13.75" cy="10" r="2.25" fill={deep} fillOpacity={active ? 1 : 0.65} />
      <circle cx="6.25" cy="13.5" r="2.25" fill={light} fillOpacity={active ? 1 : 0.55} />
    </svg>
  );
}

export type AaveDemoOptionValue = "hubs" | "spokes" | "reserves" | "assets" | "chains";

export const AAVE_DEMO_OPTIONS: GlassToggleOption<AaveDemoOptionValue>[] = [
  {
    value: "hubs",
    label: "Hubs",
    icon: <HubsIcon active={false} />,
    activeIcon: <HubsIcon active={true} />,
  },
  {
    value: "spokes",
    label: "Spokes",
    icon: <SpokesIcon active={false} />,
    activeIcon: <SpokesIcon active={true} />,
  },
  {
    value: "reserves",
    label: "Reserves",
    icon: <ReservesIcon active={false} />,
    activeIcon: <ReservesIcon active={true} />,
  },
  {
    value: "assets",
    label: "Assets",
    icon: <AssetsIcon active={false} />,
    activeIcon: <AssetsIcon active={true} />,
  },
  {
    value: "chains",
    label: "Chains",
    icon: <ChainsIcon active={false} />,
    activeIcon: <ChainsIcon active={true} />,
  },
];

export interface AaveGlassToggleDemoProps {
  theme?: "light" | "dark";
  defaultValue?: AaveDemoOptionValue;
  onChange?: (value: AaveDemoOptionValue) => void;
  className?: string;
}

/**
 * Exact replica of Aave's "A family of components" Liquid Glass Toggle Group showcase
 * with lavender gridded stage and floating white pill card.
 */
export function AaveGlassToggleDemo({
  theme = "light",
  defaultValue = "hubs",
  onChange,
  className,
}: AaveGlassToggleDemoProps) {
  const isDark = theme === "dark";
  const stageClass = [
    isDark ? styles.themeDark : styles.themeLight,
    styles.stage,
    isDark ? styles.stageDark : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={stageClass}>
      <div className={styles.stageGrid} aria-hidden="true" />
      <div className={styles.stageCard}>
        <GlassToggleGroup
          options={AAVE_DEMO_OPTIONS}
          defaultValue={defaultValue}
          onChange={onChange}
          theme={theme}
          ariaLabel="Aave protocol entities"
        />
      </div>
    </div>
  );
}
