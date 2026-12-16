// Nebulux in Chrome: makes its icons (from the app's own icon) and packs nebulux-in-chrome/ into public/nebulux-in-chrome.zip,
// which people download in Nebulux Code and which goes to the Chrome Web Store. Run after changing the extension:
//   node scripts/build-chrome.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PNG } from "pngjs";
import { zipSync } from "fflate";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), DIR = path.join(ROOT, "nebulux-in-chrome");
const big = PNG.sync.read(fs.readFileSync(path.join(ROOT, "public/icon-512.png")));
for (const n of [16, 48, 128]) {
  const out = new PNG({ width: n, height: n }), k = big.width / n;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let r = 0, g = 0, b = 0, a = 0, c = 0;
    for (let yy = Math.floor(y * k); yy < Math.floor((y + 1) * k); yy++) for (let xx = Math.floor(x * k); xx < Math.floor((x + 1) * k); xx++) { const i = (yy * big.width + xx) * 4, al = big.data[i + 3]; r += big.data[i] * al; g += big.data[i + 1] * al; b += big.data[i + 2] * al; a += al; c++; }
    const o = (y * n + x) * 4; out.data[o] = a ? r / a : 0; out.data[o + 1] = a ? g / a : 0; out.data[o + 2] = a ? b / a : 0; out.data[o + 3] = a / c;
  }
  fs.writeFileSync(path.join(DIR, `icon${n}.png`), PNG.sync.write(out));
}
const files = {};
for (const f of fs.readdirSync(DIR).sort()) files[`nebulux-in-chrome/${f}`] = [/\.png$/.test(f) ? fs.readFileSync(path.join(DIR, f)) : Buffer.from(fs.readFileSync(path.join(DIR, f), "utf8").replace(/\r\n/g, "\n")), { mtime: new Date("2026-01-01T12:00:00") }];
const zip = zipSync(files, { level: 9 });
fs.writeFileSync(path.join(ROOT, "public/nebulux-in-chrome.zip"), zip);
console.log(`public/nebulux-in-chrome.zip: ${Object.keys(files).length} files, ${Math.round(zip.length / 1024)} KB`);
