import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Muro global (INICIO-R12): el feed mezclaba fechas con semánticas
// distintas — `date` era created_at en negocios/artículos y fecha del
// evento en eventos — así que un evento futuro siempre quedaba arriba
// y los negocios recién agregados abajo. El arreglo: una sola clave
// comparable para todos, `sortDate` (fecha de alta). `date` sigue
// siendo la fecha que se muestra y la que usan las secciones
// (próximos eventos por fecha, lugares por calificación).
describe('muro: el feed ordena por una sola clave (fecha de alta)', () => {
  const src = read('../views/GlobalHomeView.jsx');

  it('la consulta de eventos trae created_at', () => {
    expect(src).toContain('currency,website,created_at&status=eq.approved');
  });

  it('cada ítem del feed lleva sortDate con su fecha de alta', () => {
    // Negocios y artículos: su created_at. Eventos: su created_at
    // (la fecha del evento sigue en `date`).
    expect(src).toContain('sortDate: b.created_at');
    expect(src).toContain('sortDate: exp.created_at');
    expect(src).toContain('sortDate: ev.created_at || ev.date');
  });

  it('el orden del muro compara sortDate, no date', () => {
    expect(src).toContain("String(b.sortDate || '').localeCompare(String(a.sortDate || ''))");
  });

  it('las secciones siguen usando su propio criterio (no se tocaron)', () => {
    // Próximos eventos por fecha del evento, lugares/restaurantes
    // por calificación: esos ordenamientos usan `date` y no sortDate.
    expect(src).toContain("feed.filter((it) => it.kind === 'eventos')");
    expect(src).toContain('slice().sort(byRating)');
  });
});
