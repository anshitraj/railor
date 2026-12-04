export interface LensMapOptions {
  /** Logical lens width in pixels (controls aspect ratio of rounded-rect SDF). */
  width?: number;
  /** Logical lens height in pixels (controls aspect ratio of rounded-rect SDF). */
  height?: number;
  /** Square texture resolution generated on canvas (default 256). */
  resolution?: number;
  /** Logical corner radius in pixels (clamped to half min dimension; default pill radius). */
  borderRadius?: number;
  /** Rim bevel displacement depth factor. */
  depth?: number;
  /** Spherical dome refraction strength across the lens interior (0 disables dome). */
  domeDepth?: number;
  /** Rim splay / gradient softness factor. */
  splayAmount?: number;
  /** Specular directional highlight angle in degrees. */
  specularRotation?: number;
  /** Interior directional specular glow intensity encoded in Blue channel. */
  glowStrength?: number;
  /** SDF perimeter rim highlight intensity encoded in Blue channel. */
  edgeStrength?: number;
  /** SDF perimeter rim thickness in logical pixels. */
  edgeWidth?: number;
}

export interface LensPixel {
  r: number;
  g: number;
  b: number;
  a: number;
  inside: boolean;
}

type ResolvedLensMapOptions = Required<LensMapOptions>;

const DEFAULT_LENS_OPTIONS: ResolvedLensMapOptions = {
  width: 96,
  height: 36,
  resolution: 256,
  borderRadius: 9999,
  depth: 2.5,
  domeDepth: 0,
  splayAmount: 1,
  specularRotation: 28,
  glowStrength: 0,
  edgeStrength: 0.15,
  edgeWidth: 1.5,
};

const DATA_URL_CACHE_LIMIT = 48;
const lensMapCache = new Map<string, string>();

function clampByte(value: number): number {
  if (value <= 0) return 0;
  if (value >= 255) return 255;
  return Math.round(value);
}

function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

/**
 * Error function approximation (Abramowitz & Stegun 7.1.26, max error 1.5e-7)
 * used for smooth bevel edge falloff inside the lens rim.
 */
export function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const absX = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * absX);
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
      0.254829592) *
      t *
      Math.exp(-absX * absX);
  return sign * y;
}

/**
 * Rounded-rectangle signed distance function centered at (0, 0).
 * Returns signed distance (negative inside) and outward unit normal.
 */
export function roundedRectSdf(
  px: number,
  py: number,
  halfW: number,
  halfH: number,
  radius: number,
): { dist: number; nx: number; ny: number } {
  const r = clamp(radius, 0, Math.min(halfW, halfH));
  const bx = Math.max(0, halfW - r);
  const by = Math.max(0, halfH - r);

  const dx = Math.abs(px) - bx;
  const dy = Math.abs(py) - by;

  const ox = Math.max(dx, 0);
  const oy = Math.max(dy, 0);
  const outsideLen = Math.hypot(ox, oy);

  if (outsideLen > 1e-6) {
    return {
      dist: outsideLen - r,
      nx: (px >= 0 ? 1 : -1) * (ox / outsideLen),
      ny: (py >= 0 ? 1 : -1) * (oy / outsideLen),
    };
  }

  // Interior axis-aligned region
  if (dx > dy) {
    return {
      dist: dx - r,
      nx: px >= 0 ? 1 : -1,
      ny: 0,
    };
  }

  return {
    dist: dy - r,
    nx: 0,
    ny: py >= 0 ? 1 : -1,
  };
}

