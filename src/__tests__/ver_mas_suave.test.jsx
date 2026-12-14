import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  loadMoreDelayS,
  LOAD_MORE_ANIMATED_MAX,
  LOAD_MORE_DURATION_S,
  LOAD_MORE_MAX_DELAY_S,
  LOAD_MORE_WINDOW_MS,
} from '../lib/cascade.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// "Ver más" suave (13 dic 2026, Jonathan): al tocar "Ver más eventos" los
// nuevos aparecían bruscamente; quiere que aparezcan exactamente desde
// ahí (donde estaba el botón, que el lote nuevo ocupa) con transición
// suave hacia abajo. Antes el lote entraba con scale-in-ver-top: las 20
// tarjetas se aplastaban con scaleY a la vez. Ahora es load-more-in
// (fade + translateY(-12px -> 0)) escalonado por fila y solo en las
// primeras tarjetas del lote, para no gastar GPU bajo el pliegue en
// gama baja (moto g54). Aplica a todos los "Ver más" equivalentes que
// compartían la clase: eventos, categoría/búsqueda, "Ver 5 más" y
// "Cargar más artículos". La lista de estados del selector de ciudad
// conserva scale-in-ver-top (no es un "Ver más").
describe('ver mas suave: load-more-in entrance on the new batch', () => {
  const css = read('../index.css');
  const home = read('../views/HomeView.jsx');
  const events = read('../views/EventsView.jsx');
  const grids = read('../components/home/HomeTopGrids.jsx');
  const trips = read('../components/TripsView.jsx');
  const picker = read('../components/CountryPickerDropdown.jsx');

  it('defines load-more-in as fade + downward slide, transform/opacity only', () => {
    expect(css).toContain('@keyframes load-more-in');
    expect(css).toContain('.load-more-in');
    const keyframes = css.slice(css.indexOf('@keyframes load-more-in'));
    expect(keyframes).toContain('transform: translateY(-12px)');
    expect(keyframes).toContain('transform: translateY(0)');
    expect(keyframes).toContain('opacity: 0');
    expect(keyframes).toContain('opacity: 1');
    // Sin scaleY: nada se aplasta.
    expect(keyframes.slice(0, keyframes.indexOf('/* ── cascade-in'))).not.toContain('scaleY');
    expect(css).toContain('animation: load-more-in 0.42s cubic-bezier(0.220, 1.000, 0.360, 1.000) both');
    expect(LOAD_MORE_DURATION_S).toBe(0.42);
  });

  it('disables load-more-in with prefers-reduced-motion', () => {
    const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(reduced).toContain('.load-more-in { -webkit-animation: none; animation: none; }');
  });

  it('stagger: per row, capped, and only the first cards of the batch animate', () => {
    // Lista de 1 columna: 55 ms por tarjeta, tope 0,22 s.
    expect(loadMoreDelayS(0)).toBe(0);
    expect(loadMoreDelayS(1)).toBe(0.055);
    expect(loadMoreDelayS(4)).toBe(0.22);
    expect(loadMoreDelayS(19)).toBe(LOAD_MORE_MAX_DELAY_S);
    // Rejilla de eventos (2 columnas): las dos de una fila entran juntas.
    expect(loadMoreDelayS(0, 2)).toBe(0);
    expect(loadMoreDelayS(1, 2)).toBe(0);
    expect(loadMoreDelayS(2, 2)).toBe(0.055);
    expect(loadMoreDelayS(7, 2)).toBe(0.165);
    expect(loadMoreDelayS(-3)).toBe(0);
    // Tope de tarjetas animadas y ventana de limpieza que cubre
    // retraso máximo + duración.
    expect(LOAD_MORE_ANIMATED_MAX).toBe(8);
    expect(LOAD_MORE_WINDOW_MS).toBeGreaterThanOrEqual((LOAD_MORE_MAX_DELAY_S + LOAD_MORE_DURATION_S) * 1000);
  });

  it('EventsView: only the first new cards animate, on an inner wrapper, never on the FLIP article', () => {
    expect(events).toContain('const [newBatchFrom, setNewBatchFrom] = useState(null)');
    expect(events).toContain('setNewBatchFrom(visibleCount)');
    expect(events).toContain("newBatchIndexById.get(ev.id) < LOAD_MORE_ANIMATED_MAX ? 'load-more-in' : cascadeDelayById?.has(ev.id) ? 'cascade-in' : undefined");
    expect(events).toContain('loadMoreDelayS(newBatchIndexById.get(ev.id), 2)');
    // El encabezado de un mes nuevo que abre el lote también baja suave.
    expect(events).toContain("newBatchIndexById?.has(group.events[0]?.id)");
    // El <article> con registerFlip no lleva la clase: FLIP escribe
    // transform inline ahí y la animación con fill both lo taparía.
    const articleTag = events.slice(events.indexOf('<article key={ev.id}'));
    expect(articleTag.slice(0, articleTag.indexOf('>'))).not.toContain('load-more-in');
    // La marca se limpia con la ventana compartida (también tapada por
    // keep-alive #732: el temporizador JS corre aunque el CSS pause).
    expect(events).toContain('window.setTimeout(() => setNewBatchFrom(null), LOAD_MORE_WINDOW_MS)');
    expect(events).toContain('className={isBackground ? "home-covered" : undefined}');
    // El scroll suave al primer evento nuevo sigue intacto: el lote
    // ocupa el sitio del botón y la vista se desliza lo mínimo.
    expect(events).toContain("pendingEventScrollRef.current = filteredEvents[visibleCount]?.id");
    expect(events).toContain("smoothScrollIntoView(el, 'nearest')");
  });

  it('EventsView: newBatchIndexById is declared AFTER filteredEvents (no TDZ crash)', () => {
    // Regresión del PR #137: en el PR #136 el useMemo del lote vivía
    // antes que el const de filteredEvents y lo leía en su arreglo de
    // dependencias → ReferenceError al montar → "Algo salió mal" en /eventos.
    const filteredAt = events.indexOf('const filteredEvents = useMemo');
    const batchAt = events.indexOf('const newBatchIndexById = useMemo');
    expect(filteredAt).toBeGreaterThan(-1);
    expect(batchAt).toBeGreaterThan(-1);
    expect(batchAt).toBeGreaterThan(filteredAt);
  });

  it('HomeView: category (Virtuoso) and search "Ver más" animate only the first new cards', () => {
    expect(home).toContain('const [newBatchFrom, setNewBatchFrom] = React.useState(null)');
    expect(home).toContain('setNewBatchFrom(finalDisplayList.length)');
    expect(home).toContain('setNewBatchFrom(displayList.length)');
    expect(home).toContain('index < newBatchFrom + LOAD_MORE_ANIMATED_MAX');
    // El lote nuevo va primero en el ternario; la cascada solo cubre el
    // lote inicial. Los dos botones comparten la misma marca.
    expect(home.split("isNewBatch ? 'load-more-in' : isInitialBatch ? 'cascade-in' : undefined").length - 1).toBe(2);
    expect(home).toContain('loadMoreDelayS(index - newBatchFrom)');
    expect(home).toContain('window.setTimeout(() => setNewBatchFrom(null), LOAD_MORE_WINDOW_MS)');
  });

  it('HomeTopGrids: only the 5 new cards of each "Ver 5 más" animate, on an inner wrapper', () => {
    expect(grids).toContain("freshFavs && index >= 5 ? 'load-more-in' : cascadeActive && index < 5 ? 'cascade-in' : undefined");
    expect(grids).toContain("freshRated && index >= 5 ? 'load-more-in' : cascadeActive && index < 5 ? 'cascade-in' : undefined");
    expect(grids).toContain('loadMoreDelayS(index - 5)');
    // El div de FLIP (registerRated) no lleva la clase.
    const flipDiv = grids.slice(grids.indexOf('registerRated(b.id)(el)'));
    expect(flipDiv.slice(0, flipDiv.indexOf('>'))).not.toContain('load-more-in');
    // El scroll suave a la 6ª tarjeta sigue intacto.
    expect(grids).toContain("smoothScrollIntoView(firstNewFavRef.current, 'nearest')");
    expect(grids).toContain("smoothScrollIntoView(firstNewRatedRef.current, 'nearest')");
  });

  it('TripsView: only the first newly loaded articles animate', () => {
    expect(trips).toContain('const [newBatchFrom, setNewBatchFrom] = useState(null)');
    expect(trips).toContain('setNewBatchFrom(visibleCount)');
    expect(trips).toContain("idx < newBatchFrom + LOAD_MORE_ANIMATED_MAX ? 'load-more-in' : cascadeActive && idx < 6 ? 'cascade-in' : undefined");
    expect(trips).toContain('loadMoreDelayS(idx - newBatchFrom)');
  });

  it('no "Ver más" list keeps the old scaleY entrance', () => {
    for (const src of [home, events, grids, trips]) {
      expect(src).not.toContain('scale-in-ver-top');
    }
  });

  it('CountryPickerDropdown keeps scale-in-ver-top for the expanded states list', () => {
    expect(css).toContain('@keyframes scale-in-ver-top');
    expect(css).toContain('animation: scale-in-ver-top 0.5s cubic-bezier(0.250, 0.460, 0.450, 0.940) both');
    const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(reduced).toContain('.scale-in-ver-top');
    expect(picker).toContain('<div className="scale-in-ver-top" style={{ padding: "0 0 4px 12px"');
    expect(picker).toContain('<div className="scale-in-ver-top" style={{ display: "flex", flexDirection: "column" }}>');
    // La animación propia del panel lateral (spring x:'100%'→0) sigue intacta.
    expect(picker).toContain("initial={isWelcome ? { opacity: 0, scale: 0.95 } : { x: '100%' }}");
  });
});
