"use client";

import Link from "next/link";
import { PendingLink } from "./pending-link";
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { animate, useMotionValue } from "motion/react";
import type { WorkspaceArea } from "../../lib/workspace-navigation";
import { LiquidGlass, type LensRect } from "../ui/liquid-glass";
import { NavGlyph, type NavIconKey } from "./nav-icons";
import mobileStyles from "./mobile-navigation.module.css";

interface MobileTab {
  id: "saved" | "convert" | "compare" | "activity";
  href: string;
  label: string;
  glyph: NavIconKey;
}

const MOBILE_TABS: MobileTab[] = [
  { id: "convert", href: "/app/prices", label: "Convert", glyph: "convert" },
  { id: "compare", href: "/app/compare", label: "Compare", glyph: "compare" },
  { id: "saved", href: "/app/saved", label: "Saved", glyph: "saved" },
  { id: "activity", href: "/app/payments", label: "History", glyph: "activity" },
];

const GLIDE_SPRING = {
  type: "spring" as const,
  stiffness: 50,
  damping: 13,
};

const DEFORM_STIFFNESS = 66;
const DEFORM_DAMPING = 4.5;

export interface MobileGlassNavProps {
  pathname: string;
  area: WorkspaceArea;
  mobileOpen: boolean;
  hidden: boolean;
  lock: (href: string) => boolean;
  onAskToSignIn: (item: { href: string; label: string }) => void;
  onOpenMore: () => void;
}

function resolveActiveIndex(pathname: string, area: WorkspaceArea, mobileOpen: boolean): number {
  if (mobileOpen) return 4;
  if (pathname === "/app" || area === "Transfer") return 0;
  if (area === "Routes") return 1;
  if (area === "Saved") return 2;
  if (area === "History") return 3;
  return 4;
}

export function MobileGlassNav({
  pathname,
  area,
  mobileOpen,
  hidden,
  lock,
  onAskToSignIn,
  onOpenMore,
}: MobileGlassNavProps) {
  const activeIndex = resolveActiveIndex(pathname, area, mobileOpen);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Array<HTMLElement | null>>([]);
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

  const measureActiveBox = useCallback(() => {
    const containerEl = containerRef.current;
    if (!containerEl) {
      return { box: null, container: { width: 0, height: 0 } };
    }
    const container = {
      width: containerEl.offsetWidth,
      height: containerEl.offsetHeight,
    };
    const activeEl = itemRefs.current[activeIndex];
    if (!activeEl || container.width === 0) {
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
  }, [activeIndex]);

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

        const wStretch = curW * (1 + d * 0.24);
        const hExpand = curH * (1 + d * 0.08);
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
    if (!hidden) {
      syncWithTarget(false);
    }
    return () => stopPhysicsLoop();
  }, [hidden, syncWithTarget, stopPhysicsLoop]);

  useEffect(() => {
    const containerEl = containerRef.current;
    if (!containerEl || typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver(() => {
      syncWithTarget(true);
    });
    observer.observe(containerEl);
    return () => observer.disconnect();
  }, [syncWithTarget]);

  const renderGrid = (overlay: boolean) => (
    <div ref={overlay ? undefined : containerRef} className={mobileStyles.navGrid}>
      {MOBILE_TABS.map((item, idx) => {
        const active = idx === activeIndex;
        const itemClass = overlay
          ? `${mobileStyles.item} ${mobileStyles.itemOverlay}`
          : mobileStyles.item;

        const inner = (
          <>
            <span className={mobileStyles.icon}>
              <NavGlyph
                name={item.glyph}
                active={overlay || active}
                tone="light"
                size={20}
              />
            </span>
            <span>{item.label}</span>
          </>
        );

        if (overlay) {
          return (
            <span key={item.id} className={itemClass}>
              {inner}
            </span>
          );
        }

        if (lock(item.href)) {
          return (
            <button
              key={item.id}
              ref={(el) => {
                itemRefs.current[idx] = el;
              }}
              type="button"
              aria-haspopup="dialog"
              className={itemClass}
              onClick={() => onAskToSignIn({ href: item.href, label: item.label })}
            >
              {inner}
            </button>
          );
        }

        return (
          <Link
            key={item.id}
            ref={(el) => {
              itemRefs.current[idx] = el;
            }}
            href={item.href}
            prefetch={false}
            aria-current={active ? "page" : undefined}
            className={itemClass}
          >
            {inner}
            <PendingLink />
          </Link>
        );
      })}

      {overlay ? (
        <span className={`${mobileStyles.item} ${mobileStyles.itemOverlay}`}>
          <span className={mobileStyles.icon}>
            <NavGlyph name="more" active={true} tone="light" size={20} />
          </span>
          <span>More</span>
        </span>
      ) : (
        <button
          ref={(el) => {
            itemRefs.current[4] = el;
          }}
          type="button"
          onClick={onOpenMore}
          aria-label="More workspace destinations"
          aria-expanded={mobileOpen}
          aria-controls="workspace-navigation"
          className={mobileStyles.item}
        >
          <span className={mobileStyles.icon}>
            <NavGlyph name="more" active={activeIndex === 4} tone="light" size={20} />
          </span>
          <span>More</span>
        </button>
      )}
    </div>
  );

  return (
    <nav aria-label="Mobile navigation" hidden={hidden} className={mobileStyles.bottomNav}>
      <LiquidGlass
        fullWidth
        rimVariant="pill"
        lensRect={lensRect}
        containerSize={containerSize}
        refractionTarget={renderGrid(true)}
        depth={2.5}
        domeDepth={0}
        splayAmount={1}
        scaleX={0.045}
        scaleY={0.025}
        safariScaleY={0.075}
        chromaAmount={0.1}
        specularRotation={28}
        glowStrength={0}
        edgeStrength={0.18}
        edgeWidth={1.5}
        specularDark={true}
        squishX={squish.x}
        squishY={squish.y}
      >
        {renderGrid(false)}
      </LiquidGlass>
    </nav>
  );
}
