import React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import fs from 'node:fs';
import GalleryLayout from '../components/detail/GalleryLayout.jsx';
import Gallery from '../components/Gallery.jsx';
import { instagramEmbedUrl, galleryVideoApplies, buildGalleryItems } from '../lib/galleryVideo.js';
import { embedSectionApplies } from '../lib/placeClip.js';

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
    expect(html).toContain('aspect-ratio:9 / 16');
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

  it('cableado: ficha y visor usan los mismos elementos; Admin reusa «Video Promocional»', () => {
    const detail = fs.readFileSync(new URL('../views/DetailView.jsx', import.meta.url), 'utf8');
    const modals = fs.readFileSync(new URL('../components/GalleryModals.jsx', import.meta.url), 'utf8');
    const admin = fs.readFileSync(new URL('../components/admin/AdminBizTab.jsx', import.meta.url), 'utf8');
    expect(detail).toContain('buildGalleryItems(business)');
    expect(modals).toContain('buildGalleryItems(selected)');
    expect(admin).toContain('Video Promocional (Instagram va en la galería');
    expect(admin).toContain('field="video_url"');
    expect(admin).not.toContain('instagram_reel_url');
  });
});
