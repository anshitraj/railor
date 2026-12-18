"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { generateLensMap } from "./lens-map";
import styles from "./liquid-glass.module.css";

export interface LensRect {
  x: number;
  y: number;
  width: number;
  height: number;
  radius?: number;
}

export interface LiquidGlassProps {
  /** Current position and size of the moving glass lens inside containerSize. */
  lensRect: LensRect | null;
  /** Dimensions of the base interactive container being refracted. */
  containerSize: { width: number; height: number };
  /** Unfiltered interactive children rendered underneath the lens. */
  children: React.ReactNode;
  /** Synchronized overlay content refracted and clipped inside the lens shape. */
  refractionTarget: React.ReactNode;
  /** Rim bevel displacement depth factor (ToggleGroup default: 2.5). */
  depth?: number;
  /** Spherical dome refraction strength (ToggleGroup: 0, Switch: 6, Slider: 5). */
  domeDepth?: number;
  /** Rim splay softness factor. */
  splayAmount?: number;
  /** Normalized SVG displacement strength along X. */
  scaleX?: number;
  /** Normalized SVG displacement strength along Y. */
  scaleY?: number;
  /** Optional Y displacement override specifically for Safari. */
  safariScaleY?: number;
  /** Chromatic aberration spread between R/G/B displacement passes. */
  chromaAmount?: number;
  /** Optional pre-refraction Gaussian blur in normalized units. */
  blur?: number;
  /** Directional specular light angle in degrees. */
  specularRotation?: number;
  /** Interior directional specular glow strength. */
  glowStrength?: number;
  /** SDF perimeter rim highlight intensity. */
  edgeStrength?: number;
  /** SDF perimeter rim width in logical pixels. */
  edgeWidth?: number;
  /** True for light theme dark-multiply edge shading; false for additive white highlights. */
  specularDark?: boolean;
  /** Specular shading strength multiplier. */
  specularStrength?: number;
  /** Horizontal anisotropic squish factor applied around 0.5 map center. */
  squishX?: number;
  /** Vertical anisotropic squish factor applied around 0.5 map center. */
  squishY?: number;
  /** Optional drop shadow on the lens rim overlay. */
  edgeShadow?: string;
  /** Optional inset shadow on the lens rim overlay. */
  edgeInsetShadow?: string;
  /** Optional subtle surface tint color inside the glass lens. */
  tintColor?: string;
  /** Dark styling variant for the specular rim overlay. */
  dark?: boolean;
  /** Expand wrapper to 100% width for full-bleed segmented switchers and nav bars. */
  fullWidth?: boolean;
  /** Tailored specular rim finish for frosted cinema cards or light bottom pills. */
  rimVariant?: "default" | "frosted" | "pill";
  className?: string;
}

function clamp01(val: number): number {
  if (val <= 0) return 0;
  if (val >= 1) return 1;
  return val;
}

function combineBoxShadows(...parts: Array<string | undefined>): string | undefined {
  const filtered = parts.filter((part): part is string => Boolean(part && part.trim().length > 0));
  return filtered.length > 0 ? filtered.join(", ") : undefined;
}

