/**
 * 生成 11 張圓形佔位人物圖（idol-01.png ~ idol-11.png）到 public/assets/images/
 * 檔名與顏色直接讀取自 src/config/idols.js，避免兩邊設定不一致。
 *
 * 用法：npm run placeholders
 * 之後只要把同名 PNG 覆蓋進 public/assets/images/ 即可換成真實素材。
 */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { IDOLS } from '../src/config/idols.js';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(here, '..', 'public', 'assets', 'images');
mkdirSync(outDir, { recursive: true });

const SIZE = 200;
const TAU = Math.PI * 2;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

function hexToRgb(hex) {
  const h = String(hex).replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = Number.parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function makeCanvas(size) {
  return { size, px: new Float32Array(size * size * 4) };
}

// source-over 混色（顏色為 0..255、alpha 為 0..1）
function blend(cv, x, y, r, g, b, a) {
  if (x < 0 || y < 0 || x >= cv.size || y >= cv.size || a <= 0) return;
  const i = (y * cv.size + x) * 4;
  const dstA = cv.px[i + 3];
  const outA = a + dstA * (1 - a);
  if (outA <= 0) return;
  const inv = 1 / outA;
  cv.px[i] = (r * a + cv.px[i] * dstA * (1 - a)) * inv;
  cv.px[i + 1] = (g * a + cv.px[i + 1] * dstA * (1 - a)) * inv;
  cv.px[i + 2] = (b * a + cv.px[i + 2] * dstA * (1 - a)) * inv;
  cv.px[i + 3] = outA;
}

function fillCircle(cv, cx, cy, radius, rgb, alpha = 1) {
  const x0 = Math.max(0, Math.floor(cx - radius - 1));
  const x1 = Math.min(cv.size - 1, Math.ceil(cx + radius + 1));
  const y0 = Math.max(0, Math.floor(cy - radius - 1));
  const y1 = Math.min(cv.size - 1, Math.ceil(cy + radius + 1));
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      const cov = clamp(radius - d + 0.5, 0, 1) * alpha;
      if (cov > 0) blend(cv, x, y, rgb[0], rgb[1], rgb[2], cov);
    }
  }
}

// 主圓：上方 accent → 下方 color 的漸層，加上高光與白邊
function drawBase(cv, color, accent) {
  const S = cv.size;
  const R = S / 2 - 1;
  const cx = (S - 1) / 2;
  const cy = (S - 1) / 2;
  for (let y = 0; y < S; y += 1) {
    for (let x = 0; x < S; x += 1) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      const cov = clamp(R - d + 0.5, 0, 1);
      if (cov <= 0) continue;
      const t = clamp(((y + 0.5) - (cy - R)) / (2 * R), 0, 1);
      let cr = lerp(accent[0], color[0], t * t);
      let cg = lerp(accent[1], color[1], t * t);
      let cb = lerp(accent[2], color[2], t * t);
      const hl = clamp(1 - d / (R * 0.6), 0, 1) * 0.15;
      cr = lerp(cr, 255, hl);
      cg = lerp(cg, 255, hl);
      cb = lerp(cb, 255, hl);
      const rim = smoothstep(R - 5, R - 1, d) * 0.55;
      cr = lerp(cr, 255, rim);
      cg = lerp(cg, 255, rim);
      cb = lerp(cb, 255, rim);
      blend(cv, x, y, cr, cg, cb, cov);
    }
  }
}

// 一段弧線（用於微笑）
function strokeArc(cv, cx, cy, radius, halfWidth, a0, a1, rgb, alpha = 1) {
  const x0 = Math.max(0, Math.floor(cx - radius - halfWidth - 1));
  const x1 = Math.min(cv.size - 1, Math.ceil(cx + radius + halfWidth + 1));
  const y0 = Math.max(0, Math.floor(cy - radius - halfWidth - 1));
  const y1 = Math.min(cv.size - 1, Math.ceil(cy + radius + halfWidth + 1));
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      const dist = Math.abs(d - radius);
      if (dist > halfWidth + 0.5) continue;
      let ang = Math.atan2(y + 0.5 - cy, x + 0.5 - cx);
      if (ang < 0) ang += TAU;
      if (ang < a0 || ang > a1) continue;
      const cov = clamp(halfWidth + 0.5 - dist, 0, 1) * alpha;
      if (cov > 0) blend(cv, x, y, rgb[0], rgb[1], rgb[2], cov);
    }
  }
}

function drawFace(cv, color, accent) {
  drawBase(cv, color, accent);
  const S = cv.size;
  const R = S / 2 - 1;
  const cx = (S - 1) / 2;
  const cy = (S - 1) / 2;
  const dark = [28, 22, 62];

  fillCircle(cv, cx - R * 0.3, cy - R * 0.1, Math.max(2.5, R * 0.09), dark, 1);
  fillCircle(cv, cx + R * 0.3, cy - R * 0.1, Math.max(2.5, R * 0.09), dark, 1);

  fillCircle(cv, cx - R * 0.52, cy + R * 0.16, Math.max(3, R * 0.1), [255, 120, 160], 0.38);
  fillCircle(cv, cx + R * 0.52, cy + R * 0.16, Math.max(3, R * 0.1), [255, 120, 160], 0.38);

  strokeArc(
    cv,
    cx,
    cy + R * 0.04,
    R * 0.26,
    Math.max(1.5, R * 0.055),
    Math.PI * 0.16,
    Math.PI * 0.84,
    dark,
    0.85,
  );
}

function toUint8(cv) {
  const { size, px } = cv;
  const buf = Buffer.alloc(size * size * 4);
  for (let i = 0; i < size * size; i += 1) {
    buf[i * 4] = Math.round(clamp(px[i * 4], 0, 255));
    buf[i * 4 + 1] = Math.round(clamp(px[i * 4 + 1], 0, 255));
    buf[i * 4 + 2] = Math.round(clamp(px[i * 4 + 2], 0, 255));
    buf[i * 4 + 3] = Math.round(clamp(px[i * 4 + 3], 0, 1) * 255);
  }
  return buf;
}

const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type: RGBA
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0; // filter: none
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

for (const def of IDOLS) {
  const cv = makeCanvas(SIZE);
  drawFace(cv, hexToRgb(def.color), hexToRgb(def.accent || def.color));
  writeFileSync(resolve(outDir, def.file), encodePNG(SIZE, SIZE, toUint8(cv)));
  console.log(`wrote ${def.file}`);
}
console.log(`done → ${outDir}`);
