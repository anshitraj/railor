import { describe, expect, it } from "vitest";
import {
  computeLensPixel,
  generateLensMap,
  generateLensMapImageData,
} from "./lens-map";

describe("liquid-glass lens-map", () => {
  it("returns exact neutral displacement outside the rounded-rectangle SDF", () => {
    const corner = computeLensPixel(0.98, 0.98, {
      width: 100,
      height: 40,
      borderRadius: 20,
      depth: 2.5,
    });

    expect(corner).toEqual({
      r: 128,
      g: 128,
      b: 128,
      a: 255,
      inside: false,
    });
  });

  it("encodes non-neutral rim displacement inside the bevel and obeys 4-quadrant mirror symmetry", () => {
    const opts = {
      width: 120,
      height: 40,
      borderRadius: 20,
      depth: 2.5,
      domeDepth: 0,
      splayAmount: 1,
    };

    const qBR = computeLensPixel(0.82, 0.4, opts);
    const qBL = computeLensPixel(-0.82, 0.4, opts);
    const qTR = computeLensPixel(0.82, -0.4, opts);
    const qTL = computeLensPixel(-0.82, -0.4, opts);

    expect(qBR.inside).toBe(true);
    expect(qBR.r).not.toBe(128);
    expect(qBR.g).not.toBe(128);

    // X flip negates R offset around 128 and preserves G
    expect(Math.abs(qBL.r - 128 + (qBR.r - 128))).toBeLessThanOrEqual(1);
    expect(Math.abs(qBL.g - qBR.g)).toBeLessThanOrEqual(1);

    // Y flip negates G offset around 128 and preserves R
    expect(Math.abs(qTR.g - 128 + (qBR.g - 128))).toBeLessThanOrEqual(1);
    expect(Math.abs(qTR.r - qBR.r)).toBeLessThanOrEqual(1);

    // Diagonal flip negates both R and G offsets around 128
    expect(Math.abs(qTL.r - 128 + (qBR.r - 128))).toBeLessThanOrEqual(1);
    expect(Math.abs(qTL.g - 128 + (qBR.g - 128))).toBeLessThanOrEqual(1);
  });

  it("generates an RGBA buffer of size * size * 4 with alpha 255, neutral corners, and active interior", () => {
    const size = 64;
    const result = generateLensMapImageData({
      width: 96,
      height: 36,
      resolution: size,
      borderRadius: 18,
      depth: 2.5,
      edgeStrength: 0.4,
      glowStrength: 0.5,
    });

    expect(result.width).toBe(size);
    expect(result.height).toBe(size);
    expect(result.data.length).toBe(size * size * 4);

    // Top-left pixel (0, 0) lies outside the pill corner -> exact neutral 128,128,128,255
    expect(result.data[0]).toBe(128);
    expect(result.data[1]).toBe(128);
    expect(result.data[2]).toBe(128);
    expect(result.data[3]).toBe(255);

    // All pixels carry alpha 255 and at least some rim pixels displace non-neutrally
    let foundDisplaced = false;
    for (let i = 0; i < result.data.length; i += 4) {
      expect(result.data[i + 3]).toBe(255);
      if (result.data[i] !== 128 || result.data[i + 1] !== 128) {
        foundDisplaced = true;
      }
    }
    expect(foundDisplaced).toBe(true);
  });

  it("applies spherical dome curvature when domeDepth > 0", () => {
    const flat = computeLensPixel(0.45, 0.2, {
      width: 80,
      height: 40,
      domeDepth: 0,
      depth: 0,
    });
    const domed = computeLensPixel(0.45, 0.2, {
      width: 80,
      height: 40,
      domeDepth: 6,
      depth: 0,
    });

    expect(flat.r).toBe(128);
    expect(flat.g).toBe(128);
    expect(domed.r).toBeGreaterThan(128);
    expect(domed.g).toBeGreaterThan(128);
  });

  it("returns null safely in Node/SSR environments where document is undefined", () => {
    expect(generateLensMap()).toBeNull();
  });
});
