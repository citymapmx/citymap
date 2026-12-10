import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const modal = readFileSync(new URL('../components/modals/EventDetailModal.jsx', import.meta.url), 'utf8');
const router = readFileSync(new URL('../router/AppRouter.jsx', import.meta.url), 'utf8');

describe('Ofrecido por (dic 2026, Posada Puerta Negra)', () => {
  it('el negocio del evento se busca también en cityPins, no solo en mapPins', () => {
    // mapPins trae solo los primeros 20 de la ciudad: un Fideliza al
    // final de la lista (Puerta Negra, Tepic) nunca estaba ahí en sesión
    // nueva y la sección «Ofrecido por» no salía «en ratos».
    expect(modal).toContain('useDataStore(s => s.cityPins)');
    const pos = modal.indexOf('const associatedBiz =');
    expect(pos).toBeGreaterThan(-1);
    const line = modal.slice(pos, modal.indexOf('\n', pos));
    expect(line).toContain('mapPins.find');
    expect(line).toContain('cityPins.find');
  });

  it('si el negocio no está en ningún pool, se pide directo por id', () => {
    // Evento de otra ciudad sin sus pines cargados: sin esta vía la
    // sección seguiría sin aparecer aunque el evento tenga biz_id.
    expect(modal).toContain('fetchedBiz');
    expect(modal).toContain('sb.get("businesses", `?id=eq.${bizId}');
    expect(modal).toContain('select=id,name,slug,city_slug,logo_url,photos');
    const pos = modal.indexOf('const associatedBiz =');
    const line = modal.slice(pos, modal.indexOf('\n', pos));
    expect(line).toContain('fetchedBiz');
  });

  it('el toque en «Ofrecido por» sigue abriendo la tarjeta con handleCardTap', () => {
    // La sección «ASOCIADO CON» cierra el modal y a los 300 ms abre la
    // ficha del negocio con el objeto resuelto (ahora completo).
    const sectionPos = modal.indexOf('ASOCIADO CON');
    expect(sectionPos).toBeGreaterThan(-1);
    const tapPos = modal.indexOf('setTimeout(() => handleCardTap(associatedBiz), 300)');
    expect(tapPos).toBeGreaterThan(sectionPos);
    const block = modal.slice(tapPos, tapPos + 3000);
    expect(block).toContain('Ofrecido por');
  });

  it('las rutas de evento existen como fondo válido y no caen en el "*"', () => {
    // Al abrir la ficha del negocio desde el evento, el fondo es la URL
    // del evento; sin estas rutas el "*" redirigía a "/" y la ficha se
    // cerraba sola, dejando el muro y solo el selector de ciudad.
    expect(router).toContain('<Route path="/evento/:city/:slug" element={null} />');
    expect(router).toContain('<Route path="/evento/:slug" element={null} />');
    const starPos = router.indexOf('<Route path="*" element={<Navigate to="/" replace />} />');
    expect(starPos).toBeGreaterThan(-1);
    expect(router.indexOf('<Route path="/evento/:city/:slug" element={null} />')).toBeLessThan(starPos);
    expect(router.indexOf('<Route path="/evento/:slug" element={null} />')).toBeLessThan(starPos);
  });

  it('el "*" a "/" sigue existiendo para rutas de verdad desconocidas', () => {
    expect(router).toContain('<Route path="*" element={<Navigate to="/" replace />} />');
  });
});
