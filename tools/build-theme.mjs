#!/usr/bin/env node
// Builds a copy of the app with a different theme, e.g. for the native iPad app:
//   node tools/build-theme.mjs blue-line-soundboard      -> dist/blue-line-soundboard/
//   node tools/build-theme.mjs blue-line-soundboard www  -> www/  (Capacitor's webDir)
//   node tools/build-theme.mjs --check                   -> checks index.html still matches themes/flames
//
// The repo root IS the Flames build: GitHub Pages serves it as-is, no build step.
// Every theme-specific piece lives in themes/<name>/:
//   theme.css             colors (CSS variables used by index.html)
//   theme.json            names and text (page title, home-screen name, logo alt text, two-part wordmark, browser bar color)
//   manifest.webmanifest  install name and icons
//   logo.png, icon-180/192/512.png (and optionally icon-1024.png, the App Store master)
// This script copies the app, points index.html and sw.js at themes/<name>/ instead of
// themes/flames/, swaps the text from theme.json, and only includes that one theme's folder.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT = "flames";
const readJson = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const themeDir = (name) => path.join(root, "themes", name);
const base = readJson(path.join(themeDir(DEFAULT), "theme.json"));

// The exact strings in index.html that come from the default theme.
const htmlParts = (t) => ({
  title: `<title>${t.title}</title>`,
  homeScreenTitle: `<meta name="apple-mobile-web-app-title" content="${t.homeScreenTitle}">`,
  themeColor: `<meta name="theme-color" content="${t.themeColor}">`,
  logoAlt: `alt="${t.logoAlt}"`,
  // The heading on the setup screen and the header title; the second word is in the accent color.
  wordmarkHero: `<h1>${t.wordmark[0]} <span>${t.wordmark[1]}</span></h1>`,
  wordmarkTitle: `<div class="title">${t.wordmark[0]} <span>${t.wordmark[1]}</span></div>`,
});

function swap(text, file, from, to) {
  if (!text.includes(from)) throw new Error(`${file}: expected to find ${from} (did index.html drift from themes/${DEFAULT}/theme.json?)`);
  return text.split(from).join(to);
}

function check() {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  for (const s of Object.values(htmlParts(base))) swap(html, "index.html", s, s);
  swap(html, "index.html", `themes/${DEFAULT}/`, "");
  swap(fs.readFileSync(path.join(root, "sw.js"), "utf8"), "sw.js", `themes/${DEFAULT}/`, "");
  console.log(`index.html and sw.js match themes/${DEFAULT}.`);
}

function build(name, out) {
  if (!fs.existsSync(path.join(themeDir(name), "theme.json"))) throw new Error(`No theme at themes/${name}/`);
  const theme = readJson(path.join(themeDir(name), "theme.json"));
  out = path.resolve(root, out || path.join("dist", name));
  if (out === root) throw new Error("Refusing to build over the repo root.");
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });

  for (const f of ["app.js", "songs.js", ".nojekyll"]) fs.copyFileSync(path.join(root, f), path.join(out, f));
  fs.cpSync(path.join(root, "fonts"), path.join(out, "fonts"), { recursive: true });
  // icon-1024.png is the App Store master for Xcode, not something the web app loads.
  fs.cpSync(themeDir(name), path.join(out, "themes", name), { recursive: true, filter: (f) => path.basename(f) !== "icon-1024.png" });

  let html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const from = htmlParts(base), to = htmlParts(theme);
  for (const k of Object.keys(from)) html = swap(html, "index.html", from[k], to[k]);
  html = swap(html, "index.html", `themes/${DEFAULT}/`, `themes/${name}/`);
  fs.writeFileSync(path.join(out, "index.html"), html);

  const sw = swap(fs.readFileSync(path.join(root, "sw.js"), "utf8"), "sw.js", `themes/${DEFAULT}/`, `themes/${name}/`);
  fs.writeFileSync(path.join(out, "sw.js"), sw);
  console.log(`Built theme "${name}" into ${path.relative(root, out) || "."}/`);
}

const [arg, out] = process.argv.slice(2);
if (!arg) { console.error("Usage: node tools/build-theme.mjs <theme> [outDir] | --check"); process.exit(1); }
if (arg === "--check") check(); else build(arg, out);
