// Genera los iconos de iOS (incluidos iPad 152 y 167) desde el pin maestro.
// El binario no viaja en el repo: se genera en cada `npm run build:ios`,
// igual que el favicon web. Fuente: public/apple-touch-icon.png (pin negro
// transparente). Salida: fondo blanco, sin transparencia, pin al 66%.
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = resolve(root, 'public/apple-touch-icon.png');
const outDir = resolve(root, 'ios/App/App/Assets.xcassets/AppIcon.appiconset');
mkdirSync(outDir, { recursive: true });

// Maestro 1024: recorta al pin, escala al 66% y centra sobre blanco.
const pin = await sharp(src).trim().resize({ width: 676 }).png().toBuffer();
const master = await sharp({
  create: { width: 1024, height: 1024, channels: 3, background: '#ffffff' },
})
  .composite([{ input: pin, gravity: 'centre' }])
  .png()
  .toBuffer();

const sizes = [
  ['AppIcon-512@2x.png', 1024],
  ['AppIcon-60@2x.png', 120],
  ['AppIcon-60@3x.png', 180],
  ['AppIcon-76@2x.png', 152],
  ['AppIcon-83.5@2x.png', 167],
  ['AppIcon-40@2x.png', 80],
  ['AppIcon-40@3x.png', 120],
  ['AppIcon-29@2x.png', 58],
  ['AppIcon-29@3x.png', 87],
  ['AppIcon-20@2x.png', 40],
  ['AppIcon-20@3x.png', 60],
];
for (const [name, size] of sizes) {
  await sharp(master).resize(size, size).flatten({ background: '#ffffff' })
    .png().toFile(resolve(outDir, name));
  const meta = await sharp(resolve(outDir, name)).metadata();
  if (meta.width !== size || meta.height !== size || meta.hasAlpha) {
    throw new Error(`${name}: ${meta.width}x${meta.height} alpha=${meta.hasAlpha}`);
  }
}
console.log(`Iconos iOS generados: ${sizes.map(([, s]) => s).join(', ')}`);
