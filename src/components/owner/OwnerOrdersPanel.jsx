import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQueryClient } from '@tanstack/react-query';
import Icon from '../ui/Icon.jsx';
import { sb } from '../../lib/supabase.js';
import { useTranslation } from '../../hooks/useTranslation.js';
import { useDataStore } from '../../store/useDataStore.js';
import { useUIStore } from '../../store/useUIStore.js';
import { currencyForCity, getCountryCode } from '../../lib/domain.js';
import { CITY_TZ } from '../../lib/constants.js';
import { safeAreaTop } from '../../lib/safeArea.js';
import { whatsappNumberForCountry } from '../../lib/storeUtils.js';
import {
  canTransitionOrder,
  countNewOrders,
  deleteOwnerOrder,
  fetchOwnerOrders,
  formatOrderDateTime,
  formatOrderMoney,
  formatOrderTime,
  groupCustomers,
  isMissingOrdersTableError,
  NEXT_ORDER_STATUS,
  orderFolioDisplay,
  OWNER_ORDERS_HISTORY_LIMIT,
  OWNER_ORDERS_LIMIT,
  summarizeDayOrders,
  updateOrderPayment,
  updateOrderStatus,
  visibleOrderStatus,
} from '../../lib/menuOrders.js';
import {
  findNewOrders, orderIdSet, playNewOrderSound, unlockNewOrderSound,
} from '../../lib/newOrderAlert.js';
import { searchMatches } from '../../lib/utils.js';
import { updateMenuCacheProductAvailability } from '../../lib/offlineCache.js';
import {
  buildShiftSummaryText, closeOwnerShift, countPendingOrders,
  openOwnerShift, readOwnerShift, summarizeShiftOrders, writeOwnerShift,
} from '../../lib/ownerShift.js';
import {
  buildOrderTicketLines, ORDER_TICKET_PRINT_CSS, TICKET_PRINT_BODY_CLASS,
} from '../../lib/orderTicket.js';
import {
  buildTodayHeaderText, buildWeekSummaryText, carriedDaysAgo,
  countDayOrdersByStatus, dateKeyToUtcNoon, isShiftFromPreviousDay,
  orderCardAlert, searchOrderHistory, selectDayOrders, summarizeWeekOrders,
} from '../../lib/ownerOrdersOps.js';
import {
  markOrderPrinted, ordersToAutoPrint, readAutoPrintState, writeAutoPrintState,
} from '../../lib/ownerAutoPrint.js';
import { cashChange, parseCashInput, quickCashAmounts } from '../../lib/ownerCash.js';
import { buildOwnerPanelUrl } from '../../lib/ownerPanelLink.js';

// Panel de administración del negocio (14 dic 2026, Jonathan):
// vive en Mi Perfil → Mi Negocio y en citymap.mx/mipanel, y solo lo
// abre el dueño (o admin). Copia lo útil de WEED DEM BOYZ — pedidos
// guardados con flujo de cocina Nuevo → Preparando → Listo →
// Entregado (20 dic 2026, opción A de Jonathan), historial y resumen del día — adaptado
// a muchos negocios: la RLS de menu_orders solo deja leer los
// pedidos de ESTE negocio a su dueño. «Clientes» ya no es píldora
// dentro del panel (15 dic 2026): queda como acceso separado en
// Mi Negocio → Clientes, que abre este mismo componente directo en
// Clientes (initialTab='clientes', sin píldoras ni turno). Los
// datos de clientes (nombre/teléfono) nunca salen de aquí.
//
// Se carga lazy desde AccountView: no pesa en el arranque. Mientras
// está abierto revisa pedidos nuevos cada 15 s con un conteo ligero
// y refresca la lista cada 30 s (sin blur ni animaciones caras:
// gama baja); al entrar un pedido nuevo suena un aviso corto (tras
// la primera interacción, como exige el navegador) y sale un aviso
// visual con botón a Pedidos. Si la tabla aún no existe, avisa que
// falta activar.
//
// Pestaña «Menú» (14 dic 2026, Jonathan): marcar agotados y
// reactivar sin salir del panel. Usa el MISMO campo y la
// MISMA escritura que «Editar menú o catálogo» (StoreProductsTab):
// store_products.is_available con sb.patch; el menú público muestra
// los is_available=false como «Agotado», sin botón de pedir. Sin
// esquema nuevo. Al guardar hay que invalidar las consultas del
// menú y parchear la copia del teléfono, igual que hace Editar menú
// (StoreAdminPanel.loadData): sin eso, la caché de 30 min seguía
// sirviendo el producto normal con + (Barbarella, 14 dic 2026).
//
// Turno y corte (14 dic 2026, Jonathan): abrir/cerrar turno y corte
// con ventas y desgloses, estilo WEED DEM BOYZ pero SIN repartidores
// ni liquidación. El turno vive en localStorage por negocio (por
// dispositivo) y el corte se deriva de los menu_orders ya cargados;
// sin turno, corte de hoy etiquetado. Encabezado limpio A (21 dic
// 2026, Jonathan): negocio + sección, imprimir y menú (compartir
// enlace, abrir/cerrar turno), una sola línea turno+hoy, sin
// «Ver corte» duplicado ni recargar; el detalle vive en la píldora
// «Corte» (turno/hoy/semana) y el historial en la suya.
const STATUS_STYLE = {
  nuevo: { bg: '#FEF3C7', color: '#92400E', border: '#FDE68A' },
  en_preparacion: { bg: '#DBEAFE', color: '#1D4ED8', border: '#BFDBFE' },
  listo: { bg: '#EDE9FE', color: '#6D28D9', border: '#DDD6FE' },
  entregado: { bg: '#DCFCE7', color: '#166534', border: '#BBF7D0' },
  cancelado: { bg: '#FEE2E2', color: '#991B1B', border: '#FECACA' },
};

