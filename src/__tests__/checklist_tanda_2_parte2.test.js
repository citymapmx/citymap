import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { updateMetroZones, CITY_CENTERS, isGpsNearActiveCity } from '../lib/utils.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Tanda 2, parte 2 (4 dic 2026, 8 hallazgos más): MAPA-N-E2,
// INICIO-R2, INICIO-R3, MAPA-R7, MAPA-R9, PERFIL-R2. (MAPA-R3 se
// cubre en iniciar_ruta_primera_tarjeta.test.jsx y PERFIL-R1 en
// scan_canje_confirmacion.test.jsx.)
describe('MAPA-N-E2: ciudades sin coordenadas no entran a CITY_CENTERS', () => {
  const src = read('../lib/utils.js');

  it('no se lee la columna metro_zone (no existe, 42703)', () => {
    expect(src).not.toContain('c.metro_zone');
  });

  it('Number(null) ya no mete {lat: 0, lng: 0}: la ciudad sin coords no tiene centro', () => {
    const snapshot = { ...CITY_CENTERS };
    try {
      updateMetroZones([
        { slug: 'barcelona', state: 'Cataluña', lat: null, lng: null },
        { slug: 'guadalajara', state: 'Jalisco', lat: 20.6597, lng: -103.3496 },
      ]);
      expect(CITY_CENTERS.barcelona).toBeUndefined();
      expect(CITY_CENTERS.guadalajara).toEqual({ lat: 20.6597, lng: -103.3496 });
      // Sin centro el gate BLOQUEA (fail-closed, MAPA-R12 tanda 1):
      // antes devolvía siempre false porque medía contra el (0, 0),
      // luego se cambió a true permisivo y eso dejaba pasar por la
      // rama de distancia negocios de otra ciudad cerca del GPS en
      // las ciudades sin coordenadas. Sin GPS o sin ciudad activa
      // sigue siendo true (no hay nada que medir).
      expect(isGpsNearActiveCity({ lat: 20.6597, lng: -103.3496 }, 'barcelona')).toBe(false);
      expect(isGpsNearActiveCity({ lat: 20.6597, lng: -103.3496 }, 'guadalajara')).toBe(true);
    } finally {
      Object.keys(CITY_CENTERS).forEach((k) => delete CITY_CENTERS[k]);
      Object.assign(CITY_CENTERS, snapshot);
    }
  });
});

describe('INICIO-R2: el selector de ciudad no descarga negocios al arrancar', () => {
  const src = read('../components/CountryPickerDropdown.jsx');

  it('el conteo solo se pide al abrir el selector, una sola vez', () => {
    expect(src).toContain('if (!show || cityCountsLoadedRef.current) return;');
    expect(src).toContain('cityCountsLoadedRef.current = true;');
    expect(src).toContain('}, [show]);');
  });

  it('el .then interno ya tiene .catch', () => {
    expect(src).toContain('}).catch(() => {});');
  });
});

describe('INICIO-R3: los conteos del muro ya no compiten con el contenido', () => {
  const src = read('../views/GlobalHomeView.jsx');

  it('los ~80 HEAD se piden en tiempo libre, no al montar', () => {
    expect(src).toContain('const fetchPopCounts = () => {');
    expect(src).toContain("window.requestIdleCallback(() => { if (!cancelled) fetchPopCounts(); }, { timeout: 2000 });");
    // Sin requestIdleCallback hay respaldo con timeout.
    expect(src).toContain('countsTimer = setTimeout(() => { if (!cancelled) fetchPopCounts(); }, 1500);');
  });

  it('al desmontar se cancela lo programado', () => {
    expect(src).toContain('window.cancelIdleCallback(countsIdle)');
    expect(src).toContain('clearTimeout(countsTimer)');
  });
});

describe('MAPA-R7: Map ID inválido o estilo roto tiene manejo de error', () => {
  const src = read('../components/GMap.jsx');

  it('la creación del mapa va en try/catch y marca el fallo', () => {
    expect(src).toContain('const [mapError, setMapError] = useState(false);');
    expect(src).toContain('setMapError(true)');
    // El constructor está dentro del try (el try abre antes).
    expect(src.indexOf('map.current = new window.google.maps.Map')).toBeGreaterThan(src.indexOf('try {'));
    expect(src).toContain("console.warn('No se pudo crear el mapa'");
  });

  it('con fallo se pinta un aviso en el área del mapa', () => {
    expect(src).toContain('{mapError && (');
    expect(src).toContain('No se pudo cargar el mapa');
  });
});

describe('MAPA-R9: la llegada ya no comprime el tiempo restante en SE', () => {
  const src = read('../views/MapView.jsx');

  it('el bloque de llegada puede encogerse con ellipsis', () => {
    // Solo el bloque de llegada (hasta la etiqueta «Llegas»): el
    // botón «Finalizar» que sigue sí lleva flexShrink: 0 y no entra.
    const start = src.indexOf('{navArrivalTime ? (');
    const block = src.slice(start, src.indexOf('mapa_llegada', start) + 60);
    // El envoltorio de la llegada encoge (antes flexShrink: 0) y sus
    // dos líneas tienen ellipsis.
    expect(block).toContain('<div style={{ flexShrink: 1, minWidth: 0 }}>');
    expect(block).toContain('textOverflow: "ellipsis"');
  });
});

describe('PERFIL-R2: borrar lealtad verifica antes de anunciar éxito', () => {
  const src = read('../components/loyalty/LoyaltyDesigner.jsx');

  it('los tres delWhere se miran: si uno falla, no se anuncia el borrado', () => {
    expect(src).toContain('const okEvents = await sb.delWhere("loyalty_stamp_events", "biz_id", business.id);');
    expect(src).toContain('const okLog = await sb.delWhere("loyalty_stamps_log", "biz_id", business.id);');
    expect(src).toContain('const okMembers = await sb.delWhere("loyalty_members", "biz_id", business.id);');
    expect(src).toContain('if (!okEvents || !okLog || !okMembers) throw new Error("No se pudieron borrar los datos del programa.");');
  });

  it('el borrado del programa se verifica por relectura antes del alert', () => {
    expect(src).toContain('sb.get("loyalty_cards", `?id=eq.${config.id}&select=id&limit=1`)');
    expect(src.indexOf('stillThere.length > 0) throw new Error("La tarjeta no se borró.')).toBeLessThan(src.indexOf('alert("Programa de lealtad borrado correctamente.");'));
  });

  it('borrar un miembro se verifica por relectura antes de quitarlo de la lista', () => {
    expect(src).toContain('sb.get("loyalty_members", `?id=eq.${memberId}&select=id&limit=1`)');
    expect(src).toContain('throw new Error("El miembro no se borró. Inténtalo de nuevo.");');
  });
});
