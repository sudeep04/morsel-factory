// Generates PWA icons from an inline SVG using sharp.
// Run: node scripts/icons.mjs
import sharp from "sharp";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const OUT = fileURLToPath(new URL("../public/icons/", import.meta.url));
mkdirSync(OUT, { recursive: true });

// Morsel mark: cream calorie ring with a gap, apricot dot, on warm espresso.
function svg(size, pad = 0) {
  const s = size;
  const c = s / 2;
  const r = s * 0.3 * (1 - pad);
  const stroke = s * 0.088 * (1 - pad);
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
