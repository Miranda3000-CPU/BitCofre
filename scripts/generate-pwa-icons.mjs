/**
 * Gera os ícones PNG do PWA a partir da geometria de public/assets/bitcofre-logo.svg.
 *
 * Sem dependências: rasteriza as formas do logo (supersampling + box filter)
 * e codifica PNG com node:zlib. Roda em `predev` e no início do `build`,
 * escrevendo em public/icons/ (ignorado pelo git; o Vite copia para dist/).
 */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');

// Geometria no viewBox 256x256 do logo.
const HEXAGON = [
  [158, 55.5],
  [128, 38],
  [52, 82],
  [52, 174],
  [128, 218],
  [204, 174],
  [204, 96],
];
const BARS = [
  [
    [84, 134],
    [106, 121],
    [106, 169],
    [84, 156],
  ],
  [
    [117, 110],
    [139, 97],
    [139, 182],
    [117, 169],
  ],
  [
    [150, 128],
    [172, 115],
    [172, 169],
    [150, 156],
  ],
];
const KEYSTONE = [
  [150, 84],
  [172, 71],
  [172, 102],
  [150, 115],
];

const hex = (value) => [
  parseInt(value.slice(1, 3), 16),
  parseInt(value.slice(3, 5), 16),
  parseInt(value.slice(5, 7), 16),
];
const lerpColor = (a, b, t) => a.map((channel, i) => channel + (b[i] - channel) * t);

function insidePolygon(x, y, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function distanceToSegment(x, y, [x1, y1], [x2, y2]) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
}

function roundedRectSdf(x, y, size, radius) {
  const half = size / 2;
  const qx = Math.abs(x - half) - (half - radius);
  const qy = Math.abs(y - half) - (half - radius);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius;
}

/** Cor RGBA de um ponto no espaço 256x256 do logo. */
function logoPixel(x, y) {
  if (roundedRectSdf(x, y, 256, 56) > 0) return [0, 0, 0, 0];

  const diagonal = (x + y) / 512;
  let color = lerpColor(hex('#0f172a'), hex('#090d16'), diagonal);
  if (roundedRectSdf(x, y, 248, 52) > 0) color = hex('#1e293b');

  const amber = lerpColor(hex('#fbbf24'), hex('#d97706'), Math.min(1, Math.max(0, (y - 32) / 192)));
  for (let i = 0; i < HEXAGON.length - 1; i++) {
    if (distanceToSegment(x, y, HEXAGON[i], HEXAGON[i + 1]) <= 9) color = amber;
  }
  for (const bar of BARS) {
    if (insidePolygon(x, y, bar)) color = amber;
  }
  if (insidePolygon(x, y, KEYSTONE)) {
    color = lerpColor(hex('#34d399'), hex('#10b981'), Math.min(1, Math.max(0, (y - 68) / 44)));
  }
  return [...color, 255];
}

function render(size, { maskable = false } = {}) {
  const SS = 3;
  const big = size * SS;
  const scale = maskable ? 0.8 : 1;
  const offset = ((1 - scale) / 2) * 256;
  const accumulation = new Float32Array(size * size * 4);

  for (let by = 0; by < big; by++) {
    for (let bx = 0; bx < big; bx++) {
      const lx = ((bx + 0.5) / big) * 256;
      const ly = ((by + 0.5) / big) * 256;
      const px = (lx - offset) / scale;
      const py = (ly - offset) / scale;
      const inLogo = px >= 0 && px < 256 && py >= 0 && py < 256;
      const [r, g, b, a] = inLogo ? logoPixel(px, py) : [0, 0, 0, 0];
      const out = (Math.floor(by / SS) * size + Math.floor(bx / SS)) * 4;
      if (maskable) {
        // Fundo sólido full-bleed: compõe o logo sobre #090d16.
        const bg = hex('#090d16');
        const alpha = a / 255;
        accumulation[out] += (r * alpha + bg[0] * (1 - alpha)) / (SS * SS);
        accumulation[out + 1] += (g * alpha + bg[1] * (1 - alpha)) / (SS * SS);
        accumulation[out + 2] += (b * alpha + bg[2] * (1 - alpha)) / (SS * SS);
        accumulation[out + 3] += 255 / (SS * SS);
      } else {
        accumulation[out] += r / (SS * SS);
        accumulation[out + 1] += g / (SS * SS);
        accumulation[out + 2] += b / (SS * SS);
        accumulation[out + 3] += a / (SS * SS);
      }
    }
  }
  return Uint8ClampedArray.from(accumulation);
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function encodePng(size, pixels) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0; // filtro None
    Buffer.from(pixels.buffer, y * size * 4, size * 4).copy(raw, y * (size * 4 + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync(OUT_DIR, { recursive: true });
const outputs = [
  ['icon-192.png', render(192)],
  ['icon-512.png', render(512)],
  ['icon-maskable-512.png', render(512, { maskable: true })],
  ['apple-touch-icon.png', render(180)],
];
for (const [name, pixels] of outputs) {
  const size = Math.sqrt(pixels.length / 4);
  writeFileSync(path.join(OUT_DIR, name), encodePng(size, pixels));
}
console.log(`Ícones PWA gerados em public/icons/: ${outputs.map(([name]) => name).join(', ')}`);
