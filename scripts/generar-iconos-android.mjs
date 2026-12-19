// Genera los iconos de Android igual al de iOS (PR #825): pin negro
// sobre fondo blanco, desde el mismo pin maestro public/apple-touch-icon.png,
// sin deformar. El binario no viaja en el repo: se genera en cada
// `npm run build:android`, igual que iOS y el favicon web.
// También deja el PNG 512x512 para la ficha de Play Store en
// android/play-store-icon-512.png.
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = resolve(root, 'public/apple-touch-icon.png');
const resDir = resolve(root, 'android/app/src/main/res');

// Pin recortado, proporción original intacta (376x483).
const pinTrim = await sharp(src).trim().png().toBuffer();

// Maestro cuadrado estilo iOS: pin al 66% de ancho centrado sobre blanco.
async function master(size, pinWidthRatio, background) {
  const pin = await sharp(pinTrim)
    .resize({ width: Math.round(size * pinWidthRatio) })
    .png()
    .toBuffer();
  return sharp({
    create: { width: size, height: size, channels: 4, background },
  })
    .composite([{ input: pin, gravity: 'centre' }])
    .png()
    .toBuffer();
}

async function writeIcon(buffer, file, size) {
  mkdirSync(dirname(file), { recursive: true });
  await sharp(buffer).png().toFile(file);
  const meta = await sharp(file).metadata();
  if (meta.width !== size || meta.height !== size) {
    throw new Error(`${file}: ${meta.width}x${meta.height}, esperado ${size}x${size}`);
  }
}

// Densidades: [carpeta, legacy, capa adaptativa]
const densities = [
  ['mipmap-ldpi', 36, 81],
  ['mipmap-mdpi', 48, 108],
  ['mipmap-hdpi', 72, 162],
  ['mipmap-xhdpi', 96, 216],
  ['mipmap-xxhdpi', 144, 324],
  ['mipmap-xxxhdpi', 192, 432],
];

for (const [folder, legacy, layer] of densities) {
  const dir = resolve(resDir, folder);
  // Legacy cuadrado: idéntico al icono iOS.
  await writeIcon(await master(legacy, 0.66, '#ffffff'), resolve(dir, 'ic_launcher.png'), legacy);
  // Legacy redondo: círculo blanco, pin más chico para no tocar el borde.
  const circle = Buffer.from(
    `<svg width="${legacy}" height="${legacy}"><circle cx="${legacy / 2}" cy="${legacy / 2}" r="${legacy / 2}" fill="#fff"/></svg>`,
  );
  const round = await sharp(await master(legacy, 0.5, { r: 0, g: 0, b: 0, alpha: 0 }))
    .composite([{ input: circle, blend: 'dest-over' }])
    .png()
    .toBuffer();
  await writeIcon(round, resolve(dir, 'ic_launcher_round.png'), legacy);
  // Adaptativo: fondo blanco sólido; primer plano transparente con el pin
  // al 50% de la capa (con el inset de 16.7% del XML queda dentro de la
  // zona segura y no se recorta con ninguna máscara).
  await writeIcon(
    await sharp({ create: { width: layer, height: layer, channels: 4, background: '#ffffff' } }).png().toBuffer(),
    resolve(dir, 'ic_launcher_background.png'),
    layer,
  );
  await writeIcon(
    await master(layer, 0.5, { r: 0, g: 0, b: 0, alpha: 0 }),
    resolve(dir, 'ic_launcher_foreground.png'),
    layer,
  );
}

// Ficha de Play Store: 512x512, mismo diseño iOS, sin transparencia.
const playIcon = resolve(root, 'android/play-store-icon-512.png');
await writeIcon(
  await sharp(await master(512, 0.66, '#ffffff')).flatten({ background: '#ffffff' }).png().toBuffer(),
  playIcon,
  512,
);
const playMeta = await sharp(playIcon).metadata();
if (playMeta.hasAlpha) throw new Error('play-store-icon-512.png no debe tener transparencia');
console.log('Iconos Android generados (pin negro sobre blanco) + android/play-store-icon-512.png');
