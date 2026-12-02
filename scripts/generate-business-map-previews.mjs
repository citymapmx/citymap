// Generación de las previews del mapa de los negocios (29 nov 2026,
// Jonathan: «Imagen guardada con el emoji encima», «En tandas de 100»).
//
// Por cada negocio con coordenadas: pide UNA imagen a la Static Maps API
// de Google, la convierte a WebP (máx. 1200 px, q82, como las fotos) y
// la guarda en Storage en `media/cityguide/<slug>-map.webp`. La ficha
// del negocio pinta esa imagen guardada; nunca se pide a Google por vista.
//
// Costo: Static Maps 10,000 eventos gratis/mes, luego $2 por cada 1,000.
// Una imagen por negocio, guardada una vez: ~812 negocios en total.
// En tandas de 100 por ejecución (`--batch`, por defecto 100) y con
// manifiesto (`--manifest`): lo ya generado NO se regenera (salvo
// `--force`). Después de cada tanda, verificar el consumo en Google
// Cloud Console antes de seguir.
//
// NO ejecutar la generación masiva antes del 2 dic 2026: Supabase está
// restringido (402 `exceed_egress_quota`) — sin lectura de coordenadas
// ni subida a Storage. Si la lectura devuelve 402, el script lo dice
// claro y se detiene.
//
// Uso:
//   GMAPS_KEY=<llave-del-sitio> \
//   SUPABASE_SERVICE_ROLE_KEY=<service-role> \
//   node scripts/generate-business-map-previews.mjs \
//     --manifest ~/workspace/citymap-preview-mapas/manifest.json
//   # siguiente tanda:
//   node scripts/generate-business-map-previews.mjs --offset 100 --manifest <mismo>
//
// Opciones:
//   --batch N       negocios por ejecución (por defecto 100)
//   --offset N      empezar en el negocio N de la lista de pendientes (por defecto 0)
//   --manifest P    ruta del manifiesto JSON (por defecto ./map-previews-manifest.json)
//   --dry-run       no sube nada ni toca el manifiesto; guarda las imágenes en --out
//   --out DIR       destino del --dry-run (por defecto ./map-previews-dry)
//   --only a,b      solo estos slugs (útil para probar con 2-3 negocios)
//   --force         regenerar aunque ya esté en el manifiesto
//   --input FILE    negocios desde un JSON local [{id,slug,name,lat,lng}] en vez de PostgREST
//
// Variables de entorno:
//   GMAPS_KEY o VITE_GMAPS_KEY   llave de Google Maps del sitio (obligatoria)
//   SUPABASE_URL                 (por defecto la del proyecto)
//   SUPABASE_SERVICE_ROLE_KEY    para subir a Storage (recomendada; la
//                                subida con anon puede fallar por RLS)
//   SUPABASE_ANON_KEY            lectura de PostgREST y respaldo de subida
//
// La Static Maps API SÍ está habilitada para la llave del sitio
// (verificado 29 nov 2026: 200 con PNG 600x300). La Routes API, en
// cambio, NO lo estaba — no confundirlas.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import {
  MAP_PREVIEW_BATCH_SIZE,
  buildStaticMapUrl,
  emptyManifest,
  hasMapCoords,
  isGenerated,
  mapPreviewFileName,
  pendingBusinesses,
  recordFailed,
  recordGenerated,
  sliceBatch,
} from '../src/lib/businessMapPreview.js';

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || 'https://dpkjxhjkzdlkvyotoeai.supabase.co';
const ANON_KEY = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const GMAPS_KEY = process.env.GMAPS_KEY || process.env.VITE_GMAPS_KEY || '';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function parseArgs(argv) {
  const args = { batch: MAP_PREVIEW_BATCH_SIZE, offset: 0, manifest: './map-previews-manifest.json', dryRun: false, out: './map-previews-dry', only: null, force: false, input: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--batch') args.batch = Number(argv[++i]);
    else if (a === '--offset') args.offset = Number(argv[++i]);
    else if (a === '--manifest') args.manifest = argv[++i];
    else if (a === '--dry-run') args.dryRun = true;
    else if (a === '--out') args.out = argv[++i];
    else if (a === '--only') args.only = argv[++i].split(',').map((s) => s.trim()).filter(Boolean);
    else if (a === '--force') args.force = true;
    else if (a === '--input') args.input = argv[++i];
    else if (a === '--help' || a === '-h') { console.log('Uso: node scripts/generate-business-map-previews.mjs [--batch N] [--offset N] [--manifest P] [--dry-run] [--out DIR] [--only a,b] [--force] [--input FILE]'); process.exit(0); }
    else { console.error(`Opción desconocida: ${a}`); process.exit(1); }
  }
  return args;
}

