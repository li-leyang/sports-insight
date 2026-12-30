#!/usr/bin/env node
/**
 * Draws the installed app's images from the basketball mark in src/app/icon.svg (the favicon):
 *
 * - public/icons/icon-{192,512}.png: the rounded icon on a clear background (manifest, purpose "any").
 * - public/icons/maskable-{192,512}.png: full bleed, the ball inside the safe circle (Android adaptive icons).
 * - src/app/apple-icon.png: 180 px, full bleed; iOS rounds the corners itself and shows clear pixels as black.
 * - public/icons/shortcut-*.png: the home screen long-press shortcuts (Today, Calendar, Salaries).
 * - public/splash/*.png: iPhone launch screens, the dark page with the icon, so opening the app never flashes white.
 *
 * Chromium (from Playwright) draws them, so there is no image library to install.
 * Run `npm run icons` after changing the mark, the brand colors or the list of iPhone screens.
 */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";
import { SPLASH_SCREENS } from "../src/features/pwa/splash-screens.ts";

const ROOT = new URL("../", import.meta.url);
const INK = "#05070f";
const CARD = "#0a0f1f";
const ORANGE = "#ff8a4c";

const mark = await readFile(new URL("src/app/icon.svg", ROOT), "utf8");
/** The ball alone (no rounded square), drawn in `color`, from the same paths as the favicon. */
const ball = (color) =>
  mark
    .replace(/<defs>[\s\S]*<\/defs>/, "")
    .replace(/<rect[^>]*\/>/, "")
    .replace('stroke="#05070f"', `stroke="${color}"`);
const gradient = "linear-gradient(135deg, #ff6b2c, #ffc65c)";

/** A square of `size` px: `background` fills it (and `radius` rounds it), the ball takes `scale` of its width. */
function square({ background, radius = "0", scale, color = INK }) {
  return `<div style="width:100%;height:100%;display:grid;place-items:center;background:${background};border-radius:${radius}">
    <div style="width:${scale * 100}%;height:${scale * 100}%">${ball(color).replace("<svg ", '<svg width="100%" height="100%" ')}</div>
  </div>`;
}

/** A Lucide icon (the same one as in the navigation), white-on-ink in a circle, for a shortcut. */
async function shortcut(name) {
  const { __iconData } = await import(`lucide-react/dist/esm/icons/${name}.mjs`);
  const body = __iconData.node
    .map(([tag, attrs]) => {
      const props = Object.entries(attrs)
        .filter(([key]) => key !== "key")
        .map(([key, value]) => `${key}="${value}"`)
        .join(" ");
      return `<${tag} ${props}/>`;
    })
    .join("");
  return `<div style="width:100%;height:100%;display:grid;place-items:center;background:${CARD};border-radius:50%">
    <svg viewBox="0 0 24 24" width="50%" height="50%" fill="none" stroke="${ORANGE}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>
  </div>`;
}

const browser = await chromium.launch(
  process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY, bypass: "localhost,127.0.0.1" } } : {},
);

/** Renders `html` at `width` x `height` CSS px and `scale` device pixels per px, into the file at `path`. */
async function draw(path, html, { width, height = width, scale = 1, clear = false }) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
  await page.setContent(
    `<!doctype html><html><body style="margin:0;width:${width}px;height:${height}px;background:${clear ? "transparent" : INK}">${html}</body></html>`,
  );
  const png = await page.screenshot({ omitBackground: clear, type: "png" });
  await page.close();
  const url = new URL(path, ROOT);
  await mkdir(new URL(".", url), { recursive: true });
  await writeFile(url, png);
  console.log(`${path} (${Math.round(png.length / 1024)} KB)`);
}

for (const size of [192, 512]) {
  // The favicon's own proportions: a 16/64 corner radius, the ball about two thirds across.
  await draw(`public/icons/icon-${size}.png`, square({ background: gradient, radius: "25%", scale: 0.68 }), {
    width: size,
    clear: true,
  });
  // Launchers cut maskable icons to any shape inside the middle 80%, so the ball stays well within it.
  await draw(`public/icons/maskable-${size}.png`, square({ background: gradient, scale: 0.58 }), { width: size });
}
await draw("src/app/apple-icon.png", square({ background: gradient, scale: 0.62 }), { width: 180 });

const SHORTCUTS = { today: "house", calendar: "calendar-days", salaries: "badge-dollar-sign" };
for (const [name, icon] of Object.entries(SHORTCUTS)) {
  await draw(`public/icons/shortcut-${name}.png`, await shortcut(icon), { width: 96, clear: true });
}

await rm(new URL("public/splash/", ROOT), { recursive: true, force: true });
for (const screen of SPLASH_SCREENS) {
  // The icon at the size iOS shows it on the home screen, a little above the middle like a native launch.
  const icon = square({ background: gradient, radius: "22.5%", scale: 0.62 });
  await draw(
    `public/splash/${screen.file}`,
    `<div style="height:100%;display:grid;place-items:center"><div style="width:96px;height:96px;margin-bottom:4%">${icon}</div></div>`,
    { width: screen.width, height: screen.height, scale: screen.ratio },
  );
}

await browser.close();
