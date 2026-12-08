// Draws the web app's icons: a football on the centre circle.
//
//   npm run build:icons
//
// Output:
//   public/icons/*.png   home-screen icons (iPhone, Android)
//   assets/favicon.png   browser tab icon
import { mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const icons = join(root, 'public', 'icons');

/** Points of a regular pentagon, as an SVG points list. `turn` in degrees; 0 points up. */
const pentagon = (cx, cy, r, turn) =>
  Array.from({ length: 5 }, (_, i) => {
    const a = ((turn - 90 + i * 72) * Math.PI) / 180;
    return `${cx + r * Math.cos(a)},${cy + r * Math.sin(a)}`;
  }).join(' ');

/** A football of radius `r` centred on the origin. */
function ball(r) {
  const spokes = Array.from({ length: 5 }, (_, i) => {
    const a = ((i * 72 - 90) * Math.PI) / 180;
    const [x, y] = [Math.cos(a), Math.sin(a)];
    const edge = 1.03 * r;
    return `
      <line x1="${x * 0.3 * r}" y1="${y * 0.3 * r}" x2="${x * 0.8 * r}" y2="${y * 0.8 * r}" />
      <polygon points="${pentagon(x * edge, y * edge, 0.31 * r, i * 72 + 180)}" />`;
  }).join('');
  return `
    <clipPath id="ball"><circle r="${r}" /></clipPath>
    <ellipse cx="${0.05 * r}" cy="${0.12 * r}" rx="${1.03 * r}" ry="${1.03 * r}" fill="#000" opacity="0.28" />
    <circle r="${r}" fill="#fff" />
    <g clip-path="url(#ball)" fill="#10261a" stroke="#10261a" stroke-width="${0.06 * r}" stroke-linejoin="round">
      <polygon points="${pentagon(0, 0, 0.3 * r, 0)}" />${spokes}
    </g>
    <circle r="${r}" fill="none" stroke="#10261a" stroke-width="${0.06 * r}" />`;
}

/** `zoom` shrinks the drawing: Android crops "maskable" icons to a circle. */
function icon(zoom = 1) {
  const stripes = Array.from(
    { length: 6 },
    (_, i) => `<rect x="${-512 + (i * 1024) / 6}" y="-512" width="172" height="1024" fill="${i % 2 ? '#2f8f46' : '#29823f'}" />`,
  ).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-512 -512 1024 1024" width="1024" height="1024">
    ${stripes}
    <g transform="scale(${zoom})">
      <g fill="none" stroke="#fff" stroke-opacity="0.82" stroke-width="26">
        <line x1="0" y1="-1024" x2="0" y2="1024" /><circle r="405" />
      </g>
      ${ball(285)}
    </g>
  </svg>`;
}

const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-110 -110 220 220" width="1024" height="1024">${ball(100)}</svg>`;

const save = (svg, size, file) => sharp(Buffer.from(svg)).resize(size, size).png().toFile(file);

await mkdir(icons, { recursive: true });
await save(icon(), 180, join(icons, 'apple-touch-icon.png'));
await save(icon(), 192, join(icons, 'icon-192.png'));
await save(icon(), 512, join(icons, 'icon-512.png'));
await save(icon(0.8), 512, join(icons, 'icon-maskable-512.png'));
await save(favicon, 48, join(root, 'assets', 'favicon.png'));