export default function OwnerOrdersPanel({ biz, T, dark = false, toast$, initialTab = 'pedidos', onClose }) {
  const { t, lang } = useTranslation();
  const queryClient = useQueryClient();
  const cities = useDataStore((s) => s.cities);
  const [tab, setTab] = useState(
    initialTab === 'clientes' ? 'clientes' : initialTab === 'menu' ? 'menu' : 'pedidos',
  );
  // Abrir en «Activos» (20 dic 2026, flujo de cocina): al entrar a
  // Pedidos se ve toda la cocina por atender (nuevo + preparando +
  // listo), no lo que ya pasó ni un solo paso escondido.
  const [filter, setFilter] = useState('activos');
  // Mi Negocio → Clientes: acceso separado, no una píldora del
  // panel (15 dic 2026, Jonathan). En ese modo no van título del
  // panel, turno, encabezado de hoy ni píldoras: solo Clientes.
  const customersOnly = initialTab === 'clientes';
  // Oculta el FAB de administración global mientras este panel
  // está abierto (21 dic 2026); al desmontar vuelve solo.
  useEffect(() => {
    useUIStore.getState().setOwnerPanelOpen(1);
    return () => useUIStore.getState().setOwnerPanelOpen(-1);
  }, []);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [missingTable, setMissingTable] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [expandedOrderId, setExpandedOrderId] = useState(null);
  const [expandedCustomerKey, setExpandedCustomerKey] = useState(null);
  const [savingId, setSavingId] = useState(null);
  // Aviso de pedido nuevo: cuántos entraron desde la última lectura.
  const [newOrderAlert, setNewOrderAlert] = useState(0);
  // Pestaña Menú: categorías con sus productos (solo lo necesario
  // para agotar/reactivar; sin opciones ni fotos, ligero).
  const [menuCats, setMenuCats] = useState(null);
  const [menuLoading, setMenuLoading] = useState(false);
  const [menuError, setMenuError] = useState(false);
  const [menuSearch, setMenuSearch] = useState('');
  const [togglingId, setTogglingId] = useState(null);
  // Turno en este dispositivo (localStorage por negocio) y periodo
  // del corte: el turno (abierto o el último cerrado) o hoy.
  const [shift, setShift] = useState(() => readOwnerShift(
    typeof window !== 'undefined' ? window.localStorage : null, biz?.id,
  ));
  const [cortePeriod, setCortePeriod] = useState('turno');
  const [deletingId, setDeletingId] = useState(null);
  // Reloj ligero (30 s) para el cronómetro por pedido y el cambio
  // de día: solo repinta textos de tiempo, nada pesado.
  const [nowTick, setNowTick] = useState(() => new Date());
  // Historial/semana: hasta 1,000 pedidos, pedidos solo al abrirlos
  // (el día a día sigue con 300 y refresco ligero).
  const [historyOrders, setHistoryOrders] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState(false);
  const [historyQuery, setHistoryQuery] = useState('');
  const [historyRange, setHistoryRange] = useState('todo');
  const [weekOffset, setWeekOffset] = useState(0);
  const [ticketOrder, setTicketOrder] = useState(null);
  const aliveRef = useRef(true);
  const knownOrderIdsRef = useRef(null);
  const newCountRef = useRef(0);
  // Impresión automática (15 dic 2026, Jonathan): interruptor por
  // negocio en este dispositivo, apagado por defecto. Solo con este
  // panel abierto: al entrar un pedido nuevo se encola su ticket con
  // el mismo mecanismo de siempre, uno por uno sin pisarse. El
  // sistema puede pedir confirmación al imprimir (iOS/AirPrint
  // puede abrir la vista previa); no hay Bluetooth/ESC-POS directo.
  const [autoPrintEnabled, setAutoPrintEnabled] = useState(() => readAutoPrintState(
    typeof window !== 'undefined' ? window.localStorage : null, biz?.id,
  ).enabled);
  const autoPrintRef = useRef(null);
  if (autoPrintRef.current === null) {
    autoPrintRef.current = readAutoPrintState(
      typeof window !== 'undefined' ? window.localStorage : null, biz?.id,
    );
  }
  // Caja simple: hoja de cobro del pedido elegido.
  const [printSettingsOpen, setPrintSettingsOpen] = useState(false);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [menuOrderId, setMenuOrderId] = useState(null);
  const [cashOrder, setCashOrder] = useState(null);
  const [cashMethod, setCashMethod] = useState('efectivo');
  const [cashReceivedInput, setCashReceivedInput] = useState('');
  const [savingPaymentId, setSavingPaymentId] = useState(null);

  // ── Cola de impresión de tickets ───────────────────────────────
  // Manual y automática comparten cola: nunca dos tickets a la vez.
  // Cada uno espera a que se cierre el diálogo del sistema
  // (afterprint) antes de lanzar el siguiente; si afterprint no
  // llega (WebView), un respaldo largo libera la cola. La clase del
  // body se quita al terminar, nunca justo tras window.print(),
  // porque en Android la vista previa se genera de forma asíncrona.
  const printQueueRef = useRef([]);
  const printingRef = useRef(false);
  const currentPrintIdRef = useRef(null);
  const printCleanupRef = useRef(null);
  const printLaunchTimerRef = useRef(null);
  const printDepsRef = useRef({ t, toast$, bizId: biz?.id });
  const processPrintQueueRef = useRef(null);
  useEffect(() => { printDepsRef.current = { t, toast$, bizId: biz?.id }; });

  const finishPrintTicket = useCallback(() => {
    if (printCleanupRef.current) {
      window.removeEventListener('afterprint', printCleanupRef.current.onAfterPrint);
      clearTimeout(printCleanupRef.current.timer);
      printCleanupRef.current = null;
    }
    document.body.classList.remove(TICKET_PRINT_BODY_CLASS);
    setTicketOrder(null);
    printingRef.current = false;
    currentPrintIdRef.current = null;
    // Siguiente de la cola, si entró otro pedido mientras tanto.
    processPrintQueueRef.current?.();
  }, []);

  const processPrintQueue = useCallback(() => {
    if (printingRef.current) return;
    const job = printQueueRef.current.shift();
    if (!job) return;
    printingRef.current = true;
    currentPrintIdRef.current = job.order.id;
    setTicketOrder(job.order);
    // Esperar a que React pinte el portal del ticket en el body.
    printLaunchTimerRef.current = setTimeout(() => {
      try {
        if (printCleanupRef.current) {
          window.removeEventListener('afterprint', printCleanupRef.current.onAfterPrint);
          clearTimeout(printCleanupRef.current.timer);
        }
        const onAfterPrint = () => finishPrintTicket();
        const timer = setTimeout(finishPrintTicket, 5 * 60 * 1000);
        printCleanupRef.current = { onAfterPrint, timer };
        window.addEventListener('afterprint', onAfterPrint);
        document.body.classList.add(TICKET_PRINT_BODY_CLASS);
        // Marcado como impreso al lanzar la impresión: si el dueño
        // cancela el diálogo, no se reintenta solo (puede imprimir
        // a mano desde la tarjeta). Así nunca sale dos veces solo.
        const printedState = {
          ...autoPrintRef.current,
          printedIds: markOrderPrinted(autoPrintRef.current.printedIds, job.order.id),
        };
        // Solo se actualiza el estado en memoria si sigue siendo el
        // mismo negocio que encoló el ticket (admin puede cambiar).
        if (job.bizId === printDepsRef.current.bizId) {
          autoPrintRef.current = printedState;
        }
        writeAutoPrintState(
          typeof window !== 'undefined' ? window.localStorage : null,
          job.bizId, printedState,
        );
        window.print();
      } catch {
        finishPrintTicket();
        printDepsRef.current.toast$?.(
          printDepsRef.current.t('pedidos_ticket_error', 'No se pudo abrir la impresión, inténtalo de nuevo'),
        );
      }
    }, 60);
  }, [finishPrintTicket]);
  useEffect(() => { processPrintQueueRef.current = processPrintQueue; }, [processPrintQueue]);

  const enqueuePrint = useCallback((order, { auto = false } = {}) => {
    if (!order?.id) return;
    if (auto) {
      const queuedIds = [
        currentPrintIdRef.current,
        ...printQueueRef.current.map((job) => job.order.id),
      ].filter(Boolean);
      const [allowed] = ordersToAutoPrint([order], {
        enabled: autoPrintRef.current.enabled,
        printedIds: autoPrintRef.current.printedIds,
        queuedIds,
      });
      if (!allowed) return;
    }
    printQueueRef.current.push({ order, auto, bizId: printDepsRef.current.bizId });
    processPrintQueue();
  }, [processPrintQueue]);

  const printTicket = useCallback((order) => enqueuePrint(order), [enqueuePrint]);

  // Si el panel se cierra con la impresión en curso, no dejar la
  // clase puesta en el body ni trabajos en la cola.
  useEffect(() => () => {
    printQueueRef.current = [];
    clearTimeout(printLaunchTimerRef.current);
    if (printCleanupRef.current) {
      window.removeEventListener('afterprint', printCleanupRef.current.onAfterPrint);
      clearTimeout(printCleanupRef.current.timer);
      printCleanupRef.current = null;
    }
    document.body.classList.remove(TICKET_PRINT_BODY_CLASS);
  }, []);

  // «Clientes» de Mi Negocio abre directo en Clientes y «Pedidos» en
  // Pedidos (14 dic 2026, Jonathan): si el panel ya estaba montado y
  // cambia la pestaña pedida, se sigue; AccountView además lo remonta
  // con key por negocio+pestaña.
  useEffect(() => {
    setTab(initialTab === 'clientes' ? 'clientes' : initialTab === 'menu' ? 'menu' : 'pedidos');
  }, [initialTab]);

  const bizId = biz?.id;
  // Si el panel cambia de negocio (admin), el turno es el de ESE
  // negocio en este dispositivo, nunca el del anterior.
  useEffect(() => {
    setShift(readOwnerShift(
      typeof window !== 'undefined' ? window.localStorage : null, bizId,
    ));
    setCortePeriod('turno');
    setHistoryOrders(null);
    setHistoryError(false);
    setWeekOffset(0);
    setFilter('activos');
    setCashOrder(null);
    // Otro negocio: su interruptor de impresión y detección desde
    // cero, para no avisar ni imprimir pedidos viejos de ese negocio
    // como si acabaran de entrar.
    const autoPrint = readAutoPrintState(
      typeof window !== 'undefined' ? window.localStorage : null, bizId,
    );
    autoPrintRef.current = autoPrint;
    setAutoPrintEnabled(autoPrint.enabled);
    knownOrderIdsRef.current = null;
    newCountRef.current = 0;
    printQueueRef.current = [];
  }, [bizId]);
  const currency = currencyForCity(biz?.city_slug, cities || []);
  const timeZone = CITY_TZ[biz?.city_slug] || null;
  const countryCode = getCountryCode(biz?.city_slug, cities || []);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!bizId) return;
    if (!silent) setLoading(true);
    try {
      const rows = await fetchOwnerOrders(sb, bizId);
      if (!aliveRef.current) return;
      // Aviso/sonido al entrar un pedido nuevo (14 dic 2026): la
      // primera lectura solo registra los que ya estaban; en las
      // siguientes, un id nuevo en estado «nuevo» avisa. El sonido
      // solo suena si el dueño ya tocó la pantalla (el navegador
      // exige interacción previa); el aviso visual sale siempre.
      const fresh = findNewOrders(knownOrderIdsRef.current, rows);
      knownOrderIdsRef.current = orderIdSet(rows);
      newCountRef.current = rows.filter((o) => visibleOrderStatus(o.status) === 'nuevo').length;
      if (fresh.length > 0) {
        setNewOrderAlert((prev) => prev + fresh.length);
        playNewOrderSound();
        // Impresión automática: solo los que acaban de entrar con
        // el panel abierto y el interruptor prendido, una sola vez
        // cada uno. Si imprimir falla o se cancela, el aviso y el
        // panel siguen igual (la cola no bloquea la carga).
        ordersToAutoPrint(fresh, {
          enabled: autoPrintRef.current.enabled,
          printedIds: autoPrintRef.current.printedIds,
          queuedIds: [
            currentPrintIdRef.current,
            ...printQueueRef.current.map((job) => job.order.id),
          ].filter(Boolean),
        }).forEach((order) => enqueuePrint(order, { auto: true }));
      }
      setOrders(rows);
      setMissingTable(false);
      setLoadError(false);
    } catch (err) {
      if (!aliveRef.current) return;
      if (isMissingOrdersTableError(err)) setMissingTable(true);
      else if (!silent) setLoadError(true);
    } finally {
      if (aliveRef.current && !silent) setLoading(false);
    }
  }, [bizId, enqueuePrint]);

  useEffect(() => {
    aliveRef.current = true;
    load();
    // Cada 15 s un conteo ligero de nuevos (HEAD, sin traer filas):
    // si subió, se refresca la lista y load() avisa con sonido. Cada
    // 30 s refresco completo igual que antes (estados que movió otro
    // dispositivo, resumen del día).
    let tick = 0;
    const id = setInterval(async () => {
      tick += 1;
      if (tick % 2 === 0) { load({ silent: true }); return; }
      if (!bizId || knownOrderIdsRef.current === null) return;
      const n = await countNewOrders(sb, bizId);
      if (aliveRef.current && n > newCountRef.current) load({ silent: true });
    }, 15000);
    return () => { aliveRef.current = false; clearInterval(id); };
  }, [load, bizId]);

  // Cronómetro/día limpio: un tick cada 30 s basta para que el
  // tiempo de espera y el cambio de día se reflejen sin repintar
  // todo el panel cada segundo.
  useEffect(() => {
    const id = setInterval(() => setNowTick(new Date()), 30000);
    return () => clearInterval(id);
  }, []);

  // Menú para agotar/reactivar: se pide solo al abrir la pestaña
  // (no pesa si el dueño solo viene a ver pedidos) y con un select
  // ligero, sin opciones ni fotos.
  const loadMenu = useCallback(async () => {
    if (!bizId) return;
    setMenuLoading(true);
    setMenuError(false);
    try {
      const rows = await sb.get(
        'store_categories',
        `?business_id=eq.${bizId}&select=id,name,sort_order,store_products(id,name,description,price,is_available,sort_order)&order=sort_order.asc`,
      );
      if (!aliveRef.current) return;
      const cats = (Array.isArray(rows) ? rows : []).map((cat) => ({
        ...cat,
        store_products: [...(cat.store_products || [])]
          .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0)),
      }));
      setMenuCats(cats);
    } catch {
      if (aliveRef.current) setMenuError(true);
    } finally {
      if (aliveRef.current) setMenuLoading(false);
    }
  }, [bizId]);

  useEffect(() => {
    if (tab === 'menu' && menuCats === null && !menuLoading && !menuError) loadMenu();
  }, [tab, menuCats, menuLoading, menuError, loadMenu]);

  // Carga ampliada para historial/semana (1,000 pedidos): solo al
  // abrir esas vistas, una vez por negocio; el refresco de 30 s del
  // día sigue ligero con 300.
  const loadHistory = useCallback(async () => {
    if (!bizId || historyLoading) return;
    setHistoryLoading(true);
    try {
      const rows = await fetchOwnerOrders(sb, bizId, { limit: OWNER_ORDERS_HISTORY_LIMIT });
      if (aliveRef.current) setHistoryOrders(rows);
    } catch {
      // Sin carga ampliada se busca sobre lo ya cargado (300) y la
      // vista dice el límite; nunca se inventa historial ni se
      // vacía lo que ya había.
      if (aliveRef.current) setHistoryError(true);
    } finally {
      if (aliveRef.current) setHistoryLoading(false);
    }
  }, [bizId, historyLoading]);

  useEffect(() => {
    if ((tab === 'historial' || (tab === 'corte' && cortePeriod === 'semana'))
      && historyOrders === null && !historyLoading && !historyError) {
      loadHistory();
    }
  }, [tab, cortePeriod, historyOrders, historyLoading, historyError, loadHistory]);

  // Agotar/reactivar: misma escritura que Editar menú
  // (StoreProductsTab.toggleAvailable): patch de is_available. Se
  // pinta al instante y, si la base no guarda (RLS/red), se revierte
  // y se avisa: nunca queda marcado algo que no se guardó.
  const toggleProductAvailable = async (product) => {
    if (togglingId) return;
    const next = !product.is_available;
    setTogglingId(product.id);
    setMenuCats((prev) => (prev || []).map((cat) => ({
      ...cat,
      store_products: (cat.store_products || []).map((p) => (
        p.id === product.id ? { ...p, is_available: next } : p
      )),
    })));
    try {
      const rows = await sb.patch('store_products', product.id, { is_available: next });
      // sb.patch ya lanza si RLS devuelve 200 con []; si la fila que
      // vuelve no trae el valor nuevo, tampoco se anuncia guardado.
      if (Array.isArray(rows) && rows[0] && rows[0].is_available !== next) {
        throw new Error('No se guardó el cambio. Inténtalo de nuevo.');
      }
      // Menú público al instante en este teléfono: parchear la copia
      // guardada (cg_menu_<biz>) e invalidar productos y promos de
      // React Query; sin esto la caché SWR de 30 min gana y el
      // agotado sigue saliendo normal, con botón +.
      updateMenuCacheProductAvailability(bizId, product.id, next);
      queryClient.invalidateQueries({ queryKey: ['store-products', bizId] });
      queryClient.invalidateQueries({ queryKey: ['store-promotions', bizId] });
      toast$?.(next
        ? t('pedidos_menu_disponible_guardado', 'Producto disponible de nuevo')
        : t('pedidos_menu_agotado_guardado', 'Producto marcado como agotado'));
    } catch {
      setMenuCats((prev) => (prev || []).map((cat) => ({
        ...cat,
        store_products: (cat.store_products || []).map((p) => (
          p.id === product.id ? { ...p, is_available: product.is_available } : p
        )),
      })));
      toast$?.(t('pedidos_menu_error', 'No se pudo guardar, inténtalo de nuevo'));
    } finally {
      setTogglingId(null);
    }
  };

  const summary = useMemo(
    () => summarizeDayOrders(orders, { now: nowTick, timeZone }),
    [orders, nowTick, timeZone],
  );
  // Conteos del día limpio (hoy + pendientes arrastrados): los
  // entregados/cancelados de ayer ya no cuentan en las píldoras.
  const counts = useMemo(
    () => countDayOrdersByStatus(orders, { now: nowTick, timeZone }),
    [orders, nowTick, timeZone],
  );
  const pendingCount = useMemo(() => countPendingOrders(orders), [orders]);
  // Activos arrastrados de días anteriores: el resumen los nombra
  // aparte para que «0 pedidos de hoy» no confunda (21 dic 2026).
  const carriedActiveCount = useMemo(
    () => orders.filter((o) => carriedDaysAgo(o, { now: nowTick, timeZone }) !== null).length,
    [orders, nowTick, timeZone],
  );
  // Corte: el turno (abierto o último cerrado) o hoy, según la
  // píldora elegida; sin turno siempre es hoy y se etiqueta así.
  const corte = useMemo(() => summarizeShiftOrders(orders, {
    shift: shift && cortePeriod === 'turno' ? shift : null,
    timeZone,
  }), [orders, shift, cortePeriod, timeZone]);
  const customers = useMemo(() => groupCustomers(orders), [orders]);
  // Día limpio + cola KDS: hoy y pendientes arrastrados; activos
  // del más viejo al más nuevo (ownerOrdersOps.selectDayOrders).
  const visibleOrders = useMemo(
    () => selectDayOrders(orders, { filter, now: nowTick, timeZone }),
    [orders, filter, nowTick, timeZone],
  );
  // Semana e historial usan la carga ampliada (1,000) cuando ya se
  // pidió; antes de eso, lo que haya (300) sin fingir más.
  const extendedOrders = historyOrders || orders;
  const week = useMemo(
    () => summarizeWeekOrders(extendedOrders, { now: nowTick, timeZone, weekOffset }),
    [extendedOrders, nowTick, timeZone, weekOffset],
  );
  const historyResults = useMemo(
    () => searchOrderHistory(extendedOrders, {
      query: historyQuery, range: historyRange, now: nowTick, timeZone,
    }),
    [extendedOrders, historyQuery, historyRange, nowTick, timeZone],
  );
  const shiftStale = isShiftFromPreviousDay(shift, { now: nowTick, timeZone });
  const soldOutCount = useMemo(
    () => (menuCats || []).reduce(
      (sum, cat) => sum + (cat.store_products || []).filter((p) => !p.is_available).length,
      0,
    ),
    [menuCats],
  );
  const visibleMenuCats = useMemo(() => {
    const q = menuSearch.trim();
    return (menuCats || [])
      .map((cat) => ({
        ...cat,
        store_products: q
          ? (cat.store_products || []).filter((p) => searchMatches(q, p.name, p.description))
          : (cat.store_products || []),
      }))
      .filter((cat) => cat.store_products.length > 0);
  }, [menuCats, menuSearch]);
  // Menús grandes (600+ productos): se pintan las primeras 150 filas
  // y el buscador encuentra el resto, para no trabar gama baja.
  const { renderedMenuCats, hiddenMenuCount } = useMemo(() => {
    let budget = 150;
    let hidden = 0;
    const rendered = [];
    visibleMenuCats.forEach((cat) => {
      if (budget <= 0) { hidden += cat.store_products.length; return; }
      const slice = cat.store_products.slice(0, budget);
      hidden += cat.store_products.length - slice.length;
      budget -= slice.length;
      if (slice.length) rendered.push({ ...cat, store_products: slice });
    });
    return { renderedMenuCats: rendered, hiddenMenuCount: hidden };
  }, [visibleMenuCats]);

  const statusLabel = (status) => {
    const visible = visibleOrderStatus(status);
    return t(`pedidos_estado_${visible}`, {
      nuevo: 'Nuevo',
      en_preparacion: 'Preparando',
      listo: 'Listo',
      entregado: 'Entregado',
      cancelado: 'Cancelado',
    }[visible] || visible);
  };

  const orderTypeLabel = (type) => t(`pedidos_tipo_${type}`, {
    pickup: 'Recoger',
    delivery: 'Domicilio',
    dinein: 'Comer en el lugar',
  }[type] || type);

  const paymentLabel = (method) => (method === 'sin_pago'
    ? t('pedidos_corte_sin_pago', 'Sin pago registrado')
    : t(`pedido_pago_${method}`, {
      efectivo: 'Efectivo',
      transferencia: 'Transferencia',
      tarjeta: 'Tarjeta',
    }[method] || method));

  // Folio real guardado (#12) o, sin el SQL corrido, la referencia
  // del id etiquetada como referencia: el mismo texto en la tarjeta,
  // el historial del cliente, el ticket y la confirmación de borrado.
  const folioText = (order) => {
    const display = orderFolioDisplay(order);
    if (!display) return '';
    return display.kind === 'folio'
      ? `${t('pedidos_ticket_folio', 'Folio')} ${display.text}`
      : `${t('pedidos_ref', 'Ref.')} ${display.text}`;
  };

  // Filas de caja del corte (diario y semanal): cobrado por forma
  // real de cobro con conteo, tarjeta solo si hubo registro manual,
  // y pendiente por cobrar. Cancelados fuera.
  const collectedRows = (summary) => (summary?.collected ? [
    ...['efectivo', 'transferencia', 'tarjeta', 'sin_pago']
      .filter((m) => m === 'efectivo' || m === 'transferencia'
        || summary.collected[m].orders > 0)
      .map((m) => [
        paymentLabel(m),
        `${summary.collected[m].orders} · ${formatOrderMoney(summary.collected[m].sales, currency)}`,
      ]),
    [
      t('pedidos_corte_pendiente_cobrar', 'Pendiente por cobrar'),
      `${summary.pendingCollectionOrders} · ${formatOrderMoney(summary.pendingCollectionSales, currency)}`,
    ],
  ] : []);

  const changeStatus = async (order, next) => {
    if (savingId || !canTransitionOrder(order.status, next)) return;
    if (next === 'cancelado'
      && !window.confirm(t('pedidos_cancelar_confirmar', '¿Cancelar este pedido? Quedará en el historial como cancelado.'))) return;
    setSavingId(order.id);
    try {
      const saved = await updateOrderStatus(sb, order, next);
      setOrders((prev) => prev.map((o) => (o.id === order.id ? saved : o)));
      setHistoryOrders((prev) => (prev
        ? prev.map((o) => (o.id === order.id ? saved : o)) : prev));
      toast$?.(t('pedidos_estado_guardado', 'Pedido actualizado'));
    } catch {
      toast$?.(t('pedidos_estado_error', 'No se pudo actualizar el pedido, inténtalo de nuevo'));
    } finally {
      setSavingId(null);
    }
  };

  // Interruptor de impresión automática: se guarda por negocio en
  // este dispositivo. Prenderlo NO imprime el historial: solo se
  // imprimen los pedidos que entren nuevos de aquí en adelante con
  // el panel abierto.
  const toggleAutoPrint = () => {
    const next = { ...autoPrintRef.current, enabled: !autoPrintRef.current.enabled };
    autoPrintRef.current = next;
    setAutoPrintEnabled(next.enabled);
    const saved = writeAutoPrintState(
      typeof window !== 'undefined' ? window.localStorage : null, bizId, next,
    );
    if (!saved) {
      toast$?.(t('pedidos_imprimir_auto_error', 'No se pudo guardar el interruptor en este dispositivo'));
    }
  };

  // ── Caja simple ────────────────────────────────────────────────
  // Cobrar desde la tarjeta: hoja con total, forma de pago y, en
  // efectivo, con cuánto paga y el cambio al instante. Tarjeta solo
  // como registro manual si el pedido ya venía así; sin terminal.
  const openCashSheet = (order) => {
    const method = order.paid
      ? (order.paid_method || order.payment_method || 'efectivo')
      : (['efectivo', 'transferencia', 'tarjeta'].includes(order.payment_method)
        ? order.payment_method : 'efectivo');
    setCashMethod(method);
    setCashReceivedInput(order.paid && order.cash_received !== null
      && order.cash_received !== undefined
      ? String(order.cash_received)
      : String(order.total ?? ''));
    setCashOrder(order);
  };

  const applyPaidOrder = (saved) => {
    setOrders((prev) => prev.map((o) => (o.id === saved.id ? saved : o)));
    setHistoryOrders((prev) => (prev
      ? prev.map((o) => (o.id === saved.id ? saved : o)) : prev));
  };

  const confirmCashPayment = async () => {
    if (!cashOrder || savingPaymentId) return;
    const received = cashMethod === 'efectivo'
      ? parseCashInput(cashReceivedInput) : null;
    if (cashMethod === 'efectivo' && !cashChange(cashOrder.total, received).valid) return;
    setSavingPaymentId(cashOrder.id);
    try {
      const saved = await updateOrderPayment(sb, cashOrder, {
        paid: true, method: cashMethod, cashReceived: received,
      });
      applyPaidOrder(saved);
      setCashOrder(null);
      toast$?.(t('pedidos_cobrar_guardado', 'Pedido marcado como pagado'));
    } catch {
      toast$?.(t('pedidos_cobrar_error', 'No se pudo guardar el cobro, inténtalo de nuevo'));
    } finally {
      setSavingPaymentId(null);
    }
  };

  // Desmarcar/corregir si se equivocó, con confirmación simple.
  const unmarkPaid = async (order) => {
    if (!order || savingPaymentId) return;
    if (!window.confirm(t(
      'pedidos_cobrar_desmarcar_confirmar',
      '¿Desmarcar este pedido como pagado? Volverá a pendiente por cobrar.',
    ))) return;
    setSavingPaymentId(order.id);
    try {
      const saved = await updateOrderPayment(sb, order, { paid: false });
      applyPaidOrder(saved);
      if (cashOrder?.id === order.id) setCashOrder(null);
      toast$?.(t('pedidos_cobrar_desmarcado', 'Pedido marcado como pendiente'));
    } catch {
      toast$?.(t('pedidos_cobrar_error', 'No se pudo guardar el cobro, inténtalo de nuevo'));
    } finally {
      setSavingPaymentId(null);
    }
  };

  // ── Turno y corte ──────────────────────────────────────────────
  const persistShift = (next) => {
    setShift(next);
    const saved = writeOwnerShift(
      typeof window !== 'undefined' ? window.localStorage : null, bizId, next,
    );
    if (!saved) toast$?.(t('pedidos_turno_error', 'No se pudo guardar el turno en este dispositivo'));
    return saved;
  };

  const handleOpenShift = () => {
    if (persistShift(openOwnerShift())) {
      setCortePeriod('turno');
      toast$?.(t('pedidos_turno_abierto_ok', 'Turno abierto'));
    }
  };

  // Cerrar es simple (sin pasos obligatorios de liquidación): solo
  // confirma, avisando cuántos pedidos quedan sin entregar.
  const handleCloseShift = () => {
    if (!shift || shift.status !== 'open') return;
    const message = pendingCount === 0
      ? t('pedidos_cerrar_confirmar', '¿Cerrar el turno y ver el corte?')
      : pendingCount === 1
        ? t('pedidos_cerrar_pendientes_uno', 'Queda 1 pedido sin entregar. ¿Cerrar el turno de todos modos?')
        : t('pedidos_cerrar_pendientes', 'Quedan ${n} pedidos sin entregar. ¿Cerrar el turno de todos modos?', { n: pendingCount });
    if (!window.confirm(message)) return;
    if (persistShift(closeOwnerShift(shift))) {
      setCortePeriod('turno');
      setTab('corte');
      toast$?.(t('pedidos_turno_cerrado_ok', 'Turno cerrado. Aquí está tu corte.'));
    }
  };

  const corteLabels = () => ({
    title: corte.period === 'turno'
      ? t('pedidos_corte_turno', 'Corte del turno')
      : t('pedidos_corte_hoy', 'Corte de hoy'),
    shift: t('pedidos_turno', 'Turno'),
    today: t('pedidos_corte_hoy_corto', 'Hoy'),
    orders: t('pedidos_titulo', 'Pedidos'),
    sales: t('pedidos_corte_ventas', 'Ventas'),
    averageTicket: t('pedidos_ticket_promedio', 'Ticket promedio'),
    byStatus: t('pedidos_corte_por_estado', 'Por estado'),
    nuevo: statusLabel('nuevo'),
    en_preparacion: statusLabel('en_preparacion'),
    listo: statusLabel('listo'),
    entregado: statusLabel('entregado'),
    cancelado: statusLabel('cancelado'),
    notInSales: t('pedidos_corte_cancelados_nota', 'Los cancelados no cuentan en ventas.'),
    byType: t('pedidos_corte_por_tipo', 'Por tipo'),
    pickup: orderTypeLabel('pickup'),
    delivery: orderTypeLabel('delivery'),
    dinein: orderTypeLabel('dinein'),
    byPayment: t('pedidos_corte_por_pago', 'Por pago'),
    efectivo: paymentLabel('efectivo'),
    transferencia: paymentLabel('transferencia'),
    tarjeta: paymentLabel('tarjeta'),
    sinPago: paymentLabel('sin_pago'),
    collectedByPayment: t('pedidos_corte_cobrado', 'Cobrado por forma de pago'),
    pendingCollection: t('pedidos_corte_pendiente_cobrar', 'Pendiente por cobrar'),
    folios: t('pedidos_corte_folios', 'Folios'),
  });

  const corteText = () => buildShiftSummaryText(corte, {
    bizName: biz?.name || '', currency, lang, timeZone, labels: corteLabels(),
  });

  // Nombre del día de una clave YYYY-MM-DD en el idioma activo
  // (mediodía UTC: la clave ya es el día de la ciudad).
  const dayLabel = (dateKey) => {
    const date = dateKeyToUtcNoon(dateKey);
    if (!date) return dateKey;
    return new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'es-MX', {
      timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short',
    }).format(date);
  };
  // Hora pico como rango en 12 h: «7:00–8:00 p.m.».
  const hourRangeLabel = (hour) => {
    const fmt = (h) => new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'es-MX', {
      timeZone: 'UTC', hour: 'numeric', minute: '2-digit', hour12: true,
    }).format(new Date(Date.UTC(2026, 0, 1, h % 24)));
    return `${fmt(hour)}–${fmt(hour + 1)}`;
  };

  const weekText = () => buildWeekSummaryText(week, {
    bizName: biz?.name || '',
    currency,
    dayLabel,
    hourLabel: hourRangeLabel,
    labels: {
      title: t('pedidos_semana_titulo', 'Registro de la semana'),
      orders: t('pedidos_titulo', 'Pedidos'),
      ordersLower: t('pedidos_pedidos', 'pedidos'),
      sales: t('pedidos_corte_ventas', 'Ventas'),
      averageTicket: t('pedidos_ticket_promedio', 'Ticket promedio'),
      vsPrevious: t('pedidos_semana_vs', 'Contra la semana anterior'),
      byDay: t('pedidos_semana_por_dia', 'Por día'),
      bestDay: t('pedidos_semana_mejor_dia', 'Mejor día'),
      topProducts: t('pedidos_semana_top', 'Más vendidos'),
      peakHours: t('pedidos_semana_horas_pico', 'Horas pico'),
      byType: t('pedidos_corte_por_tipo', 'Por tipo'),
      pickup: orderTypeLabel('pickup'),
      delivery: orderTypeLabel('delivery'),
      dinein: orderTypeLabel('dinein'),
      byPayment: t('pedidos_corte_por_pago', 'Por pago'),
      efectivo: paymentLabel('efectivo'),
      transferencia: paymentLabel('transferencia'),
      tarjeta: paymentLabel('tarjeta'),
      sinPago: paymentLabel('sin_pago'),
      collectedByPayment: t('pedidos_corte_cobrado', 'Cobrado por forma de pago'),
      pendingCollection: t('pedidos_corte_pendiente_cobrar', 'Pendiente por cobrar'),
      cancelado: statusLabel('cancelado'),
      notInSales: t('pedidos_corte_cancelados_nota', 'Los cancelados no cuentan en ventas.'),
    },
  });

  // El texto a compartir/copiar/descargar según la vista del corte.
  const activeCorteText = () => (cortePeriod === 'semana' ? weekText() : corteText());

  const copyCorte = async () => {
    try {
      await navigator.clipboard.writeText(activeCorteText());
      toast$?.(t('pedidos_corte_copiado', 'Corte copiado'));
    } catch {
      toast$?.(t('pedidos_corte_error', 'No se pudo compartir el corte, inténtalo de nuevo'));
    }
  };

  // Imagen PNG del corte dibujada en canvas (sin librerías): sirve
  // para descargar o compartir como archivo donde el sistema deja.
  const cortePngBlob = () => new Promise((resolve) => {
    try {
      const lines = activeCorteText().split('\n');
      const canvas = document.createElement('canvas');
      canvas.width = 900;
      canvas.height = 90 + lines.length * 46;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#111111';
      lines.forEach((line, i) => {
        ctx.font = i === 0 ? 'bold 40px system-ui, sans-serif' : '32px system-ui, sans-serif';
        ctx.fillText(line, 48, 80 + i * 46, canvas.width - 96);
      });
      canvas.toBlob((blob) => resolve(blob), 'image/png');
    } catch {
      resolve(null);
    }
  });

  const downloadCorteImage = async () => {
    const blob = await cortePngBlob();
    if (!blob) {
      toast$?.(t('pedidos_corte_error', 'No se pudo compartir el corte, inténtalo de nuevo'));
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = cortePeriod === 'semana' ? 'semana.png' : 'corte.png';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const shareCorte = async () => {
    try {
      const blob = await cortePngBlob();
      const fileName = cortePeriod === 'semana' ? 'semana.png' : 'corte.png';
      const file = blob ? new File([blob], fileName, { type: 'image/png' }) : null;
      if (file && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text: activeCorteText() });
      } else if (navigator.share) {
        await navigator.share({ text: activeCorteText() });
      } else {
        await copyCorte();
      }
    } catch (err) {
      if (err?.name !== 'AbortError') {
        toast$?.(t('pedidos_corte_error', 'No se pudo compartir el corte, inténtalo de nuevo'));
      }
    }
  };

  // ── Ticket y borrado del pedido ────────────────────────────────
  // Imprimir SOLO el ticket (14 dic 2026, Jonathan, Android): el
  // ticket va por portal como hijo directo de document.body y,
  // mientras dura la impresión, el body lleva cg-printing-ticket;
  // el CSS @media print (orderTicket.js) oculta todo lo demás y
  // deja el ticket en negro sólido, una página. La cola de
  // impresión (manual + automática) vive arriba, junto a la carga.
  const ticketLabels = (order) => ({
    ticket: t('pedidos_ticket', 'Ticket de pedido'),
    folio: t('pedidos_ticket_folio', 'Folio'),
    folioPending: t('pedidos_folio_sin_asignar', 'sin asignar'),
    folioRef: t('pedidos_ref', 'Ref.'),
    customer: t('pedidos_cliente', 'Cliente'),
    phone: t('pedidos_ticket_telefono', 'Teléfono'),
    type: t('pedidos_ticket_tipo', 'Tipo'),
    orderType: orderTypeLabel(order.order_type),
    address: t('pedido_direccion', 'Dirección de envío'),
    statusLabel: t('pedidos_ticket_estado', 'Estado'),
    status: statusLabel(order.status),
    note: t('pedidos_nota', 'Nota'),
    subtotal: t('pedidos_ticket_subtotal', 'Subtotal'),
    total: t('pedidos_ticket_total', 'Total'),
    paymentLabel: t('pedidos_ticket_pago', 'Pago'),
    payment: order.payment_method ? paymentLabel(order.payment_method) : '',
    paid: t('pedidos_pagado', 'Pagado'),
    paidMethod: order.paid
      ? paymentLabel(order.paid_method || order.payment_method || 'sin_pago') : '',
    received: t('pedidos_cobrar_recibido', 'Recibido'),
    change: t('pedidos_cobrar_cambio', 'Cambio'),
    notes: t('pedido_notas', 'Notas para el negocio'),
  });

  // Borrar: confirmación con cliente/total/hora; si la base no
  // guarda el borrado, el pedido sigue visible y se avisa.
  const handleDeleteOrder = async (order) => {
    if (deletingId) return;
    const message = t(
      'pedidos_borrar_confirmar',
      '¿Borrar el pedido de ${cliente} por ${total} de las ${hora}? Ya no saldrá en el panel ni contará en el corte, y no se puede deshacer.',
      {
        cliente: order.customer_name || t('pedidos_cliente', 'Cliente'),
        total: formatOrderMoney(order.total, order.currency || currency),
        hora: formatOrderTime(order.created_at, { lang, timeZone }),
      },
    );
    const folio = folioText(order);
    if (!window.confirm(folio ? `${folio}\n${message}` : message)) return;
    setDeletingId(order.id);
    try {
      await deleteOwnerOrder(sb, order);
      setOrders((prev) => prev.filter((o) => o.id !== order.id));
      setHistoryOrders((prev) => (prev
        ? prev.filter((o) => o.id !== order.id) : prev));
      knownOrderIdsRef.current?.delete(order.id);
      newCountRef.current = Math.max(
        0, newCountRef.current - (visibleOrderStatus(order.status) === 'nuevo' ? 1 : 0),
      );
      toast$?.(t('pedidos_borrado_ok', 'Pedido borrado'));
    } catch {
      toast$?.(t('pedidos_borrar_error', 'No se pudo borrar el pedido, inténtalo de nuevo'));
    } finally {
      setDeletingId(null);
    }
  };

  const cardStyle = {
    background: T.white, border: `1px solid ${T.border}`, borderRadius: 16,
    padding: 16, marginBottom: 12,
  };
  const chipStyle = (active) => ({
    padding: '8px 6px', borderRadius: 999, cursor: 'pointer', fontFamily: 'inherit',
    fontSize: 12.5, fontWeight: 800, whiteSpace: 'nowrap',
    border: `1.5px solid ${active ? T.text : T.border}`,
    background: active ? T.text : 'transparent',
    color: active ? T.bg : T.sub,
  });
  const actionBtn = (primary) => ({
    flex: 1, padding: '11px 10px', borderRadius: 12, cursor: 'pointer', fontFamily: 'inherit',
    fontSize: 14, fontWeight: 800,
    border: primary ? 'none' : `1px solid ${T.border}`,
    background: primary ? '#16A34A' : 'transparent',
    color: primary ? '#FFFFFF' : T.text,
  });

  const renderItems = (order) => (
    <div style={{ marginTop: 10 }}>
      {(Array.isArray(order.items) ? order.items : []).map((item, idx) => (
        <div key={idx} style={{ padding: '8px 0', borderTop: idx ? `1px solid ${T.border}` : 'none' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
            <span style={{ fontSize: 14, fontWeight: 700, color: T.text }}>
              {item.quantity}× {item.name}
            </span>
            <span style={{ fontSize: 14, fontWeight: 700, color: T.text, flexShrink: 0 }}>
              {formatOrderMoney(item.line_total, order.currency || currency)}
            </span>
          </div>
          {(item.options || []).map((opt, oi) => (
            <div key={oi} style={{ fontSize: 13, color: T.sub, marginTop: 2 }}>
              • {opt.name ? `${opt.name}: ` : ''}{(opt.labels || []).join(', ')}
              {Number(opt.extra_price) > 0 ? ` (+${formatOrderMoney(opt.extra_price, order.currency || currency)})` : ''}
            </div>
          ))}
          {item.notes && (
            <div style={{ fontSize: 13, color: T.sub, marginTop: 2 }}>
              {t('pedidos_nota', 'Nota')}: {item.notes}
            </div>
          )}
        </div>
      ))}
    </div>
  );

  const renderContactButtons = (phone) => {
    if (!phone) return null;
    const wa = whatsappNumberForCountry(phone, countryCode);
    return (
      <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        <a href={`tel:${phone}`} style={{ ...actionBtn(false), textAlign: 'center', textDecoration: 'none' }}>
          {t('pedidos_llamar', 'Llamar')}
        </a>
        {wa && (
          <a
            href={`https://wa.me/${wa}`}
            target="_blank"
            rel="noreferrer"
            style={{ ...actionBtn(true), textAlign: 'center', textDecoration: 'none' }}
          >
            WhatsApp
          </a>
        )}
      </div>
    );
  };

  // Texto de la alerta única de la tarjeta (ownerOrdersOps.
  // orderCardAlert): «De ayer · sin atender · por cobrar».
  const alertLabel = (alert) => alert.parts.map((part) => {
    if (part.kind === 'carried') {
      return part.days === 1
        ? t('pedidos_de_ayer', 'De ayer')
        : t('pedidos_de_hace_dias', 'De hace ${n} días', { n: part.days });
    }
    if (part.kind === 'unattended') return t('pedidos_sin_atender_corto', 'sin atender');
    if (part.kind === 'waiting') {
      return part.minutes < 60
        ? t('pedidos_esperando_min', 'esperando hace ${n} min', { n: part.minutes })
        : t('pedidos_esperando_horas', 'esperando hace ${h} h ${m} min', {
          h: Math.floor(part.minutes / 60), m: part.minutes % 60,
        });
    }
    return t('pedidos_por_cobrar', 'por cobrar');
  }).join(' · ');

  const renderOrder = (order) => {
    const style = STATUS_STYLE[visibleOrderStatus(order.status)] || STATUS_STYLE.nuevo;
    const alert = orderCardAlert(order, { now: nowTick, timeZone });
    const alertAccent = alert.severity === 'alta' ? '#DC2626' : '#F59E0B';
    const expanded = expandedOrderId === order.id;
    const itemCount = (Array.isArray(order.items) ? order.items : [])
      .reduce((sum, i) => sum + (Number(i.quantity) || 0), 0);
    return (
      <div
        key={order.id}
        style={alert.parts.length
          ? { ...cardStyle, borderLeft: `4px solid ${alertAccent}` }
          : cardStyle}
      >
        <button
          type="button"
          onClick={() => setExpandedOrderId(expanded ? null : order.id)}
          style={{
            width: '100%', background: 'transparent', border: 'none', padding: 0,
            cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 16, fontWeight: 900, color: T.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {order.customer_name || t('pedidos_cliente', 'Cliente')}
              </div>
              <div style={{ fontSize: 13, color: T.sub, marginTop: 2, lineHeight: 1.45 }}>
                {itemCount} {itemCount === 1 ? t('pedidos_articulo', 'artículo') : t('pedidos_articulos', 'artículos')}
                {' · '}{orderTypeLabel(order.order_type)}
                {order.payment_method ? <>{' · '}{paymentLabel(order.payment_method)}</> : null}
              </div>
              {(folioText(order) || order.customer_phone) && (
                <div style={{ fontSize: 13, color: T.sub, marginTop: 2, lineHeight: 1.45 }}>
                  {[folioText(order), order.customer_phone].filter(Boolean).join(' · ')}
                </div>
              )}
            </div>
            <div style={{ textAlign: 'right', flexShrink: 0 }}>
              <div style={{ fontSize: 16, fontWeight: 900, color: T.text }}>
                {formatOrderMoney(order.total, order.currency || currency)}
              </div>
              <span style={{
                display: 'inline-block', marginTop: 6, padding: '3px 10px', borderRadius: 999,
                fontSize: 11, fontWeight: 900, background: style.bg, color: style.color,
                border: `1px solid ${style.border}`,
              }}
              >
                {statusLabel(order.status)}
              </span>
            </div>
          </div>
        </button>
        {alert.parts.length > 0 && (
          <div
            role="alert"
            style={{
              marginTop: 10, fontSize: 13, fontWeight: 800, borderRadius: 10,
              padding: '8px 10px', lineHeight: 1.4,
              color: dark ? '#FBBF24' : '#92400E',
              background: dark ? 'rgba(245,158,11,0.14)' : '#FFFBEB',
              border: `1px solid ${dark ? 'rgba(245,158,11,0.35)' : '#FDE68A'}`,
            }}
          >
            {alertLabel(alert)}
          </div>
        )}

        {expanded && (
          <div>
            <div style={{ fontSize: 13, color: T.sub, marginTop: 10 }}>
              {formatOrderDateTime(order.created_at, { lang, timeZone })}
            </div>
            {renderItems(order)}
            {order.address && (
              <div style={{ fontSize: 14, color: T.text, marginTop: 10 }}>
                <strong>{t('pedido_direccion', 'Dirección de envío')}:</strong> {order.address}
              </div>
            )}
            {order.notes && (
              <div style={{ fontSize: 14, color: T.text, marginTop: 6 }}>
                <strong>{t('pedido_notas', 'Notas para el negocio')}:</strong> {order.notes}
              </div>
            )}
            {renderContactButtons(order.customer_phone)}
            {visibleOrderStatus(order.status) !== 'cancelado' && (
              <>
                <div style={{ fontSize: 13.5, fontWeight: 800, marginTop: 12, color: order.paid ? '#166534' : '#92400E' }}>
                  {order.paid
                    ? `${t('pedidos_pagado', 'Pagado')} · ${paymentLabel(order.paid_method || order.payment_method || 'sin_pago')}`
                      + (order.cash_received !== null && order.cash_received !== undefined
                        ? ` · ${t('pedidos_cobrar_recibido', 'Recibido')} ${formatOrderMoney(order.cash_received, order.currency || currency)}`
                          + ` · ${t('pedidos_cobrar_cambio', 'Cambio')} ${formatOrderMoney(Math.max(0, order.cash_received - (Number(order.total) || 0)), order.currency || currency)}`
                        : '')
                    : t('pedidos_corte_pendiente_cobrar', 'Pendiente por cobrar')}
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                  {order.paid ? (
                    <>
                      <button
                        type="button"
                        onClick={() => openCashSheet(order)}
                        style={{ ...actionBtn(false), fontSize: 13, padding: '9px 10px' }}
                      >
                        {t('pedidos_cobrar_corregir', 'Corregir cobro')}
                      </button>
                      <button
                        type="button"
                        disabled={savingPaymentId === order.id}
                        onClick={() => unmarkPaid(order)}
                        style={{
                          ...actionBtn(false), fontSize: 13, padding: '9px 10px',
                          color: '#DC2626', opacity: savingPaymentId === order.id ? 0.6 : 1,
                        }}
                      >
                        {t('pedidos_cobrar_desmarcar', 'Desmarcar pagado')}
                      </button>
                    </>
                  ) : null}
                </div>
              </>
            )}
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <button
                type="button"
                onClick={() => printTicket(order)}
                style={{ ...actionBtn(false), fontSize: 13, padding: '9px 10px' }}
              >
                {t('pedidos_imprimir_ticket', 'Imprimir')}
              </button>
              <button
                type="button"
                disabled={deletingId === order.id}
                onClick={() => handleDeleteOrder(order)}
                style={{
                  ...actionBtn(false), fontSize: 13, padding: '9px 10px',
                  color: '#DC2626', opacity: deletingId === order.id ? 0.6 : 1,
                }}
              >
                {t('pedidos_borrar', 'Borrar pedido')}
              </button>
            </div>
          </div>
        )}

        {(() => {
          const visible = visibleOrderStatus(order.status);
          const next = NEXT_ORDER_STATUS[visible];
          const nextLabel = next === 'en_preparacion'
            ? t('pedidos_aceptar_preparar', 'Aceptar y preparar')
            : next === 'listo'
              ? t('pedidos_marcar_listo', 'Marcar listo')
              : t('pedidos_marcar_entregado', 'Entregado');
          const canCancel = canTransitionOrder(visible, 'cancelado');
          if (!next && !canCancel) return null;
          return (
            <div style={{ marginTop: 14 }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'stretch' }}>
                {next && (
                  <button
                    type="button"
                    disabled={savingId === order.id}
                    onClick={() => changeStatus(order, next)}
                    style={{ ...actionBtn(true), opacity: savingId === order.id ? 0.6 : 1 }}
                  >
                    {nextLabel}
                  </button>
                )}
                {!order.paid && visible !== 'cancelado' && (
                  <button
                    type="button"
                    onClick={() => openCashSheet(order)}
                    style={{ ...actionBtn(false), flex: '0 0 auto', padding: '11px 14px' }}
                  >
                    {t('pedidos_cobrar', 'Cobrar')}
                  </button>
                )}
                {canCancel && (
                  <button
                    type="button"
                    aria-label={t('pedidos_opciones', 'Opciones del pedido')}
                    aria-expanded={menuOrderId === order.id}
                    onClick={() => setMenuOrderId(menuOrderId === order.id ? null : order.id)}
                    style={{
                      width: 44, borderRadius: 12, cursor: 'pointer', fontFamily: 'inherit',
                      border: `1px solid ${T.border}`, background: 'transparent', color: T.text,
                      display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                    }}
                  >
                    <Icon name="more_horizontal" size={20} color={T.text} />
                  </button>
                )}
              </div>
              {canCancel && menuOrderId === order.id && (
                <div style={{
                  marginTop: 8, border: `1px solid ${T.border}`, borderRadius: 12,
                  overflow: 'hidden', background: T.white,
                }}
                >
                  <button
                    type="button"
                    disabled={savingId === order.id}
                    onClick={() => { setMenuOrderId(null); changeStatus(order, 'cancelado'); }}
                    style={{
                      width: '100%', padding: '12px 14px', border: 'none', cursor: 'pointer',
                      background: 'transparent', color: '#DC2626', fontFamily: 'inherit',
                      fontSize: 14, fontWeight: 800, textAlign: 'left',
                      opacity: savingId === order.id ? 0.6 : 1,
                    }}
                  >
                    {t('pedidos_cancelar_pedido', 'Cancelar pedido')}
                  </button>
                </div>
              )}
            </div>
          );
        })()}
      </div>
    );
  };

  const renderCustomer = (customer) => {
    const expanded = expandedCustomerKey === customer.key;
    return (
      <div key={customer.key} style={cardStyle}>
        <button
          type="button"
          onClick={() => setExpandedCustomerKey(expanded ? null : customer.key)}
          style={{
            width: '100%', background: 'transparent', border: 'none', padding: 0,
            cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 16, fontWeight: 900, color: T.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {customer.name || t('pedidos_cliente', 'Cliente')}
              </div>
              <div style={{ fontSize: 13, color: T.sub, marginTop: 2 }}>{customer.phone}</div>
              <div style={{ fontSize: 13, color: T.sub, marginTop: 2 }}>
                {customer.orderCount} {customer.orderCount === 1 ? t('pedidos_pedido', 'pedido') : t('pedidos_pedidos', 'pedidos')}
                {' · '}{t('pedidos_ultimo', 'Último')}: {formatOrderDateTime(customer.lastOrderAt, { lang, timeZone })}
              </div>
            </div>
            <div style={{ fontSize: 16, fontWeight: 900, color: T.text, flexShrink: 0 }}>
              {formatOrderMoney(customer.totalSpent, customer.currency || currency)}
            </div>
          </div>
        </button>
        {expanded && (
          <div>
            {renderContactButtons(customer.phone)}
            <div style={{ marginTop: 14, fontSize: 13, fontWeight: 900, color: T.sub, textTransform: 'uppercase', letterSpacing: 0.5 }}>
              {t('pedidos_historial_cliente', 'Historial de compras')}
            </div>
            {customer.orders.map((order) => (
              <div key={order.id} style={{ padding: '10px 0', borderTop: `1px solid ${T.border}` }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                  <span style={{ fontSize: 14, color: T.text }}>
                    {formatOrderDateTime(order.created_at, { lang, timeZone })}
                    {' · '}{statusLabel(order.status)}
                    {folioText(order) ? ` · ${folioText(order)}` : ''}
                  </span>
                  <strong style={{ fontSize: 14, color: T.text, flexShrink: 0 }}>
                    {formatOrderMoney(order.total, order.currency || currency)}
                  </strong>
                </div>
                <div style={{ fontSize: 13, color: T.sub, marginTop: 2 }}>
                  {(Array.isArray(order.items) ? order.items : [])
                    .map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  // Fila de producto de la pestaña Menú: nombre, precio e
  // interruptor Agotado/Disponible (mismo gesto que Editar menú).
  const renderMenuProduct = (product) => {
    const available = !!product.is_available;
    const saving = togglingId === product.id;
    return (
      <div
        key={product.id}
        style={{
          display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0',
          borderTop: `1px solid ${T.border}`, opacity: available ? 1 : 0.65,
        }}
      >
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{
            fontSize: 15, fontWeight: 700, color: T.text,
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          }}
          >
            {product.name}
          </div>
          <div style={{ fontSize: 13, color: T.sub, marginTop: 2 }}>
            {Number(product.price) > 0 ? formatOrderMoney(product.price, currency) : ''}
            {!available && (
              <span style={{ color: '#DC2626', fontWeight: 800 }}>
                {Number(product.price) > 0 ? ' · ' : ''}{t('pedidos_menu_agotado', 'Agotado')}
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={available}
          aria-label={`${product.name}: ${available
            ? t('pedidos_menu_disponible', 'Disponible')
            : t('pedidos_menu_agotado', 'Agotado')}`}
          disabled={saving}
          onClick={() => toggleProductAvailable(product)}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 8, flexShrink: 0,
            background: 'transparent', border: 'none', cursor: saving ? 'wait' : 'pointer',
            fontFamily: 'inherit', padding: '6px 0', opacity: saving ? 0.6 : 1,
          }}
        >
          <span style={{ fontSize: 12, fontWeight: 800, color: available ? '#16A34A' : '#DC2626' }}>
            {available
              ? t('pedidos_menu_disponible', 'Disponible')
              : t('pedidos_menu_agotado', 'Agotado')}
          </span>
          <span style={{
            width: 44, height: 26, borderRadius: 999, position: 'relative', flexShrink: 0,
            background: available ? '#16A34A' : (dark ? '#3F3F46' : '#D4D4D8'),
          }}
          >
            <span style={{
              width: 20, height: 20, borderRadius: '50%', background: '#fff',
              position: 'absolute', top: 3, left: available ? 21 : 3,
              boxShadow: '0 1px 3px rgba(0,0,0,0.25)',
            }}
            />
          </span>
        </button>
      </div>
    );
  };

  return (
    <div
      className="cg-owner-panel"
      // El primer toque desbloquea el audio del aviso de pedido
      // nuevo (el navegador exige interacción previa para sonar).
      onPointerDown={() => unlockNewOrderSound()}
      style={{
        position: 'fixed', inset: 0, zIndex: 9500, overflowY: 'auto',
        background: dark ? '#18181B' : '#F4F4F5',
      }}
    >
      {/* Ticket térmico 58/80 mm: oculto en pantalla. Al imprimir,
          el CSS oculta todo hijo del body que no sea el ticket
          (la app entera, no solo este panel) y el ticket sale solo,
          negro sólido sobre blanco, en una página. */}
      <style>{ORDER_TICKET_PRINT_CSS}</style>
      {/* Portal a document.body: el ticket tiene que ser hermano de
          #root para que el CSS de impresión pueda ocultar la app y
          dejar solo el ticket, venga el panel de Mi Perfil o de
          admin. Dentro del panel salía al final de 3 páginas. */}
      {ticketOrder && createPortal(
        <div className="cg-ticket-print" aria-hidden="true">
          <div className="cg-ticket-inner">
          {buildOrderTicketLines(ticketOrder, {
            bizName: biz?.name || '',
            currency: ticketOrder.currency || currency,
            lang, timeZone, labels: ticketLabels(ticketOrder),
          }).map((line, i) => (line.sep ? (
            <div key={i} className="cg-ticket-sep" />
          ) : (
            <div
              key={i}
              className={line.big ? 'cg-ticket-line-big' : undefined}
              style={{
                display: 'flex',
                justifyContent: line.center ? 'center' : line.right ? 'space-between' : 'flex-start',
                gap: 8, textAlign: line.center ? 'center' : 'left',
                // Negro sólido y nítido: nada de peso 400 fino que
                // en la vista previa de Android se veía pálido.
                color: '#000',
                fontWeight: line.bold ? 800 : 600,
                // Sin fontSize fijo: la letra escala con el ancho
                // del papel (clamp en ORDER_TICKET_PRINT_CSS) y las
                // líneas grandes van en em (.cg-ticket-line-big),
                // para que en Carta no salga diminuto ni en 58mm
                // se recorte.
                wordBreak: 'break-word',
              }}
            >
              <span>{line.text}</span>
              {line.right && <span style={{ flexShrink: 0 }}>{line.right}</span>}
            </div>
          )))}
          </div>
        </div>,
        document.body,
      )}
      <div className="cg-owner-panel-main" style={{ maxWidth: 640, margin: '0 auto', paddingBottom: 40 }}>
        <div style={{
          display: 'flex', alignItems: 'center', gap: 6,
          padding: `${safeAreaTop(16)} 16px 12px`,
        }}
        >
          <button
            type="button"
            aria-label={t('volver', 'Volver')}
            onClick={onClose}
            style={{
              background: 'transparent', border: 'none', color: T.text, cursor: 'pointer',
              padding: '6px 4px 6px 0', display: 'flex', alignItems: 'center', fontFamily: 'inherit',
              flexShrink: 0,
            }}
          >
            <Icon name="arrow_left" size={22} color={T.text} />
          </button>
          <div style={{ flex: 1, minWidth: 0 }}>
            {/* Encabezado limpio A (21 dic 2026, Jonathan): el
                negocio manda y debajo la sección; sin título largo
                que se corte ni badge que repita el conteo. */}
            <div style={{
              fontSize: 'clamp(18px, 5.6vw, 24px)', fontWeight: 900, color: T.text,
              letterSpacing: '-0.5px', whiteSpace: 'nowrap', overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
            >
              {biz?.name}
            </div>
            <div style={{ fontSize: 14, color: T.sub, marginTop: 1 }}>
              {customersOnly
                ? t('pedidos_clientes', 'Clientes')
                : tab === 'menu'
                  ? t('pedidos_menu', 'Menú')
                  : tab === 'corte'
                    ? t('pedidos_corte', 'Corte')
                    : tab === 'historial'
                      ? t('pedidos_historial', 'Historial')
                      : t('pedidos_titulo', 'Pedidos')}
            </div>
          </div>
          {!customersOnly && (
          <button
            type="button"
            aria-label={t('pedidos_imprimir_auto', 'Imprimir automáticamente')}
            onClick={() => setPrintSettingsOpen(true)}
            style={{
              width: 40, height: 40, borderRadius: '50%', background: T.white,
              border: `1px solid ${autoPrintEnabled ? '#16A34A' : T.border}`, cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
              position: 'relative',
            }}
          >
            <Icon name="printer" size={19} color={autoPrintEnabled ? '#16A34A' : T.text} />
            {autoPrintEnabled && (
              <span style={{
                position: 'absolute', top: 2, right: 2, width: 8, height: 8,
                borderRadius: '50%', background: '#16A34A',
              }}
              />
            )}
          </button>
          )}
          {/* Menú del panel (21 dic 2026): compartir enlace y
              abrir/cerrar turno viven aquí; sin compartir ni
              recargar ocupando el encabezado (el panel se
              actualiza solo cada 15/30 s). */}
          {!customersOnly && (
          <div style={{ position: 'relative', flexShrink: 0 }}>
            <button
              type="button"
              aria-label={t('pedidos_panel_opciones', 'Opciones del panel')}
              aria-expanded={headerMenuOpen}
              onClick={() => setHeaderMenuOpen((v) => !v)}
              style={{
                width: 40, height: 40, borderRadius: '50%', background: T.white,
                border: `1px solid ${T.border}`, cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}
            >
              <Icon name="more_horizontal" size={20} color={T.text} />
            </button>
            {headerMenuOpen && (
              <div style={{
                position: 'absolute', top: 46, right: 0, zIndex: 60, minWidth: 230,
                background: T.white, border: `1px solid ${T.border}`, borderRadius: 14,
                overflow: 'hidden', boxShadow: '0 10px 30px rgba(0,0,0,0.18)',
              }}
              >
                <button
                  type="button"
                  onClick={async () => {
                    setHeaderMenuOpen(false);
                    const url = buildOwnerPanelUrl(window.location.origin);
                    if (!url) return;
                    try {
                      await navigator.clipboard.writeText(url);
                      toast$?.(t('pedidos_panel_enlace_copiado', 'Enlace a tu panel copiado'));
                    } catch { /* sin portapapeles: no se bloquea el panel */ }
                  }}
                  style={{
                    width: '100%', padding: '13px 16px', border: 'none', cursor: 'pointer',
                    background: 'transparent', color: T.text, fontFamily: 'inherit',
                    fontSize: 14, fontWeight: 700, textAlign: 'left',
                  }}
                >
                  {t('pedidos_panel_enlace_copiar', 'Copiar enlace directo a mi panel')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHeaderMenuOpen(false);
                    if (shift?.status === 'open') handleCloseShift();
                    else handleOpenShift();
                  }}
                  style={{
                    width: '100%', padding: '13px 16px', border: 'none', cursor: 'pointer',
                    borderTop: `1px solid ${T.border}`,
                    background: 'transparent', fontFamily: 'inherit',
                    fontSize: 14, fontWeight: 700, textAlign: 'left',
                    color: shift?.status === 'open' ? '#DC2626' : T.text,
                  }}
                >
                  {shift?.status === 'open'
                    ? t('pedidos_cerrar_turno', 'Cerrar turno')
                    : t('pedidos_abrir_turno', 'Abrir turno')}
                </button>
              </div>
            )}
          </div>
          )}
        </div>

        <div style={{ padding: '0 16px' }}>
          {!customersOnly && (
          <>
          {/* Resumen en UNA línea (21 dic 2026, Jonathan, opción A
              limpio): turno + hoy, sin hora de apertura en Pedidos
              (confundía viajando: hora del negocio vs teléfono) y
              sin tarjeta de turno ni «Ver corte» duplicado; Corte
              es la única entrada al corte y cerrar turno vive ahí
              y en el menú del encabezado. Los activos de ayer se
              nombran aparte para que «0 pedidos de hoy» no
              confunda con el pedido arrastrado. */}
          <div style={{
            ...cardStyle, padding: '10px 14px', marginBottom: 12,
            display: 'flex', alignItems: 'center', gap: 8,
            fontSize: 'clamp(12.5px, 3.9vw, 14.5px)', fontWeight: 800,
            color: T.text, lineHeight: 1.4,
          }}
          >
            <span style={{
              width: 9, height: 9, borderRadius: '50%', flexShrink: 0,
              background: shift?.status === 'open' ? '#16A34A' : '#A1A1AA',
            }}
            />
            <span>
              {shift?.status === 'open'
                ? t('pedidos_turno_abierto_ok', 'Turno abierto')
                : shift?.status === 'closed'
                  ? t('pedidos_turno_cerrado', 'Turno cerrado')
                  : t('pedidos_sin_turno', 'Sin turno abierto')}
              {' · '}
              {buildTodayHeaderText(summary, {
                currency,
                labels: {
                  today: t('pedidos_corte_hoy_corto', 'Hoy'),
                  order: t('pedidos_pedido_de_hoy', 'pedido de hoy'),
                  orders: t('pedidos_pedidos_de_hoy', 'pedidos de hoy'),
                  ticket: t('pedidos_ticket_corto', 'ticket'),
                },
              })}
              {carriedActiveCount > 0 && (
                <>
                  {' · '}
                  {carriedActiveCount === 1
                    ? t('pedidos_activo_ayer', '1 activo de ayer')
                    : t('pedidos_activos_ayer', '${n} activos de ayer', { n: carriedActiveCount })}
                </>
              )}
            </span>
          </div>
          {shiftStale && (
            <div
              role="alert"
              style={{
                marginBottom: 12, fontSize: 13, fontWeight: 700, lineHeight: 1.45,
                color: dark ? '#FBBF24' : '#92400E',
                background: dark ? 'rgba(245,158,11,0.14)' : '#FFFBEB',
                border: `1px solid ${dark ? 'rgba(245,158,11,0.35)' : '#FDE68A'}`,
                borderRadius: 12, padding: '9px 12px',
              }}
            >
              {t('pedidos_turno_ayer', 'Este turno quedó abierto desde un día anterior. Ciérralo para que el corte sea del día correcto.')}
            </div>
          )}

          {/* Aviso de pedido nuevo: sale aunque el dueño esté en
              Menú, Corte o Historial. */}
          {newOrderAlert > 0 && (
            <div
              role="alert"
              style={{
                display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16,
                background: '#FEF3C7', border: '1.5px solid #F59E0B', borderRadius: 16,
                padding: '14px 16px',
              }}
            >
              <Icon name="bell" size={22} color="#92400E" />
              <div style={{ flex: 1, fontSize: 15, fontWeight: 800, color: '#92400E', lineHeight: 1.35 }}>
                {newOrderAlert === 1
                  ? t('pedidos_nuevo_aviso', '¡Entró un pedido nuevo!')
                  : t('pedidos_nuevos_aviso', '¡Entraron ${n} pedidos nuevos!', { n: newOrderAlert })}
              </div>
              <button
                type="button"
                onClick={() => { setNewOrderAlert(0); setTab('pedidos'); setFilter('nuevo'); }}
                style={{
                  padding: '10px 14px', borderRadius: 12, border: 'none', cursor: 'pointer',
                  background: '#92400E', color: '#fff', fontSize: 14, fontWeight: 800,
                  fontFamily: 'inherit', flexShrink: 0,
                }}
              >
                {t('pedidos_ver_nuevos', 'Ver pedidos')}
              </button>
              <button
                type="button"
                aria-label={t('cerrar', 'Cerrar')}
                onClick={() => setNewOrderAlert(0)}
                style={{
                  background: 'transparent', border: 'none', cursor: 'pointer',
                  padding: 6, display: 'flex', flexShrink: 0,
                }}
              >
                <Icon name="x" size={18} color="#92400E" />
              </button>
            </div>
          )}

          {/* Pedidos / Menú / Corte / Historial. «Clientes» fuera
              del panel (15 dic 2026, Jonathan): queda en Mi Negocio
              como acceso separado. */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, marginBottom: 14 }}>
            <button
              type="button"
              onClick={() => { setTab('pedidos'); setFilter('activos'); }}
              style={{ ...chipStyle(tab === 'pedidos'), padding: '8px 2px', fontSize: 12 }}
            >
              {t('pedidos_titulo', 'Pedidos')}
            </button>
            <button type="button" onClick={() => setTab('menu')} style={{ ...chipStyle(tab === 'menu'), padding: '8px 2px', fontSize: 12 }}>
              {t('pedidos_menu', 'Menú')}
            </button>
            <button type="button" onClick={() => setTab('corte')} style={{ ...chipStyle(tab === 'corte'), padding: '8px 2px', fontSize: 12 }}>
              {t('pedidos_corte', 'Corte')}
            </button>
            <button
              type="button"
              onClick={() => setTab('historial')}
              style={{ ...chipStyle(tab === 'historial'), padding: '8px 2px', fontSize: 12 }}
            >
              {t('pedidos_historial', 'Historial')}
            </button>
          </div>
          </>
          )}

          {missingTable && tab !== 'menu' && (
            <div style={{
              ...cardStyle, background: '#FFFBEB', border: '1px solid #FDE68A', color: '#92400E',
              fontSize: 14, lineHeight: 1.5, fontWeight: 600,
            }}
            >
              {t('pedidos_falta_activar', 'Los pedidos al panel aún no están activados en la base de datos. Tus pedidos por WhatsApp siguen llegando como siempre; cuando se active, aquí verás tus pedidos y clientes.')}
            </div>
          )}

          {loadError && !missingTable && tab !== 'menu' && (
            <div style={{ ...cardStyle, fontSize: 14, lineHeight: 1.5, color: T.text }}>
              {t('pedidos_error_cargar', 'No se pudieron cargar los pedidos. Revisa tu conexión e inténtalo de nuevo.')}
              <button type="button" onClick={() => load()} style={{ ...actionBtn(true), width: '100%', marginTop: 12 }}>
                {t('pedidos_reintentar', 'Reintentar')}
              </button>
            </div>
          )}

          {loading && orders.length === 0 && !missingTable && tab !== 'menu' && (
            <div style={{ textAlign: 'center', padding: 32, color: T.sub, fontSize: 15, fontWeight: 600 }}>
              {t('pedidos_cargando', 'Cargando pedidos…')}
            </div>
          )}

          {!loading && !missingTable && !loadError && tab === 'pedidos' && (
            <>
              {/* Filtros del flujo de cocina (20 dic 2026, Jonathan):
                  Activos agrupa nuevo+preparando+listo y es la vista
                  al abrir; cada paso también tiene su filtro. Conteo
                  solo si hay pedidos (sin ceros, 21 dic 2026) y fila
                  desplazable para que quepan sin apretar el texto. */}
              <div style={{
                display: 'flex', gap: 6, paddingBottom: 12,
                overflowX: 'auto', WebkitOverflowScrolling: 'touch',
                scrollbarWidth: 'none',
              }}
              >
                {[
                  ['activos', t('pedidos_activos', 'Activos'), counts.nuevo + counts.en_preparacion + counts.listo],
                  ['nuevo', statusLabel('nuevo'), counts.nuevo],
                  ['en_preparacion', statusLabel('en_preparacion'), counts.en_preparacion],
                  ['listo', statusLabel('listo'), counts.listo],
                  ['entregado', statusLabel('entregado'), counts.entregado],
                  ['cancelado', statusLabel('cancelado'), counts.cancelado],
                  ['todos', t('pedidos_todos', 'Todos'), 0],
                ].map(([value, label, count]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setFilter(value)}
                    style={{ ...chipStyle(filter === value), padding: '8px 11px', fontSize: 12, flexShrink: 0 }}
                  >
                    {label}{count > 0 ? ` ${count}` : ''}
                  </button>
                ))}
              </div>
              {visibleOrders.length === 0 ? (
                <div style={{ ...cardStyle, textAlign: 'center', padding: 32 }}>
                  <Icon name="shopping-bag" size={40} color={T.border} />
                  <div style={{ marginTop: 12, fontSize: 15, fontWeight: 700, color: T.sub }}>
                    {orders.length === 0
                      ? t('pedidos_vacio', 'Todavía no tienes pedidos. Cuando un cliente pida desde tu menú, aparecerá aquí.')
                      : t('pedidos_vacio_filtro', 'No hay pedidos con este estado.')}
                  </div>
                </div>
              ) : visibleOrders.map(renderOrder)}
            </>
          )}


          {!loading && !missingTable && !loadError && tab === 'corte' && (
            <>
              {/* Abrir/cerrar turno vive aquí y en el menú del
                  encabezado (21 dic 2026): en Pedidos ya no compite
                  con la acción del pedido. */}
              <button
                type="button"
                onClick={() => (shift?.status === 'open' ? handleCloseShift() : handleOpenShift())}
                style={{
                  ...actionBtn(false), width: '100%', marginBottom: 12,
                  color: shift?.status === 'open' ? '#DC2626' : T.text,
                }}
              >
                {shift?.status === 'open'
                  ? t('pedidos_cerrar_turno', 'Cerrar turno')
                  : t('pedidos_abrir_turno', 'Abrir turno')}
              </button>
              <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                {shift && (
                  <button
                    type="button"
                    onClick={() => setCortePeriod('turno')}
                    style={{ ...chipStyle(cortePeriod === 'turno'), flex: 1 }}
                  >
                    {shift.status === 'open'
                      ? t('pedidos_corte_turno', 'Corte del turno')
                      : t('pedidos_corte_ultimo_turno', 'Último turno')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setCortePeriod('dia')}
                  style={{ ...chipStyle(cortePeriod === 'dia' || (!shift && cortePeriod === 'turno')), flex: 1 }}
                >
                  {t('pedidos_corte_hoy', 'Corte de hoy')}
                </button>
                <button
                  type="button"
                  onClick={() => setCortePeriod('semana')}
                  style={{ ...chipStyle(cortePeriod === 'semana'), flex: 1 }}
                >
                  {t('pedidos_corte_semana', 'Semana')}
                </button>
              </div>
              {cortePeriod === 'semana' ? (
                <>
                  {/* Registro semanal (lunes a domingo, hora de la
                      ciudad): totales, por día, mejor día, top
                      productos, horas pico, desgloses y comparación
                      contra la semana anterior. */}
                  <div style={{
                    display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12,
                  }}
                  >
                    <button
                      type="button"
                      aria-label={t('pedidos_semana_anterior', 'Semana anterior')}
                      onClick={() => setWeekOffset((v) => v - 1)}
                      style={{ ...chipStyle(false), padding: '8px 12px' }}
                    >
                      ‹
                    </button>
                    <div style={{
                      flex: 1, textAlign: 'center', fontSize: 14, fontWeight: 900, color: T.text,
                    }}
                    >
                      {dayLabel(week.startKey)} – {dayLabel(week.endKey)}
                    </div>
                    <button
                      type="button"
                      aria-label={t('pedidos_semana_siguiente', 'Semana siguiente')}
                      disabled={weekOffset >= 0}
                      onClick={() => setWeekOffset((v) => Math.min(0, v + 1))}
                      style={{
                        ...chipStyle(false), padding: '8px 12px',
                        opacity: weekOffset >= 0 ? 0.4 : 1,
                      }}
                    >
                      ›
                    </button>
                  </div>
                  {historyLoading && historyOrders === null ? (
                    <div style={{ textAlign: 'center', padding: 24, color: T.sub, fontSize: 15, fontWeight: 600 }}>
                      {t('pedidos_historial_cargando', 'Cargando historial…')}
                    </div>
                  ) : (
                    <>
                      <div style={cardStyle}>
                        <div style={{ fontSize: 17, fontWeight: 900, color: T.text }}>
                          {t('pedidos_semana_titulo', 'Registro de la semana')}
                        </div>
                        <div style={{
                          display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10, marginTop: 14,
                        }}
                        >
                          {[
                            { label: t('pedidos_titulo', 'Pedidos'), value: String(week.orders) },
                            { label: t('pedidos_corte_ventas', 'Ventas'), value: formatOrderMoney(week.sales, currency) },
                            { label: t('pedidos_ticket_promedio', 'Ticket promedio'), value: formatOrderMoney(week.averageTicket, currency) },
                          ].map((stat) => (
                            <div key={stat.label} style={{ textAlign: 'center' }}>
                              <div style={{ fontSize: 17, fontWeight: 900, color: T.text }}>{stat.value}</div>
                              <div style={{ fontSize: 11.5, fontWeight: 700, color: T.sub, marginTop: 3 }}>{stat.label}</div>
                            </div>
                          ))}
                        </div>
                        <div style={{ fontSize: 13.5, color: T.text, marginTop: 14, lineHeight: 1.5 }}>
                          <strong>{t('pedidos_semana_vs', 'Contra la semana anterior')}:</strong>
                          {' '}
                          {week.comparison.salesDiff > 0 ? '+' : week.comparison.salesDiff < 0 ? '−' : ''}
                          {formatOrderMoney(Math.abs(week.comparison.salesDiff), currency)}
                          {week.comparison.salesPct !== null
                            ? ` (${week.comparison.salesPct > 0 ? '+' : ''}${week.comparison.salesPct}%)` : ''}
                          {' · '}
                          {week.comparison.ordersDiff > 0 ? '+' : ''}{week.comparison.ordersDiff}
                          {' '}{t('pedidos_pedidos', 'pedidos')}
                          {week.comparison.ordersPct !== null
                            ? ` (${week.comparison.ordersPct > 0 ? '+' : ''}${week.comparison.ordersPct}%)` : ''}
                        </div>
                        {week.bestDay && (
                          <div style={{ fontSize: 13.5, color: T.text, marginTop: 6 }}>
                            <strong>{t('pedidos_semana_mejor_dia', 'Mejor día')}:</strong>
                            {' '}{dayLabel(week.bestDay.dateKey)} · {formatOrderMoney(week.bestDay.sales, currency)}
                          </div>
                        )}
                        {week.orders === 0 && (
                          <div style={{ fontSize: 13.5, color: T.sub, marginTop: 10 }}>
                            {t('pedidos_semana_sin_datos', 'Todavía no hay ventas en esta semana.')}
                          </div>
                        )}
                      </div>

                      <div style={cardStyle}>
                        <div style={{
                          fontSize: 13, fontWeight: 900, color: T.sub,
                          textTransform: 'uppercase', letterSpacing: 0.5,
                        }}
                        >
                          {t('pedidos_semana_por_dia', 'Por día')}
                        </div>
                        {week.days.map((d) => (
                          <div
                            key={d.dateKey}
                            style={{
                              display: 'flex', justifyContent: 'space-between', gap: 12,
                              padding: '9px 0', borderTop: `1px solid ${T.border}`,
                              fontSize: 14, color: T.text,
                              fontWeight: week.bestDay?.dateKey === d.dateKey ? 900 : 400,
                            }}
                          >
                            <span>{dayLabel(d.dateKey)}</span>
                            <span style={{ flexShrink: 0, textAlign: 'right' }}>
                              {d.orders} · {formatOrderMoney(d.sales, currency)}
                              <span style={{ color: T.sub, fontSize: 12.5 }}>
                                {' · '}{t('pedidos_ticket_corto', 'ticket')} {formatOrderMoney(d.averageTicket, currency)}
                              </span>
                            </span>
                          </div>
                        ))}
                      </div>

                      {week.topProducts.length > 0 && (
                        <div style={cardStyle}>
                          <div style={{
                            fontSize: 13, fontWeight: 900, color: T.sub,
                            textTransform: 'uppercase', letterSpacing: 0.5,
                          }}
                          >
                            {t('pedidos_semana_top', 'Más vendidos')}
                          </div>
                          {week.topProducts.map((prod) => (
                            <div
                              key={prod.name}
                              style={{
                                display: 'flex', justifyContent: 'space-between', gap: 12,
                                padding: '9px 0', borderTop: `1px solid ${T.border}`,
                                fontSize: 14, color: T.text,
                              }}
                            >
                              <span>{prod.quantity}× {prod.name}</span>
                              <strong style={{ flexShrink: 0 }}>{formatOrderMoney(prod.sales, currency)}</strong>
                            </div>
                          ))}
                        </div>
                      )}

                      {week.peakHours.length > 0 && (
                        <div style={cardStyle}>
                          <div style={{
                            fontSize: 13, fontWeight: 900, color: T.sub,
                            textTransform: 'uppercase', letterSpacing: 0.5,
                          }}
                          >
                            {t('pedidos_semana_horas_pico', 'Horas pico')}
                          </div>
                          {week.peakHours.map((h) => (
                            <div
                              key={h.hour}
                              style={{
                                display: 'flex', justifyContent: 'space-between', gap: 12,
                                padding: '9px 0', borderTop: `1px solid ${T.border}`,
                                fontSize: 14, color: T.text,
                              }}
                            >
                              <span>{hourRangeLabel(h.hour)}</span>
                              <strong style={{ flexShrink: 0 }}>
                                {h.orders} {t('pedidos_pedidos', 'pedidos')}
                              </strong>
                            </div>
                          ))}
                        </div>
                      )}

                      {[
                        {
                          title: t('pedidos_corte_por_tipo', 'Por tipo'),
                          rows: ['pickup', 'delivery', 'dinein'].map((type) => [
                            orderTypeLabel(type),
                            `${week.byType[type].orders} · ${formatOrderMoney(week.byType[type].sales, currency)}`,
                          ]),
                        },
                        {
                          title: t('pedidos_corte_por_pago', 'Por pago'),
                          rows: ['efectivo', 'transferencia', 'tarjeta', 'sin_pago']
                            .filter((m) => m === 'efectivo' || m === 'transferencia' || week.byPayment[m].orders > 0)
                            .map((m) => [
                              paymentLabel(m),
                              `${week.byPayment[m].orders} · ${formatOrderMoney(week.byPayment[m].sales, currency)}`,
                            ]),
                        },
                        {
                          title: t('pedidos_corte_cobrado', 'Cobrado por forma de pago'),
                          rows: collectedRows(week),
                        },
                      ].map((group) => (
                        <div key={group.title} style={cardStyle}>
                          <div style={{
                            fontSize: 13, fontWeight: 900, color: T.sub,
                            textTransform: 'uppercase', letterSpacing: 0.5,
                          }}
                          >
                            {group.title}
                          </div>
                          {group.rows.map(([label, value]) => (
                            <div
                              key={label}
                              style={{
                                display: 'flex', justifyContent: 'space-between', gap: 12,
                                padding: '9px 0', borderTop: `1px solid ${T.border}`,
                                fontSize: 14, color: T.text,
                              }}
                            >
                              <span>{label}</span>
                              <strong style={{ flexShrink: 0 }}>{value}</strong>
                            </div>
                          ))}
                        </div>
                      ))}

                      <div style={{ fontSize: 12.5, color: T.sub, lineHeight: 1.5, marginBottom: 14 }}>
                        {statusLabel('cancelado')}: {week.cancelledOrders} · {formatOrderMoney(week.cancelledSales, currency)}
                        {' — '}{t('pedidos_corte_cancelados_nota', 'Los cancelados no cuentan en ventas.')}
                        {extendedOrders.length >= OWNER_ORDERS_HISTORY_LIMIT && (
                          <> {t('pedidos_historial_limite', 'Se buscan los últimos 1,000 pedidos cargados.')}</>
                        )}
                      </div>
                    </>
                  )}
                </>
              ) : (
                <>
              <div style={cardStyle}>
                <div style={{ fontSize: 17, fontWeight: 900, color: T.text }}>
                  {corte.period === 'turno'
                    ? t('pedidos_corte_turno', 'Corte del turno')
                    : t('pedidos_corte_hoy', 'Corte de hoy')}
                </div>
                <div style={{ fontSize: 13, color: T.sub, marginTop: 4, lineHeight: 1.45 }}>
                  {corte.period === 'turno'
                    ? t('pedidos_corte_periodo_turno', 'Pedidos de ${desde} a ${hasta}.', {
                      desde: formatOrderDateTime(corte.startedAt, { lang, timeZone }),
                      hasta: formatOrderDateTime(corte.endedAt, { lang, timeZone }),
                    })
                    : t('pedidos_corte_periodo_hoy', 'Pedidos de hoy, sin turno abierto.')}
                </div>
                {corte.folioRange && (
                  <div style={{ fontSize: 13, fontWeight: 800, color: T.text, marginTop: 6 }}>
                    {t('pedidos_corte_folios', 'Folios')}: {corte.folioRange.from === corte.folioRange.to
                      ? `#${corte.folioRange.from}`
                      : `#${corte.folioRange.from}–#${corte.folioRange.to}`}
                  </div>
                )}
                <div style={{
                  display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10, marginTop: 14,
                }}
                >
                  {[
                    { label: t('pedidos_titulo', 'Pedidos'), value: String(corte.orders) },
                    { label: t('pedidos_corte_ventas', 'Ventas'), value: formatOrderMoney(corte.sales, currency) },
                    { label: t('pedidos_ticket_promedio', 'Ticket promedio'), value: formatOrderMoney(corte.averageTicket, currency) },
                  ].map((stat) => (
                    <div key={stat.label} style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: 17, fontWeight: 900, color: T.text }}>{stat.value}</div>
                      <div style={{ fontSize: 11.5, fontWeight: 700, color: T.sub, marginTop: 3 }}>{stat.label}</div>
                    </div>
                  ))}
                </div>
              </div>

              {[
                {
                  title: t('pedidos_corte_por_estado', 'Por estado'),
                  rows: [
                    [statusLabel('nuevo'), String(corte.byStatus.nuevo)],
                    [statusLabel('en_preparacion'), String(corte.byStatus.en_preparacion)],
                    [statusLabel('listo'), String(corte.byStatus.listo)],
                    [statusLabel('entregado'), String(corte.byStatus.entregado)],
                    [statusLabel('cancelado'), `${corte.cancelledOrders} · ${formatOrderMoney(corte.cancelledSales, currency)}`],
                  ],
                },
                {
                  title: t('pedidos_corte_por_tipo', 'Por tipo'),
                  rows: ['pickup', 'delivery', 'dinein'].map((type) => [
                    orderTypeLabel(type),
                    `${corte.byType[type].orders} · ${formatOrderMoney(corte.byType[type].sales, currency)}`,
                  ]),
                },
                {
                  title: t('pedidos_corte_por_pago', 'Por pago'),
                  rows: ['efectivo', 'transferencia', 'tarjeta', 'sin_pago']
                    .filter((m) => m === 'efectivo' || m === 'transferencia' || corte.byPayment[m].orders > 0)
                    .map((m) => [
                      paymentLabel(m),
                      `${corte.byPayment[m].orders} · ${formatOrderMoney(corte.byPayment[m].sales, currency)}`,
                    ]),
                },
                {
                  title: t('pedidos_corte_cobrado', 'Cobrado por forma de pago'),
                  rows: collectedRows(corte),
                },
              ].map((group) => (
                <div key={group.title} style={cardStyle}>
                  <div style={{
                    fontSize: 13, fontWeight: 900, color: T.sub,
                    textTransform: 'uppercase', letterSpacing: 0.5,
                  }}
                  >
                    {group.title}
                  </div>
                  {group.rows.map(([label, value]) => (
                    <div
                      key={label}
                      style={{
                        display: 'flex', justifyContent: 'space-between', gap: 12,
                        padding: '9px 0', borderTop: `1px solid ${T.border}`,
                        fontSize: 14, color: T.text,
                      }}
                    >
                      <span>{label}</span>
                      <strong style={{ flexShrink: 0 }}>{value}</strong>
                    </div>
                  ))}
                </div>
              ))}

              <div style={{ fontSize: 12.5, color: T.sub, lineHeight: 1.5, marginBottom: 14 }}>
                {t('pedidos_corte_cancelados_nota', 'Los cancelados no cuentan en ventas.')}
                {orders.length >= OWNER_ORDERS_LIMIT && (
                  <> {t('pedidos_corte_limite', 'El corte se calcula con los últimos 300 pedidos cargados en el panel.')}</>
                )}
              </div>

                </>
              )}
              <button type="button" onClick={shareCorte} style={{ ...actionBtn(true), width: '100%' }}>
                {t('pedidos_corte_compartir', 'Compartir corte')}
              </button>
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <button type="button" onClick={copyCorte} style={actionBtn(false)}>
                  {t('pedidos_corte_copiar', 'Copiar texto')}
                </button>
                <button type="button" onClick={downloadCorteImage} style={actionBtn(false)}>
                  {t('pedidos_corte_imagen', 'Descargar imagen')}
                </button>
              </div>
            </>
          )}

          {/* Historial buscable: aquí viven los entregados/cancelados
              de días anteriores tras el día limpio. Busca por folio,
              cliente o teléfono en los últimos 1,000 pedidos. */}
          {!loading && !missingTable && !loadError && tab === 'historial' && (
            <>
              <div style={{ position: 'relative', marginBottom: 12 }}>
                <span style={{
                  position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)',
                  display: 'flex',
                }}
                >
                  <Icon name="search" size={16} color={T.sub} />
                </span>
                <input
                  type="search"
                  aria-label={t('pedidos_historial_buscar', 'Buscar por folio, cliente o teléfono')}
                  value={historyQuery}
                  onChange={(e) => setHistoryQuery(e.target.value)}
                  placeholder={t('pedidos_historial_buscar', 'Buscar por folio, cliente o teléfono')}
                  style={{
                    width: '100%', boxSizing: 'border-box', padding: '12px 16px 12px 40px',
                    borderRadius: 14, border: `1px solid ${T.border}`, background: T.white,
                    color: T.text, fontSize: 16, fontFamily: 'inherit', outline: 'none',
                  }}
                />
              </div>
              <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                {[
                  ['hoy', t('pedidos_historial_hoy', 'Hoy')],
                  ['semana', t('pedidos_historial_semana', 'Semana')],
                  ['todo', t('pedidos_historial_todo', 'Todo')],
                ].map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setHistoryRange(value)}
                    style={{ ...chipStyle(historyRange === value), flex: 1 }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {historyLoading && historyOrders === null ? (
                <div style={{ textAlign: 'center', padding: 24, color: T.sub, fontSize: 15, fontWeight: 600 }}>
                  {t('pedidos_historial_cargando', 'Cargando historial…')}
                </div>
              ) : historyResults.length === 0 ? (
                <div style={{ ...cardStyle, textAlign: 'center', padding: 32 }}>
                  <Icon name="search" size={40} color={T.border} />
                  <div style={{ marginTop: 12, fontSize: 15, fontWeight: 700, color: T.sub }}>
                    {t('pedidos_historial_vacio', 'No se encontraron pedidos para esa búsqueda.')}
                  </div>
                </div>
              ) : historyResults.map(renderOrder)}
              <div style={{ fontSize: 12.5, color: T.sub, textAlign: 'center', lineHeight: 1.5, marginTop: 4 }}>
                {t('pedidos_historial_limite', 'Se buscan los últimos 1,000 pedidos cargados.')}
              </div>
            </>
          )}

          {!loading && !missingTable && !loadError && tab === 'clientes' && (
            customers.length === 0 ? (
              <div style={{ ...cardStyle, textAlign: 'center', padding: 32 }}>
                <Icon name="user" size={40} color={T.border} />
                <div style={{ marginTop: 12, fontSize: 15, fontWeight: 700, color: T.sub }}>
                  {t('pedidos_clientes_vacio', 'Todavía no tienes clientes. Se guardan solos cuando te hacen un pedido.')}
                </div>
              </div>
            ) : customers.map(renderCustomer)
          )}

          {/* Menú: agotar/reactivar. No depende de la tabla de
              pedidos: funciona aunque pedidos aún no esté activado. */}
          {tab === 'menu' && (
            <>
              <div style={{ fontSize: 14, color: T.sub, lineHeight: 1.5, marginBottom: 14 }}>
                {t('pedidos_menu_desc', 'Marca un producto como agotado y saldrá como «Agotado» en tu menú, sin poder pedirlo, hasta que lo reactives.')}
                {soldOutCount > 0 && (
                  <> {soldOutCount === 1
                    ? t('pedidos_menu_agotados_uno', 'Tienes 1 producto agotado.')
                    : t('pedidos_menu_agotados', 'Tienes ${n} productos agotados.', { n: soldOutCount })}</>
                )}
              </div>
              <div style={{ position: 'relative', marginBottom: 14 }}>
                <span style={{
                  position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)',
                  display: 'flex',
                }}
                >
                  <Icon name="search" size={16} color={T.sub} />
                </span>
                <input
                  type="search"
                  aria-label={t('pedidos_menu_buscar', 'Buscar en tu menú')}
                  value={menuSearch}
                  onChange={(e) => setMenuSearch(e.target.value)}
                  placeholder={t('pedidos_menu_buscar', 'Buscar en tu menú')}
                  style={{
                    width: '100%', boxSizing: 'border-box', padding: '12px 16px 12px 40px',
                    borderRadius: 14, border: `1px solid ${T.border}`, background: T.white,
                    color: T.text, fontSize: 16, fontFamily: 'inherit', outline: 'none',
                  }}
                />
              </div>
              {menuLoading && menuCats === null && (
                <div style={{ textAlign: 'center', padding: 32, color: T.sub, fontSize: 15, fontWeight: 600 }}>
                  {t('pedidos_menu_cargando', 'Cargando tu menú…')}
                </div>
              )}
              {menuError && (
                <div style={{ ...cardStyle, fontSize: 14, lineHeight: 1.5, color: T.text }}>
                  {t('pedidos_menu_error_cargar', 'No se pudo cargar tu menú. Revisa tu conexión e inténtalo de nuevo.')}
                  <button type="button" onClick={() => loadMenu()} style={{ ...actionBtn(true), width: '100%', marginTop: 12 }}>
                    {t('pedidos_reintentar', 'Reintentar')}
                  </button>
                </div>
              )}
              {!menuLoading && !menuError && menuCats !== null && visibleMenuCats.length === 0 && (
                <div style={{ ...cardStyle, textAlign: 'center', padding: 32 }}>
                  <Icon name="list" size={40} color={T.border} />
                  <div style={{ marginTop: 12, fontSize: 15, fontWeight: 700, color: T.sub }}>
                    {menuSearch.trim()
                      ? t('pedidos_menu_sin_resultados', 'No se encontraron productos para esa búsqueda.')
                      : t('pedidos_menu_vacio', 'Tu menú todavía no tiene productos. Agrégalos en «Editar menú o catálogo».')}
                  </div>
                </div>
              )}
              {renderedMenuCats.map((cat) => (
                <div key={cat.id} style={cardStyle}>
                  <div style={{
                    fontSize: 13, fontWeight: 900, color: T.sub,
                    textTransform: 'uppercase', letterSpacing: 0.5,
                  }}
                  >
                    {cat.name}
                  </div>
                  {(cat.store_products || []).map(renderMenuProduct)}
                </div>
              ))}
            </>
          )}

          {tab === 'menu' && hiddenMenuCount > 0 && (
            <div style={{ fontSize: 13, color: T.sub, textAlign: 'center', marginTop: 4, lineHeight: 1.5 }}>
              {t('pedidos_menu_mas', 'Y ${n} productos más: usa el buscador para encontrarlos.', { n: hiddenMenuCount })}
            </div>
          )}

          {currency === 'USD' && (
            <div style={{ fontSize: 12, color: T.sub, textAlign: 'center', marginTop: 8 }}>
              {t('pedidos_leyenda_usd', 'Los precios están en dólares (USD) y pueden variar por el tipo de cambio.')}
            </div>
          )}
        </div>
      </div>

      {/* Hoja de cobro (caja simple): total, forma de pago y cambio
          en efectivo al instante. Tarjeta solo como registro manual
          si el pedido ya venía así; sin terminal ni cobro en línea. */}
      {/* Ajuste de impresión automática (20 dic 2026, Jonathan):
          salió de la pantalla principal; vive en el icono de
          impresora de arriba y abre esta hojita. La preferencia
          persiste por negocio en este dispositivo, igual que antes,
          y solo imprime con este panel abierto. */}
      {printSettingsOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t('pedidos_imprimir_auto', 'Imprimir automáticamente')}
          onClick={() => setPrintSettingsOpen(false)}
          style={{
            position: 'fixed', inset: 0, zIndex: 80, background: 'rgba(0,0,0,0.45)',
            display: 'flex', alignItems: 'flex-end', justifyContent: 'center',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%', maxWidth: 640, background: T.white, color: T.text,
              borderRadius: '20px 20px 0 0', padding: '20px 20px 28px',
              boxSizing: 'border-box',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Icon name="printer" size={22} color={T.text} />
              <div style={{ flex: 1, fontSize: 17, fontWeight: 900 }}>
                {t('pedidos_imprimir_auto', 'Imprimir automáticamente')}
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={autoPrintEnabled}
                aria-label={t('pedidos_imprimir_auto', 'Imprimir automáticamente')}
                onClick={toggleAutoPrint}
                style={{
                  display: 'inline-flex', alignItems: 'center', flexShrink: 0,
                  background: 'transparent', border: 'none', cursor: 'pointer',
                  fontFamily: 'inherit', padding: '6px 0',
                }}
              >
                <span style={{
                  width: 44, height: 26, borderRadius: 999, position: 'relative', flexShrink: 0,
                  background: autoPrintEnabled ? '#16A34A' : (dark ? '#3F3F46' : '#D4D4D8'),
                }}
                >
                  <span style={{
                    width: 20, height: 20, borderRadius: '50%', background: '#fff',
                    position: 'absolute', top: 3, left: autoPrintEnabled ? 21 : 3,
                    boxShadow: '0 1px 3px rgba(0,0,0,0.25)',
                  }}
                  />
                </span>
              </button>
            </div>
            <div style={{ fontSize: 13.5, color: T.sub, lineHeight: 1.5, marginTop: 10 }}>
              {t('pedidos_imprimir_auto_nota', 'Solo con este panel abierto. Tu teléfono o computadora puede pedir confirmación al imprimir; no es impresora Bluetooth directa.')}
            </div>
            <button
              type="button"
              onClick={() => setPrintSettingsOpen(false)}
              style={{ ...actionBtn(false), width: '100%', marginTop: 18 }}
            >
              {t('cerrar', 'Cerrar')}
            </button>
          </div>
        </div>
      )}

      {cashOrder && (() => {
        const cashCurrency = cashOrder.currency || currency;
        const received = parseCashInput(cashReceivedInput);
        const change = cashChange(cashOrder.total, received);
        const cashValid = cashMethod !== 'efectivo' || change.valid;
        const showCard = cashOrder.payment_method === 'tarjeta'
          || cashOrder.paid_method === 'tarjeta';
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('pedidos_cobrar_titulo', 'Cobrar pedido')}
            style={{
              position: 'fixed', inset: 0, zIndex: 9600,
              background: 'rgba(0,0,0,0.45)',
              display: 'flex', alignItems: 'flex-end', justifyContent: 'center',
            }}
            onClick={() => { if (!savingPaymentId) setCashOrder(null); }}
          >
            <div
              style={{
                width: '100%', maxWidth: 520, boxSizing: 'border-box',
                background: T.white, color: T.text,
                borderRadius: '20px 20px 0 0', padding: '20px 20px 28px',
                maxHeight: '92vh', overflowY: 'auto',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                <div>
                  <div style={{ fontSize: 19, fontWeight: 900 }}>
                    {t('pedidos_cobrar_titulo', 'Cobrar pedido')}
                  </div>
                  <div style={{ fontSize: 13.5, color: T.sub, marginTop: 3 }}>
                    {cashOrder.customer_name || t('pedidos_cliente', 'Cliente')}
                    {folioText(cashOrder) ? ` · ${folioText(cashOrder)}` : ''}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color: T.sub, textTransform: 'uppercase' }}>
                    {t('pedidos_ticket_total', 'Total')}
                  </div>
                  <div style={{ fontSize: 24, fontWeight: 900 }}>
                    {formatOrderMoney(cashOrder.total, cashCurrency)}
                  </div>
                </div>
              </div>

              <div style={{ fontSize: 13, fontWeight: 900, color: T.sub, textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 18 }}>
                {t('pedidos_cobrar_forma', 'Forma de pago')}
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                {['efectivo', 'transferencia', ...(showCard ? ['tarjeta'] : [])].map((method) => (
                  <button
                    key={method}
                    type="button"
                    onClick={() => setCashMethod(method)}
                    style={{
                      ...chipStyle(cashMethod === method),
                      padding: '10px 14px', fontSize: 14,
                    }}
                  >
                    {method === 'tarjeta'
                      ? t('pedidos_cobrar_tarjeta_manual', 'Tarjeta (registro manual, sin terminal)')
                      : paymentLabel(method)}
                  </button>
                ))}
              </div>

              {cashMethod === 'efectivo' && (
                <>
                  <div style={{ fontSize: 15, fontWeight: 800, marginTop: 18 }}>
                    {t('pedidos_cobrar_con_cuanto', '¿Con cuánto paga?')}
                  </div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() => setCashReceivedInput(String(cashOrder.total ?? ''))}
                      style={{ ...chipStyle(received === Number(cashOrder.total)), padding: '9px 14px', fontSize: 14 }}
                    >
                      {t('pedidos_cobrar_exacto', 'Exacto')}
                    </button>
                    {quickCashAmounts(cashOrder.total, cashCurrency).map((amount) => (
                      <button
                        key={amount}
                        type="button"
                        onClick={() => setCashReceivedInput(String(amount))}
                        style={{ ...chipStyle(received === amount), padding: '9px 14px', fontSize: 14 }}
                      >
                        {`$${amount.toLocaleString('en-US')}`}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label={t('pedidos_cobrar_con_cuanto', '¿Con cuánto paga?')}
                    value={cashReceivedInput}
                    onChange={(e) => setCashReceivedInput(e.target.value)}
                    style={{
                      width: '100%', boxSizing: 'border-box', marginTop: 12,
                      padding: '13px 16px', borderRadius: 14,
                      border: `1.5px solid ${change.valid ? T.border : '#DC2626'}`,
                      background: T.white, color: T.text,
                      fontSize: 18, fontWeight: 800, fontFamily: 'inherit', outline: 'none',
                    }}
                  />
                  <div style={{
                    fontSize: 17, fontWeight: 900, marginTop: 12,
                    color: change.valid ? '#166534' : '#DC2626',
                  }}
                  >
                    {change.valid
                      ? `${t('pedidos_cobrar_cambio', 'Cambio')}: ${formatOrderMoney(change.change, cashCurrency)}`
                      : change.missing !== null
                        ? t('pedidos_cobrar_falta', 'Falta ${monto}', {
                          monto: formatOrderMoney(change.missing, cashCurrency),
                        })
                        : t('pedidos_cobrar_con_cuanto', '¿Con cuánto paga?')}
                  </div>
                </>
              )}

              <button
                type="button"
                disabled={!cashValid || savingPaymentId === cashOrder.id}
                onClick={confirmCashPayment}
                style={{
                  ...actionBtn(true), width: '100%', marginTop: 20,
                  padding: '14px 10px', fontSize: 16,
                  opacity: !cashValid || savingPaymentId === cashOrder.id ? 0.5 : 1,
                }}
              >
                {t('pedidos_cobrar_confirmar', 'Confirmar pagado')}
              </button>
              {cashOrder.paid && (
                <button
                  type="button"
                  disabled={savingPaymentId === cashOrder.id}
                  onClick={() => unmarkPaid(cashOrder)}
                  style={{
                    ...actionBtn(false), width: '100%', marginTop: 8,
                    color: '#DC2626',
                    opacity: savingPaymentId === cashOrder.id ? 0.6 : 1,
                  }}
                >
                  {t('pedidos_cobrar_desmarcar', 'Desmarcar pagado')}
                </button>
              )}
              <button
                type="button"
                disabled={!!savingPaymentId}
                onClick={() => setCashOrder(null)}
                style={{ ...actionBtn(false), width: '100%', marginTop: 8 }}
              >
                {t('cerrar', 'Cerrar')}
              </button>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
