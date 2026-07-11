// Generates PWA icons + favicon.ico from an inline SVG using sharp.
// Run: node scripts/icons.mjs
import sharp from "sharp";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const OUT = fileURLToPath(new URL("../public/icons/", import.meta.url));
const FAVICON = fileURLToPath(new URL("../src/app/favicon.ico", import.meta.url));
mkdirSync(OUT, { recursive: true });

// Morsel mark: cream calorie ring with a gap, apricot dot, on warm espresso.
// `boost` thickens the ring so it stays legible at favicon sizes.
function svg(size, pad = 0, boost = 1) {
  const s = size;
  const c = s / 2;
  const r = s * 0.3 * (1 - pad);
  const stroke = s * 0.088 * (1 - pad) * boost;
  const dotR = stroke * 0.62;
  // ring with a 52° gap at the top-right (gap centered at -38°)
  const gapDeg = 52;
  const startDeg = -38 + gapDeg / 2;
  const endDeg = -38 - gapDeg / 2 + 360;
  const rad = (d) => (d * Math.PI) / 180;
  const x1 = c + r * Math.cos(rad(startDeg));
  const y1 = c + r * Math.sin(rad(startDeg));
  const x2 = c + r * Math.cos(rad(endDeg));
  const y2 = c + r * Math.sin(rad(endDeg));
  const dotX = c + r * Math.cos(rad(-38));
  const dotY = c + r * Math.sin(rad(-38));
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}">
  <defs>
    <radialGradient id="glow" cx="50%" cy="18%" r="80%">
      <stop offset="0%" stop-color="#2a2013"/>
      <stop offset="100%" stop-color="#0f0c08"/>
    </radialGradient>
  </defs>
  <rect width="${s}" height="${s}" fill="url(#glow)"/>
  <path d="M ${x1} ${y1} A ${r} ${r} 0 1 1 ${x2} ${y2}"
        fill="none" stroke="#f4ecdd" stroke-width="${stroke}" stroke-linecap="round"/>
  <circle cx="${dotX}" cy="${dotY}" r="${dotR}" fill="#ffb27d"/>
</svg>`);
}

const jobs = [
  ["icon-192.png", 192, 0],
  ["icon-512.png", 512, 0],
  ["icon-512-maskable.png", 512, 0.22], // extra padding inside the safe zone
  ["apple-touch-icon.png", 180, 0],
];

for (const [name, size, pad] of jobs) {
  await sharp(svg(size, pad)).png().toFile(`${OUT}${name}`);
  console.log("wrote", name);
}

// favicon.ico with PNG-encoded 16/32/48 entries (valid ICO for sizes <= 256)
const faviconSizes = [16, 32, 48];
const pngs = await Promise.all(
  faviconSizes.map((s) => sharp(svg(s, 0, 1.5)).png().toBuffer()),
);
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0); // reserved
header.writeUInt16LE(1, 2); // type: icon
header.writeUInt16LE(pngs.length, 4);
let offset = 6 + 16 * pngs.length;
const entries = [];
pngs.forEach((png, i) => {
  const e = Buffer.alloc(16);
  e.writeUInt8(faviconSizes[i] === 256 ? 0 : faviconSizes[i], 0); // width
  e.writeUInt8(faviconSizes[i] === 256 ? 0 : faviconSizes[i], 1); // height
  e.writeUInt16LE(1, 4); // planes
  e.writeUInt16LE(32, 6); // bpp
  e.writeUInt32LE(png.length, 8);
  e.writeUInt32LE(offset, 12);
  offset += png.length;
  entries.push(e);
});
writeFileSync(FAVICON, Buffer.concat([header, ...entries, ...pngs]));
console.log("wrote favicon.ico");