function loadManifest(path) {
  if (!existsSync(path)) return emptyManifest();
  try {
    const raw = JSON.parse(readFileSync(path, 'utf8'));
    return { version: 1, generated: raw.generated || {}, failed: raw.failed || {} };
  } catch (e) {
    console.error(`Manifiesto ilegible en ${path}: ${e.message}`);
    process.exit(1);
  }
}

function saveManifest(path, manifest) {
  mkdirSync(dirname(resolve(path)), { recursive: true });
  writeFileSync(path, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
}

async function fetchAllBusinesses() {
  const all = [];
  let offset = 0;
  const page = 1000;
  for (;;) {
    const url = `${SUPABASE_URL}/rest/v1/businesses?select=id,slug,name,lat,lng&lat=not.is.null&lng=not.is.null&order=slug&limit=${page}&offset=${offset}`;
    const res = await fetch(url, { headers: { apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}` } });
    if (res.status === 402) {
      console.error('Supabase restringido (402 exceed_egress_quota): sin lectura de coordenadas. Reintentar el 2 dic 2026.');
      process.exit(1);
    }
    if (!res.ok) {
      console.error(`No se pudieron leer los negocios (HTTP ${res.status}). Revisa SUPABASE_URL y SUPABASE_ANON_KEY.`);
      process.exit(1);
    }
    const rows = await res.json();
    all.push(...rows);
    if (rows.length < page) break;
    offset += page;
  }
  return all;
}

async function fetchStaticMap(lat, lng, key, attempts = 3) {
  const url = buildStaticMapUrl({ lat, lng, key });
  if (!url) throw new Error('coordenadas o llave inválidas');
  let lastErr = null;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url);
      if (res.status === 429 || res.status >= 500) {
        lastErr = new Error(`Static Maps HTTP ${res.status}`);
        await sleep(1000 * (i + 1));
        continue;
      }
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(`Static Maps HTTP ${res.status}: ${text.slice(0, 200)}`);
      }
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 1000) throw new Error(`imagen sospechosamente pequeña (${buf.length} bytes)`);
      return buf;
    } catch (e) {
      lastErr = e;
      await sleep(1000 * (i + 1));
    }
  }
  throw lastErr || new Error('fallo al pedir la imagen');
}

async function toWebP(pngBuf) {
  let sharp;
  try {
    sharp = (await import('sharp')).default;
  } catch {
    console.error('Falta sharp para convertir a WebP (npm i -D sharp). Sin él no se puede generar el .webp.');
    process.exit(1);
  }
  return sharp(pngBuf).resize(1200, null, { withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
}

async function uploadToStorage(fileName, webpBuf) {
  const token = SERVICE_KEY || ANON_KEY;
  if (!token) throw new Error('falta SUPABASE_SERVICE_ROLE_KEY (o SUPABASE_ANON_KEY) para subir a Storage');
  const endpoint = `${SUPABASE_URL}/storage/v1/object/media/cityguide/${fileName}`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      apikey: ANON_KEY || token,
      'Content-Type': 'image/webp',
      // El caché ya es correcto (2 dic 2026, ficha lenta S5): con GET
      // real sirve `Cache-Control: public, max-age=31536000` y
      // CF-Cache-Status HIT. NO verificar con HEAD (`curl -I`):
      // responde `private, no-cache` y parece bug sin serlo.
      'cache-control': 'max-age=31536000',
      'x-upsert': 'true',
    },
    body: webpBuf,
  });
  if (res.status === 402) throw new Error('Supabase restringido (402): sin subida a Storage. Reintentar el 2 dic 2026.');
  if (!res.ok) throw new Error(`subida a Storage HTTP ${res.status}: ${(await res.text().catch(() => '')).slice(0, 200)}`);
  return `${SUPABASE_URL}/storage/v1/object/public/media/cityguide/${fileName}`;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!GMAPS_KEY) {
    console.error('Falta GMAPS_KEY (o VITE_GMAPS_KEY): la llave de Google Maps del sitio. Sin ella no se puede pedir la imagen.');
    process.exit(1);
  }
  if (!args.dryRun && !SERVICE_KEY && !ANON_KEY) {
    console.error('Falta SUPABASE_SERVICE_ROLE_KEY (o SUPABASE_ANON_KEY) para subir a Storage. Usa --dry-run para probar sin subir.');
    process.exit(1);
  }
  if (args.dryRun) mkdirSync(resolve(args.out), { recursive: true });

  const manifest = args.dryRun ? emptyManifest() : loadManifest(args.manifest);
  let all;
  if (args.input) {
    all = JSON.parse(readFileSync(args.input, 'utf8'));
    if (!Array.isArray(all)) { console.error('--input debe ser un JSON con un arreglo de negocios'); process.exit(1); }
  } else {
    if (!ANON_KEY) { console.error('Falta SUPABASE_ANON_KEY para leer los negocios.'); process.exit(1); }
    all = await fetchAllBusinesses();
  }
  let list = pendingBusinesses(all, manifest, { force: args.force });
  if (args.only) {
    const only = new Set(args.only);
    list = list.filter((b) => only.has(String(b.slug || b.id || '').trim()));
  }
  const batch = sliceBatch(list, args.offset, args.batch);
  console.log(`Negocios con coordenadas: ${all.length}. Pendientes: ${list.length}. Esta tanda (offset ${args.offset}, tamaño ${args.batch}): ${batch.length}.`);

  let ok = 0;
  let failed = 0;
  let skipped = 0;
  let currentManifest = manifest;
  for (const biz of batch) {
    const slug = String(biz.slug || biz.id || '').trim();
    const fileName = mapPreviewFileName(biz);
    if (!slug || !fileName || !hasMapCoords(biz)) { skipped++; continue; }
    try {
      const png = await fetchStaticMap(biz.lat, biz.lng, GMAPS_KEY);
      const webp = await toWebP(png);
      if (args.dryRun) {
        writeFileSync(resolve(args.out, fileName), webp);
        console.log(`[dry-run] ${slug} -> ${args.out}/${fileName} (${webp.length} bytes)`);
      } else {
        const publicUrl = await uploadToStorage(fileName, webp);
        currentManifest = recordGenerated(currentManifest, slug, { file: `cityguide/${fileName}`, url: publicUrl, at: new Date().toISOString(), lat: Number(biz.lat), lng: Number(biz.lng) });
        saveManifest(args.manifest, currentManifest);
        console.log(`[ok] ${slug} -> ${fileName} (${webp.length} bytes)`);
      }
      ok++;
    } catch (e) {
      failed++;
      console.error(`[fallo] ${slug}: ${e.message}`);
      if (!args.dryRun) {
        currentManifest = recordFailed(currentManifest, slug, e.message);
        saveManifest(args.manifest, currentManifest);
      }
    }
    await sleep(250);
  }

  console.log(`\nTanda terminada: ${ok} generadas, ${failed} fallidas, ${skipped} sin datos.`);
  if (!args.dryRun) {
    console.log(`Manifiesto: ${args.manifest} (${Object.keys(currentManifest.generated).length} generadas en total).`);
    console.log('Verifica el consumo en Google Cloud Console antes de la siguiente tanda.');
    const nextOffset = args.offset + batch.length;
    if (nextOffset < list.length) {
      console.log(`Siguiente tanda: node scripts/generate-business-map-previews.mjs --offset ${nextOffset} --manifest ${args.manifest}`);
    } else {
      console.log('No quedan pendientes en esta lista.');
    }
  }
  if (failed > 0) process.exit(2);
}

// Solo corre cuando se ejecuta directo, no al importarlo (las pruebas lo
// importan para sus helpers a través de src/lib, nunca este archivo).
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((e) => { console.error(e); process.exit(1); });
}

export { parseArgs, loadManifest, saveManifest, fetchStaticMap, toWebP, uploadToStorage };
