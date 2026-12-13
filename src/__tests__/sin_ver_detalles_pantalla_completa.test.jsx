// Sin «Ver detalles» en la tarjeta del pin A PANTALLA COMPLETA
// (2 dic 2026, Jonathan, con captura de SSAM Comida Coreana a
// pantalla completa con la ruta 19.7 km • 27 min): ahí el botón
// sobra — se llega desde la ficha. En el mapa incrustado sigue
// como está: es la entrada a la ficha.
//
// Negocio: la fila de botones («Ver detalles» + «Iniciar ruta»)
// solo se pinta en incrustado; a pantalla completa «Iniciar ruta»
// ya vive en la barra inferior, así que la fila entera sobra.
// Evento: la fila de píldoras sobre la foto («Ver detalles» +
// «Iniciar ruta») solo se pinta en incrustado; a pantalla completa
// la tarjeta entera ya abre el evento al tocarla. La de servicio
// no tiene «Ver detalles» y no se toca. El resto de la tarjeta
// (foto, nombre, dirección, píldoras, barra «Iniciar ruta») sigue
// igual. «Abrir en Google Maps» ya no está en la tarjeta del pin:
// se quitó el 5 dic 2026 (Jonathan: es la competencia).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('sin «Ver detalles» en la tarjeta del pin a pantalla completa', () => {
  const mapSrc = read('../views/MapView.jsx');

  it('tarjeta de negocio: la fila de botones solo se pinta en incrustado', () => {
    // La fila entera va detrás de !mapFullScreen: en incrustado
    // es idéntica a hoy; a pantalla completa no se pinta nada
    // (ahí «Iniciar ruta» ya está en la barra inferior).
    expect(mapSrc).toContain('{!mapFullScreen && (\n                <div style={{ display: "flex", gap: 8 }}>');
    // El botón sigue existiendo en el fuente: en incrustado
    // sigue abriendo la ficha con handleCardTap.
    expect(mapSrc).toContain('onClick={() => { setOpenedFromMap(true); handleCardTap(mapPin); setMapPin(null); }}');
    expect(mapSrc).toContain('{t("ver_detalles", "Ver detalles")}</button>');
  });

  it('tarjeta de evento: la fila de píldoras solo se pinta en incrustado', () => {
    // La fila del pie (fuera de la imagen, póster libre 13 dic
    // 2026) va detrás de !mapFullScreen; la
    // tarjeta entera sigue abriendo el evento al tocarla
    // (onClick del m.div con setSelectedEvent).
    expect(mapSrc).toContain('{!mapFullScreen && (\n                <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>');
    expect(mapSrc).toContain('style={{ display: "inline-block", background: navT.text, color: navT.bg, padding: "3px 12px", borderRadius: 8, fontSize: 10, fontWeight: 800, lineHeight: 1.2 }}>{t("ver_detalles", "Ver detalles")}</div>');
    expect(mapSrc).toContain('onClick={() => { setOpenedFromMap(true); setSelectedEvent(mapPin); setMapPin(null); }}');
  });

  it('el resto de la tarjeta sigue intacto en los dos modos', () => {
    // «Abrir en Google Maps» ya NO está en la tarjeta del pin:
    // se quitó el 5 dic 2026 (Jonathan: es la competencia).
    expect(mapSrc).not.toContain('mapa_abrir_google_maps');
    expect(mapSrc).not.toContain('Abrir en Google Maps');
    // Controles de ruta dentro de la tarjeta (píldoras) y barra inferior «Iniciar ruta».
    expect(mapSrc).toContain('{routeControls()}');
    expect(mapSrc).toContain('bottomBarVisible={mapFullScreen && ((!!mapPin && !!routeInfo) || navActive)}');
    // La X para cerrar sigue: el fondo del incrustado, la X de la
    // tarjeta de negocio y la de servicio usan la forma simple
    // (la del evento lleva stopPropagation y no entra en la cuenta).
    expect((mapSrc.match(/onClick=\{\(\) => setMapPin\(null\)\}/g) || []).length).toBe(3);
  });

  it('la tarjeta de servicio no tiene «Ver detalles» y no se toca', () => {
    // Solo dos sitios pintan «Ver detalles»: la píldora del
    // evento y el botón del negocio. La de servicio sigue con su
    // único botón «Iniciar ruta» (fondo invertido, como las demás).
    expect((mapSrc.match(/ver_detalles/g) || []).length).toBe(2);
    expect((mapSrc.match(/background: navT\.text/g) || []).length).toBe(6); // + cuenta atrás al pie (póster libre, 13 dic 2026)
  });

  it('a pantalla completa el botón «Iniciar ruta» de la tarjeta sigue oculto (vive en la barra)', () => {
    expect(mapSrc).toContain('const hideRouteButton = mapFullScreen;');
  });
});
