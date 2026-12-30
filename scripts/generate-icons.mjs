/**
 * Renders the PWA / Apple / favicon PNGs from the seal (same geometry as
 * src/components/brand/seal.tsx). Run after changing the seal:
 *   node scripts/generate-icons.mjs        the web's icons
 *   node scripts/generate-icons.mjs ios    the iOS app's icon and launch wordmark
 * Needs network access once (Newsreader from Google Fonts) and Playwright's Chromium.
 */
import { chromium } from "@playwright/test";
import { fileURLToPath } from "node:url";

const root = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));

function waxPath(radius, cx = 50, cy = 50) {
  const pts = [];
  for (let i = 0; i < 144; i++) {
    const a = (i / 144) * Math.PI * 2;
    const r = radius + 0.9 * Math.sin(a * 7 + 0.4) + 0.45 * Math.sin(a * 13 + 1.7) + 0.35 * Math.cos(a * 4);
    pts.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return `M${pts.join("L")}Z`;
}

const WEB = { page: "#F7F4EE", wax: "#713D46", ring: "#492C35", ink: "#F7F4EE" };
// The tokens of globals.css, light and dark: paper, primary, primary-hover, on-primary.
const LIGHT = { page: "#F7F4EE", wax: "#6D2333", ring: "#4C1A26", ink: "#F7F4EE" };
const DARK = { page: "#1E1A18", wax: "#7A2A3B", ring: "#8F3A4C", ink: "#EFE9DF" };

const seal = (scale, { page, wax, ring, ink }) => `<svg viewBox="0 0 100 100" width="100%" height="100%">
<rect width="100" height="100" fill="${page}"/>
<g transform="translate(50 50) scale(${scale}) translate(-50 -50)">
<path d="${waxPath(46)}" fill="${wax}"/>
<circle cx="50" cy="50" r="33" fill="none" stroke="${ring}" stroke-width="1.4" opacity="0.7"/>
<circle cx="50" cy="50" r="31" fill="none" stroke="${ink}" stroke-width="0.6" opacity="0.18"/>
<text x="50" y="51" text-anchor="middle" dominant-baseline="central" fill="${ink}" fill-opacity="0.9"
 style="font-family:Newsreader;font-style:italic;font-size:46px;font-variation-settings:'opsz' 72">t</text>
</g></svg>`;

/** Launch screen: the wordmark (components/brand/wordmark.tsx), alone on a see-through ground. */
const wordmark = (ink) =>
  `<div style="height:100%;display:grid;place-items:center;font:italic 400 44px/1 Newsreader;letter-spacing:-0.025em;color:${ink}">toujours</div>`;

const icon = (path, size, scale, colours) => ({ path, width: size, height: size, html: seal(scale, colours) });

const web = [
  icon("public/icons/icon-512.png", 512, 0.8, WEB),
  icon("public/icons/icon-192.png", 192, 0.8, WEB),
  icon("public/icons/icon-maskable-512.png", 512, 0.58, WEB), // inside the 80% safe zone
  icon("public/icons/apple-touch-icon.png", 180, 0.76, WEB),
  icon("public/icons/favicon-32.png", 32, 1, WEB),
];

const assets = "ios/App/App/Assets.xcassets";
const ios = [
  icon(`${assets}/AppIcon.appiconset/icon-light.png`, 1024, 0.8, LIGHT),
  icon(`${assets}/AppIcon.appiconset/icon-dark.png`, 1024, 0.8, DARK),
  ...[1, 2, 3].flatMap((density) =>
    [
      ["light", "#292724"],
      ["dark", "#EFE9DF"],
    ].map(([theme, ink]) => ({
      path: `${assets}/Splash.imageset/wordmark-${theme}@${density}x.png`,
      width: 240,
      height: 80,
      density,
      transparent: true,
      html: wordmark(ink),
    })),
  ),
];

const files = process.argv[2] === "ios" ? ios : web;
const browser = await chromium.launch();
for (const { path, width, height, html, density = 1, transparent = false } of files) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: density });
  await page.setContent(
    `<!doctype html><html><head><link href="https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@1,6..72,400&display=block" rel="stylesheet"><style>html,body{margin:0;width:${width}px;height:${height}px}</style></head><body>${html}</body></html>`,
    { waitUntil: "networkidle" },
  );
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: root(path), omitBackground: transparent });
  await page.close();
}
await browser.close();
console.log(`Wrote ${files.length} images`);
