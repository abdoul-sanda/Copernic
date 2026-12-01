import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const desktopDir = path.dirname(__filename);
const repoRoot = path.resolve(desktopDir, '..');
const assetsDir = path.join(desktopDir, 'assets');
const publicDir = path.join(repoRoot, 'public');

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePngRgba(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

/**
 * Generates an unmistakable Copernic AI Particle Orb icon (black deep-space disc,
 * cyan-electric and violet particle lattice rings, bright luminous core).
 */
function renderCopernicOrbRgba(size) {
  const buf = Buffer.alloc(size * size * 4);
  const half = size / 2;
  const radius = size * 0.46;

  // Background rounded-square / circular deep space dark badge
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5 - half) / radius;
      const dy = (y + 0.5 - half) / radius;
      const d = Math.sqrt(dx * dx + dy * dy);
      const idx = (y * size + x) * 4;

      if (d > 1.04) {
        buf[idx] = 0;
        buf[idx + 1] = 0;
        buf[idx + 2] = 0;
        buf[idx + 3] = 0;
        continue;
      }

      const edgeAlpha = d > 0.96 ? Math.max(0, 1 - (d - 0.96) / 0.08) : 1;

      // Deep dark metallic obsidian base with subtle radial cyan/indigo ambient glow
      const ambient = Math.exp(-d * d * 2.4);
      let r = 6 + ambient * 14;
      let g = 10 + ambient * 34;
      let b = 20 + ambient * 64;

      // Outer spectral ring
      const outerRing = Math.exp(-Math.pow((d - 0.80) / 0.045, 2));
      const angle = Math.atan2(dy, dx);
      const spectralMix = 0.5 + 0.5 * Math.sin(angle * 2 + 0.8);
      r += outerRing * (30 + spectralMix * 95);
      g += outerRing * (185 - spectralMix * 55);
      b += outerRing * 245;

      // Inner orbital cyan ring (tilted illusion)
      const tx = dx * 0.86 + dy * 0.5;
      const ty = (-dx * 0.5 + dy * 0.86) * 2.15;
      const orbitDist = Math.sqrt(tx * tx + ty * ty);
      const orbitRing = Math.exp(-Math.pow((orbitDist - 0.62) / 0.055, 2));
      r += orbitRing * 50;
      g += orbitRing * 225;
      b += orbitRing * 255;

      // Glowing neural core
      const coreGlow = Math.exp(-d * d * 12.0);
      r += coreGlow * 140;
      g += coreGlow * 235;
      b += coreGlow * 255;

      buf[idx] = Math.min(255, Math.round(r));
      buf[idx + 1] = Math.min(255, Math.round(g));
      buf[idx + 2] = Math.min(255, Math.round(b));
      buf[idx + 3] = Math.min(255, Math.round(edgeAlpha * 255));
    }
  }

  // Particle lattice dots on the Fibonacci sphere projection
  const count = Math.max(48, Math.round(size * 0.65));
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const py = 1 - (i / (count - 1)) * 2;
    const rSphere = Math.sqrt(Math.max(0, 1 - py * py));
    const theta = goldenAngle * i;
    const px = Math.cos(theta) * rSphere;
    const pz = Math.sin(theta) * rSphere;
    if (pz < -0.15) continue;

    const sx = Math.round(half + px * radius * 0.66);
    const sy = Math.round(half + py * radius * 0.66);
    const dotR = size >= 128 ? 2 : 1;
    const brightness = 0.55 + 0.45 * ((pz + 1) / 2);

    for (let oy = -dotR; oy <= dotR; oy++) {
      for (let ox = -dotR; ox <= dotR; ox++) {
        if (ox * ox + oy * oy > dotR * dotR + 0.4) continue;
        const ix = sx + ox;
        const iy = sy + oy;
        if (ix < 0 || iy < 0 || ix >= size || iy >= size) continue;
        const idx = (iy * size + ix) * 4;
        if (buf[idx + 3] === 0) continue;
        const isViolet = i % 5 === 0;
        const addR = isViolet ? 165 * brightness : 90 * brightness;
        const addG = isViolet ? 120 * brightness : 240 * brightness;
        const addB = 255 * brightness;
        buf[idx] = Math.min(255, Math.round(buf[idx] * 0.35 + addR));
        buf[idx + 1] = Math.min(255, Math.round(buf[idx + 1] * 0.35 + addG));
        buf[idx + 2] = Math.min(255, Math.round(buf[idx + 2] * 0.35 + addB));
      }
    }
  }

  return buf;
}

