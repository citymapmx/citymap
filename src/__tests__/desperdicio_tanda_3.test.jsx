// Tanda 3 de la auditoría de desperdicio (11 dic 2026): filas del
// menú memoizadas (hallazgo 5), reloj por firma (8), estado volátil
// fuera de la raíz (12) y navegación que duerme quieta (14).
// Aurora, cristal y easing de pines intactos.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildCartByProduct } from '../lib/menuCartIndex.js';
import { localHourKey, utcDayKey, openStatesSignature } from '../lib/timeSignature.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('Hallazgo 5: índice del carrito por producto', () => {
  it('agrupa total, primer y último ítem por producto', () => {
    const items = [
      { id: 'a', product: { id: 'p1' }, quantity: 2 },
      { id: 'b', product: { id: 'p2' }, quantity: 1 },
      { id: 'c', product: { id: 'p1' }, quantity: 3 },
    ];
    const index = buildCartByProduct(items);
    expect(index.get('p1')).toEqual({ total: 5, firstId: 'a', firstQty: 2, lastId: 'c', lastQty: 3 });
    expect(index.get('p2')).toEqual({ total: 1, firstId: 'b', firstQty: 1, lastId: 'b', lastQty: 1 });
    expect(index.get('p3')).toBeUndefined();
  });

  it('carrito vacío o nulo da índice vacío', () => {
    expect(buildCartByProduct([]).size).toBe(0);
    expect(buildCartByProduct(null).size).toBe(0);
    expect(buildCartByProduct([{ id: 'x', quantity: 1 }]).size).toBe(0);
  });
});

describe('Hallazgo 5: fila del menú memoizada', () => {
  const src = read('../components/store/BusinessStore.jsx');

  it('ProductRow es memo y recibe primitivos del carrito, no el carrito entero', () => {
    expect(src).toContain('const ProductRow = memo(function ProductRow({');
    expect(src).toContain('totalInCart={cartEntry?.total || 0}');
    expect(src).not.toContain('items.filter(i => i.product.id === product.id)');
    expect(src).toContain('const cartByProduct = useMemo(() => buildCartByProduct(items), [items]);');
  });

  it('suscripciones con selector fino en los 4 stores', () => {
    expect(src).toContain('useUIStore(s => s.dark)');
    expect(src).toContain('useDataStore(s => s.cities)');
    expect(src).toContain('useAuthStore(s => s.user)');
    expect(src).toContain('useCart(s => s.items)');
    expect(src).not.toContain('useUIStore()');
    expect(src).not.toContain('useDataStore()');
    expect(src).not.toContain('useAuthStore()');
    expect(src).not.toContain('= useCart()');
  });

  it('el comportamiento de la fila no cambia: +, stepper, visor y fuera de horario', () => {
    expect(src).toContain("const canOpenModal = !soldOut && (menuIntent !== 'local' || hasOptions);");
    expect(src).toContain('if (offHours) { showOffHoursNotice(cat); return; }');
    expect(src).toContain('onAddRow(productWithCategory, businessId)');
    expect(src).toContain('if (lastCartQty === 1) removeItem(lastCartId); else updateQuantity(lastCartId, lastCartQty - 1);');
    expect(src).toContain('if (firstCartQty === 1) removeItem(firstCartId); else updateQuantity(firstCartId, firstCartQty - 1);');
  });
});

