import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { BLOG_CONTENT_LAYOUT_CSS } from '../lib/blogContentCss.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const viewer = read('../components/ExperienceViewer.jsx');
const editor = read('../components/admin/RichTextEditor.jsx');

// Captura de Jonathan (12 dic 2026, Safari iPhone): el artículo de las
// rutas nocturnas se salía de la pantalla. La descripción trae <img>
// sueltas de 1170 px y solo las de <figure> tenían ancho limitado; la
// imagen suelta ensanchaba el visor y el texto quedaba cortado.
describe('artículo no se sale de la pantalla', () => {
  it('las imágenes sueltas de la descripción se limitan al ancho', () => {
    expect(BLOG_CONTENT_LAYOUT_CSS).toContain('.blog-public-content img');
    expect(BLOG_CONTENT_LAYOUT_CSS).toMatch(/img[^{]*\{[^}]*max-width: 100%/);
    expect(BLOG_CONTENT_LAYOUT_CSS).toMatch(/img[^{]*\{[^}]*height: auto/);
    expect(BLOG_CONTENT_LAYOUT_CSS).toMatch(/img[^{]*\{[^}]*display: block/);
  });

  it('el contenedor del contenido no desborda en horizontal', () => {
    expect(BLOG_CONTENT_LAYOUT_CSS).toMatch(/\.blog-public-content \{[^}]*overflow-x: hidden/);
    expect(BLOG_CONTENT_LAYOUT_CSS).toMatch(/\.blog-public-content \{[^}]*min-width: 0/);
    expect(BLOG_CONTENT_LAYOUT_CSS).toMatch(/\.blog-public-content \{[^}]*overflow-wrap: break-word/);
  });

  it('el visor usa la regla compartida y cierra su desborde', () => {
    expect(viewer).toContain('BLOG_CONTENT_LAYOUT_CSS');
    expect(viewer).toContain('overflowX: "hidden"');
  });

  it('la vista previa del editor usa la misma regla', () => {
    expect(editor).toContain('BLOG_CONTENT_LAYOUT_CSS');
  });
});
