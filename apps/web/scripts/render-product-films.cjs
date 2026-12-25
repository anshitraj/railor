// Renders the homepage product films from scripts/product-films/index.html.
// From apps/web, with Chrome and FFmpeg installed:
//   node scripts/render-product-films.cjs [pay|intelligence|monitor|payroll|api ...]
//   node scripts/render-product-films.cjs pay --at 1.2,3.4 --out some/folder   (stills for review)
// render-product-tour.cjs still draws the Metabolic AI and Transfer check films.
const { chromium } = require("playwright-core");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { once } = require("node:events");

const web = path.join(__dirname, "..");
const scenes = ["pay", "intelligence", "monitor", "payroll", "api"];
const FPS = 60, SECONDS = 8, WORKERS = 5;
// The still that stands in for the film: reduced motion, data saver and the first paint.
const POSTER = 7.4;

// JPEG frames are full-range BT.601. Browsers read HD video as limited BT.709, so convert and say so, or the brand colours drift.
const COLOUR = "scale=in_range=pc:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709,format=yuv420p";

const args = process.argv.slice(2);
const flag = name => { const i = args.indexOf(name); return i < 0 ? null : args.splice(i, 2)[1]; };
const at = flag("--at"), out = flag("--out");
const chosen = args.length ? args : scenes;
for (const scene of chosen) if (!scenes.includes(scene)) throw new Error("Unknown film: " + scene);

const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml",
  ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2" };

/** Serve apps/web to the page without a server, so films only ever use files in this repository. */
async function open(browser) {
  const page = await browser.newPage({ viewport: { width: 600, height: 600 }, deviceScaleFactor: 2 });
  page.on("pageerror", error => { throw error; });
  await page.route("**/*", route => {
    const file = path.join(web, decodeURIComponent(new URL(route.request().url()).pathname));
    if (!file.startsWith(web) || !fs.existsSync(file)) throw new Error("Missing film asset: " + file);
    return route.fulfill({ body: fs.readFileSync(file), contentType: types[path.extname(file)] });
  });
  await page.goto("http://films.localhost/scripts/product-films/index.html");
  await page.evaluate(() => window.ready);
  return page;
}

const frame = async (page, scene, t, type = "jpeg", quality = 96) => {
  await page.evaluate(([s, time]) => window.renderFrame(s, time), [scene, t]);
  return page.screenshot(type === "png" ? { type } : { type, quality });
};

async function film(pages, scene) {
  const base = path.join(web, "public/video/products", scene);
  fs.writeFileSync(base + ".jpg", await frame(pages[0], scene, POSTER, "jpeg", 84));
  const ffmpeg = spawn("ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-",
    "-an", "-vf", COLOUR, "-c:v", "libx264", "-threads", "4", "-preset", "slow", "-crf", "24",
    "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", "-movflags", "+faststart", base + ".mp4"],
    { stdio: ["pipe", "ignore", "inherit"] });
  const closed = once(ffmpeg, "close");
  const total = FPS * SECONDS;
  for (let first = 0; first < total; first += pages.length) {
    const batch = await Promise.all(pages.map((page, i) => first + i < total ? frame(page, scene, (first + i) / FPS) : null));
    for (const image of batch) if (image && !ffmpeg.stdin.write(image)) await once(ffmpeg.stdin, "drain");
  }
  ffmpeg.stdin.end();
  if ((await closed)[0]) throw new Error("FFmpeg failed on " + scene);
  console.log(scene, Math.round(fs.statSync(base + ".mp4").size / 1024) + " KB");
}

async function main() {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    if (at) {
      fs.mkdirSync(out, { recursive: true });
      await Promise.all(chosen.map(async scene => {
        const page = await open(browser);
        for (const t of at.split(",")) fs.writeFileSync(path.join(out, `${scene}-${t}.png`), await frame(page, scene, Number(t), "png"));
      }));
      return;
    }
    const pages = await Promise.all(Array.from({ length: WORKERS }, () => open(browser)));
    for (const scene of chosen) await film(pages, scene);
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
