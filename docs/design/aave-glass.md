# Aave Liquid Glass Design System

Captured from [`aave.com/design/building-glass-for-the-web`](https://aave.com/design/building-glass-for-the-web) ("Building Glass for the Web").

This document preserves Aave's cross-browser **Liquid Glass** architecture, visual tokens, optical filter math, spring/squish physics, and component specs alongside a reusable implementation in [`apps/web/components/ui/liquid-glass/`](../../apps/web/components/ui/liquid-glass/index.ts).

---

## 1. Core Architectural Insight

Standard CSS `backdrop-filter: url(#svg-filter)` only applies custom SVG displacement filters reliably in Chromium behind certain conditions, failing in Safari and Firefox.

Aave solves this cleanly across **Chromium, Safari, and Firefox** without browser flags:

1. Keep the interactive control tree unfiltered underneath (`children`) so clicks, focus rings, text selection, and accessibility stay native.
2. Render a synchronized duplicate layer (`refractionTarget`) positioned `position: absolute; inset: 0; pointer-events: none; aria-hidden="true"`.
3. Apply `filter: url('#<id>-v<N>')` directly to `refractionTarget`.
4. Clip `refractionTarget` to the animated pill geometry using CSS `clip-path: inset(top right bottom left round radius)`.
5. Layer a subtle specular glass rim overlay (`pointer-events: none`) on top of the moving lens rect for crisp bevel definition, inner/outer shadows, and color tinting.

---

## 2. Design Tokens (Light & Dark)

### Color Tokens

| Token | Light Mode | Dark Mode | Purpose |
| :--- | :--- | :--- | :--- |
| `--primary` | `#9896ff` | `#9896ff` | Brand violet / active switch fill |
| `--bg-max` | `#ffffff` | `#0a0a0a` | Card surface inside demo stage |
| `--bg-1` | `#faf9f9` | `#100f0f` | Toggle group track background |
| `--bg-2` | `#f0efef` | `#1a1919` | Subtle surface |
| `--bg-3` | `#f5f5f5` | `#1e1d1d` | Neutral container surface |
| `--bg-4` | `#e1dfdf` | `#2a2828` | Switch/slider inactive track |
| `--border-0` | `rgba(46, 15, 15, 0.02)` | `rgba(255, 255, 255, 0.04)` | Outer card hairline |
| `--border-1` | `rgba(46, 15, 15, 0.08)` | `rgba(255, 255, 255, 0.08)` | Track & control hairline |
| `--fg-1` | `#000000` | `#ffffff` | Active foreground text inside lens |
| `--fg-2` | `#5a5858` | `#bcbbbb` | Secondary foreground |
| `--fg-3` | `#727274` | `#8f8e8e` | Inactive toggle option label & icon |

### Stage & Card Layout Specs ("A family of components")

- **Outer Demo Stage**: `border-radius: 12px`, `min-height: 380px`, `padding: 3rem`, soft radial lavender/periwinkle gradient (`#ecebff` / `#e3ddff` / `#f5f4ff`) with a subtle `24px × 24px` dashed grid background.
- **Floating Pill Card**: `background: var(--bg-max)`, `border-radius: 25px`, `padding: 1.6875rem 2.625rem`, `box-shadow: 0 0 0 1px rgba(46, 15, 15, 0.02), 0 10px 30px rgba(46, 15, 15, 0.03)`.
- **Toggle Group Track**: `background: #faf9f9`, `border: 1px solid rgba(46, 15, 15, 0.08)`, `border-radius: 9999px`, `padding: 2px`, `display: flex`.
- **Toggle Item**: `height: 40px`, `padding: 10px 13px`, `gap: 6px`, `font-size: 0.875rem`, `font-weight: 500`, `line-height: 1`, `border-radius: 9999px`, icon `20 × 20px`. Active overlaid items in `refractionTarget` use `#000` (`#fff` dark) text and two-tone icons.

### Motion & Spring Physics

- **CSS Snappy Transition**: `--duration-snappy: 0.22s`, `--ease-snappy: cubic-bezier(0.175, 0.885, 0.32, 1.1)`.
- **Toggle Pill Glide Spring** (`motion/react`): `type: "spring", stiffness: 50, damping: 13` for `x`, `y`, `width`, `height`.
- **Velocity-Driven Squish / Stretch**: Secondary `rAF` spring (`stiffness: 66, damping: 4.5`) computes `target = Math.min(0.3, Math.sqrt(Math.abs(vel)) * 0.134)`, subtly widening `lensW`, expanding `lensH`, and feeding anisotropic `squishX` / `squishY` into `<feColorMatrix>`.

---

## 3. Displacement Map & SVG Filter Pipeline

### 4-Quadrant Mirrored PNG Displacement Map (`256 × 256`)

Evaluating a rounded-rectangle signed-distance function (SDF) in normalized space:

1. **Outside SDF (`dist >= 0`)**: Exact neutral displacement `rgb(128, 128, 128)`, alpha `255`.
2. **Inside SDF (`dist < 0`)**:
   - **Bevel rim displacement**: `erf` edge falloff modulated by `depth` and `splayAmount`.
   - **Spherical dome gradient** (for Switch/Slider knobs): `domeDepth * s / sqrt(R^2 - s^2)` safely clamped inside the sphere radius.
   - **4-quadrant mirroring**: Symmetrical `(dx, dy)` SDF vectors are computed in the top-left quadrant and mirrored across X/Y axes (negating `dx` across X and `dy` across Y), reducing SDF work by 75%.
   - **Channel Encoding**:
     - `R = clamp(Math.round((0.5 + dx) * 255), 0, 255)`
     - `G = clamp(Math.round((0.5 + dy) * 255), 0, 255)`
     - `B = clamp(Math.round(127 * spec + 128), 0, 255)` (directional glow aligned to `specularRotation` + SDF rim edge highlight controlled by `edgeStrength`, `edgeWidth`, `glowStrength`)
     - `A = 255`

### SVG `<filter>` Stages

Configured with `filterUnits="objectBoundingBox"`, `primitiveUnits="objectBoundingBox"`, and `colorInterpolationFilters="sRGB"`:

1. `feFlood` (`rgb(128, 128, 128)`) → `neutral`
2. `feImage` (PNG data URL positioned over the normalized lens bounding box) → `rawMap`
3. `feComposite(operator="over", in="rawMap", in2="neutral")` → `fullMap`
4. Anisotropic squish `feColorMatrix` on `fullMap` (`rx 0 0 0 0.5*(1-rx)`, `0 ry 0 0 0.5*(1-ry)`) → `scaledMap`
5. Optional `feGaussianBlur` on `SourceGraphic` when `blur > 0`
6. **RGB Chromatic Aberration** (3 `<feDisplacementMap>` passes):
   - Red scale: `scale * (1 + 0.2 * chromaAmount)`
   - Green scale: `scale * (1 + 0.1 * chromaAmount)`
   - Blue scale: `scale`
   - Isolated with per-channel `<feColorMatrix>` and summed via `<feComposite operator="arithmetic" k2="1" k3="1" />` → `refracted`
7. **Specular Highlight Pass** reading the **Blue** channel (`in={isSafari ? "rawMap" : "fullMap"}`):
   - **Light theme (`specularDark: true`)**: extracts `specMask` with offset `1 + (128 * specularStrength) / 255` and multiplies with `refracted` (`operator="arithmetic" k1="1"`).
   - **Dark theme (`specularDark: false`)**: extracts bright rim specular and adds onto `refracted` (`operator="arithmetic" k2="1" k3="1"`).

### Cross-Browser & Safari Workarounds

- **Filter Cache Busting**: Increment the SVG `<filter id>` suffix (`-v1`, `-v2`, ...) whenever lens coordinates or optical parameters update on Safari, preventing Safari from rendering stale cached displacement frames.
- **Safari `rawMap` Optimization**: Read `in="rawMap"` instead of `fullMap` during the specular pass to reduce full-surface compositing cost.
- **Toggle Group `scaleY`**: Use `scaleY: 0.075` on Safari vs `0.025` on Chromium/Firefox.
- **Dom Footprint Padding**: Use compact bounding wrappers (`padding` / negative `margin` with `box-sizing: content-box`) when needed to prevent filter edge clipping.

---

## 4. Component Catalog & Exact Parameters

| Component | Dimensions & Geometry | Optical Parameters (Light / Dark) |
| :--- | :--- | :--- |
| **Toggle Group** | Track `border-radius: 9999px`, `padding: 2px`; Item `height: 40px`, `padding: 10px 13px`, `gap: 6px`, `0.875rem` `500` | `depth: 2.5`, `domeDepth: 0`, `splayAmount: 1`, `scaleX: 0.045`, `scaleY: 0.025` (`0.075` Safari), `chromaAmount: 0.1`, `specularRotation: 28`, Light: `glowStrength: 0, edgeStrength: 0.15, edgeWidth: 1.5, specularDark: true`; Dark: `glowStrength: 0.5, edgeStrength: 0.6, edgeWidth: 1.5, specularDark: false` |
| **Switch** | Track `74 × 28px`, `border-radius: 14px`; Thumb `44 × 22px`; `color-mix(in srgb, var(--bg-4), #9896ff ...)` | `depth: 2`, `domeDepth: 6`, `splayAmount: 0.4`, `chromaAmount: 1`, `scaleX: 0.25`, `scaleY: 0.25`, `edgeShadow: "0 2px 6px rgba(0, 0, 0, 0.16)"`, `edgeInsetShadow: "0 -4px 10px rgba(0, 0, 0, 0.12)"` |
| **Slider** | Root `240 × 22px`, Track `height: 6px`; Thumb `44 × 22px` | `depth: 2`, `domeDepth: 5`, `splayAmount: 0.5`, `chromaAmount: 0.65`, `scaleX: 0.1`, `scaleY: 0.1` |

### Toggle Group Demo Icons (Active Color Pairs)

- **Hubs**: `#00aeff` / `#008aff`
- **Spokes**: `#bdbbff` / `#9896ff`
- **Reserves**: `#39beb7` / `#00827b`
- **Assets**: `#ff8130` / `#ff0000`
- **Chains**: `#ffd400` / `#ffb400`

---

## 5. How to Use in Railor

Import directly from `apps/web/components/ui/liquid-glass` using a path relative to the consuming file (for example, from `apps/web/app/...`):

```tsx
import {
  AaveGlassToggleDemo,
  GlassSlider,
  GlassSwitch,
  GlassToggleGroup,
} from "../components/ui/liquid-glass";
```

```tsx
const [tab, setTab] = useState("cheapest");

<GlassToggleGroup
  value={tab}
  onChange={setTab}
  options={[
    { value: "cheapest", label: "Cheapest" },
    { value: "fastest", label: "Fastest" },
    { value: "lowest-fee", label: "Lowest fee" },
    { value: "standard", label: "Standard" },
  ]}
/>
```

Or drop the exact standalone Aave showcase card anywhere:

```tsx
<AaveGlassToggleDemo />
```
