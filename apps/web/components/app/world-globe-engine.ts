import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { geoEquirectangular, geoGraticule10, geoPath, type GeoPermissibleObjects } from "d3-geo";
import { feature } from "topojson-client";
import {
  arcPoints,
  decodeCountryId,
  encodeCountryId,
  GLOBE_HOME,
  GLOBE_MAX_DISTANCE,
  GLOBE_MIN_DISTANCE,
  ISO_NUMERIC_TO_ALPHA2,
  latLngToVector,
  vectorToLatLng,
  viewForCountry,
  viewForRoute,
  type GlobeView,
  type LatLngLike,
  type Vec3,
} from "../../lib/globe-geo";

/* ───────────────────────────── public contract ───────────────────────────── */

export interface EngineRoute { key: string; origin: string; destination: string; priced: boolean }
export interface EngineState {
  routes: readonly EngineRoute[];
  activeKey: string | null;
  /** Draw a featured connection without locking the orbit camera. */
  featuredKey?: string;
  origin: string | null;
  destination: string | null;
  focus: string | null;
}
export interface EngineHandlers {
  onHoverCountry(hover: { code: string; x: number; y: number } | null): void;
  onHoverRoute(key: string | null): void;
  onPickCountry(code: string): void;
  onPickRoute(key: string): void;
  onLimits?(limits: { atMin: boolean; atMax: boolean }): void;
}
export interface EngineOptions {
  container: HTMLElement;
  centroids: Readonly<Record<string, LatLngLike>>;
  handlers: EngineHandlers;
  reducedMotion: boolean;
  atlasUrl?: string;
  signal?: AbortSignal;
  pauseSetup?: () => boolean;
  /** First view and "reset" view. Defaults to GLOBE_HOME. */
  home?: GlobeView;
  /**
   * For a globe inside a scrolling page: the wheel and vertical swipes keep scrolling the page,
   * and countries and corridors are not hoverable or clickable.
   */
  embedded?: boolean;
}
/** A DOM element held over a point on the globe. `width` and `height` are its full size, for decluttering. */
export interface GlobePin {
  element: HTMLElement;
  lat: number;
  lng: number;
  width: number;
  height: number;
}

/* ───────────────────────────────── palette ───────────────────────────────── */

const COLOR = {
  hub: 0xffb980,
  origin: 0xff702e,
  destination: 0xffb272,
  hover: 0xe5e7eb,
  priced: [0xd95f2b, 0xf2a57c] as const,
  mapped: [0x5b6778, 0x9aa6b8] as const,
};

const BASE_W = 4096;
const BASE_H = 2048;
const ID_W = 2048;
const ID_H = 1024;

/* ───────────────────────────────── shaders ───────────────────────────────── */

const GLOBE_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalV;
  varying vec3 vViewDir;
  void main() {
    vUv = uv;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vViewDir = -mv.xyz;
    vNormalV = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mv;
  }
`;

const GLOBE_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D uBase;
  uniform sampler2D uIds;
  uniform sampler2D uCoverage;
  uniform float uOrigin;
  uniform float uDest;
  uniform float uFocus;
  uniform float uHover;
  varying vec2 vUv;
  varying vec3 vNormalV;
  varying vec3 vViewDir;

  float isId(float id, float target, float valid) {
    return valid * (1.0 - step(0.5, abs(id - target))) * step(0.5, target);
  }

  void main() {
    vec3 base = texture2D(uBase, vUv).rgb;
    vec4 ids = texture2D(uIds, vUv);
    float id = floor(ids.r * 255.0 + 0.5);
    float check = floor(ids.g * 255.0 + 0.5);
    float valid = step(0.5, id) * (1.0 - step(0.5, abs(mod(id * 67.0, 256.0) - check)));
    float covered = valid * texture2D(uCoverage, vec2((id + 0.5) / 256.0, 0.5)).r;

    vec3 col = base;
    col = mix(col, vec3(0.22, 0.25, 0.30), covered * 0.16);
    float o = max(isId(id, uOrigin, valid), isId(id, uFocus, valid));
    float d = isId(id, uDest, valid);
    float h = isId(id, uHover, valid);
    col = mix(col, vec3(0.86, 0.39, 0.19), o * 0.24);
    col = mix(col, vec3(0.88, 0.55, 0.28), d * 0.25);
    col = mix(col, vec3(0.76, 0.79, 0.84), h * 0.24);

    vec3 n = normalize(vNormalV);
    vec3 v = normalize(vViewDir);
    float ndv = clamp(dot(n, v), 0.0, 1.0);
    // A low copper key light grazes the upper left horizon, fixed in camera space.
    vec3 key = normalize(vec3(-0.65, 0.76, 0.06));
    float light = max(0.0, dot(n, key));
    float edge = 1.0 - ndv;
    float sunset = pow(light, 7.0);
    vec3 copper = vec3(1.0, 0.52, 0.29);
    vec3 rim = vec3(0.18, 0.21, 0.26) * pow(edge, 5.0);
    rim += copper * sunset * (0.21 + 1.35 * pow(edge, 9.0));
    rim += vec3(0.92, 0.56, 0.33) * pow(edge, 16.0) * light;
    col *= 0.69 + 0.40 * ndv + light * 0.38;
    gl_FragColor = vec4(col + rim, 1.0);
  }
`;

const ATMOSPHERE_VERT = /* glsl */ `
  varying vec3 vN;
  void main() {
    vN = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const ATMOSPHERE_FRAG = /* glsl */ `
  varying vec3 vN;
  uniform vec3 uColor;
  uniform float uPower;
  uniform float uStrength;
  void main() {
    vec3 normal = normalize(vN);
    float light = max(0.0, dot(normal, vec3(-0.65, 0.76, 0.0)));
    float edge = pow(clamp(0.72 - normal.z, 0.0, 1.0), uPower);
    gl_FragColor = vec4(uColor, pow(light, 6.0) * edge * uStrength);
  }
`;

const HUB_VERT = /* glsl */ `
  attribute float aSize;
  attribute vec3 aColor;
  attribute float aPulse;
  uniform float uTime;
  uniform float uPx;
  varying vec3 vColor;
  varying float vPulse;
  void main() {
    vColor = aColor;
    vPulse = aPulse;
    float p = aPulse * (0.5 + 0.5 * sin(uTime * 2.4));
    gl_PointSize = aSize * uPx * (1.0 + 0.25 * p);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const HUB_FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vPulse;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    float core = 1.0 - smoothstep(0.26, 0.38, d);
    float ring = (1.0 - smoothstep(0.0, 0.11, abs(d - 0.78))) * vPulse * 0.65;
    float a = clamp(core + ring, 0.0, 1.0);
    vec3 c = mix(vColor, vec3(0.98), core * 0.22);
    gl_FragColor = vec4(c, a);
  }
