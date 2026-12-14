import React from 'react';
import { describe, expect, it, beforeAll } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { MemoryRouter } from 'react-router-dom';
import MenuShareKitSheet from '../components/MenuShareKitSheet.jsx';
import {
  MENU_KIT_ACTIONS,
  buildMenuKitUrl,
  buildMenuKitWhatsAppMessage,
  buildMenuKitWhatsAppUrl,
  canShareMenuKit,
} from '../lib/menuShareKit.js';
import { TRANSLATIONS, ensureEnglishTranslations } from '../lib/i18n.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

const T = {
  text: '#111',
  sub: '#666',
  bg: '#fff',
  white: '#fff',
  border: '#eee',
};

// Qin Oriental Food Punto Sur, el ejemplo del panel que eligió Jonathan.
const QIN = {
  id: 'biz-qin',
  name: 'Qin Oriental Food Punto Sur',
  status: 'approved',
  plan: 'elite',
  city_slug: 'guadalajara',
  slug: 'guadalajara-qin-oriental-food-punto-sur',
  whatsapp: '3334049270',
};

const KATZ = {
  id: 'biz-katz',
  name: "Katz's Delicatessen",
  status: 'approved',
  plan: 'fideliza',
  city_slug: 'new-york',
  slug: 'new-york-katzs-delicatessen',
  whatsapp: '+12122542246',
};

const CITIES = [
  { slug: 'guadalajara', country_code: 'mx' },
  { slug: 'new-york', country_code: 'us' },
];

const MENU_ITEMS = [{ name: 'Arroz frito', priceLabel: '$120' }];

function renderKit(props = {}) {
  return renderToStaticMarkup(
    <MemoryRouter>
      <MenuShareKitSheet biz={QIN} T={T} menuItems={MENU_ITEMS} {...props} />
    </MemoryRouter>,
  );
}

beforeAll(async () => {
  await ensureEnglishTranslations();
});

describe('kit compartir mi menú: quién lo ve', () => {
  it('dueño con menú activo y WhatsApp sí; visitante no; admin sí', () => {
    expect(canShareMenuKit(QIN, { isOwner: true })).toBe(true);
    expect(canShareMenuKit(QIN, {})).toBe(false);
    expect(canShareMenuKit(QIN, { isAdmin: true })).toBe(true);
  });

  it('sin WhatsApp sí hay kit (el pedido llega al panel, 14 dic 2026)', () => {
    expect(canShareMenuKit({ ...QIN, whatsapp: '' }, { isOwner: true })).toBe(true);
    expect(canShareMenuKit({ ...QIN, whatsapp: null }, { isOwner: true })).toBe(true);
  });

  it('sin plan de menú, sin aprobar o sin platillos no hay kit', () => {
    expect(canShareMenuKit({ ...QIN, plan: 'free' }, { isOwner: true })).toBe(false);
    expect(canShareMenuKit({ ...QIN, status: 'pending' }, { isOwner: true })).toBe(false);
    expect(canShareMenuKit(QIN, { isOwner: true, hasMenuItems: false })).toBe(false);
  });
});

describe('kit compartir mi menú: enlace canónico por dominio', () => {
  it('México va a citymap.mx sin prefijo y sin prefijo de ciudad en el slug', () => {
    expect(buildMenuKitUrl(QIN, CITIES)).toBe(
      'https://citymap.mx/guadalajara/qin-oriental-food-punto-sur/menu',
    );
  });

  it('extranjero va a citymap.world con prefijo de país', () => {
    expect(buildMenuKitUrl(KATZ, CITIES)).toBe(
      'https://www.citymap.world/us/new-york/katzs-delicatessen/menu',
    );
  });

  it('sin ciudad o slug no inventa enlace', () => {
    expect(buildMenuKitUrl({ ...QIN, city_slug: '' }, CITIES)).toBeNull();
    expect(buildMenuKitUrl(null, CITIES)).toBeNull();
  });
});

describe('kit compartir mi menú: WhatsApp', () => {
  it('el mensaje lleva el nombre del negocio y el enlace del menú', () => {
    const url = buildMenuKitUrl(QIN, CITIES);
    const msg = buildMenuKitWhatsAppMessage(QIN, url);
    expect(msg).toContain('Qin Oriental Food Punto Sur');
    expect(msg).toContain(url);
    expect(buildMenuKitWhatsAppUrl(QIN, url)).toBe(
      `https://wa.me/?text=${encodeURIComponent(msg)}`,
    );
  });
});

describe('kit compartir mi menú: la hoja', () => {
  it('muestra WhatsApp, Instagram, copiar enlace y QR del menú', () => {
    const html = renderKit();
    expect(html).toContain('Compartir mi menú');
    expect(html).toContain('WhatsApp');
    expect(html).toContain('Instagram');
    expect(html).toContain('Copiar enlace');
    expect(html).toContain('QR de tu menú');
    // El QR se genera en el cliente y apunta al enlace del menú.
    expect(html).toContain('data:image');
    expect(html).toContain('wa.me');
    expect(MENU_KIT_ACTIONS).toEqual(['whatsapp', 'instagram', 'copiar', 'qr']);
  });

  it('sin platillos no ofrece acciones y lo dice', () => {
    const html = renderKit({ menuItems: [] });
    expect(html).not.toContain('wa.me');
    expect(html).toContain('aún no está activo');
  });

  it('sin WhatsApp ofrece las acciones de compartir el menú', () => {
    const html = renderKit({ biz: { ...QIN, whatsapp: '' } });
    expect(html).toContain('wa.me');
  });

  it('el botón vive en Mi Negocio junto a Compartir mi negocio, solo elegible', () => {
    const src = read('../components/AccountView.jsx');
    expect(src).toContain('canShareMenuKit(b, { isOwner: true, isAdmin })');
    expect(src).toContain('owner_menu_kit_');
    // La rama owner_menu_kit_ va antes que owner_menu_ (prefijo).
    expect(src.indexOf('owner_menu_kit_')).toBeLessThan(
      src.indexOf('act.startsWith("owner_menu_")'),
    );
    expect(src).toContain('<MenuShareKitSheet');
  });

  it('sin blur de pantalla completa en la hoja', () => {
    const src = read('../components/MenuShareKitSheet.jsx');
    expect(src).not.toContain('backdropFilter');
    expect(src).not.toContain('backdrop-filter');
  });

  it('textos del kit en español e inglés', () => {
    for (const key of ['kit_menu_titulo', 'kit_menu_copiar', 'kit_menu_qr']) {
      expect(TRANSLATIONS.es[key]).toBeTruthy();
      expect(TRANSLATIONS.en[key]).toBeTruthy();
    }
  });
});
