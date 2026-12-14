// Writes the app icons as PNGs (Penny the pig on a mint square), using only Node built-ins.
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const BG = [0xbd, 0xee, 0xdd]; // mint
const PIG = [0xff, 0xa3, 0xc8];
const SNOUT = [0xf0, 0x6a, 0xa6];
const INK = [0x26, 0x1a, 0x3d];
const WHITE = [0xff, 0xff, 0xff];
const BLUSH = [0xff, 0x6f, 0xa8];
const GOLD = [0xff, 0xc9, 0x3c];

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
};

function segDist(px, py, [ax, ay], [bx, by]) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}
function inTri(x, y, tri) {
  const side = (a, b) => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
  const s = [side(tri[0], tri[1]), side(tri[1], tri[2]), side(tri[2], tri[0])];
  return s.every((v) => v >= 0) || s.every((v) => v <= 0);
}
const ell = (x, y, cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;

const EARS = [
  [[-0.29, -0.1], [-0.25, -0.37], [-0.07, -0.25]],
  [[0.29, -0.1], [0.25, -0.37], [0.07, -0.25]],
];
const HEAD = { cx: 0, cy: 0.05, r: 0.3 };
const LINE = 0.028;

function colorAt(x, y) {
  const dHead = Math.hypot(x - HEAD.cx, y - HEAD.cy);
  if (dHead <= HEAD.r) {
    // Inside the head: features first.
    if (Math.abs(x) <= 0.09 && y >= -0.215 && y <= -0.18) return INK; // coin slot
    if (Math.hypot(x + 0.12, y + 0.03) < 0.036 || Math.hypot(x - 0.12, y + 0.03) < 0.036) {
      if (Math.hypot(x + 0.108, y + 0.042) < 0.012 || Math.hypot(x - 0.132, y + 0.042) < 0.012) return WHITE;
      return INK;
    }
    const sn = ell(x, y, 0, 0.11, 0.125, 0.085);
    if (sn <= 1) {
      if (ell(x, y, -0.045, 0.11, 0.018, 0.03) <= 1 || ell(x, y, 0.045, 0.11, 0.018, 0.03) <= 1) return INK;
      if (ell(x, y, 0, 0.11, 0.125 - LINE * 0.8, 0.085 - LINE * 0.8) > 1) return INK;
      return SNOUT;
    }
    if (ell(x, y, -0.2, 0.09, 0.05, 0.03) <= 1 || ell(x, y, 0.2, 0.09, 0.05, 0.03) <= 1) return BLUSH;
    const d = Math.hypot(x, y - 0.2);
    if (y > 0.225 && d > 0.05 && d < 0.068) return INK; // smile
    if (dHead > HEAD.r - LINE) return INK;
    return PIG;
  }
  for (const ear of EARS) {
    if (inTri(x, y, ear)) {
      const edge = Math.min(segDist(x, y, ear[0], ear[1]), segDist(x, y, ear[1], ear[2]), segDist(x, y, ear[2], ear[0]));
      return edge < LINE * 0.9 ? INK : PIG;
    }
  }
  // Coin falling into the slot.
  if (Math.hypot(x, y + 0.31) < 0.06) return Math.hypot(x, y + 0.31) > 0.06 - LINE * 0.8 ? INK : GOLD;
  return BG;
}

function png(size) {
  const raw = Buffer.alloc(size * (size * 3 + 1));
  const S = 4; // supersampling per axis
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const acc = [0, 0, 0];
      for (let sy = 0; sy < S; sy++)
        for (let sx = 0; sx < S; sx++) {
          // Scale 0.85 keeps Penny inside the maskable safe zone.
          const u = ((x + (sx + 0.5) / S) / size - 0.5) / 0.85;
          const v = ((y + (sy + 0.5) / S) / size - 0.5) / 0.85;
          const c = colorAt(u, v);
          for (let i = 0; i < 3; i++) acc[i] += c[i];
        }
      const o = y * (size * 3 + 1) + 1 + x * 3;
      for (let i = 0; i < 3; i++) raw[o + i] = Math.round(acc[i] / (S * S));
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync('public/icons', { recursive: true });
writeFileSync('public/icons/icon-192.png', png(192));
writeFileSync('public/icons/icon-512.png', png(512));
writeFileSync('public/icons/apple-touch-icon.png', png(180));