`;

const FLOW_VERT = /* glsl */ `
  attribute vec3 aColor;
  attribute float aSize;
  uniform float uPx;
  varying vec3 vColor;
  void main() {
    vColor = aColor;
    gl_PointSize = aSize * uPx;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const FLOW_FRAG = /* glsl */ `
  varying vec3 vColor;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    float a = 1.0 - smoothstep(0.08, 0.92, d);
    gl_FragColor = vec4(mix(vColor, vec3(1.0), 0.8 * a), a);
  }
`;

/* ──────────────────────────────── atlas types ────────────────────────────── */

type Polygon = number[][][];
type MultiPolygon = number[][][][];
interface RawFeature {
  id?: string | number;
  properties?: { name?: string };
  geometry: { type: string; coordinates: unknown } | null;
}
interface Country {
  id: number;
  code: string | null;
  name: string;
  path: Path2D;
  raw: RawFeature;
}

const toFeatures = feature as unknown as (topology: unknown, object: unknown) => { features: RawFeature[] };

/** Border/outline segments on the sphere (pairs of xyz), densified so long edges hug the surface. */
function outlineSegments(raw: RawFeature, radius: number): Float32Array {
  const rings: number[][][] = [];
  const geometry = raw.geometry;
  if (geometry?.type === "Polygon") rings.push(...(geometry.coordinates as Polygon));
  else if (geometry?.type === "MultiPolygon") for (const polygon of geometry.coordinates as MultiPolygon) rings.push(...polygon);
  const out: number[] = [];
  const at = (lng: number, lat: number) => latLngToVector({ lat, lng }, radius);
  for (const ring of rings) {
    for (let index = 0; index < ring.length - 1; index += 1) {
      const a = ring[index];
      const b = ring[index + 1];
      if (!a || !b) continue;
      const [lngA, latA] = a as [number, number];
      const [lngB, latB] = b as [number, number];
      if (Math.abs(lngB - lngA) > 180) continue;
      // Edges lying on the antimeridian cut are not real borders.
      if (Math.abs(lngA) > 179.99 && Math.abs(lngB) > 179.99) continue;
      const steps = Math.max(1, Math.ceil(Math.max(Math.abs(lngB - lngA), Math.abs(latB - latA)) / 1.4));
      for (let step = 0; step < steps; step += 1) {
        const t0 = step / steps;
        const t1 = (step + 1) / steps;
        out.push(...at(lngA + (lngB - lngA) * t0, latA + (latB - latA) * t0), ...at(lngA + (lngB - lngA) * t1, latA + (latB - latA) * t1));
      }
    }
  }
  return new Float32Array(out);
}

/* ────────────────────────────────── engine ───────────────────────────────── */

interface RouteSample { key: string; priced: boolean; points: Vec3[] }
interface Particle { samples: Vec3[]; offset: number; speed: number; r: number; g: number; b: number; size: number }
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export class GlobeEngine {
  private readonly container: HTMLElement;
  private readonly centroids: Readonly<Record<string, LatLngLike>>;
  private readonly handlers: EngineHandlers;
  private reduced: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(36, 1, 0.05, 120);
  private readonly controls: OrbitControls;
  private readonly lineMaterials: LineMaterial[] = [];
  private readonly uniforms = {
    uTime: { value: 0 },
    uPx: { value: 1 },
  };
  private readonly globeUniforms: Record<string, THREE.IUniform> = {
    uBase: { value: null as THREE.Texture | null },
    uIds: { value: null as THREE.Texture | null },
    uCoverage: { value: null as THREE.Texture | null },
    uOrigin: { value: 0 },
    uDest: { value: 0 },
    uFocus: { value: 0 },
    uHover: { value: 0 },
  };
  private countries: Country[] = [];
  private readonly byCode = new Map<string, Country>();
  private idPixels: Uint8ClampedArray = new Uint8ClampedArray(0);
  private coverage = new Uint8Array(256);
  private coverageTexture: THREE.DataTexture | null = null;
  private readonly disposables: Array<{ dispose(): void }> = [];

  private hubs: THREE.Points | null = null;
  private hubCodes: string[] = [];
  private arcs: LineSegments2 | null = null;
  private activeHalo: LineSegments2 | null = null;
  private activeLine: LineSegments2 | null = null;
  private hoverLine: LineSegments2 | null = null;
  private readonly outlines = new Map<string, LineSegments2>();
  private flow: THREE.Points | null = null;
  private samples: RouteSample[] = [];
  private particles: Particle[] = [];
  private state: EngineState = { routes: [], activeKey: null, origin: null, destination: null, focus: null };
  private selectionKey: string | null = null;
  private hoveredRoute: string | null = null;
  private hoveredCode: string | null = null;
  private labels = new Map<string, HTMLElement>();
  private pins: readonly GlobePin[] = [];
  private readonly home: GlobeView;
  private readonly embedded: boolean;

  private width = 1;
  private height = 1;
  private visible = true;
  private disposed = false;
  private ready = false;
  private raf = 0;
  private lastFrame = 0;
  private dirty = true;
  private readonly pinState = new WeakMap<HTMLElement, string>();
  private autoRotate = true;
  private lastInteraction = -1e9;
  private fly: { start: THREE.Vector3; end: THREE.Vector3; startDistance: number; endDistance: number; t0: number; duration: number } | null = null;
  private pointer: { x: number; y: number; down: boolean; moved: boolean; startX: number; startY: number } = { x: 0, y: 0, down: false, moved: false, startX: 0, startY: 0 };
  private pendingHover = false;
  private lastHover = 0;
  private limits = { atMin: false, atMax: false };

  private readonly resizeObserver: ResizeObserver;
  private readonly intersectionObserver: IntersectionObserver;
  private readonly cleanups: Array<() => void> = [];

  static async create(options: EngineOptions): Promise<GlobeEngine> {
    const { signal, pauseSetup } = options;
    const yieldToBrowser = async () => {
      do {
        await new Promise<void>(resolve => setTimeout(resolve, pauseSetup?.() ? 32 : 0));
        signal?.throwIfAborted();
      } while (pauseSetup?.());
    };
    // Avoid starting WebGL and compiling shaders while waiting for the atlas.
    const response = await fetch(options.atlasUrl ?? "/geo/countries-50m.json", { cache: "force-cache", signal });
    if (!response.ok) throw new Error(`World atlas failed to load (${response.status}).`);
    const topology = (await response.json()) as { objects: { countries: unknown } };
    await yieldToBrowser();
    const collection = toFeatures(topology, topology.objects.countries);
    await yieldToBrowser();
    const engine = new GlobeEngine(options);
    try {
      await engine.loadWorld(collection, yieldToBrowser);
    } catch (error) {
      engine.dispose();
      throw error;
    }
    return engine;
  }

  private constructor(options: EngineOptions) {
    this.container = options.container;
    this.centroids = options.centroids;
    this.handlers = options.handlers;
    this.reduced = options.reducedMotion;
    this.home = options.home ?? GLOBE_HOME;
    this.embedded = options.embedded ?? false;

    THREE.ColorManagement.enabled = false;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.setClearColor(0x000000, 0);
    // A globe inside a page is scenery: fewer pixels keep scrolling smooth on dense screens.
    const pixelRatio = Math.min(window.devicePixelRatio || 1, this.embedded ? 1.5 : 2);
    this.renderer.setPixelRatio(pixelRatio);
    this.uniforms.uPx.value = pixelRatio;
    const canvas = this.renderer.domElement;
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;outline:none;cursor:grab;touch-action:none";
    canvas.setAttribute("aria-hidden", "true");
    this.container.prepend(canvas);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.075;
    this.controls.enablePan = false;
    this.controls.zoomSpeed = 0.7;
    this.controls.minDistance = GLOBE_MIN_DISTANCE;
    this.controls.maxDistance = GLOBE_MAX_DISTANCE;
    this.controls.autoRotateSpeed = 0.55;
    if (this.embedded) {
      this.controls.enableZoom = false;
      // A slower drift: the opening view should still be there once someone has read the heading.
      this.controls.autoRotateSpeed = 0.18;
      canvas.style.touchAction = "pan-y";
    }
    this.controls.addEventListener("change", () => { this.dirty = true; });
    this.controls.addEventListener("start", () => { this.fly = null; this.lastInteraction = performance.now(); canvas.style.cursor = "grabbing"; });
    this.controls.addEventListener("end", () => { this.lastInteraction = performance.now(); canvas.style.cursor = this.hoveredCode || this.hoveredRoute ? "pointer" : "grab"; });

    const home = this.home;
    this.camera.position.set(...latLngToVector(home.target, home.distance));
    this.camera.lookAt(0, 0, 0);

    this.buildBackdrop();

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.container);
    this.intersectionObserver = new IntersectionObserver(([entry]) => {
      this.visible = Boolean(entry?.isIntersecting);
      if (this.visible) this.schedule();
    });
    this.intersectionObserver.observe(this.container);
    const onVisibility = () => { if (!document.hidden) this.schedule(); };
    document.addEventListener("visibilitychange", onVisibility);
    this.cleanups.push(() => document.removeEventListener("visibilitychange", onVisibility));

    const onDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      this.pointer.down = true;
      this.pointer.moved = false;
      this.pointer.startX = event.clientX;
      this.pointer.startY = event.clientY;
      this.lastInteraction = performance.now();
    };
    const onMove = (event: PointerEvent) => {
      this.pointer.x = event.clientX;
      this.pointer.y = event.clientY;
      if (this.pointer.down) {
        if (!this.pointer.moved && Math.hypot(event.clientX - this.pointer.startX, event.clientY - this.pointer.startY) > 5) {
          this.pointer.moved = true;
          this.setHover(null, null);
        }
        this.lastInteraction = performance.now();
        return;
      }
      if (event.pointerType === "touch" || this.embedded) return;
      this.pendingHover = true;
      this.schedule();
    };
    const onUp = (event: PointerEvent) => {
      const wasClick = this.pointer.down && !this.pointer.moved && event.button === 0;
      this.pointer.down = false;
      if (wasClick && !this.embedded) this.pick(event.clientX, event.clientY);
    };
    const onLeave = () => { this.pointer.down = false; this.setHover(null, null); };
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onLeave);
    canvas.addEventListener("pointerleave", onLeave);
    this.cleanups.push(() => {
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onLeave);
      canvas.removeEventListener("pointerleave", onLeave);
    });

    this.resize();
  }

  /* ─────────────────────────── scene construction ─────────────────────────── */

  private buildBackdrop() {
    // Subtle studio dust field for quiet depth without sci-fi clutter.
    const count = 240;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    for (let index = 0; index < count; index += 1) {
      const u = Math.random() * 2 - 1;
      const theta = Math.random() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u);
      const radius = 42 + Math.random() * 18;
      positions.set([r * Math.cos(theta) * radius, u * radius, r * Math.sin(theta) * radius], index * 3);
      const tint = 0.45 + Math.random() * 0.35;
      colors.set([tint, tint, tint * 0.98], index * 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const material = new THREE.PointsMaterial({ size: 1.25, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.25, depthWrite: false });
    const stars = new THREE.Points(geometry, material);
    stars.frustumCulled = false;
    this.scene.add(stars);
    this.disposables.push(geometry, material);

    // Subtle matte horizon silhouette — gives spherical depth without any neon halo.
    const shellGeometry = new THREE.SphereGeometry(1, 96, 64);
    const shellMaterial = new THREE.ShaderMaterial({
      vertexShader: ATMOSPHERE_VERT,
      fragmentShader: ATMOSPHERE_FRAG,
      uniforms: { uColor: { value: new THREE.Color(0xff894b) }, uPower: { value: 9.0 }, uStrength: { value: 0.68 } },
      side: THREE.BackSide,
      blending: THREE.NormalBlending,
      transparent: true,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(shellGeometry, shellMaterial);
    mesh.scale.setScalar(1.032);
    mesh.renderOrder = -1;
    this.scene.add(mesh);
    this.disposables.push(shellGeometry, shellMaterial);
  }

  private async loadWorld(collection: ReturnType<typeof toFeatures>, yieldToBrowser: () => Promise<void>) {
    await yieldToBrowser();
    const projection = geoEquirectangular().scale(BASE_W / (2 * Math.PI)).translate([BASE_W / 2, BASE_H / 2]).precision(0.1);
    const pathString = geoPath(projection);
    let sliceStart = performance.now();
    for (const raw of collection.features) {
      if (performance.now() - sliceStart > 10) {
        await yieldToBrowser();
        sliceStart = performance.now();
      }
      if (this.countries.length >= 254) break;
      const d = pathString(raw as unknown as GeoPermissibleObjects);
      if (!d) continue;
      const numeric = String(raw.id ?? "").padStart(3, "0");
      const name = raw.properties?.name ?? numeric;
      const code = raw.id !== undefined ? ISO_NUMERIC_TO_ALPHA2[numeric] ?? null : name === "Kosovo" ? "XK" : null;
      const country: Country = { id: this.countries.length + 1, code, name, path: new Path2D(d), raw };
      this.countries.push(country);
      if (code) this.byCode.set(code, country);
    }

    const graticule = new Path2D(pathString(geoGraticule10()) ?? "");
    await yieldToBrowser();
    const base = this.paintBase(graticule);
    await yieldToBrowser();
    const ids = this.paintIds();
    await yieldToBrowser();

    const maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();
    const baseTexture = new THREE.CanvasTexture(base);
    baseTexture.colorSpace = THREE.NoColorSpace;
    baseTexture.anisotropy = Math.min(8, maxAnisotropy);
    baseTexture.generateMipmaps = true;
    baseTexture.minFilter = THREE.LinearMipmapLinearFilter;
    baseTexture.magFilter = THREE.LinearFilter;

    const idTexture = new THREE.CanvasTexture(ids);
    idTexture.colorSpace = THREE.NoColorSpace;
    idTexture.generateMipmaps = false;
    idTexture.minFilter = THREE.NearestFilter;
    idTexture.magFilter = THREE.NearestFilter;

    this.coverageTexture = new THREE.DataTexture(this.coverage, 256, 1, THREE.RedFormat, THREE.UnsignedByteType);
    this.coverageTexture.colorSpace = THREE.NoColorSpace;
    this.coverageTexture.minFilter = THREE.NearestFilter;
    this.coverageTexture.magFilter = THREE.NearestFilter;
    this.coverageTexture.generateMipmaps = false;
    this.coverageTexture.needsUpdate = true;

    this.globeUniforms.uBase!.value = baseTexture;
    this.globeUniforms.uIds!.value = idTexture;
    this.globeUniforms.uCoverage!.value = this.coverageTexture;

    const geometry = new THREE.SphereGeometry(1, 192, 128);
    const material = new THREE.ShaderMaterial({
      vertexShader: GLOBE_VERT,
      fragmentShader: GLOBE_FRAG,
      uniforms: this.globeUniforms,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    const globe = new THREE.Mesh(geometry, material);
    this.scene.add(globe);
    this.disposables.push(baseTexture, idTexture, this.coverageTexture, geometry, material);

    // Cache the picking raster once: lookups afterwards are O(1) with no GPU readback.
    // An embedded globe cannot be picked, so it skips the 8 MB copy.
    if (!this.embedded) {
      const context = ids.getContext("2d", { willReadFrequently: true });
      this.idPixels = context ? context.getImageData(0, 0, ID_W, ID_H).data : new Uint8ClampedArray(0);
    }

    this.applyState();
    this.updateLabels();
    this.updatePins();
    await yieldToBrowser();
    this.ready = true;
    this.dirty = true;
    this.schedule();
  }

  private paintBase(graticule: Path2D): HTMLCanvasElement {
    // A small embedded globe cannot show 4096 px of map, and painting it stalls phones.
    const scale = this.embedded && this.width < 760 ? 0.5 : 1;
    const canvas = document.createElement("canvas");
    canvas.width = BASE_W * scale;
    canvas.height = BASE_H * scale;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("2D canvas unavailable");
    ctx.scale(scale, scale);

    const ocean = ctx.createLinearGradient(0, 0, 0, BASE_H);
    ocean.addColorStop(0, "#0b0d11");
    ocean.addColorStop(0.28, "#090b10");
    ocean.addColorStop(0.5, "#0a0c11");
    ocean.addColorStop(0.72, "#090b10");
    ocean.addColorStop(1, "#0b0d11");
    ctx.fillStyle = ocean;
    ctx.fillRect(0, 0, BASE_W, BASE_H);

    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.045)";
    ctx.stroke(graticule);

    const land = ctx.createLinearGradient(0, 0, 0, BASE_H);
    land.addColorStop(0, "#171b23");
    land.addColorStop(0.5, "#191e25");
    land.addColorStop(1, "#171b23");

    const dots = document.createElement("canvas");
    // Bake fine, repeatable stippling into the land texture. No per-frame noise.
    dots.width = dots.height = 128;
    const dotContext = dots.getContext("2d");
    if (dotContext) {
      for (let y = 2; y < 128; y += 4) {
        for (let x = 2; x < 128; x += 4) {
          const seed = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
          const k = seed - Math.floor(seed);
          dotContext.fillStyle = `rgba(211,225,240,${0.13 + k * 0.35})`;
          dotContext.beginPath();
          dotContext.arc(x + 1.6 * k, y + Math.sin(seed) * 0.75, 0.45 + 0.38 * k, 0, Math.PI * 2);
          dotContext.fill();
        }
      }
    }
    const pattern = ctx.createPattern(dots, "repeat");

    for (const country of this.countries) {
      ctx.fillStyle = land;
      ctx.fill(country.path);
      if (pattern) {
        ctx.fillStyle = pattern;
        ctx.fill(country.path);
      }
    }
    ctx.lineJoin = "round";
    ctx.lineWidth = 1.05;
    ctx.strokeStyle = "rgba(218, 225, 234, 0.22)";
    for (const country of this.countries) ctx.stroke(country.path);
    return canvas;
  }

  private paintIds(): HTMLCanvasElement {
    const canvas = document.createElement("canvas");
    canvas.width = ID_W;
    canvas.height = ID_H;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("2D canvas unavailable");
    ctx.fillStyle = "rgb(0,0,0)";
    ctx.fillRect(0, 0, ID_W, ID_H);
    ctx.setTransform(ID_W / BASE_W, 0, 0, ID_H / BASE_H, 0, 0);
    for (const country of this.countries) {
      const [r, g] = encodeCountryId(country.id);
      ctx.fillStyle = `rgb(${r},${g},0)`;
      ctx.fill(country.path);
    }
    return canvas;
  }

  /* ─────────────────────────────── data → scene ───────────────────────────── */

  setState(state: EngineState) {
    const previousKey = this.selectionKey;
    this.state = state;
    this.selectionKey = state.activeKey ?? (state.focus ? `focus:${state.focus}` : null);
    if (this.countries.length) this.applyState();
    if (this.selectionKey !== previousKey && (previousKey !== null || this.selectionKey !== null) && this.countries.length) {
      const view = this.viewForSelection();
      this.flyTo(view ?? this.homeView());
    }
    this.dirty = true;
    this.schedule();
  }

  private viewForSelection(): GlobeView | null {
    const { activeKey, origin, destination, focus } = this.state;
    if (activeKey && origin && destination) {
      const a = this.centroids[origin];
      const b = this.centroids[destination];
      if (a && b) {
        const view = viewForRoute(a, b);
        return { ...view, distance: Math.max(view.distance, this.homeView().distance) };
      }
    }
    if (!activeKey && focus) {
      const c = this.centroids[focus];
      if (c) return viewForCountry(c);
    }
    return null;
  }

  private applyState() {
    const { routes, activeKey, origin, destination, focus } = this.state;

    // Hubs: every country that appears in a visible corridor.
    const codes = new Set<string>();
    for (const route of routes) {
      if (this.centroids[route.origin]) codes.add(route.origin);
      if (this.centroids[route.destination]) codes.add(route.destination);
    }
    for (const code of [origin, destination, focus]) if (code && this.centroids[code]) codes.add(code);
    this.hubCodes = [...codes];

    this.coverage.fill(0);
    for (const code of this.hubCodes) {
      const country = this.byCode.get(code);
      if (country) this.coverage[country.id] = 255;
    }
    if (this.coverageTexture) this.coverageTexture.needsUpdate = true;
    const idOf = (code: string | null) => (code ? this.byCode.get(code)?.id ?? 0 : 0);
    this.globeUniforms.uOrigin!.value = idOf(origin);
    this.globeUniforms.uDest!.value = idOf(destination);
    this.globeUniforms.uFocus!.value = activeKey ? 0 : idOf(focus);

    this.buildHubs(origin, destination, activeKey ? null : focus);
    this.buildArcs(routes, activeKey ?? this.state.featuredKey ?? null);
    this.syncOutline("origin", origin, COLOR.origin);
    this.syncOutline("destination", destination, COLOR.destination);
    this.syncOutline("focus", activeKey ? null : focus, COLOR.origin);
  }

  private buildHubs(origin: string | null, destination: string | null, focus: string | null) {
    if (this.hubs) { this.scene.remove(this.hubs); this.hubs.geometry.dispose(); (this.hubs.material as THREE.Material).dispose(); this.hubs = null; }
    const count = this.hubCodes.length;
    if (!count) return;
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const colors = new Float32Array(count * 3);
    const pulses = new Float32Array(count);
    const tint = new THREE.Color();
    this.hubCodes.forEach((code, index) => {
      const point = this.centroids[code]!;
      positions.set(latLngToVector(point, 1.006), index * 3);
      const primary = code === origin || code === destination || code === focus;
      sizes[index] = primary ? 23 : 9;
      pulses[index] = primary ? 1 : 0;
      tint.setHex(code === destination ? COLOR.destination : code === origin || code === focus ? COLOR.origin : COLOR.hub);
      colors.set([tint.r, tint.g, tint.b], index * 3);
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute("aPulse", new THREE.BufferAttribute(pulses, 1));
    const material = new THREE.ShaderMaterial({
      vertexShader: HUB_VERT,
      fragmentShader: HUB_FRAG,
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    this.hubs = new THREE.Points(geometry, material);
    this.hubs.frustumCulled = false;
    this.hubs.renderOrder = 4;
    this.scene.add(this.hubs);
  }

  private lineMaterial(options: { width: number; opacity: number; vertexColors?: boolean; color?: number }): LineMaterial {
    const material = new LineMaterial({
      color: options.color ?? 0xffffff,
      linewidth: options.width,
      vertexColors: options.vertexColors ?? false,
      transparent: true,
      opacity: options.opacity,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    material.resolution.set(this.width, this.height);
    this.lineMaterials.push(material);
    return material;
  }

  private disposeLine(line: LineSegments2 | null) {
    if (!line) return;
    this.scene.remove(line);
    line.geometry.dispose();
    const material = line.material as LineMaterial;
    material.dispose();
    const at = this.lineMaterials.indexOf(material);
    if (at >= 0) this.lineMaterials.splice(at, 1);
  }

  private makeSegments(positions: number[], colors: number[] | null, material: LineMaterial, order: number): LineSegments2 {
    const geometry = new LineSegmentsGeometry();
    geometry.setPositions(positions);
    if (colors) geometry.setColors(colors);
    const line = new LineSegments2(geometry, material);
    line.frustumCulled = false;
    line.renderOrder = order;
    this.scene.add(line);
    return line;
  }

  private buildArcs(routes: readonly EngineRoute[], activeKey: string | null) {
    this.disposeLine(this.arcs); this.arcs = null;
    this.disposeLine(this.activeHalo); this.activeHalo = null;
    this.disposeLine(this.activeLine); this.activeLine = null;
    if (this.flow) { this.scene.remove(this.flow); this.flow.geometry.dispose(); (this.flow.material as THREE.Material).dispose(); this.flow = null; }
    this.samples = [];
    this.particles = [];

    const packed = routes.length > 120;
    const segments = packed ? 16 : 40;
    const positions: number[] = [];
    const colors: number[] = [];
    const tintA = new THREE.Color();
    const tintB = new THREE.Color();

    for (const route of routes) {
      const from = this.centroids[route.origin];
      const to = this.centroids[route.destination];
      if (!from || !to || route.origin === route.destination) continue;
      const isActive = route.key === activeKey;
      const points = arcPoints(from, to, isActive ? 72 : segments);
      this.samples.push({ key: route.key, priced: route.priced, points });
      if (isActive) continue;
      const palette = route.priced ? COLOR.priced : COLOR.mapped;
      tintA.setHex(palette[0]);
      tintB.setHex(palette[1]);
      for (let index = 0; index < points.length - 1; index += 1) {
        const p = points[index]!;
        const q = points[index + 1]!;
        positions.push(p[0], p[1], p[2], q[0], q[1], q[2]);
        for (const t of [index / (points.length - 1), (index + 1) / (points.length - 1)]) {
          const k = 0.22 + 0.78 * t;
          colors.push((tintA.r + (tintB.r - tintA.r) * t) * k, (tintA.g + (tintB.g - tintA.g) * t) * k, (tintA.b + (tintB.b - tintA.b) * t) * k);
        }
      }
    }
    if (positions.length) {
      const dim = activeKey ? (packed ? 0.065 : 0.29) : packed ? 0.23 : 0.56;
      this.arcs = this.makeSegments(positions, colors, this.lineMaterial({ width: packed ? 0.9 : 1.35, opacity: dim, vertexColors: true }), 2);
    }

    const active = this.samples.find(sample => sample.key === activeKey);
    if (active) {
      const gradient = () => {
        const out: number[] = [];
        const pos: number[] = [];
        const a = new THREE.Color(COLOR.origin);
        const b = new THREE.Color(0xff482e);
        for (let index = 0; index < active.points.length - 1; index += 1) {
          const p = active.points[index]!;
          const q = active.points[index + 1]!;
          pos.push(p[0], p[1], p[2], q[0], q[1], q[2]);
          for (const t of [index / (active.points.length - 1), (index + 1) / (active.points.length - 1)]) {
            out.push(a.r + (b.r - a.r) * t, a.g + (b.g - a.g) * t, a.b + (b.b - a.b) * t);
          }
        }
        return { pos, out };
      };
      const core = gradient();
      this.activeHalo = this.makeSegments(core.pos, core.out, this.lineMaterial({ width: 7, opacity: 0.13, vertexColors: true }), 3);
      this.activeLine = this.makeSegments(core.pos, core.out, this.lineMaterial({ width: 2.0, opacity: 1, vertexColors: true }), 5);
    }
    this.buildFlow(activeKey, packed);
    this.syncHoverLine();
  }

  private buildFlow(activeKey: string | null, packed: boolean) {
    const particles: Particle[] = [];
    const orange = new THREE.Color(COLOR.origin);
    const slate = new THREE.Color(COLOR.mapped[1]);
    const pearl = new THREE.Color(0xf6f3ee);
    for (const [index, sample] of this.samples.entries()) {
      if (sample.key === activeKey) {
        particles.push({ samples: sample.points, offset: 0.48, speed: 0.20, r: pearl.r, g: pearl.g, b: pearl.b, size: 10 });
      } else if (!packed && !activeKey && index < 32) {
        const tint = sample.priced ? orange : slate;
        particles.push({ samples: sample.points, offset: (index * 0.37) % 1, speed: 0.09 + (index % 5) * 0.01, r: tint.r, g: tint.g, b: tint.b, size: 4.8 });
      }
    }
    this.particles = particles;
    if (!particles.length) return;
    const positions = new Float32Array(particles.length * 3);
    const colors = new Float32Array(particles.length * 3);
    const sizes = new Float32Array(particles.length);
    particles.forEach((particle, index) => { colors.set([particle.r, particle.g, particle.b], index * 3); sizes[index] = particle.size; });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    const material = new THREE.ShaderMaterial({ vertexShader: FLOW_VERT, fragmentShader: FLOW_FRAG, uniforms: this.uniforms, transparent: true, depthWrite: false, blending: THREE.NormalBlending });
    this.flow = new THREE.Points(geometry, material);
    this.flow.frustumCulled = false;
    this.flow.renderOrder = 6;
    this.scene.add(this.flow);
    this.updateFlow(0);
  }

  private updateFlow(delta: number) {
    if (!this.flow) return;
    const attribute = this.flow.geometry.getAttribute("position") as THREE.BufferAttribute;
    this.particles.forEach((particle, index) => {
      particle.offset = (particle.offset + delta * particle.speed) % 1;
      const scaled = particle.offset * (particle.samples.length - 1);
      const i = Math.floor(scaled);
      const a = particle.samples[i];
      const b = particle.samples[Math.min(i + 1, particle.samples.length - 1)];
      if (!a || !b) return;
      const f = scaled - i;
      attribute.setXYZ(index, a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f);
    });
    attribute.needsUpdate = true;
  }

  private outlineMaterialColor(color: number, width: number, opacity: number) {
    return this.lineMaterial({ width, opacity, color });
  }

  private syncOutline(slot: string, code: string | null, color: number) {
    const existing = this.outlines.get(slot);
    const country = code ? this.byCode.get(code) : undefined;
    if (!country) {
      if (existing) { this.disposeLine(existing); this.outlines.delete(slot); }
      return;
    }
    if (existing && (existing.userData.code as string | undefined) === code) return;
    this.disposeLine(existing ?? null);
    const line = this.makeSegments(Array.from(outlineSegments(country.raw, 1.0014)), null, this.outlineMaterialColor(color, 2.1, 0.95), 3);
    line.userData.code = code;
    this.outlines.set(slot, line);
  }

  private syncHoverLine() {
    this.disposeLine(this.hoverLine); this.hoverLine = null;
    const sample = this.hoveredRoute ? this.samples.find(item => item.key === this.hoveredRoute) : undefined;
    if (!sample || sample.key === this.state.activeKey) return;
    const positions: number[] = [];
    for (let index = 0; index < sample.points.length - 1; index += 1) {
      const p = sample.points[index]!;
      const q = sample.points[index + 1]!;
      positions.push(p[0], p[1], p[2], q[0], q[1], q[2]);
    }
    this.hoverLine = this.makeSegments(positions, null, this.lineMaterial({ width: 2.2, opacity: 0.95, color: sample.priced ? 0xf29f73 : 0xd1d7e0 }), 4);
  }

  /* ───────────────────────────── labels & picking ──────────────────────────── */

  setLabels(labels: Map<string, HTMLElement>) {
    this.labels = labels;
    this.dirty = true;
    this.schedule();
  }

  /** Pins come most important first: a later pin that would overlap an earlier one shrinks to a dot. */
  setPins(pins: readonly GlobePin[]) {
    this.pins = pins;
    this.dirty = true;
    this.schedule();
  }

  private updatePins() {
    if (!this.pins.length) return;
    this.camera.updateMatrixWorld();
    const vector = new THREE.Vector3();
    const placed: Array<{ x: number; y: number; width: number; height: number }> = [];
    const zoomed = this.camera.position.length() < 2.6;
    const labelLimit = zoomed ? 11 : this.width < 510 ? 4 : 6;
    for (const pin of this.pins) {
      const [x, y, z] = latLngToVector(pin, 1.012);
      vector.set(x, y, z);
      if (this.occluded(vector)) {
        if (this.pinState.get(pin.element) !== "hidden") {
          pin.element.style.visibility = "hidden";
          this.pinState.set(pin.element, "hidden");
        }
        continue;
      }
      vector.project(this.camera);
      const screenX = (vector.x * 0.5 + 0.5) * this.width;
      const screenY = (-vector.y * 0.5 + 0.5) * this.height;
      // A label the edge of the map would slice becomes a dot too.
      const crowded = placed.length >= labelLimit || screenY < 24 || screenY > this.height - 30
        || screenX < pin.width / 2 || screenX > this.width - pin.width / 2
        || placed.some((other) => Math.abs(other.x - screenX) * 2 < other.width + pin.width && Math.abs(other.y - screenY) * 2 < other.height + pin.height);
      if (!crowded) placed.push({ x: screenX, y: screenY, width: pin.width, height: pin.height });
      // Writing unchanged styles every frame makes the browser restyle all the pins for nothing.
      const transform = `translate3d(${screenX.toFixed(1)}px, ${screenY.toFixed(1)}px, 0)`;
      const next = `${crowded} ${transform}`;
      if (this.pinState.get(pin.element) === next) continue;
      this.pinState.set(pin.element, next);
      pin.element.style.visibility = "visible";
      pin.element.dataset.compact = String(crowded);
      pin.element.style.transform = transform;
    }
  }

  private updateLabels() {
    if (!this.labels.size) return;
    const camera = this.camera.position;
    const vector = new THREE.Vector3();
    for (const [code, element] of this.labels) {
      const centroid = this.centroids[code];
      if (!centroid) { element.style.opacity = "0"; continue; }
      const [x, y, z] = latLngToVector(centroid, 1.012);
      const facing = x * camera.x + y * camera.y + z * camera.z > 1;
      vector.set(x, y, z).project(this.camera);
      element.style.opacity = facing ? "1" : "0";
      const side = vector.x > 0 ? "left" : "right";
      if (element.dataset.side !== side) element.dataset.side = side;
      element.style.transform = `translate3d(${((vector.x * 0.5 + 0.5) * this.width).toFixed(1)}px, ${((-vector.y * 0.5 + 0.5) * this.height).toFixed(1)}px, 0)`;
    }
  }

  private occluded(point: THREE.Vector3): boolean {
    const camera = this.camera.position;
    const dx = point.x - camera.x, dy = point.y - camera.y, dz = point.z - camera.z;
    const length = dx * dx + dy * dy + dz * dz;
    const t = clamp(-(camera.x * dx + camera.y * dy + camera.z * dz) / length, 0, 1);
    const cx = camera.x + dx * t, cy = camera.y + dy * t, cz = camera.z + dz * t;
    return cx * cx + cy * cy + cz * cz < 0.9985;
  }

  private surfacePoint(clientX: number, clientY: number): Vec3 | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    this.camera.updateMatrixWorld();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(ndc, this.camera);
    const { origin, direction } = raycaster.ray;
    const b = origin.dot(direction);
    const c = origin.lengthSq() - 1;
    const discriminant = b * b - c;
    if (discriminant < 0) return null;
    const t = -b - Math.sqrt(discriminant);
    if (t < 0) return null;
    return [origin.x + direction.x * t, origin.y + direction.y * t, origin.z + direction.z * t];
  }

  private countryAt(clientX: number, clientY: number): Country | null {
    const point = this.surfacePoint(clientX, clientY);
    if (!point || !this.idPixels.length) return null;
    const { lat, lng } = vectorToLatLng(point);
    const x = clamp(Math.floor(((lng + 180) / 360) * ID_W), 0, ID_W - 1);
    const y = clamp(Math.floor(((90 - lat) / 180) * ID_H), 0, ID_H - 1);
    const offset = (y * ID_W + x) * 4;
    const id = decodeCountryId(this.idPixels[offset] ?? 0, this.idPixels[offset + 1] ?? 0);
    return id ? this.countries[id - 1] ?? null : null;
  }

  private nearestHub(localX: number, localY: number): string | null {
    let best: string | null = null;
    let bestDistance = 14;
    const vector = new THREE.Vector3();
    for (const code of this.hubCodes) {
      const centroid = this.centroids[code];
      if (!centroid) continue;
      const [x, y, z] = latLngToVector(centroid, 1.006);
      vector.set(x, y, z);
      if (this.occluded(vector)) continue;
      vector.project(this.camera);
      const distance = Math.hypot((vector.x * 0.5 + 0.5) * this.width - localX, (-vector.y * 0.5 + 0.5) * this.height - localY);
      if (distance < bestDistance) { bestDistance = distance; best = code; }
    }
    return best;
  }

  private nearestRoute(localX: number, localY: number): string | null {
    let best: string | null = null;
    let bestDistance = 8;
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    for (const sample of this.samples) {
      let previous: { x: number; y: number } | null = null;
      for (let index = 0; index < sample.points.length; index += 2) {
        const point = sample.points[index]!;
        a.set(point[0], point[1], point[2]);
        if (this.occluded(a)) { previous = null; continue; }
        b.copy(a).project(this.camera);
        const current = { x: (b.x * 0.5 + 0.5) * this.width, y: (-b.y * 0.5 + 0.5) * this.height };
        const from = previous ?? current;
        const dx = current.x - from.x, dy = current.y - from.y;
        const lengthSquared = dx * dx + dy * dy;
        const t = lengthSquared ? clamp(((localX - from.x) * dx + (localY - from.y) * dy) / lengthSquared, 0, 1) : 0;
        const distance = Math.hypot(localX - from.x - t * dx, localY - from.y - t * dy);
        if (distance < bestDistance) { bestDistance = distance; best = sample.key; }
        previous = current;
      }
    }
    return best;
  }

  private covered(code: string | null): code is string {
    const country = code ? this.byCode.get(code) : undefined;
    return Boolean(country && this.coverage[country.id]);
  }

  private setHover(code: string | null, route: string | null, clientX = 0, clientY = 0) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const canvas = this.renderer.domElement;
    if (route !== this.hoveredRoute) {
      this.hoveredRoute = route;
      this.syncHoverLine();
      this.handlers.onHoverRoute(route);
      this.dirty = true;
    }
    if (code !== this.hoveredCode) {
      this.hoveredCode = code;
      this.globeUniforms.uHover!.value = code ? this.byCode.get(code)?.id ?? 0 : 0;
      this.dirty = true;
    }
    if (code && !route) this.handlers.onHoverCountry({ code, x: clientX - rect.left, y: clientY - rect.top });
    else this.handlers.onHoverCountry(null);
    if (!this.pointer.down) canvas.style.cursor = code || route ? "pointer" : "grab";
    this.schedule();
  }

  private runHover() {
    this.pendingHover = false;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const { x, y } = this.pointer;
    const localX = x - rect.left, localY = y - rect.top;
    if (localX < 0 || localY < 0 || localX > rect.width || localY > rect.height) { this.setHover(null, null); return; }
    const hub = this.nearestHub(localX, localY);
    if (hub && this.covered(hub)) { this.setHover(hub, null, x, y); return; }
    const route = this.nearestRoute(localX, localY);
    if (route) { this.setHover(null, route, x, y); return; }
    const country = this.countryAt(x, y);
    this.setHover(country?.code && this.covered(country.code) ? country.code : null, null, x, y);
  }

  private pick(clientX: number, clientY: number) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const localX = clientX - rect.left, localY = clientY - rect.top;
    const hub = this.nearestHub(localX, localY);
    if (hub) { this.handlers.onPickCountry(hub); return; }
    const route = this.nearestRoute(localX, localY);
    if (route) { this.handlers.onPickRoute(route); return; }
    const country = this.countryAt(clientX, clientY);
    if (country?.code && this.covered(country.code)) this.handlers.onPickCountry(country.code);
  }

  /* ──────────────────────────────── camera ─────────────────────────────────── */

  private homeView(): GlobeView {
    const aspect = this.width / Math.max(1, this.height);
    const widen = aspect < 1 ? Math.min(1.35, Math.pow(1 / Math.max(0.5, aspect), 0.8)) : 1;
    return { target: this.home.target, distance: clamp(this.home.distance * widen, GLOBE_MIN_DISTANCE, GLOBE_MAX_DISTANCE) };
  }

  flyTo(view: GlobeView, duration?: number) {
    const end = new THREE.Vector3(...latLngToVector(view.target, 1)).normalize();
    const start = this.camera.position.clone();
    const startDistance = start.length();
    const startDirection = start.normalize();
    const travel = startDirection.angleTo(end);
    const endDistance = clamp(view.distance, GLOBE_MIN_DISTANCE, GLOBE_MAX_DISTANCE);
    this.lastInteraction = performance.now();
    if (this.reduced) {
      this.camera.position.copy(end.multiplyScalar(endDistance));
      this.camera.lookAt(0, 0, 0);
      this.controls.update();
      this.fly = null;
    } else {
      this.fly = { start: startDirection, end, startDistance, endDistance, t0: performance.now(), duration: duration ?? clamp(650 + travel * 520, 600, 1700) };
    }
    this.dirty = true;
    this.schedule();
  }

  private currentView(): GlobeView {
    const position = this.camera.position;
    return { target: vectorToLatLng([position.x, position.y, position.z]), distance: position.length() };
  }

  zoomBy(factor: number) {
    const view = this.currentView();
    this.flyTo({ target: view.target, distance: view.distance / factor }, 320);
  }

  rotateBy(deltaLng: number, deltaLat: number) {
    const view = this.currentView();
    this.flyTo({ target: { lat: clamp(view.target.lat + deltaLat, -80, 80), lng: view.target.lng + deltaLng }, distance: view.distance }, 420);
  }

  resetView() { this.flyTo(this.homeView()); }

  setAutoRotate(enabled: boolean) { this.autoRotate = enabled; this.lastInteraction = enabled ? -1e9 : this.lastInteraction; this.schedule(); }
  setReducedMotion(reduced: boolean) { this.reduced = reduced; this.dirty = true; this.schedule(); }

  private stepFly(now: number) {
    const fly = this.fly;
    if (!fly) return;
    const progress = clamp((now - fly.t0) / fly.duration, 0, 1);
    const eased = ease(progress);
    const rotation = new THREE.Quaternion().setFromUnitVectors(fly.start, fly.end);
    const partial = new THREE.Quaternion().slerp(rotation, eased);
    const direction = fly.start.clone().applyQuaternion(partial);
    const distance = fly.startDistance + (fly.endDistance - fly.startDistance) * eased;
    this.camera.position.copy(direction.multiplyScalar(distance));
    this.camera.lookAt(0, 0, 0);
    if (progress >= 1) this.fly = null;
    this.dirty = true;
  }

  /* ─────────────────────────────── render loop ─────────────────────────────── */

  private resize() {
    const rect = this.container.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width));
    const height = Math.max(1, Math.round(rect.height));
    if (width === this.width && height === this.height && this.renderer.domElement.width) return;
    const firstSize = this.width === 1 && this.height === 1;
    this.width = width;
    this.height = height;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    if (firstSize) this.camera.position.setLength(this.homeView().distance);
    for (const material of this.lineMaterials) material.resolution.set(width, height);
    this.dirty = true;
    this.schedule();
  }

  private schedule() {
    if (this.ready && !this.raf && !this.disposed && this.visible && !document.hidden) this.raf = requestAnimationFrame(this.frame);
  }

  private readonly frame = (time: number) => {
    this.raf = 0;
    if (this.disposed) return;
    // An embedded globe only drifts when left alone, so half the frame rate is enough then.
    const idle = this.embedded && !this.fly && !this.pointer.down && performance.now() - this.lastInteraction > 1500;
    if (idle && !this.dirty && this.lastFrame && time - this.lastFrame < 30) { this.schedule(); return; }
    const delta = this.lastFrame ? Math.min(0.05, (time - this.lastFrame) / 1000) : 0.016;
    this.lastFrame = time;
    const now = performance.now();

    this.stepFly(now);
    const selected = this.selectionKey !== null;
    this.controls.autoRotate = this.autoRotate && !this.reduced && !selected && !this.fly && !this.pointer.down && now - this.lastInteraction > 3200;
    const distance = this.camera.position.length();
    const zoomLevel = (distance - GLOBE_MIN_DISTANCE) / (GLOBE_MAX_DISTANCE - GLOBE_MIN_DISTANCE);
    this.controls.rotateSpeed = 0.26 + 0.7 * clamp(zoomLevel, 0, 1);
    this.controls.update(delta);

    const limits = { atMin: distance <= GLOBE_MIN_DISTANCE + 0.02, atMax: distance >= GLOBE_MAX_DISTANCE - 0.02 };
    if (limits.atMin !== this.limits.atMin || limits.atMax !== this.limits.atMax) {
      this.limits = limits;
      this.handlers.onLimits?.(limits);
    }

    if (this.pendingHover && now - this.lastHover > 40) { this.lastHover = now; this.runHover(); }
    const animate = !this.reduced;
    if (animate || this.dirty || this.controls.autoRotate) {
      this.uniforms.uTime.value += delta;
      if (animate) this.updateFlow(delta);
      this.updateLabels();
      this.updatePins();
      this.renderer.render(this.scene, this.camera);
      this.dirty = false;
    }
    this.schedule();
  };

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.resizeObserver.disconnect();
    this.intersectionObserver.disconnect();
    for (const cleanup of this.cleanups) cleanup();
    this.controls.dispose();
    for (const line of [this.arcs, this.activeHalo, this.activeLine, this.hoverLine, ...this.outlines.values()]) this.disposeLine(line);
    for (const points of [this.hubs, this.flow]) {
      if (!points) continue;
      this.scene.remove(points);
      points.geometry.dispose();
      (points.material as THREE.Material).dispose();
    }
    for (const item of this.disposables) item.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