export function LiquidGlass({
  lensRect,
  containerSize,
  children,
  refractionTarget,
  depth = 2.5,
  domeDepth = 0,
  splayAmount = 1,
  scaleX = 0.045,
  scaleY = 0.025,
  safariScaleY,
  chromaAmount = 0.1,
  blur = 0,
  specularRotation = 28,
  glowStrength = 0,
  edgeStrength = 0.15,
  edgeWidth = 1.5,
  specularDark = true,
  specularStrength = 0.35,
  squishX = 1,
  squishY = 1,
  edgeShadow,
  edgeInsetShadow,
  tintColor,
  dark = false,
  fullWidth = false,
  rimVariant = "default",
  className,
}: LiquidGlassProps) {
  const rawId = useId();
  const baseFilterId = useMemo(() => `railor-glass-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`, [rawId]);

  const [isSafari, setIsSafari] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [mapUrl, setMapUrl] = useState<string | null>(null);
  const filterVersionRef = useRef(1);
  const [filterVersion, setFilterVersion] = useState(1);

  useEffect(() => {
    const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
    const safariDetected = /^((?!chrome|android|crios|fxios).)*safari/i.test(ua);
    setIsSafari(safariDetected);

    if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
      const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
      setPrefersReducedMotion(mql.matches);
      const onChange = (event: MediaQueryListEvent) => setPrefersReducedMotion(event.matches);
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    }
    return undefined;
  }, []);

  const lensW = lensRect ? Math.max(4, lensRect.width) : 96;
  const lensH = lensRect ? Math.max(4, lensRect.height) : 36;
  const lensRadius = lensRect?.radius ?? lensH / 2;

  // Hidden navigation (desktop) and unmeasured controls never display a filter.
  const canRefract = Boolean(lensRect && containerSize.width > 0 && !prefersReducedMotion);
  useEffect(() => {
    if (!canRefract) return;
    const url = generateLensMap({
      width: lensW,
      height: lensH,
      resolution: 256,
      borderRadius: lensRadius,
      depth,
      domeDepth,
      splayAmount,
      specularRotation,
      glowStrength,
      edgeStrength,
      edgeWidth,
    });
    setMapUrl(url);
  }, [
    canRefract,
    lensW,
    lensH,
    lensRadius,
    depth,
    domeDepth,
    splayAmount,
    specularRotation,
    glowStrength,
    edgeStrength,
    edgeWidth,
  ]);

  // Bump filter ID suffix on Safari whenever geometry or distortion parameters change
  // to defeat Safari's aggressive SVG <filter> cache.
  useEffect(() => {
    if (!isSafari) return;
    filterVersionRef.current += 1;
    setFilterVersion(filterVersionRef.current);
  }, [
    isSafari,
    lensRect?.x,
    lensRect?.y,
    lensW,
    lensH,
    scaleX,
    scaleY,
    safariScaleY,
    chromaAmount,
    squishX,
    squishY,
    mapUrl,
  ]);

  const filterId = isSafari ? `${baseFilterId}-v${filterVersion}` : baseFilterId;

  const containerW = Math.max(1, containerSize.width);
  const containerH = Math.max(1, containerSize.height);
  const normX = lensRect ? lensRect.x / containerW : 0;
  const normY = lensRect ? lensRect.y / containerH : 0;
  const normW = lensRect ? clamp01(lensRect.width / containerW) : 0.2;
  const normH = lensRect ? clamp01(lensRect.height / containerH) : 1;

  const activeScaleY = isSafari && safariScaleY !== undefined ? safariScaleY : scaleY;
  const baseScale = Math.max(scaleX, activeScaleY);
  const safeSquishX = Math.max(0.25, squishX);
  const safeSquishY = Math.max(0.25, squishY);
  const offsetX = 0.5 * (1 - safeSquishX);
  const offsetY = 0.5 * (1 - safeSquishY);

  // Anisotropic R/G squish matrix centered at 0.5
  const squishMatrix = [
    safeSquishX, 0, 0, 0, offsetX,
    0, safeSquishY, 0, 0, offsetY,
    0, 0, 1, 0, 0,
    0, 0, 0, 1, 0,
  ]
    .map((n) => n.toFixed(4))
    .join(" ");

  const redScale = baseScale * (1 + 0.2 * chromaAmount);
  const greenScale = baseScale * (1 + 0.1 * chromaAmount);
  const blueScale = baseScale;

  // Specular highlight extraction from Blue channel (centered at 0.5)
  const darkSpecBias = (1 + (128 * specularStrength) / 255).toFixed(4);
  const darkSpecSlope = (-specularStrength).toFixed(4);
  const specMatrixDark = `0 0 ${darkSpecSlope} 0 ${darkSpecBias} 0 0 ${darkSpecSlope} 0 ${darkSpecBias} 0 0 ${darkSpecSlope} 0 ${darkSpecBias} 0 0 0 1 0`;
  const specMatrixLight = `0 0 ${(specularStrength * 1.35).toFixed(4)} 0 ${(-specularStrength * 0.675).toFixed(4)} 0 0 ${(specularStrength * 1.35).toFixed(4)} 0 ${(-specularStrength * 0.675).toFixed(4)} 0 0 ${(specularStrength * 1.35).toFixed(4)} 0 ${(-specularStrength * 0.675).toFixed(4)} 0 0 0 1 0`;

  const srcInput = blur > 0 ? "blurredSrc" : "SourceGraphic";
  const specSource = isSafari ? "rawMap" : "fullMap";

  const clipPath = lensRect
    ? `inset(${Math.max(0, lensRect.y)}px ${Math.max(0, containerW - (lensRect.x + lensRect.width))}px ${Math.max(0, containerH - (lensRect.y + lensRect.height))}px ${Math.max(0, lensRect.x)}px round ${lensRadius}px)`
    : "inset(0px 100% 0px 0px round 9999px)";

  const rimShadows =
    rimVariant === "frosted" || rimVariant === "pill"
      ? combineBoxShadows(edgeShadow, edgeInsetShadow)
      : combineBoxShadows(
          dark
            ? "inset 0 1px 1px rgba(255, 255, 255, 0.35), inset 0 -1px 2px rgba(0, 0, 0, 0.45)"
            : "inset 0 1px 1.5px rgba(255, 255, 255, 0.88), inset 0 -1px 2px rgba(152, 150, 255, 0.24)",
          edgeShadow,
          edgeInsetShadow,
        );

  const rootClass = [styles.liquidRoot, fullWidth ? styles.liquidRootFull : "", className ?? ""]
    .filter(Boolean)
    .join(" ");
  const stageClass = fullWidth ? `${styles.liquidStage} ${styles.liquidStageFull}` : styles.liquidStage;
  const rimClass =
    rimVariant === "frosted"
      ? `${styles.glassRim} ${styles.glassRimFrosted}`
      : rimVariant === "pill"
        ? `${styles.glassRim} ${styles.glassRimPill}`
        : dark
          ? `${styles.glassRim} ${styles.glassRimDark}`
          : styles.glassRim;
  const shouldApplySvgFilter = Boolean(mapUrl && canRefract);

  return (
    <div className={rootClass}>
      {mapUrl && (
        <svg aria-hidden="true" className={styles.filterSvg}>
          <defs>
            <filter
              id={filterId}
              filterUnits="objectBoundingBox"
              primitiveUnits="objectBoundingBox"
              colorInterpolationFilters="sRGB"
              x="-20%"
              y="-20%"
              width="140%"
              height="140%"
            >
              <feFlood floodColor="rgb(128,128,128)" result="neutral" />
              <feImage
                href={mapUrl}
                x={normX}
                y={normY}
                width={normW}
                height={normH}
                preserveAspectRatio="none"
                result="rawMap"
              />
              <feComposite in="rawMap" in2="neutral" operator="over" result="fullMap" />
              <feColorMatrix in="fullMap" type="matrix" values={squishMatrix} result="scaledMap" />

              {blur > 0 && (
                <feGaussianBlur in="SourceGraphic" stdDeviation={blur} result="blurredSrc" />
              )}

              {chromaAmount > 0.01 ? (
                <>
                  <feDisplacementMap
                    in={srcInput}
                    in2="scaledMap"
                    scale={redScale}
                    xChannelSelector="R"
                    yChannelSelector="G"
                    result="dispR"
                  />
                  <feColorMatrix
                    in="dispR"
                    type="matrix"
                    values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"
                    result="chanR"
                  />

                  <feDisplacementMap
                    in={srcInput}
                    in2="scaledMap"
                    scale={greenScale}
                    xChannelSelector="R"
                    yChannelSelector="G"
                    result="dispG"
                  />
                  <feColorMatrix
                    in="dispG"
                    type="matrix"
                    values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0"
                    result="chanG"
                  />

                  <feDisplacementMap
                    in={srcInput}
                    in2="scaledMap"
                    scale={blueScale}
                    xChannelSelector="R"
                    yChannelSelector="G"
                    result="dispB"
                  />
                  <feColorMatrix
                    in="dispB"
                    type="matrix"
                    values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"
                    result="chanB"
                  />

                  <feComposite
                    in="chanR"
                    in2="chanG"
                    operator="arithmetic"
                    k1="0"
                    k2="1"
                    k3="1"
                    k4="0"
                    result="chanRG"
                  />
                  <feComposite
                    in="chanRG"
                    in2="chanB"
                    operator="arithmetic"
                    k1="0"
                    k2="1"
                    k3="1"
                    k4="0"
                    result="refracted"
                  />
                </>
              ) : (
                <feDisplacementMap
                  in={srcInput}
                  in2="scaledMap"
                  scale={blueScale}
                  xChannelSelector="R"
                  yChannelSelector="G"
                  result="refracted"
                />
              )}

              {specularDark ? (
                <>
                  <feColorMatrix
                    in={specSource}
                    type="matrix"
                    values={specMatrixDark}
                    result="specMask"
                  />
                  <feComposite
                    in="refracted"
                    in2="specMask"
                    operator="arithmetic"
                    k1="1"
                    k2="0"
                    k3="0"
                    k4="0"
                    result="lit"
                  />
                </>
              ) : (
                <>
                  <feColorMatrix
                    in={specSource}
                    type="matrix"
                    values={specMatrixLight}
                    result="specMask"
                  />
                  <feComposite
                    in="refracted"
                    in2="specMask"
                    operator="arithmetic"
                    k1="0"
                    k2="1"
                    k3="1"
                    k4="0"
                    result="lit"
                  />
                </>
              )}

              <feComposite in="lit" in2="SourceGraphic" operator="in" />
            </filter>
          </defs>
        </svg>
      )}

      <div className={stageClass}>
        {/* Unfiltered interactive layer */}
        <div className={styles.baseLayer}>{children}</div>

        {/* Refracted and clipped duplicate layer */}
        <div
          aria-hidden="true"
          className={styles.refractionLayer}
          style={{
            clipPath,
            filter: shouldApplySvgFilter ? `url(#${filterId})` : undefined,
          }}
        >
          {refractionTarget}
        </div>

        {/* Specular bezel rim overlay matching the moving pill geometry */}
        {lensRect && (
          <div
            aria-hidden="true"
            className={rimClass}
            style={{
              transform: `translate3d(${lensRect.x}px, ${lensRect.y}px, 0)`,
              top: 0,
              left: 0,
              width: `${lensRect.width}px`,
              height: `${lensRect.height}px`,
              borderRadius: `${lensRadius}px`,
              backgroundColor: tintColor,
              boxShadow: rimShadows,
            }}
          />
        )}
      </div>
    </div>
  );
}
