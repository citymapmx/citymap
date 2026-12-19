// Favicon en Google + imágenes indexables (18 dic 2026): Googlebot
// recibe el HTML prerenderizado de api/og.js (middleware), no
// index.html. Sin link rel="icon" ahí, Google mostraba el globo
// genérico junto a citymap.mx aunque el icono 192x192 existía.
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';

const og = readFileSync(new URL('../../api/og.js', import.meta.url), 'utf8');
const index = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const sitemap = readFileSync(new URL('../../api/sitemap.xml.js', import.meta.url), 'utf8');

describe('favicon que ve Googlebot', () => {
  it('og.js declara el pin 192x192 y el favicon.ico de respaldo', () => {
    expect(og).toContain('rel="icon" type="image/png" sizes="192x192" href="/favicon-192.png"');
    expect(og).toContain('href="/favicon.ico"');
    // Todas las plantillas de página (5) más el 404 lo incluyen.
    expect(og.match(/\$\{FAVICON_LINKS\}/g).length).toBeGreaterThanOrEqual(6);
  });

  it('index.html declara lo mismo para navegadores', () => {
    expect(index).toContain('href="/favicon-192.png"');
    expect(index).toContain('href="/favicon.ico"');
  });

  it('existe icon-192.png y el build genera favicon.ico', () => {
    expect(existsSync(new URL('../../public/icon-192.png', import.meta.url))).toBe(true);
    expect(existsSync(new URL('../../scripts/generate-favicon.mjs', import.meta.url))).toBe(true);
    const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
    expect(pkg.scripts.build).toContain('generate-favicon.mjs');
  });
});

describe('imágenes indexables', () => {
  it('el sitemap declara imágenes de negocios, eventos y experiencias', () => {
    expect(sitemap).toContain('xmlns:image=');
    expect(sitemap).toContain('[business.logo_url, ...photos]');
    expect(sitemap).toContain('[event.img_url || event.img]');
    expect(sitemap).toContain('asArray(experience.gallery)');
  });

  it('la portada y las páginas de ciudad declaran imagen en el sitemap', () => {
    expect(sitemap).toContain('/og-image.png');
    expect(sitemap).toContain('city.bg_image ? [city.bg_image] : []');
  });

  it('el prerender incluye fotos con alt y og:image', () => {
    expect(og).toContain('property="og:image"');
    expect(og).toContain('alt="Foto de ${name}"');
  });
});