function resolveLensOptions(opts?: LensMapOptions): ResolvedLensMapOptions {
  const width = Math.max(4, opts?.width ?? DEFAULT_LENS_OPTIONS.width);
  const height = Math.max(4, opts?.height ?? DEFAULT_LENS_OPTIONS.height);
  const resolution = Math.max(16, Math.round(opts?.resolution ?? DEFAULT_LENS_OPTIONS.resolution));
  const rawRadius = opts?.borderRadius ?? DEFAULT_LENS_OPTIONS.borderRadius;
  const borderRadius = clamp(rawRadius, 0, Math.min(width, height) / 2);

  return {
    width,
    height,
    resolution,
    borderRadius,
    depth: opts?.depth ?? DEFAULT_LENS_OPTIONS.depth,
    domeDepth: opts?.domeDepth ?? DEFAULT_LENS_OPTIONS.domeDepth,
    splayAmount: opts?.splayAmount ?? DEFAULT_LENS_OPTIONS.splayAmount,
    specularRotation: opts?.specularRotation ?? DEFAULT_LENS_OPTIONS.specularRotation,
    glowStrength: opts?.glowStrength ?? DEFAULT_LENS_OPTIONS.glowStrength,
    edgeStrength: opts?.edgeStrength ?? DEFAULT_LENS_OPTIONS.edgeStrength,
    edgeWidth: Math.max(0.25, opts?.edgeWidth ?? DEFAULT_LENS_OPTIONS.edgeWidth),
  };
}

interface SymmetricVector {
  inside: boolean;
  dx: number;
  dy: number;
  distFromEdge: number;
  nx: number;
  ny: number;
}

function computeSymmetricDisplacement(
  u: number,
  v: number,
  opts: ResolvedLensMapOptions,
): SymmetricVector {
  const halfW = opts.width / 2;
  const halfH = opts.height / 2;
  const px = u * halfW;
  const py = v * halfH;

  const { dist, nx, ny } = roundedRectSdf(px, py, halfW, halfH, opts.borderRadius);
  if (dist >= 0) {
    return { inside: false, dx: 0, dy: 0, distFromEdge: 0, nx, ny };
  }

  const distFromEdge = -dist;
  const bevelScale = Math.max(2, Math.min(halfW, halfH) * 0.45 * Math.max(0.2, opts.splayAmount));
  const edgeFalloff = 1 - erf(distFromEdge / bevelScale);
  const rimMag = clamp((opts.depth * edgeFalloff) / 10, -0.49, 0.49);

  // Spherical dome gradient: s / sqrt(R^2 - s^2)
  let domeDx = 0;
  let domeDy = 0;
  if (opts.domeDepth > 0) {
    const maxR = Math.max(halfW, halfH) * 1.35;
    const radial = Math.min(Math.hypot(px, py), maxR * 0.85);
    const domeSlope = radial / Math.sqrt(Math.max(1e-3, maxR * maxR - radial * radial));
    const radialLen = Math.max(1e-6, Math.hypot(px, py));
    const domeMag = clamp((opts.domeDepth * domeSlope) / 24, 0, 0.35);
    domeDx = (px / radialLen) * domeMag;
    domeDy = (py / radialLen) * domeMag;
  }

  return {
    inside: true,
    dx: clamp(nx * rimMag + domeDx, -0.495, 0.495),
    dy: clamp(ny * rimMag + domeDy, -0.495, 0.495),
    distFromEdge,
    nx,
    ny,
  };
}

function encodeSpecularBlue(
  u: number,
  v: number,
  distFromEdge: number,
  nx: number,
  ny: number,
  opts: ResolvedLensMapOptions,
): number {
  const rad = (opts.specularRotation * Math.PI) / 180;
  const lx = Math.cos(rad);
  const ly = Math.sin(rad);

  const rimBand = Math.exp(-Math.pow(distFromEdge / opts.edgeWidth, 2));
  const normalAlignment = 0.5 + 0.5 * (nx * lx + ny * ly);
  const rimHighlight = opts.edgeStrength * rimBand * (0.45 + 0.55 * normalAlignment);

  const directionalProj = 0.5 + 0.5 * (u * lx + v * ly);
  const glow = opts.glowStrength * Math.pow(clamp(directionalProj, 0, 1), 1.6);

  const spec = clamp(rimHighlight + glow, -1, 1);
  return clampByte(127 * spec + 128);
}

/**
 * Pure per-pixel displacement + specular computation for normalized coordinates
 * (u, v) in [-1, 1] x [-1, 1]. Neutral outside SDF: rgb(128, 128, 128).
 */