function encodeBmpDibEntry(size, rgba) {
  // Windows ICO 32bpp DIB header (BITMAPINFOHEADER = 40 bytes) + BGRA bottom-up pixels + 1bpp AND mask
  const header = Buffer.alloc(40);
  header.writeUInt32LE(40, 0); // biSize
  header.writeInt32LE(size, 4); // biWidth
  header.writeInt32LE(size * 2, 8); // biHeight (image + AND mask)
  header.writeUInt16LE(1, 12); // biPlanes
  header.writeUInt16LE(32, 14); // biBitCount
  header.writeUInt32LE(0, 16); // biCompression = BI_RGB
  header.writeUInt32LE(size * size * 4, 20); // biSizeImage

  const pixels = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    const srcY = size - 1 - y; // bottom-up
    for (let x = 0; x < size; x++) {
      const s = (srcY * size + x) * 4;
      const d = (y * size + x) * 4;
      pixels[d] = rgba[s + 2]; // B
      pixels[d + 1] = rgba[s + 1]; // G
      pixels[d + 2] = rgba[s]; // R
      pixels[d + 3] = rgba[s + 3]; // A
    }
  }

  const maskRowStride = Math.ceil(size / 32) * 4;
  const andMask = Buffer.alloc(maskRowStride * size);
  for (let y = 0; y < size; y++) {
    const srcY = size - 1 - y;
    for (let x = 0; x < size; x++) {
      const alpha = rgba[(srcY * size + x) * 4 + 3];
      if (alpha < 128) {
        andMask[y * maskRowStride + (x >> 3)] |= 0x80 >> (x & 7);
      }
    }
  }

  return Buffer.concat([header, pixels, andMask]);
}

function buildIcoFile(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type = 1 (ICO)
  header.writeUInt16LE(entries.length, 4);

  const dirEntries = [];
  let offset = 6 + entries.length * 16;

  for (const e of entries) {
    const entry = Buffer.alloc(16);
    entry[0] = e.size >= 256 ? 0 : e.size;
    entry[1] = e.size >= 256 ? 0 : e.size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(e.data.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += e.data.length;
  }

  return Buffer.concat([header, ...dirEntries, ...entries.map((e) => e.data)]);
}

fs.mkdirSync(assetsDir, { recursive: true });
fs.mkdirSync(publicDir, { recursive: true });

const rgba256 = renderCopernicOrbRgba(256);
const png256 = encodePngRgba(256, 256, rgba256);

fs.writeFileSync(path.join(assetsDir, 'icon.png'), png256);
fs.writeFileSync(path.join(publicDir, 'copernic-icon.png'), png256);
fs.writeFileSync(path.join(publicDir, 'leonardo-icon.png'), png256);

const icoSizes = [16, 32, 48];
const icoEntries = icoSizes.map((size) => ({
  size,
  data: encodeBmpDibEntry(size, renderCopernicOrbRgba(size)),
}));
icoEntries.push({ size: 256, data: png256 });

const icoBuffer = buildIcoFile(icoEntries);
fs.writeFileSync(path.join(assetsDir, 'icon.ico'), icoBuffer);

console.log('[desktop-hud] Icônes officielles Leonardo générées : assets/icon.png, assets/icon.ico, public/leonardo-icon.png');
