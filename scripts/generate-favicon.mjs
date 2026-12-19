// Genera dist/favicon-192.png y dist/favicon.ico (18 dic 2026).
// Jonathan quiere en Google el logotipo de la app: pin negro sobre
// fondo blanco redondeado. Los iconos del repo (icon-192.png) son el
// pin con fondo transparente, así que aquí se compone el pin oficial
// sobre blanco redondeado, sin deformarlo, en 192x192 (cuadrado,
// múltiplo de 48, el tamaño que Google pide/recomienda) y el .ico de
// respaldo en la raíz con ese mismo PNG incrustado.
// Se genera en el build porque el binario no viaja en el repo; sin
// dependencias: decodifica el PNG RGBA de icon-192 con zlib de Node.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { inflateSync, deflateSync } from 'node:zlib';

function decodePngRgba(buf) {
  let off = 8, width = 0, height = 0, bitDepth = 0, colorType = 0;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4);
      bitDepth = data[8]; colorType = data[9];
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    off += 12 + len;
  }
  if (bitDepth !== 8 || colorType !== 6) throw new Error(`PNG no RGBA8: depth=${bitDepth} type=${colorType}`);
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * 4;
  const out = Buffer.alloc(stride * height);
  let p = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[p++];
    const row = raw.subarray(p, p + stride); p += stride;
    const prev = y > 0 ? out.subarray((y - 1) * stride, y * stride) : null;
    const cur = out.subarray(y * stride, (y + 1) * stride);
    for (let i = 0; i < stride; i++) {
      const a = i >= 4 ? cur[i - 4] : 0;
      const b = prev ? prev[i] : 0;
      const c = prev && i >= 4 ? prev[i - 4] : 0;
      let v = row[i];
      if (filter === 1) v = (v + a) & 255;
      else if (filter === 2) v = (v + b) & 255;
      else if (filter === 3) v = (v + ((a + b) >> 1)) & 255;
      else if (filter === 4) {
        const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
        v = (v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255;
      }
      cur[i] = v;
    }
  }
  return { width, height, rgba: out };
}

const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function encodePngRgba(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// Pin oficial sobre fondo blanco redondeado (radio ~22%, como el
// icono de la app que mandó Jonathan), esquinas transparentes.
const { width, height, rgba } = decodePngRgba(readFileSync(new URL('../public/icon-192.png', import.meta.url)));
const radius = Math.round(width * 0.22);
const composed = Buffer.alloc(rgba.length);
for (let y = 0; y < height; y++) {
  for (let x = 0; x < width; x++) {
    const dx = Math.max(radius - x, x - (width - 1 - radius), 0);
    const dy = Math.max(radius - y, y - (height - 1 - radius), 0);
    const inside = dx * dx + dy * dy <= radius * radius;
    const i = (y * width + x) * 4;
    if (!inside) continue; // transparente fuera del redondeado
    const a = rgba[i + 3] / 255;
    composed[i] = Math.round(rgba[i] * a + 255 * (1 - a));
    composed[i + 1] = Math.round(rgba[i + 1] * a + 255 * (1 - a));
    composed[i + 2] = Math.round(rgba[i + 2] * a + 255 * (1 - a));
    composed[i + 3] = 255;
  }
}
const png = encodePngRgba(width, height, composed);

if (!existsSync(new URL('../dist', import.meta.url))) {
  console.error('dist/ no existe: corre vite build antes de generar el favicon');
  process.exit(1);
}
writeFileSync(new URL('../dist/favicon-192.png', import.meta.url), png);

// ICO con PNG incrustado (válido desde Windows Vista), mismo logotipo.
const header = Buffer.alloc(6);
header.writeUInt16LE(1, 2); header.writeUInt16LE(1, 4);
const entry = Buffer.alloc(16);
entry[0] = width; entry[1] = height;
entry.writeUInt16LE(1, 4); entry.writeUInt16LE(32, 6);
entry.writeUInt32LE(png.length, 8);
entry.writeUInt32LE(6 + 16, 12);
writeFileSync(new URL('../dist/favicon.ico', import.meta.url), Buffer.concat([header, entry, png]));
console.log(`favicon-192.png y favicon.ico generados (${png.length} bytes, pin sobre blanco redondeado ${width}x${height})`);