export function computeLensPixel(
  u: number,
  v: number,
  opts?: LensMapOptions,
): LensPixel {
  const resolved = resolveLensOptions(opts);
  const vec = computeSymmetricDisplacement(u, v, resolved);

  if (!vec.inside) {
    return { r: 128, g: 128, b: 128, a: 255, inside: false };
  }

  return {
    r: clampByte((0.5 + vec.dx) * 255),
    g: clampByte((0.5 + vec.dy) * 255),
    b: encodeSpecularBlue(u, v, vec.distFromEdge, vec.nx, vec.ny, resolved),
    a: 255,
    inside: true,
  };
}

/**
 * Generates raw RGBA pixel data using 4-quadrant mirroring for the SDF gradient:
 * evaluates top-left quadrant geometry once and mirrors X/Y signs to all 4 quadrants.
 */
export function generateLensMapImageData(opts?: LensMapOptions): {
  width: number;
  height: number;
  data: Uint8ClampedArray;
} {
  const resolved = resolveLensOptions(opts);
  const size = resolved.resolution;
  const data = new Uint8ClampedArray(size * size * 4);
  const halfGrid = Math.ceil(size / 2);

  for (let y = 0; y < halfGrid; y++) {
    const vTL = ((y + 0.5) / size) * 2 - 1;
    const yMirror = size - 1 - y;

    for (let x = 0; x < halfGrid; x++) {
      const uTL = ((x + 0.5) / size) * 2 - 1;
      const xMirror = size - 1 - x;

      const sym = computeSymmetricDisplacement(uTL, vTL, resolved);

      const coords: Array<[number, number, number, number]> = [[x, y, 1, 1]];
      if (xMirror !== x) coords.push([xMirror, y, -1, 1]);
      if (yMirror !== y) coords.push([x, yMirror, 1, -1]);
      if (xMirror !== x && yMirror !== y) coords.push([xMirror, yMirror, -1, -1]);

      for (const [qx, qy, sx, sy] of coords) {
        const idx = (qy * size + qx) * 4;
        if (!sym.inside) {
          data[idx] = 128;
          data[idx + 1] = 128;
          data[idx + 2] = 128;
          data[idx + 3] = 255;
        } else {
          const dx = sym.dx * sx;
          const dy = sym.dy * sy;
          const uQ = uTL * sx;
          const vQ = vTL * sy;
          data[idx] = clampByte((0.5 + dx) * 255);
          data[idx + 1] = clampByte((0.5 + dy) * 255);
          data[idx + 2] = encodeSpecularBlue(
            uQ,
            vQ,
            sym.distFromEdge,
            sym.nx * sx,
            sym.ny * sy,
            resolved,
          );
          data[idx + 3] = 255;
        }
      }
    }
  }

  return { width: size, height: size, data };
}

/**
 * Generates an offscreen PNG data URL for SVG feImage displacement filtering.
 * Returns null safely in SSR / non-DOM environments.
 */
export function generateLensMap(opts?: LensMapOptions): string | null {
  if (typeof document === "undefined") {
    return null;
  }

  const resolved = resolveLensOptions(opts);
  const cacheKey = JSON.stringify([
    Math.round(resolved.width),
    Math.round(resolved.height),
    resolved.resolution,
    Math.round(resolved.borderRadius * 10) / 10,
    resolved.depth,
    resolved.domeDepth,
    resolved.splayAmount,
    resolved.specularRotation,
    resolved.glowStrength,
    resolved.edgeStrength,
    resolved.edgeWidth,
  ]);

  const cached = lensMapCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const { width, height, data } = generateLensMapImageData(resolved);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return null;
  }

  const imageData = new ImageData(new Uint8ClampedArray(data), width, height);
  ctx.putImageData(imageData, 0, 0);

  const dataUrl = canvas.toDataURL("image/png");
  if (lensMapCache.size >= DATA_URL_CACHE_LIMIT) {
    const oldestKey = lensMapCache.keys().next().value;
    if (oldestKey !== undefined) {
      lensMapCache.delete(oldestKey);
    }
  }
  lensMapCache.set(cacheKey, dataUrl);
  return dataUrl;
}
