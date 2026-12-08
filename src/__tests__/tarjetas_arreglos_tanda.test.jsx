// Arreglos de tarjetas de negocios elegidos por Jonathan (7 dic 2026):
// 1 (TARJ-E1, sin horario no es «Cerrado»), 4 (TARJ-R1, subcategoría),
// 8 (TARJ-R5, accesibilidad), 12 (TARJ-R7, guarda de onTap),
// 13 (TARJ-M2, precios no estándar — cubierto en rango_precios.test.jsx),
// 16 (TARJ-M1, fuera b.badge) y 15 (TARJ-M4, sizes de destacado).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { getScheduleStatus } from '../lib/utils.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('TARJ-E1: sin dato de horario no se infiere cerrado', () => {
  it('getScheduleStatus oculta la fila con schedule NULL, {} o ausente', () => {
    expect(getScheduleStatus({}, false).hidden).toBe(true);
    expect(getScheduleStatus({ schedule: null }, false).hidden).toBe(true);
    expect(getScheduleStatus({ schedule: {} }, false).hidden).toBe(true);
    expect(getScheduleStatus({ schedule: undefined }, true).hidden).toBe(true);
  });

  it('con horario real sigue diciendo Abierto/Cerrado según isOpen', () => {
    const biz = { schedule: { lun: '9:00-18:00' } };
    expect(getScheduleStatus(biz, true).text[0]).toBe('Abierto');
    expect(getScheduleStatus(biz, false).text[0]).toBe('Cerrado');
  });

  it('type "none" sigue ocultando la fila', () => {
    expect(getScheduleStatus({ schedule: { type: 'none' } }, false).hidden).toBe(true);
  });

  it('BusinessCard: la compacta sigue respetando la fila oculta', () => {
    const src = read('../components/cards/BusinessCard.jsx');
    expect(src).toContain('const schedHidden = getScheduleStatus(b, forceOpen ? true : isOpenNow(b), true).hidden;');
    expect(src).toContain('{!hideSchedule && !schedHidden && (');
  });
});

describe('TARJ-R1: la tarjeta muestra la subcategoría', () => {
  const src = read('../components/cards/BusinessCard.jsx');

  it('hay un render de subcategoría bajo el nombre, en las 3 variantes', () => {
    expect(src).toContain('renderSubcategoryLine');
    expect((src.match(/\{renderSubcategoryLine\(/g) || []).length).toBe(3); // compacta + destacado + featured
    expect(src).toContain('b.subcategory');
  });

  it('sin subcategory no se pinta nada (nunca una línea vacía)', () => {
    expect(src).toContain('if (!raw) return null;');
  });

  it('el store trae subcategory en la consulta de top lists y cerca de ti', () => {
    const store = read('../store/useDataStore.js');
    expect(store).toContain('tagline,subcategory,price');
  });
});

describe('TARJ-R5: tarjeta operable por teclado y corazón con nombre', () => {
  const src = read('../components/cards/BusinessCard.jsx');

  it('las raíces llevan role button + tabIndex + onKeyDown solo cuando hay onTap', () => {
    expect(src).toContain('role: "button", tabIndex: 0, onKeyDown: handleCardKeyDown');
    expect(src).toContain('{...cardA11y}');
    expect((src.match(/\{\.\.\.cardA11y\}/g) || []).length).toBe(4); // custom + compacta + destacado + featured
  });

  it('Enter/Espacio abren la tarjeta; el foco en un botón interior no la dispara', () => {
    expect(src).toContain('if (e.target !== e.currentTarget) return;');
    expect(src).toContain('if (e.key === "Enter" || e.key === " ") {');
  });

  it('el corazón recibe su nombre accesible con el nombre del negocio', () => {
    expect(src).toContain('ariaLabel={label}');
    expect(src).toContain('t("card_guardar_negocio", "Guardar ${name}", { name: b.name })');
    expect(src).toContain('t("card_quitar_negocio", "Quitar ${name} de favoritos", { name: b.name })');
  });

  it('las claves del corazón existen en español e inglés', () => {
    const es = read('../lib/i18n.js');
    const en = read('../lib/i18n-en.js');
    expect(es).toContain('"card_guardar_negocio": "Guardar ${name}"');
    expect(es).toContain('"card_quitar_negocio": "Quitar ${name} de favoritos"');
    expect(en).toContain('"card_guardar_negocio": "Save ${name}"');
    expect(en).toContain('"card_quitar_negocio": "Remove ${name} from favorites"');
  });

  it('el anillo de foco visible ya lo da la regla global de App.css', () => {
    const css = read('../App.css');
    expect(css).toContain(':where(button, a, input, textarea, select, [tabindex]):focus-visible');
    expect(css).toContain('outline: 3px solid #3989ff !important;');
  });
});

describe('TARJ-R7: destacado/featured no revientan sin onTap', () => {
  const src = read('../components/cards/BusinessCard.jsx');

  it('ninguna variante llama onTap(b) sin guarda', () => {
    expect(src).not.toContain('onClick={() => { haptic("light"); onTap(b); }}');
  });

  it('las 4 raíces usan la guarda onTap ? … : undefined', () => {
    expect((src.match(/onClick=\{onTap \? \(\) => \{ haptic\("light"\); onTap\(b\); \} : undefined\}/g) || []).length).toBe(4);
  });
});

describe('TARJ-M1: fuera b.badge (código muerto)', () => {
  it('BusinessCard ya no pinta badge en ninguna variante', () => {
    const src = read('../components/cards/BusinessCard.jsx');
    expect(src).not.toContain('b.badge');
  });

  it('la ficha ya no pinta badge', () => {
    const src = read('../views/DetailView.jsx');
    expect(src).not.toContain('business.badge');
  });

  it('el store ya no pide badge en ninguna consulta de negocios', () => {
    const store = read('../store/useDataStore.js');
    expect(store).not.toContain('badge');
  });

  it('el admin ya no tiene campo Insignia ni lo guarda', () => {
    const admin = read('../components/admin/AdminBizTab.jsx');
    expect(admin).not.toContain('badge: bizForm.badge');
    expect(admin).not.toContain('label="Insignia"');
  });
});

describe('TARJ-M4: destacado sirve el tamaño del hueco, no 100vw', () => {
  const src = read('../components/cards/BusinessCard.jsx');

  it('el sizes de destacado es el ancho real (~350 px)', () => {
    expect(src).toContain('sizes="(max-width: 640px) 350px, 400px"');
  });

  it('destacado sigue pidiendo el thumb 600x400 con srcset 400/800', () => {
    expect(src).toContain('src={getThumbUrl(thumb.url, 600, 400)}');
    expect(src).toContain('srcSet={getThumbSrcSet(thumb.url, SRCSET_CARD, 533)}');
  });
});