describe('Hallazgo 8: firmas del reloj', () => {
  it('hora local y día UTC', () => {
    const d = new Date('2026-12-14T18:30:00Z');
    expect(utcDayKey(d)).toBe('2026-12-14');
    expect(localHourKey(d)).toBe(d.getHours());
  });

  it('la firma de abiertos cambia al abrir/cerrar y no entre minutos quietos', () => {
    // Lunes 14 dic 2026, America/Mexico_City = UTC-6.
    const biz = [{ id: 'b1', schedule: { lun: '9:00 AM - 10:00 PM' } }];
    const at = (utc) => openStatesSignature(biz, 'America/Mexico_City', new Date(utc));
    const noon = at('2026-12-14T18:00:00Z'); // 12:00 local, abierto
    const noonLater = at('2026-12-14T18:01:00Z');
    const beforeOpen = at('2026-12-14T14:59:00Z'); // 08:59 local
    const atOpen = at('2026-12-14T15:00:00Z'); // 09:00 local
    const atClose = at('2026-12-15T04:00:00Z'); // 22:00 local
    expect(noon).toBe(noonLater);
    expect(beforeOpen).not.toBe(atOpen);
    expect(atOpen).toBe(noon);
    expect(atClose).not.toBe(noon);
    expect(openStatesSignature([], 'America/Mexico_City', new Date())).toBe('');
  });

  it('ninguna vista se suscribe a `now` directo', () => {
    for (const p of ['../views/HomeView.jsx', '../views/DetailView.jsx', '../views/EventsView.jsx']) {
      expect(read(p)).not.toContain('useTimeStore(s => s.now)');
    }
    expect(read('../views/HomeView.jsx')).toContain('openStatesSignature(timePool');
    expect(read('../views/EventsView.jsx')).toContain('eventCalendarDay(s.now, cityTimeZone)');
    // El saludo sigue por firma del reloj; la frase de la píldora
    // alterna al entrar al inicio, sin temporizador (14 dic 2026,
    // Jonathan: «cada vez que entres al inicio»): la franja también
    // va por firma y el hero no tiene intervalo propio.
    const hero = read('../components/home/HomeHero.jsx');
    expect(hero).toContain('useTimeStore(s => getHeroGreeting(t, s.now,');
    expect(hero).toContain('useTimeStore(s => heroSubtitleSlotAt(s.now,');
    expect(hero).toContain('nextHeroSubtitleIndexOnEntry');
    expect(hero).not.toContain('setInterval');
    expect(hero).not.toContain('useTimeStore(s => s.now)');
  });

  it('el reloj se pausa en segundo plano y actualiza al volver', () => {
    const src = read('../store/useTimeStore.js');
    expect(src).toContain("document.addEventListener('visibilitychange'");
    expect(src).toContain('if (document.hidden)');
  });
});

describe('Hallazgo 12: texto de reseña fuera del estado raíz', () => {
  it('App guarda el texto en ref y el textarea es no controlado', () => {
    const app = read('../App.jsx');
    expect(app).toContain('const reviewTextRef = useRef("");');
    expect(app).not.toContain('const [reviewText, setReviewText]');
    expect(app).toContain('text: reviewTextRef.current.trim(),');
    for (const p of ['../views/DetailView.jsx', '../components/ExperienceViewer.jsx']) {
      const src = read(p);
      expect(src).toContain('defaultValue={reviewTextRef.current}');
      expect(src).not.toContain('value={reviewText}');
    }
  });

  it('el listener de scroll solo avisa al cruzar el umbral', () => {
    const app = read('../App.jsx');
    expect(app).toContain('if (next !== last)');
  });
});

describe('Hallazgo 14: navegación que duerme quieta, sin tocar el easing', () => {
  const src = read('../components/GMap.jsx');

  it('el rumbo solo avisa a React cuando cambia', () => {
    expect(src).toContain('if (appliedMapHeadingRef.current !== value)');
    expect(src).toContain('applyMapHeading(next);');
  });

  it('el loop rAF duerme al llegar y despierta con cada fix', () => {
    expect(src).toContain('navLoopWakeRef.current = schedule;');
    expect(src).toContain('if (settled)');
    expect(src).toContain('navLoopWakeRef.current?.();');
    // El deslizamiento sigue igual: smoothNavStep en cada frame activo.
    expect(src).toContain('const next = smoothNavStep(navDisplayRef.current, target, dt);');
  });
});

describe('Fuera de alcance intacto', () => {
  it('aurora y cristal no se tocaron en esta tanda', () => {
    const app = read('../App.jsx');
    expect(app).toContain('CosmicBackground');
    expect(read('../components/BottomNav.jsx')).toContain('backdropFilter');
  });
});
