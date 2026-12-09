/**
 * Renders the PWA / Apple / favicon PNGs from the seal (same geometry as
 * src/components/brand/seal.tsx). Run after changing the seal:
 *   node scripts/generate-icons.mjs
 * Needs network access once (Newsreader from Google Fonts) and Playwright's Chromium.
 */
import { chromium } from "@playwright/test";
import { fileURLToPath } from "node:url";

const out = fileURLToPath(new URL("../public/icons/", import.meta.url));

function waxPath(radius, cx = 50, cy = 50) {
  const pts = [];
  for (let i = 0; i < 144; i++) {
    const a = (i / 144) * Math.PI * 2;
    const r = radius + 0.9 * Math.sin(a * 7 + 0.4) + 0.45 * Math.sin(a * 13 + 1.7) + 0.35 * Math.cos(a * 4);
    pts.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return `M${pts.join("L")}Z`;
}

const svg = (scale) => `<svg viewBox="0 0 100 100" width="100%" height="100%">
<rect width="100" height="100" fill="#F7F4EE"/>
<g transform="translate(50 50) scale(${scale}) translate(-50 -50)">
<path d="${waxPath(46)}" fill="#713D46"/>
<circle cx="50" cy="50" r="33" fill="none" stroke="#492C35" stroke-width="1.4" opacity="0.7"/>
<circle cx="50" cy="50" r="31" fill="none" stroke="#F7F4EE" stroke-width="0.6" opacity="0.18"/>
<text x="50" y="51" text-anchor="middle" dominant-baseline="central" fill="#F7F4EE" fill-opacity="0.9"
 style="font-family:Newsreader;font-style:italic;font-size:46px;font-variation-settings:'opsz' 72">t</text>
</g></svg>`;

const icons = [
  ["icon-512.png", 512, 0.8],
  ["icon-192.png", 192, 0.8],
  ["icon-maskable-512.png", 512, 0.58], // inside the 80% safe zone
  ["apple-touch-icon.png", 180, 0.76],
  ["favicon-32.png", 32, 1],
];

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, size, scale] of icons) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<!doctype html><html><head><link href="https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@1,6..72,400&display=block" rel="stylesheet"><style>html,body{margin:0;width:${size}px;height:${size}px}</style></head><body>${svg(scale)}</body></html>`,
    { waitUntil: "networkidle" },
  );
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${out}${name}` });
}
await browser.close();
console.log(`Wrote ${icons.length} icons to ${out}`);
