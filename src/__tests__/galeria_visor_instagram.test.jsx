import React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import fs from 'node:fs';
import GalleryLayout from '../components/detail/GalleryLayout.jsx';
import Gallery from '../components/Gallery.jsx';
import { instagramEmbedUrl, galleryVideoApplies, buildGalleryItems } from '../lib/galleryVideo.js';
import { embedSectionApplies, headerClipApplies } from '../lib/placeClip.js';

const T = { text: '#111', sub: '#666', border: '#ddd' };
const photos = [0, 1, 2].map(i => ({ url: `https://example.supabase.co/storage/v1/object/public/media/photo-${i}.jpg` }));
const reel = 'https://www.instagram.com/reel/DhECqnvPwkI/';
const biz = (over = {}) => ({ name: 'Marié Restaurante', plan: 'fideliza', photos, video_url: reel, ...over });

describe('visor de Instagram dentro de la galería (17 dic 2026, Marié)', () => {
  it('normaliza reel/post de Instagram y rechaza lo demás', () => {
    expect(instagramEmbedUrl(reel)).toBe('https://www.instagram.com/p/DhECqnvPwkI/embed/');
    expect(instagramEmbedUrl('https://instagram.com/p/ABC-123_x/?igsh=zz')).toBe('https://www.instagram.com/p/ABC-123_x/embed/');
    expect(instagramEmbedUrl('https://www.instagram.com/barbarella.gdl/')).toBeNull();
    expect(instagramEmbedUrl('https://youtube.com/watch?v=x')).toBeNull();
    expect(instagramEmbedUrl('')).toBeNull();
    expect(instagramEmbedUrl(null)).toBeNull();
  });

  it('solo planes de pago: free con reel no gana visor', () => {
    expect(galleryVideoApplies('fideliza', reel)).toBe(true);
    expect(galleryVideoApplies('elite', reel)).toBe(true);
    expect(galleryVideoApplies('free', reel)).toBe(false);
    expect(buildGalleryItems(biz({ plan: 'free' })).some(i => i.type === 'instagram')).toBe(false);
  });

  it('el video es el primer elemento y las fotos de galería siguen', () => {
    const items = buildGalleryItems(biz());
    expect(items[0].type).toBe('instagram');
    expect(items[0].embedUrl).toBe('https://www.instagram.com/p/DhECqnvPwkI/embed/');
    expect(items[0].url).toBe(photos[0].url); // miniatura: primera foto
    expect(items.slice(1).map(i => i.url)).toEqual([photos[1].url, photos[2].url]);
  });

  it('sin URL de reel la galería queda intacta', () => {
    for (const video_url of [null, '', 'https://x/clip.mp4', 'https://youtube.com/watch?v=x']) {
      const items = buildGalleryItems(biz({ video_url }));
      expect(items.map(i => i.url)).toEqual([photos[1].url, photos[2].url]);
    }
  });

  it('una sola foto con video: la galería queda solo con la celda de video (caso Tela)', () => {
    const items = buildGalleryItems(biz({ photos: [photos[0]] }));
    expect(items).toHaveLength(1);
    expect(items[0].type).toBe('instagram');
    expect(items[0].url).toBe(photos[0].url); // miniatura: la portada
    // La parrilla muestra una sola celda, con play, sin repetir la foto.
    const html = renderToStaticMarkup(
      <GalleryLayout photos={items} T={T} bizName="Tela" setShowGallery={() => {}} />,
    );
    expect(html.match(/class="business-photo-button"/g)).toHaveLength(1);
    expect(html).toContain('business-photo-play');
    // Y el visor abre en el video, sin contador de un segundo
    // elemento que ya no existe.
    const viewer = renderToStaticMarkup(
      <Gallery photos={items} initialIndex={0} h="100dvh" fit="contain" />,
    );
    expect(viewer).toContain('<iframe');
    expect(viewer).not.toContain('1 / 2');
  });

  it('miniatura: la portada real guardada del reel manda sobre la primera foto', () => {
    const thumb = 'https://example.supabase.co/storage/v1/object/public/media/cityguide/reel-portadas/tepic-tela-DfVXNatSUD8.webp';
    const items = buildGalleryItems(biz({
      photos: [photos[0]],
      social_links: { instagram_reel_url: reel, instagram_reel_thumbnail_url: thumb },
    }));
    expect(items).toHaveLength(1);
    expect(items[0].url).toBe(thumb);
    // Sin portada guardada, respaldo a la primera foto.
    const sinThumb = buildGalleryItems(biz({ photos: [photos[0]] }));
    expect(sinThumb[0].url).toBe(photos[0].url);
  });

  it('una sola foto sin video: sin elementos, la sección no se muestra', () => {
    expect(buildGalleryItems(biz({ photos: [photos[0]], video_url: null }))).toEqual([]);
    expect(buildGalleryItems(biz({ photos: [], video_url: null }))).toEqual([]);
  });

  it('dos fotos: la portada no se repite y la segunda sí sale, como antes', () => {
    const items = buildGalleryItems(biz({ photos: photos.slice(0, 2), video_url: null }));
    expect(items.map(i => i.url)).toEqual([photos[1].url]);
  });

  it('primera celda de la parrilla con play, sin iframe hasta tocar', () => {
    const html = renderToStaticMarkup(
      <GalleryLayout photos={buildGalleryItems(biz())} T={T} bizName="Marié Restaurante" setShowGallery={() => {}} />,
    );
    expect(html).toContain('business-photo-play');
    expect(html).toContain('Ver video de Instagram de Marié Restaurante');
    expect(html).not.toContain('<iframe');
    expect(html).not.toContain('instagram.com/p/');
  });

  it('sin video no hay celda con play', () => {
    const html = renderToStaticMarkup(
      <GalleryLayout photos={buildGalleryItems(biz({ video_url: null }))} T={T} bizName="Marié" setShowGallery={() => {}} />,
    );
    expect(html).not.toContain('<span class="business-photo-play"');
  });

  it('el visor abre en el video, carga el iframe vertical y cuenta como elemento', () => {
    const html = renderToStaticMarkup(
      <Gallery photos={buildGalleryItems(biz())} initialIndex={0} h="100dvh" fit="contain" />,
    );
    expect(html).toContain('<iframe');
    expect(html).toContain('src="https://www.instagram.com/p/DhECqnvPwkI/embed/"');
    expect(html).toContain('aspect-ratio:238 / 338');
    // Recorte del marco blanco, geometría medida en las capturas
    // del iPhone de Jonathan (18 dic): el embed limita su área de
    // video a ~338 px de alto con el iframe a 339 px de ancho, no
    // a 9:16 del contenedor; el pie empieza a los 338 px y por
    // eso caía dentro del contenedor 9:16 de 519-603 px en #814,
    // #815 y #816. #817 replicó esa geometría (iframe fijo
    // 340x1100) escalada 1,3x y el marco desapareció, pero el
    // video quedó de ~309 px y Jonathan pidió la medida de las
    // fotos. Ahora la escala se mide del ancho real del
    // contenedor (escala = ancho/238, el contenido interno del
    // reel) y el contenedor guarda la proporción 238/338: su
    // alto es 338 x escala y el pie empieza justo en su borde
    // inferior, fuera, llenando el ancho como las fotos. El
    // primer pintado nace a 1,64x (iPhone de 390 px: video de
    // 390 de ancho, encabezado 56x1,64=92 px fuera por arriba)
    // y ResizeObserver lo deja exacto en cada pantalla. En
    // pantallas bajas el ancho se limita por el alto disponible
    // para no encimarse con las miniaturas.
    expect(html).toContain('data-testid="instagram-embed-crop"');
    expect(html).toContain('overflow:hidden');
    expect(html).toContain('width:min(100%, calc((100dvh - 207px) * 0.704))');
    // Alineado con las fotos (capturas 18 dic): foto en y=179 CSS,
    // video en y=90 por el marginTop -84 que subía sobre el margen
    // superior de 90 px del visor. Sin desplazamiento negativo y
    // con 5 px, el video empieza a la misma altura que la foto.
    expect(html).toContain('margin-top:5px');
    expect(html).not.toContain('margin-top:-84px');
    expect(html).not.toContain('container-type');
    expect(html).not.toContain('cqw');
    expect(html).toContain('position:absolute');
    expect(html).toContain('top:-92px');
    expect(html).toContain('width:340px');
    expect(html).toContain('height:1100px');
    expect(html).toContain('transform:scale(1.64)');
    // La escala se mide del contenedor, no es una constante.
    const gallery = fs.readFileSync(new URL('../components/Gallery.jsx', import.meta.url), 'utf8');
    expect(gallery).toContain('setEmbedScale(w / 238)');
    expect(gallery).toContain('new ResizeObserver(apply)');
    expect(html).toContain('1 / 3'); // contador: video + 2 fotos
  });

  it('en una foto del visor no hay iframe (se desmonta al deslizar)', () => {
    const html = renderToStaticMarkup(
      <Gallery photos={buildGalleryItems(biz())} initialIndex={1} h="100dvh" fit="contain" />,
    );
    expect(html).not.toContain('<iframe');
    expect(html).toContain(photos[1].url);
    expect(html).toContain('2 / 3');
  });

  it('el reel ya no se duplica en la sección «Conoce el lugar»', () => {
    expect(embedSectionApplies('fideliza', reel)).toBe(false);
    expect(embedSectionApplies('fideliza', 'https://youtube.com/watch?v=x')).toBe(true);
  });

  it('dos campos conviven: clip .mp4 arriba y reel nuevo en galería', () => {
    const b = biz({ video_url: 'https://x/clip.mp4', social_links: { instagram_reel_url: reel } });
    expect(headerClipApplies(b.plan, b.video_url)).toBe(true);
    const items = buildGalleryItems(b);
    expect(items[0].type).toBe('instagram');
    expect(items[0].embedUrl).toBe('https://www.instagram.com/p/DhECqnvPwkI/embed/');
  });

  it('compatibilidad #813: campo nuevo vacío y reel en video_url sigue en galería', () => {
    for (const social_links of [undefined, {}, { instagram_reel_url: '' }, { instagram_reel_url: null }]) {
      expect(buildGalleryItems(biz({ social_links }))[0].type).toBe('instagram');
    }
    // El campo nuevo manda sobre un reel viejo en video_url.
    const otro = 'https://www.instagram.com/reel/OTRO123/';
    expect(buildGalleryItems(biz({ social_links: { instagram_reel_url: otro } }))[0].embedUrl)
      .toBe('https://www.instagram.com/p/OTRO123/embed/');
    // Free con campo nuevo tampoco gana visor.
    expect(buildGalleryItems(biz({ plan: 'free', video_url: null, social_links: { instagram_reel_url: reel } }))
      .some(i => i.type === 'instagram')).toBe(false);
  });

  it('cableado: ficha y visor usan los mismos elementos; Admin tiene los dos campos', () => {
    const detail = fs.readFileSync(new URL('../views/DetailView.jsx', import.meta.url), 'utf8');
    const modals = fs.readFileSync(new URL('../components/GalleryModals.jsx', import.meta.url), 'utf8');
    const admin = fs.readFileSync(new URL('../components/admin/AdminBizTab.jsx', import.meta.url), 'utf8');
    expect(detail).toContain('buildGalleryItems(business)');
    expect(modals).toContain('buildGalleryItems(selected)');
    expect(admin).toContain('Video Promocional (.mp4 va en el encabezado; YouTube/TikTok en Conoce el lugar)');
    expect(admin).toContain('field="video_url"');
    expect(admin).toContain('Reel de Instagram (galería)');
    expect(admin).toContain('social_links: { ...f.social_links, instagram_reel_url:');
    // Al guardar se obtiene la portada real del reel y se sube a
    // Storage; el payload lleva socialLinks ya con la miniatura.
    expect(admin).toContain('social_links: socialLinks,');
    expect(admin).toContain('instagram_reel_thumbnail_url');
    expect(admin).toContain('action=instagram-thumb');
    expect(admin).not.toContain('DailySpecialForm');
    const add = fs.readFileSync(new URL('../components/AddBizModal.jsx', import.meta.url), 'utf8');
    expect(add).toContain('...(existingBiz?.social_links || {})');
  });
});
