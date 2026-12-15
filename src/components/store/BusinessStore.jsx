import {isCatalogBusiness} from '../../lib/storePresentation.js';
import StorePromotions from './StorePromotions.jsx';
import SlidingCategoryTrack from '../ui/SlidingCategoryTrack.jsx';
import { useState, useEffect, useRef, useCallback, useMemo, useContext, lazy, Suspense, memo } from 'react';
import { useNavigate } from 'react-router-dom';
import { m, AnimatePresence } from 'framer-motion';
import Icon from '../ui/Icon.jsx';
import VerifiedBadge from '../ui/VerifiedBadge.jsx';
import OptimizedImage from '../ui/OptimizedImage.jsx';
// Hallazgo #6 (fluidez): el modal de producto y el carrito no viajan en
// el primer pintado: se cargan solo cuando se abren. Antes eran imports
// estáticos y pesaban ~15-20 KB del chunk del menú aunque nunca se usaran.
const ProductModal = lazy(() => import('./ProductModal.jsx'));
const CartDrawer = lazy(() => import('./CartDrawer.jsx'));
import NoMenuLanding from './NoMenuLanding.jsx';
import { useCart } from '../../hooks/useCart.js';
import { useTranslation } from '../../hooks/useTranslation.js';
import { useUIStore } from '../../store/useUIStore.js';
import { useDataStore } from '../../store/useDataStore.js';
import { useAuthStore } from '../../store/useAuthStore.js';
import { AppContext } from '../../context/AppContext.jsx';
 
import { isOpenNow, getSmartScheduleInfo, cleanCityPrefix, cleanShortAddress, haptic, SRCSET_THUMB, searchMatches } from '../../lib/utils.js';
import { FONT_BIZ, CITY_TZ } from '../../lib/constants.js';
import { getProductDisplayPrice, formatMenuAmount } from '../../lib/menuPricing.js';
import { buildCartByProduct } from '../../lib/menuCartIndex.js';
import { isCategoryVisibleNow, categoryHasSchedule, categoryScheduleLabel12h, offHoursMessage, menuTimeKey } from '../../lib/menuCategoryHours.js';
import { resolveMenuTheme, menuHexAlpha, textOnMenuSurface } from '../../lib/menuColorStyles.js';
import { resolveMenuIntent, readSavedMenuIntent } from '../../lib/menuIntent.js';
import MenuLoadingScreen, { MenuSectionSkeleton } from './MenuLoadingScreen.jsx';
import { safeAreaTop } from '../../lib/safeArea.js';
import { useTouchTapList } from '../../lib/touchTap.js';
import { currencyForCity } from '../../lib/domain.js';
import { orderingStatus, closedMenuNoticeText } from '../../lib/orderSchedule.js';

// Fila de producto memoizada (11 dic 2026, auditoría de desperdicio,
// tanda 3, hallazgo 5): antes cada fila era JSX en línea y cualquier
// cambio (scroll-spy, agregar al carrito, toast) repintaba TODAS las
// filas cargadas — 645–893 en los menús grandes. Ahora la fila solo
// se repinta si cambia lo suyo: producto, cantidad en carrito
// (primitivos del índice buildCartByProduct), vista, tema o el
// horario de su sección. Los handlers son estables (useCallback /
// acciones de zustand) y el toque sigue con tapFor, como antes.
const ProductRow = memo(function ProductRow({
  product, cat, isLast, viewMode, dark, menuTheme, menuIntent, offHours,
  businessId, totalInCart, firstCartId, firstCartQty, lastCartId, lastCartQty,
  tapFor, onAddRow, onSelectProduct, showOffHoursNotice, removeItem, updateQuantity,
  soldOutLabel,
}) {
  // Agotado (14 dic 2026, Jonathan): se sigue viendo en el menú,
  // atenuado y con etiqueta «Agotado», pero sin botón + ni modal de
  // pedido. Antes is_available=false se filtraba y desaparecía.
  const soldOut = product.is_available === false;
  const hasOptions = product.store_product_options && product.store_product_options.length > 0;
  const productWithCategory = { ...product, cat_name: cat.name };

  const priceInfo = getProductDisplayPrice(product);

  // En modo "local" no hay botón "+", pero si el producto tiene tamaños/extras
  // se puede abrir el detalle (solo lectura) para consultarlos.
  const canOpenModal = !soldOut && (menuIntent !== 'local' || hasOptions);

  // El mismo handler abre el modal desde el toque (`touchend`)
  // y desde el clic de ratón/teclado; el clic sintético que
  // sigue al toque se suprime en `touchTapProps`.
  const openProduct = () => {
    if (soldOut) return;
    // Fuera de horario el toque no abre el detalle: avisa.
    if (offHours) { showOffHoursNotice(cat); return; }
    if (canOpenModal) onSelectProduct(productWithCategory);
  };

  return (
  <div 
    {...tapFor(`${cat.id}:${product.id}`, openProduct, { ignoreNestedControls: true })}
    aria-disabled={soldOut || undefined}
    style={{
      display: 'flex',
      opacity: soldOut ? 0.62 : 1,
      cursor: (!soldOut && (offHours || canOpenModal)) ? 'pointer' : 'default',
      flexDirection: viewMode === 'grid' ? 'column' : 'row',
      alignItems: 'stretch',
      position: 'relative',
      background: viewMode === 'grid' ? (menuTheme ? 'transparent' : (dark ? '#27272A' : '#FFFFFF')) : 'transparent',
      borderRadius: viewMode === 'grid' ? 16 : 0,
      overflow: viewMode === 'grid' ? 'hidden' : 'visible',
      border: viewMode === 'grid' ? (menuTheme ? `1px solid ${menuHexAlpha(menuTheme.text, '33')}` : `1px solid ${dark ? '#3F3F46' : '#E4E4E7'}`) : 'none',
      borderBottom: (viewMode === 'list' && !isLast) ? `1px solid ${menuTheme ? menuHexAlpha(menuTheme.text, '26') : (dark ? '#3F3F46' : '#E4E4E7')}` : (viewMode === 'grid' ? `1px solid ${menuTheme ? menuHexAlpha(menuTheme.text, '33') : (dark ? '#3F3F46' : '#E4E4E7')}` : 'none'),
      boxShadow: viewMode === 'grid' ? (dark ? '0 2px 10px rgba(0,0,0,0.2)' : '0 2px 12px rgba(0,0,0,0.04)') : 'none',
    }}
  >
    {/* Image: solo si el producto tiene foto. Antes en cuadrícula
        se pintaba siempre el hueco (fondo gris + icono), y el
        93% de los productos no tiene foto. */}
    {product.image_url && (
      <div style={viewMode === 'list' ? { width: 120, height: 120, margin: 12, flexShrink: 0, position: 'relative' } : { width: '100%', aspectRatio: '1', position: 'relative', flexShrink: 0 }}>
        <div style={{ width: '100%', height: '100%', borderRadius: viewMode === 'list' ? 16 : 0, overflow: 'hidden', background: dark ? '#3F3F46' : '#F4F4F5', display: 'flex', alignItems: 'center', justifyContent: 'center', filter: soldOut ? 'grayscale(1)' : undefined }}>
          {product.image_url ? (
            <OptimizedImage src={product.image_url} widthRequest={400} heightRequest={400} srcSetWidths={SRCSET_THUMB} sizes="(max-width: 640px) 50vw, 400px" style={{ width: '100%', height: '100%', objectFit: 'cover' }} alt="" />
          ) : (
            <Icon name="image" size={32} color={dark ? '#71717A' : '#D4D4D8'} />
          )}
        </div>
        {/* Promo Badge */}
        {product.badge === 'PROMO' && (
          <div style={{ position: 'absolute', top: viewMode === 'grid' ? 8 : 0, left: viewMode === 'grid' ? 8 : 0, background: '#E11D48', color: '#FFF', fontSize: 12, fontWeight: 900, padding: '4px 8px', borderRadius: viewMode === 'grid' ? 8 : '16px 0 16px 0', textTransform: 'uppercase', zIndex: 2 }}>
            PROMO
          </div>
        )}
      </div>
    )}

    <div style={
      viewMode === 'list' 
        ? { 
            flex: 1, 
            display: "flex", 
            flexDirection: "column", 
            justifyContent: product.image_url ? "space-between" : "flex-start", 
            padding: product.image_url ? "14px 16px 14px 4px" : "12px 16px", 
            position: 'relative', 
            minHeight: product.image_url ? 120 : 'auto' 
          } 
        : { flex: 1, display: "flex", flexDirection: "column", padding: "12px", position: 'relative' }
    }>
      <div style={{ display: "flex", flexDirection: "column", textAlign: 'left' }}>
        <div style={{ fontSize: viewMode === 'grid' ? 16 : 17, fontWeight: 800, color: menuTheme ? menuTheme.text : (dark ? '#FAFAFA' : '#111111'), marginBottom: product.image_url ? 4 : 2, lineHeight: 1.3, wordBreak: 'break-word', textTransform: 'uppercase' }}>
          {product.name}
        </div>
        
        {product.description && viewMode === 'list' && (
          <div style={{ fontSize: 15, color: menuTheme ? menuHexAlpha(menuTheme.text, 'B3') : (dark ? '#A1A1AA' : '#71717A'), display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', lineHeight: 1.4, marginBottom: product.image_url ? 8 : 4, paddingRight: 8 }}>
            {product.description}
          </div>
        )}
      </div>

      {(() => {
        const addToCartControls = soldOut ? (
          <span style={{ flexShrink: 0, background: dark ? '#3F3F46' : '#FEE2E2', color: dark ? '#FCA5A5' : '#991B1B', fontSize: 13, fontWeight: 800, padding: '6px 10px', borderRadius: 999, whiteSpace: 'nowrap' }}>
            {soldOutLabel}
          </span>
        ) : menuIntent !== 'local' ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            {totalInCart === 0 ? (
              <m.button 
                whileTap={{ scale: 0.75 }}
                aria-disabled={offHours || undefined}
                aria-label={offHours ? `Fuera de servicio: ${product.name}` : undefined}
                onClick={(e) => {
                  e.stopPropagation();
                  // Fuera de horario el + no agrega: avisa.
                  if (offHours) { showOffHoursNotice(cat); return; }
                  if (hasOptions) {
                    onSelectProduct(productWithCategory);
                  } else {
                    onAddRow(productWithCategory, businessId);
                  }
                }}
                style={{ width: 34, height: 34, borderRadius: '50%', background: offHours ? (dark ? '#52525B' : '#D4D4D8') : (menuTheme ? menuTheme.primary : '#3F3F46'), border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: offHours ? 'not-allowed' : 'pointer', flexShrink: 0, outline: 'none', opacity: offHours ? 0.6 : 1 }}
              >
                <Icon name="plus" size={16} color={menuTheme ? menuTheme.onPrimary : '#FFF'} />
              </m.button>
            ) : (
              <div 
                data-touch-tap-ignore
                onClick={(e) => { 
                  if (hasOptions) {
                     // allow bubble to open modal
                  } else {
                     e.stopPropagation(); 
                  }
                }} 
                style={{ display: 'flex', alignItems: 'center', background: dark ? '#27272A' : '#FFFFFF', border: `1px solid ${dark ? '#3F3F46' : '#E4E4E7'}`, borderRadius: 24, padding: 2, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}
              >
                <m.button 
                  whileTap={{ scale: 0.8 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (hasOptions) {
                       if (lastCartQty === 1) removeItem(lastCartId); else updateQuantity(lastCartId, lastCartQty - 1);
                    } else {
                       if (firstCartQty === 1) removeItem(firstCartId); else updateQuantity(firstCartId, firstCartQty - 1);
                    }
                  }}
                  style={{ width: 28, height: 28, borderRadius: '50%', background: dark ? '#3F3F46' : '#F4F4F5', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', outline: 'none' }}
                ><Icon name="minus" size={16} color={dark ? "#FAFAFA" : "#3F3F46"} /></m.button>
                
                <div style={{ fontSize: 16, fontWeight: 800, color: dark ? '#FAFAFA' : '#18181B', minWidth: 24, textAlign: 'center' }}>{totalInCart}</div>
                
                <m.button 
                  whileTap={{ scale: 0.8 }}
                  aria-disabled={offHours || undefined}
                  aria-label={offHours ? `Fuera de servicio: ${product.name}` : undefined}
                  onClick={(e) => {
                    e.stopPropagation();
                    // Fuera de horario no se puede agregar más: avisa.
                    if (offHours) { showOffHoursNotice(cat); return; }
                    if (hasOptions) {
                       onSelectProduct(productWithCategory);
                    } else {
                       onAddRow(productWithCategory, businessId);
                    }
                  }}
                  style={{ width: 28, height: 28, borderRadius: '50%', background: 'transparent', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: offHours ? 'not-allowed' : 'pointer', outline: 'none', opacity: offHours ? 0.5 : 1 }}
                ><Icon name="plus" size={16} color={dark ? "#FAFAFA" : "#3F3F46"} /></m.button>
              </div>
            )}
          </div>
        ) : null;

        const priceContent = priceInfo.hasPrice ? (
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' }}>
            {product.old_price && !priceInfo.isFrom && (
               <span style={{ fontSize: viewMode === 'grid' ? 13 : 15, color: '#9CA3AF', textDecoration: 'line-through', fontWeight: 600 }}>
                 {formatMenuAmount(product.old_price)}
               </span>
            )}
            {priceInfo.isFrom ? (
              <span style={{ display: 'inline-flex', alignItems: 'baseline', gap: 4 }}>
                <span style={{ fontSize: 14, fontWeight: 600, color: menuTheme ? menuHexAlpha(menuTheme.text, 'B3') : (dark ? '#A1A1AA' : '#71717A') }}>Desde</span>
                <span style={{ fontSize: viewMode === 'grid' ? 15 : 18, fontWeight: 800, color: menuTheme ? menuTheme.primary : (dark ? '#FAFAFA' : '#111827') }}>
                  {formatMenuAmount(priceInfo.amount)}
                </span>
              </span>
            ) : (
              <span style={{ fontSize: viewMode === 'grid' ? 15 : 18, fontWeight: 800, color: menuTheme ? menuTheme.primary : (dark ? '#FAFAFA' : '#111827') }}>
                {formatMenuAmount(priceInfo.amount)}
              </span>
            )}
          </div>
        ) : null;

        return (
          <div style={{ 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'space-between', 
            marginTop: viewMode === 'list' ? (product.image_url ? 'auto' : 4) : 8, 
            paddingTop: viewMode === 'list' ? (product.image_url ? 8 : 0) : 2, 
            gap: 8,
            width: '100%' 
          }}>
            {priceContent || <div />}
            {addToCartControls}
          </div>
        );
      })()}
    </div>
  </div>
);
});

export default function BusinessStore({ business, T, isElite, inline = false, onBack, initialIntent = null, initialCategories = null, initialPromotions = null, onCategoryNear = null, onNeedAllProducts = null }) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  // Toque en el menú (27 nov 2026, cacería nº 1): fila de producto y
  // pestañas de categoría solo tenían `onClick` dentro de listas con
  // scroll, y el primer toque tras deslizar se lo comía el momentum
  // en iOS. Un tracker por fila/pestaña, guardado en un ref.
  const tapFor = useTouchTapList();
  const isCatalog = isCatalogBusiness(business);
  const storeLabel = isCatalog ? 'catálogo' : 'menú';
  // Categorías: MenuView las trae (S7, ficha lenta) y se pasan por
  // prop; este componente ya no pide nada. Cada categoría trae
  // `store_products` (los ya cargados) y `_productsState`:
  // 'pending' (aún no pedida), 'loading' (pidiéndose) o 'ready'
  // (productos listos). Sin `_productsState` (árbol completo, como en
  // los tests) se trata como 'ready'. Sin prop no hay datos: pantalla
  // de carga en inline, nada en la ficha (como antes de pedir).
  const categories = useMemo(() => initialCategories ?? [], [initialCategories]);
  const loading = !initialCategories;
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [menuSearch, setMenuSearch] = useState('');
  // Búsqueda con debounce (hallazgo #8): el input reacciona al instante
  // (value={menuSearch}), pero el filtro solo se aplica 180 ms después
  // de la última tecla, para no re-renderizar todo el menú por tecla.
  const [debouncedSearch, setDebouncedSearch] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setDebouncedSearch(menuSearch), 180);
    return () => clearTimeout(id);
  }, [menuSearch]);
  // Vista del menú: lista por defecto (2 dic 2026, Jonathan: la lista es
  // la predeterminada y la cuadrícula la segunda opción). La clave se
  // versionó a `cg_menu_view_v2` para olvidar el 'grid' que muchos
  // teléfonos ya tenían guardado bajo la clave vieja (`cg_menu_view`):
  // con la clave vieja el menú abría en cuadrícula aunque el código
  // dijera lista por defecto. La elección del usuario se sigue
  // recordando, ahora bajo la clave nueva.
  const [viewMode, setViewMode] = useState(() => localStorage.getItem('cg_menu_view_v2') || 'list');
  
  useEffect(() => {
     
    localStorage.setItem('cg_menu_view_v2', viewMode);
  }, [viewMode]);
  const [showToast, setShowToast] = useState(false);
  const [toastName, setToastName] = useState('');
  // Aviso de categoría fuera de horario (opción A, nov 2026): las secciones
  // con horario ya no se ocultan; al tocarlas se avisa que están fuera de
  // servicio. Se muestra como un toast y se quita solo.
  const [offHoursNotice, setOffHoursNotice] = useState('');
  const offHoursTimer = useRef(null);
  const showOffHoursNotice = useCallback((cat) => {
    const message = offHoursMessage(cat);
    if (!message) return;
    if (offHoursTimer.current) clearTimeout(offHoursTimer.current);
    setOffHoursNotice(message);
    offHoursTimer.current = setTimeout(() => setOffHoursNotice(''), 3000);
  }, []);
  useEffect(() => () => { if (offHoursTimer.current) clearTimeout(offHoursTimer.current); }, []);
  const [activeTabId, setActiveTabId] = useState(null);
  const activeTabIdRef = useRef(activeTabId);
  useEffect(() => { activeTabIdRef.current = activeTabId; }, [activeTabId]);
  const [showMenuModal, setShowMenuModal] = useState(false);
  // Modo del menú (hallazgo #2, nov 2026; píldora quitada nov 2026):
  // ya no hay modal que tape el menú ni botones para cambiar de modo
  // dentro de él. El modo lo decide la elección hecha en el modal de
  // la ficha, guardada por negocio en localStorage, o la intención
  // explícita (?intent= o location.state); sin elección, el modo por
  // defecto es delivery (el menú completo con pedido). Catálogo
  // siempre es delivery (no tiene modos). Presencia (pro) siempre es
  // local: menú de solo lectura, como «Estoy en el local», sin
  // carrito ni pedido — ni ?intent=delivery ni lo guardado lo cambian,
  // así que entrar directo por la URL del menú de un negocio pro
  // también abre en local. Sin WhatsApp ya NO es visor (14 dic 2026,
  // Jonathan): el pedido llega al panel del negocio y WhatsApp es
  // solo un canal adicional cuando hay número. Botones +, carrito,
  // saludo y promos reaccionan a menuIntent.
  const [menuIntent, setMenuIntent] = useState(() => resolveMenuIntent({
    isCatalog,
    initialIntent,
    saved: readSavedMenuIntent(business?.id),
    forceLocal: business?.plan === 'pro',
  }));
  const appDark = useUIStore(s => s.dark);
  const cities = useDataStore(s => s.cities);
  const user = useAuthStore(s => s.user);
  const setShowAuth = useAuthStore(s => s.setShowAuth);
  const appContext = useContext(AppContext);
  const favIds = appContext?.favIds || [];
  const toggleFav = appContext?.toggleFav;
  const isFav = business?.id ? favIds.includes(business.id) : false;

  // Tema del menú elegido por el negocio (PR #291 + editor universal):
  // tema personalizado (menu_custom) si lo hay, si no el estilo
  // predefinido (menu_style); sin tema, el menú se ve exacto como hoy.
  // Con tema, fondo, píldora activa, títulos, precios y botones + usan
  // sus colores.
  // Memoizado por sus entradas reales (estilo + personalizado):
  // resolveMenuTheme construye un objeto nuevo en cada llamada y el
  // tema se usa como identidad en los useMemo de abajo (menuT,
  // StorePromotions memoizado). Se pasan solo los dos campos que
  // lee el resolvedor, para que el memo no se rompa si el objeto
  // negocio cambia de identidad sin cambiar el tema.
  const { menu_custom, menu_style } = business || {};
  const menuTheme = useMemo(
    () => resolveMenuTheme({ menu_custom, menu_style }),
    [menu_custom, menu_style]
  );

  // El menú público NUNCA va en modo oscuro (nov 2026, Jonathan): sin
  // estilo elegido, siempre claro aunque el teléfono/app esté en oscuro.
  // Con estilo, mandan los colores del estilo.
  const dark = menuTheme ? appDark : false;
  // Leyenda USD al pie del menú (11 dic 2026, Jonathan, opción A):
  // los menús extranjeros van en dólares y los mexicanos en pesos
  // (decisión 11 dic 00:29). La moneda sale de la ciudad del negocio
  // con el mismo helper que tours y experiencias (currencyForCity en
  // domain.js): fuera de México → USD. Una ciudad sin country_code se
  // trata como mexicana y no lleva leyenda.
  const menuCurrency = currencyForCity(business?.city_slug, cities || []);
  // Paleta clara del menú cuando no hay estilo: se ignora el T oscuro que
  // llegue de la app (fondos, textos y bordes claros para el menú, la
  // promo, el modal de producto y el carrito).
  const menuT = useMemo(() => (menuTheme ? T : { ...(T || {}), bg: '#FFFFFF', border: '#E4E4E7', text: '#18181B', sub: '#71717A', surface: '#F4F4F5', white: '#FFFFFF', green: '#16A34A', dark: false }), [menuTheme, T]);

  const handleHeartClick = (e) => {
    if (e) e.stopPropagation();
    haptic("light");
    if (!user) {
      setShowAuth(true);
      return;
    }
    if (toggleFav && business?.id) {
      toggleFav(business.id, e);
    }
  };

  const items = useCart(s => s.items);
  const cartIsOpen = useCart(s => s.isOpen);
  const setIsOpen = useCart(s => s.setIsOpen);
  const addItem = useCart(s => s.addItem);
  const removeItem = useCart(s => s.removeItem);
  const updateQuantity = useCart(s => s.updateQuantity);
  const clearCart = useCart(s => s.clearCart);
  // Índice del carrito por producto (hallazgo 5): una vez por cambio
  // del carrito; cada fila lee su entrada sin filtrar todo el carrito.
  const cartByProduct = useMemo(() => buildCartByProduct(items), [items]);
  const cartTotal = items.reduce((acc, item) => acc + (item.quantity * item.unitTotal), 0);
  const cartCount = items.reduce((acc, item) => acc + item.quantity, 0);
  // En visor (local: Presencia pro) un carrito viejo guardado no
  // debe reaparecer como franja, botón flotante ni espacio reservado.
  const visibleCartCount = menuIntent === 'local' ? 0 : cartCount;
  // El carrito solo se monta tras abrirlo una vez (hallazgo #6): con el
  // lazy() solo no bastaba, porque CartDrawer se renderizaba siempre
  // (oculto) y su chunk igual se descargaba en el primer pintado. Una
  // vez abierto queda montado: conserva el nombre, la dirección y las
  // notas escritos y no se vuelve a cargar al reabrir.
  const [cartMounted, setCartMounted] = useState(false);
  useEffect(() => { if (cartIsOpen) setCartMounted(true); }, [cartIsOpen]);
  const categoryRefs = useRef({});
  const tabsRef = useRef(null);

  const scrollToCategory = useCallback((catId) => {
    const el = categoryRefs.current[catId];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const handleAddWithToast = useCallback((product, opts, instructions, qty, bizId) => {
    // Agotado nunca entra al carrito, venga de la fila o de promos.
    if (product?.is_available === false) return false;
    // Horario de pedidos: cerrado con horario publicado no agrega
    // (chequeo con hora fresca, por si cerró con el menú abierto).
    if (menuIntent !== 'local') {
      const status = orderingStatus(business, {
        timeZone: business.timezone || CITY_TZ[business.city_slug] || 'America/Mazatlan',
        now: new Date(),
      });
      if (status.blocked) {
        if (offHoursTimer.current) clearTimeout(offHoursTimer.current);
        setOffHoursNotice(status.statusText
          ? `${t('pedido_fuera_horario', 'Fuera de horario de pedidos')} · ${t(status.statusText)}`
          : t('pedido_fuera_horario', 'Fuera de horario de pedidos'));
        offHoursTimer.current = setTimeout(() => setOffHoursNotice(''), 3500);
        return false;
      }
    }
    const success = addItem(product, opts, instructions, qty, bizId);
    if (success) {
      setToastName(product.name);
      setShowToast(true);
      setTimeout(() => setShowToast(false), 1800);
    }
    return success;
  }, [addItem, business, menuIntent, t]);

  const onAddRow = useCallback((productWithCategory, bizId) => {
    handleAddWithToast(productWithCategory, [], "", 1, bizId);
  }, [handleAddWithToast]);

  // S7: este componente ya no pide categorías. MenuView pasa siempre
  // initialCategories (nombres + productos por categoría, cargados por
  // categoría); la descarga completa que hacía este efecto al montar
  // en la ficha (~272 KB en Barbarella) desaparece con el montaje en
  // la ficha, que ya no existe (la franja del carrito vive ahora en
  // CartStrip.jsx).

  // Hora actual en la zona horaria del negocio: las secciones con horario se
  // re-evalúan cada minuto para que el menú cambie solo al llegar la hora,
  // sin recargar la página.
  const timeZone = business.timezone
    || CITY_TZ[business.city_slug]
    || (cities || []).find((c) => c.slug === business.city_slug)?.timezone
    || 'America/Mazatlan';
  const [now, setNow] = useState(() => new Date());
  // Tick de 60 s (hallazgo #8): solo re-renderiza si cambió algo que
  // depende de la hora (firma menuTimeKey). Sin cambios, el menú no se
  // vuelve a pintar cada minuto. Las entradas actuales (negocio,
  // categorías, zona horaria) se leen de un ref para no recrear el
  // intervalo; la firma vigente se guarda en otro ref y se actualiza
  // en cada render con la hora actual.
  const menuTimeDepsRef = useRef({ business, categories, timeZone });
  menuTimeDepsRef.current = { business, categories, timeZone };
  const lastMenuTimeKeyRef = useRef(null);
  useEffect(() => {
    lastMenuTimeKeyRef.current = menuTimeKey({ business, categories, now, timeZone });
  }, [business, categories, now, timeZone]);
  useEffect(() => {
    const id = setInterval(() => {
      const next = new Date();
      const { business: b, categories: cats, timeZone: tz } = menuTimeDepsRef.current;
      if (menuTimeKey({ business: b, categories: cats, now: next, timeZone: tz }) !== lastMenuTimeKeyRef.current) {
        setNow(next);
      }
    }, 60000);
    return () => clearInterval(id);
  }, []);

  // Las secciones con horario ya NO se ocultan fuera de su ventana (opción A,
  // nov 2026): siempre se muestran, atenuadas, y al tocar avisan que están
  // fuera de servicio. Una sección sin horario siempre está en horario.
  const isCatOffHours = useCallback((c) => categoryHasSchedule(c) && !isCategoryVisibleNow(c, { now, timeZone }), [now, timeZone]);
  // Horario de pedidos (14 dic 2026, Jonathan): con horario
  // publicado y cerrado ahora, el menú se ve pero no deja pedir.
  // Sin horario publicado no bloquea (no se inventa un cierre).
  // En modo local (Presencia/visor) no hay pedido que bloquear.
  const orderStatus = useMemo(
    () => orderingStatus(business, { timeZone, now }),
    [business, timeZone, now],
  );
  const orderingBlocked = menuIntent !== 'local' && orderStatus.blocked;
  const closedStatusText = orderStatus.statusText ? t(orderStatus.statusText) : '';
  const showClosedNotice = useCallback(() => {
    const message = closedStatusText
      ? `${t('pedido_fuera_horario', 'Fuera de horario de pedidos')} · ${closedStatusText}`
      : t('pedido_fuera_horario', 'Fuera de horario de pedidos');
    if (offHoursTimer.current) clearTimeout(offHoursTimer.current);
    setOffHoursNotice(message);
    offHoursTimer.current = setTimeout(() => setOffHoursNotice(''), 3500);
  }, [closedStatusText, t]);
  // Toque en producto/sección bloqueada: si el negocio está cerrado
  // manda ese aviso; si no, el de la sección fuera de horario.
  const showBlockedNotice = useCallback((cat) => {
    if (orderingBlocked) { showClosedNotice(); return; }
    showOffHoursNotice(cat);
  }, [orderingBlocked, showClosedNotice, showOffHoursNotice]);
  // Estado de carga de los productos de una categoría (S7): sin marca
  // (árbol completo) es 'ready'. Una sección pendiente o cargando se
  // sigue mostrando —con skeleton— para que las pestañas y el scroll
  // existan desde el primer pintado; solo desaparece si, ya cargada,
  // no tiene productos (como antes).
  const productsStateOf = (c) => c._productsState || 'ready';
  const activeCategories = useMemo(() => categories.filter(c => {
    if (productsStateOf(c) !== 'ready') return true;
    return c.store_products && c.store_products.length > 0;
  }), [categories]);
  // Todas las categorías con productos listos (para no cantar «sin
  // resultados» mientras la búsqueda aún está cargando categorías).
  const allProductsReady = useMemo(() => categories.every(c => productsStateOf(c) === 'ready'), [categories]);

  // Lista filtrada memoizada (hallazgo #8): el map/filter sobre todas
  // las categorías ya no corre en cada render; solo cuando cambian las
  // categorías o la búsqueda ya con debounce. Va antes de los retornos
  // tempranos porque los hooks no pueden ser condicionales.
  const searchLower = debouncedSearch.toLowerCase().trim();
  // Búsqueda (S7): el filtro corre sobre el árbol en memoria, así que
  // buscar exige tener TODAS las categorías cargadas. Decisión: al
  // buscar se piden todas las que falten (una sola vez por búsqueda)
  // en vez de una consulta de texto al servidor — el filtro en memoria
  // ya existe y es exacto (nombre, disponibilidad), y la búsqueda es el
  // uso menos frecuente del menú. Mientras cargan, el «sin resultados»
  // espera a allProductsReady (abajo).
  useEffect(() => {
    if (searchLower && onNeedAllProducts) onNeedAllProducts();
  }, [searchLower, onNeedAllProducts]);
  const filteredCategories = useMemo(() => (
    searchLower
      ? activeCategories.map(cat => ({
          ...cat,
          // La búsqueda también encuentra agotados: salen con su
          // etiqueta, sin poder pedirlos (14 dic 2026).
          store_products: (cat.store_products || []).filter(p =>
            searchMatches(searchLower, p.name, p.description)
          )
        })).filter(cat => cat.store_products.length > 0)
      : activeCategories
  ), [activeCategories, searchLower]);

  // Productos para las promos memoizados (hallazgo #8): el flatMap ya no
  // corre en cada render. El onSelect estable (useCallback) deja que
  // StorePromotions memoizado no se vuelva a pintar con cada tecla.
  // S7: las promos ya no esperan a todas las categorías: MenuView las
  // trae con su propia consulta ligera (initialPromotions) y aquí se
  // mezclan con las de las categorías ya cargadas (sin duplicar por
  // id). Si la consulta de promos falla, las promos aparecen igual en
  // cuanto su categoría carga.
  // Productos por categoría memoizados (hallazgo 5): la identidad
  // estable del arreglo deja que las filas memoizadas no se
  // repinten. Ya no se filtran los agotados (14 dic 2026): salen
  // atenuados con etiqueta «Agotado» y sin botón de pedir.
  const displayedCategories = searchLower ? filteredCategories : activeCategories;
  const productsByCatId = useMemo(() => {
    const map = new Map();
    for (const cat of displayedCategories) {
      if (cat.store_products) map.set(cat.id, cat.store_products);
    }
    return map;
  }, [displayedCategories]);

  const promotionProducts = useMemo(() => {
    const byId = new Map();
    (initialPromotions || []).forEach((product) => { if (product?.id) byId.set(product.id, product); });
    activeCategories.flatMap(cat => (cat.store_products || []).map(product => ({ ...product, cat_name: cat.name })))
      .forEach((product) => { if (!byId.has(product.id)) byId.set(product.id, product); });
    return [...byId.values()];
  }, [initialPromotions, activeCategories]);
  const handlePromotionSelect = useCallback((p) => {
    if (p?.is_available === false) return;
    // Negocio cerrado o promoción de una sección fuera de horario:
    // no abre el modal, avisa.
    if (orderingBlocked) { showClosedNotice(); return; }
    const cat = categories.find((c) => c.id === p.category_id);
    if (cat && isCatOffHours(cat)) { showOffHoursNotice(cat); return; }
    setSelectedProduct(p);
  }, [categories, isCatOffHours, showOffHoursNotice, orderingBlocked, showClosedNotice]);

  useEffect(() => {
    if (!activeTabId && activeCategories.length > 0) {
       
      setActiveTabId('all');
    }
  }, [activeCategories, activeTabId]);

  // Scroll Spy for categories
  const isClickScrolling = useRef(false);
  const spyTimeout = useRef(null);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (isClickScrolling.current) return; // Don't spy while auto-scrolling
        
        let visibleCatId = null;
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            visibleCatId = entry.target.getAttribute('data-catid');
          }
        });

        if (visibleCatId && visibleCatId !== activeTabIdRef.current) {
          if (spyTimeout.current) clearTimeout(spyTimeout.current);
           
          spyTimeout.current = setTimeout(() => {
             
            setActiveTabId(visibleCatId);
            const tabEl = document.getElementById(`tab-${visibleCatId}`);
            if (tabEl && tabsRef.current) {
              const tabsContainer = tabsRef.current;
              const scrollLeft = tabEl.offsetLeft - (tabsContainer.offsetWidth / 2) + (tabEl.offsetWidth / 2);
              tabsContainer.scrollTo({ left: scrollLeft, behavior: 'smooth' });
            }
          }, 100);
        }
      },
      { rootMargin: '-140px 0px -70% 0px', threshold: 0 }
    );

    Object.values(categoryRefs.current).forEach((el) => {
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [activeCategories, debouncedSearch]);

  // Carga por categoría (S7): cuando una sección se acerca al viewport
  // (~700 px, el mismo margen que la ficha usa para Google Maps) se
  // avisa al padre para que pida sus productos. La primera categoría
  // la pide MenuView al montar; al tocar una pestaña también se avisa
  // (activateTab, abajo). Sin IntersectionObserver (navegador viejo)
  // se piden todas: mejor gastar la descarga que dejar el menú vacío.
  useEffect(() => {
    if (!onCategoryNear && !onNeedAllProducts) return;
    if (typeof IntersectionObserver === 'undefined') {
      if (onNeedAllProducts) onNeedAllProducts();
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting && onCategoryNear) {
          onCategoryNear(entry.target.getAttribute('data-catid'));
        }
      });
    }, { rootMargin: '0px 0px 700px 0px' });

    Object.values(categoryRefs.current).forEach((el) => {
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [activeCategories, debouncedSearch, onCategoryNear, onNeedAllProducts]);

  if (loading) {
    // Una sola pantalla de carga del menú (hallazgo #2): la misma que
    // muestra MenuView mientras cargan negocio y categorías — fondo
    // con el tema, logo, nombre y barras. Sin inline (ficha del
    // negocio) no hay pantalla de carga: el menú va incrustado.
    // El diseño es el de la #306 (fondo con el tema + logo + nombre +
    // barras con el color del tema), ahora compartido con MenuView.
    if (!inline) return null;
    return <MenuLoadingScreen business={business} storeLabel={storeLabel} dark={dark} />;
  }

  if (activeCategories.length === 0) {
    // El negocio no tiene productos en ninguna sección: landing de "sin menú"
    // (o nada, si va incrustado en la ficha). Las secciones fuera de horario
    // ya no se ocultan, así que este caso ya no es "todo fuera de horario".
    if (inline) {
      return <NoMenuLanding business={business} T={T} dark={dark} onBack={onBack} />;
    }
    return null; // Don't show anything if there is no menu and it's embedded in the profile
  }

  const previewProducts = [];
  let totalProducts = 0;

  const handleShare = (e) => {
    if (e) e.stopPropagation();
    const city = business.city_slug || 'tepic';
    const cleanSlug = cleanCityPrefix(business.slug, city);
    const url = `${window.location.origin}/${city}/${cleanSlug}/menu`;
    
    if (navigator.share) {
      navigator.share({
        title: `${isCatalog?'Catálogo':'Menú'} de ${business.name}`,
        text: menuIntent === 'local'
          ? `Consulta el ${storeLabel} digital de ${business.name}`
          : `Consulta el ${storeLabel} digital y realiza tu pedido en ${business.name}`,
        url: url
      }).catch(err => console.log(err));
    } else {
      navigator.clipboard?.writeText(url);
      alert(`¡Enlace del ${storeLabel} copiado al portapapeles!`);
    }
  };

  const coverPhoto = business.banner_url || business.logo_url || (business.photos && business.photos[0] ? business.photos[0].url : null);
  // La portada del menú mide lo mismo que la de la ficha (DetailView):
  // 220 px con foto, 64 sin foto (isElite está desactivado en la ficha,
  // así que ahí siempre son 220). Sin esto, el paso ficha → menú
  // cambiaba la altura de la portada y se sentía brusco.
  const coverHeight = coverPhoto ? 300 : 64;
  const isOpen = isOpenNow(business, timeZone, now);
  const scheduleInfo = getSmartScheduleInfo(business, timeZone, now);

  return (
    <div style={{ marginTop: (!inline && !showMenuModal && visibleCartCount > 0) ? 24 : 0, paddingBottom: (visibleCartCount > 0 && (showMenuModal || inline)) ? 80 : 0 }}>
      {/* El modal de intención ya no tapa el menú (hallazgo
          #2, nov 2026): el menú se muestra con el modo por defecto y
          se cambia desde la píldora de modo, bajo la información del
          negocio. El logo en círculo con cover + zoom (verificado en
          la #306 con los logos reales) vive ahora en la pantalla de
          carga única (MenuLoadingScreen) y en el modal de la ficha
          (DetailView), que es el que pregunta antes de entrar. */}
      {/* Sin productos en el carrito no se renderiza nada aquí: el
          envoltorio vacío (24 + 16 + 24 px de márgenes) dejaba 64 px
          de espacio muerto entre el botón «VER MENÚ» y la fila de
          redes en la ficha (nov 2026, El Tentempié). */}
      {!showMenuModal && !inline ? (
        visibleCartCount > 0 && (
        <div style={{ margin: '0 16px', marginBottom: 24 }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginTop: 16, gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', maxWidth: 400, marginTop: 4, padding: '0 4px' }}>
                <div 
                  onClick={() => setIsOpen(true)} 
                  className="press"
                  style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', color: menuT.green || '#16A34A' }}
                >
                  <Icon name="shopping-cart" size={18} color="currentColor" />
                  <span style={{ fontSize: 15, fontWeight: 700 }}>Tienes productos en tu carrito</span>
                </div>
                <div 
                  onClick={clearCart} 
                  className="press"
                  style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', color: '#EF4444' }}
                >
                  <Icon name="trash" size={16} color="currentColor" />
                  <span style={{ fontSize: 15, fontWeight: 700 }}>Vaciar</span>
                </div>
              </div>
          </div>
        </div>
        )
      ) : (
        <AnimatePresence>
          <m.div 
             key="store-modal-backdrop"
             initial={inline ? false : { opacity: 0 }}
             animate={inline ? false : { opacity: 1 }}
             exit={inline ? false : { opacity: 0 }}
             transition={{ duration: 0.2 }}
             style={{ 
               position: inline ? 'relative' : 'fixed', 
               inset: inline ? 'auto' : 0, 
               zIndex: inline ? 'auto' : 80000, 
               background: inline ? 'transparent' : 'rgba(0,0,0,0.5)', 
               display: inline ? 'block' : 'flex',
               justifyContent: inline ? 'normal' : 'center',
               // En la página completa (inline) el overflow debe ser visible: con 'hidden' este contenedor se vuelve el área de scroll del encabezado sticky y las categorías se van con la página al bajar. En el modal se queda 'hidden' para recortar la animación de entrada; ahí el que hace scroll es la tarjeta (overflowY auto) y el sticky sí funciona.
               overflow: inline ? 'visible' : 'hidden'
             }}
          >
            <m.div 
               key="store-modal-card"
               initial={inline ? false : { y: '100%' }}
               animate={inline ? false : { y: 0 }}
               exit={inline ? false : { y: '100%' }}
               transition={inline ? {} : { type: 'spring', damping: 25, stiffness: 200 }}
               style={{ 
                 width: '100%',
                 maxWidth: inline ? 'none' : 600,
                 height: inline ? 'auto' : '100%',
                 position: 'relative',
                 background: menuTheme ? menuTheme.background : (dark ? '#18181B' : '#F4F4F5'), 
                 overflowY: inline ? 'visible' : 'auto',
                 minHeight: inline ? '100%' : '100vh',
                 boxShadow: inline ? 'none' : '0 0 40px rgba(0,0,0,0.2)'
               }}
            >
            {/* Banner Area (Baryo Style): sin fondo propio — el degradado
                único de la página (el de la tarjeta, línea de arriba) fluye
                por aquí; antes este div repetía el degradado y el encabezado
                se veía rosa→morado mientras el resto era naranja→rosa. */}
            <div style={{ position: 'relative', width: '100%', background: 'transparent' }}>
              <div style={{ position: 'relative', width: '100%', height: coverHeight, background: menuTheme ? 'transparent' : '#232326' }}>
                {(business.banner_url || (business.photos && business.photos[0] ? business.photos[0].url : null) || business.logo_url) && (
                  // El mismo encuadre que la ficha (DetailView: getThumbUrl
                  // 1200×900 + cover): antes se pedía 800×340 y el servidor
                  // recortaba la foto a panorámica 2.35:1, así que en el
                  // menú se veía acercada, recortada por los lados (nov
                  // 2026, Jonathan). El menú pide 800×600 (mismo recorte
                  // 4:3, la mitad de peso: 68,8 KB vs 142,4 KB en la foto
                  // de Carrito La Paz, nov 2026) con prioridad alta: es el
                  // LCP de la página y se muestra a 390×220.
                  <OptimizedImage
                    src={business.banner_url || (business.photos && business.photos[0] ? business.photos[0].url : null) || business.logo_url}
                    widthRequest={800}
                    heightRequest={600}
                    priority
                    style={{ width: '100%', height: '100%', objectFit: 'cover', aspectRatio: '4 / 3' }}
                    alt={business.name}
                  />
                )}
                
                {/* Close/Back Button */}
                <button 
                  className="press"
                  aria-label={inline ? "Volver" : "Cerrar menú"}
                  onClick={() => inline ? (onBack && onBack()) : setShowMenuModal(false)}
                  style={{ position: 'absolute', top: safeAreaTop(12), left: 16, zIndex: 10, padding: 12, background: 'transparent', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#FFF' }}
                >
                  <Icon name={inline ? "chevron" : "x"} size={26} color="#fff" style={{ transform: inline ? "rotate(180deg)" : undefined, filter: "drop-shadow(0px 2px 4px rgba(0,0,0,0.6))" }} />
                </button>

                {/* Top Right Actions: Favorite & Share */}
                <div style={{ position: 'absolute', top: safeAreaTop(12), right: 16, zIndex: 10, display: 'flex', alignItems: 'center', gap: 4 }}>
                  <m.button 
                    whileTap={{ scale: 0.85 }}
                    aria-label={isFav ? "Quitar de favoritos" : "Guardar en favoritos"}
                    className="press"
                    onClick={handleHeartClick}
                    style={{ padding: 12, background: 'transparent', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                  >
                    <m.div key={isFav ? 'fav' : 'unfav'} initial={{ scale: 0.6 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 15 }} style={{ display: 'flex' }}>
                      <Icon name={isFav ? "heart_overlay_f" : "heart_overlay"} size={26} color="#fff" style={{ filter: "drop-shadow(0px 2px 4px rgba(0,0,0,0.6))" }} />
                    </m.div>
                  </m.button>

                  <m.button 
                    whileTap={{ scale: 0.85 }}
                    aria-label="Compartir"
                    className="press"
                    onClick={handleShare}
                    style={{ padding: 12, background: 'transparent', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#FFF' }}
                  >
                    <Icon name="share" size={26} style={{ filter: "drop-shadow(0px 2px 4px rgba(0,0,0,0.6))" }} />
                  </m.button>
                </div>
              </div>

              {/* Profile Logo Circular Superpuesto: en la misma posición
                  que en la ficha (DetailView): a la izquierda, de 96 px,
                  con la parte superior 68 px por encima del borde
                  inferior de la portada (en la ficha la tarjeta blanca
                  sube 20 px sobre la portada y el logo va 48 px sobre
                  la tarjeta: 20 + 48 = 68). Sin logotipo NO se pinta el
                  círculo vacío con icono (11 dic 2026, Jonathan, captura
                  de Vins des Pyrénées): sin hueco ni placeholder. */}
              {(business.logo_url || business.logo) && (
              <div style={{ display: 'flex', justifyContent: 'flex-start', padding: '0 16px', marginTop: -68, position: 'relative', zIndex: 3 }}>
                <div style={{ 
                  width: 96, 
                  height: 96, 
                  borderRadius: '50%', 
                  background: '#FFFFFF', 
                  border: `4px solid ${menuTheme ? menuTheme.firstColor : (dark ? '#18181B' : '#FFFFFF')}`,
                  boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                  overflow: 'hidden',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  {/* Logo con prioridad (hallazgo #7): está arriba del
                      todo (96 px) y con lazy + fundido llegaba tarde. */}
                  <OptimizedImage
                    src={business.logo_url || business.logo}
                    widthRequest={200}
                    heightRequest={200}
                    priority
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    alt="Logo"
                  />
                </div>
              </div>
              )}

              {/* Business Info under the image */}
              <div style={{ position: 'relative', zIndex: 2, display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', marginTop: 10, padding: '0 20px 4px' }}>
                <h1 style={{ margin: 0, fontSize: 26, fontWeight: 900, color: menuTheme ? menuTheme.text : (dark ? '#FFFFFF' : '#111111'), fontFamily: FONT_BIZ, letterSpacing: '-0.5px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                  {business.name}
                  {(["destacado", "premium", "elite", "fideliza", "pro"].includes(business.plan)) && (
                    <VerifiedBadge size={22} style={{ marginTop: 2 }} />
                  )}
                </h1>

                {menuIntent === 'local' ? (
                  <div style={{ marginTop: 6, fontSize: 17, fontWeight: 700, color: menuTheme ? menuTheme.text : (dark ? '#FAFAFA' : '#232326'), letterSpacing: -0.2 }}>
                    ¡Qué bueno tenerte aquí!
                  </div>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, marginTop: 6, flexWrap: 'wrap', padding: '0 8px' }}>
                    {/* Estado/horario como texto discreto en el color
                        atenuado del tema (igual que la dirección de al
                        lado), sin píldora: la píldora oscura ocupaba
                        demasiado (26 nov 2026, Jonathan: «se me hace
                        demasiado grande»). Sin verde/rojo según abierto
                        o cerrado. Excepción (15 dic 2026, Jonathan,
                        opción C tras ver Campomar Puerto Vallarta):
                        cerrado con horario publicado ya no lleva la
                        tarjeta amarilla grande; este texto bajo el
                        nombre va en ámbar y dice una sola vez
                        «Cerrado · Abre hoy 12:30 p. m.» (13 px, peso
                        700, #B45309 en claro; #FBBF24 sobre fondos
                        oscuros o temas oscuros para que se lea). */}
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
                      {(() => {
                        const statusColor = orderingBlocked
                          ? ((menuTheme ? textOnMenuSurface(menuTheme.firstColor) === '#FFFFFF' : dark) ? '#FBBF24' : '#B45309')
                          : (menuTheme ? menuHexAlpha(menuTheme.text, 'B3') : (dark ? '#A1A1AA' : '#71717A'));
                        return (
                          <>
                            <Icon name="clock" size={13} color={statusColor} />
                            <span role={orderingBlocked ? 'status' : undefined} style={{ fontSize: 13, fontWeight: 700, color: statusColor }}>
                              {(() => {
                                if (orderingBlocked) return t(closedMenuNoticeText(orderStatus.statusText));
                                // El texto de getSmartScheduleInfo puede venir como cadena
                                // (sin horario, cita previa) o como arreglo [texto, sufijo]:
                                // text[0] sobre una cadena daba solo la primera letra.
                                const raw = Array.isArray(scheduleInfo?.text) ? scheduleInfo.text[0] : scheduleInfo?.text;
                                if (raw) return t(raw);
                                return isOpen ? t('home_abierto_ahora', 'Abierto ahora') : t('cerrado', 'Cerrado');
                              })()}
                            </span>
                          </>
                        );
                      })()}
                    </div>

                    {!business.hide_location && business.address && (
                      <>
                        <span style={{ fontSize: 12, color: menuTheme ? menuHexAlpha(menuTheme.text, 'B3') : (dark ? '#71717A' : '#D4D4D8'), userSelect: 'none' }}>•</span>
                        <a
                          href={(business.lat && business.lng) ? `https://www.google.com/maps/search/?api=1&query=${business.lat},${business.lng}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(business.address + ', ' + (business.city || ''))}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            fontSize: 13,
                            fontWeight: 600,
                            color: menuTheme ? menuHexAlpha(menuTheme.text, 'B3') : (dark ? '#A1A1AA' : '#71717A'),
                            textDecoration: 'none',
                            maxWidth: '100%',
                            minWidth: 0,
                            cursor: 'pointer'
                          }}
                          title={business.address}
                        >
                          <Icon name="pin" size={13} color={menuTheme ? menuHexAlpha(menuTheme.text, 'B3') : (dark ? '#A1A1AA' : '#71717A')} style={{ flexShrink: 0 }} />
                          {/* La dirección se ajusta a la pantalla: pasa a
                              varias líneas en vez de cortarse con puntos
                              suspensivos en el borde derecho (móvil). */}
                          <span style={{ overflowWrap: 'break-word', wordBreak: 'break-word', minWidth: 0 }}>
                            {cleanShortAddress(business.address)}
                          </span>
                        </a>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div style={{ paddingBottom: visibleCartCount > 0 ? 120 : 80 }}>
      <StorePromotions products={promotionProducts} intent={menuIntent} timeZone={timeZone} T={menuT} onSelect={handlePromotionSelect} />
      {/* Cerrado ahora (horario publicado): sin tarjeta amarilla
          (opción C, 15 dic 2026, Jonathan). El aviso es el texto
          ámbar bajo el nombre del negocio («Cerrado · Abre hoy
          12:30 p. m.»); el menú se ve completo, pero no se puede
          agregar ni confirmar hasta que abra, y al tocar un
          producto sale el aviso de fuera de horario. */}
      {/* Sticky Header: Search + Tabs. Con estilo, fondo sólido con la
          primera parada del degradado (menuTheme.firstColor): sin blur, el
          navegador ya no repinta la zona esmerilada en cada frame al bajar
          (hallazgo #4, nov 2026; en el WebView del moto g54 se notaba como
          tirón). El sólido opaco tapa las tarjetas que pasan por debajo,
          que era el trabajo del blur; el degradado de la página sigue
          intacto detrás, y el texto de las píldoras inactivas ya se calcula
          contra esta parada (textOnMenuSurface), así que se siguen leyendo
          en los 36 estilos. Sin estilo, el sólido de hoy. */}
      <div style={{ position: 'sticky', top: 0, zIndex: 100, background: menuTheme ? menuTheme.firstColor : (dark ? '#18181B' : '#FFFFFF'), paddingBottom: 12, paddingTop: 4, borderBottom: `1px solid ${dark ? '#27272A' : '#F4F4F5'}` }}>
        {/* Search & Toggle */}
        <div style={{ padding: '0 16px', marginBottom: 12, display: 'flex', gap: 12, alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: 1, minWidth:0 }}>
            <span style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)' }}><Icon name="search" size={16} color={dark ? '#A1A1AA' : '#71717A'} /></span>
            <input
              type="search"
              aria-label={`Buscar en el ${storeLabel}`}
              value={menuSearch}
              onChange={e => setMenuSearch(e.target.value)}
              placeholder={`Buscar en el ${storeLabel}`}
              style={{ width: '100%', padding: '12px 16px 12px 40px', borderRadius: 12, border: 'none', background: dark ? '#27272A' : '#F4F4F5', color: dark ? '#FFFFFF' : '#111111', fontSize: 18, fontWeight: 500, fontFamily: 'inherit', boxSizing: 'border-box', outline: 'none' }}
            />
            {menuSearch && <button aria-label="Borrar búsqueda de productos" onClick={() => { setMenuSearch(''); setDebouncedSearch(''); }} style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', display: 'flex' }}><Icon name="x" size={16} color={dark ? '#A1A1AA' : '#71717A'} /></button>}
          </div>
          <div style={{ display: 'flex', background: dark ? '#27272A' : '#F4F4F5', borderRadius: 12, padding: 4 }}>
            {/* Lista primero (2 dic 2026): es la vista predeterminada; la
                cuadrícula queda como segunda opción. */}
            <button 
              aria-label="Ver productos en lista" aria-pressed={viewMode === 'list'}
              onClick={() => setViewMode('list')}
              style={{ background: viewMode === 'list' ? (dark ? '#3F3F46' : '#FFFFFF') : 'transparent', border: 'none', width: 44, height: 44, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', boxShadow: viewMode === 'list' ? '0 2px 4px rgba(0,0,0,0.05)' : 'none', transition: 'all 0.2s', color: viewMode === 'list' ? (dark ? '#FFFFFF' : '#111111') : '#A1A1AA' }}
            >
              <Icon name="list" size={18} color="currentColor" />
            </button>
            <button 
              aria-label="Ver productos en cuadrícula" aria-pressed={viewMode === 'grid'}
              onClick={() => setViewMode('grid')}
              style={{ background: viewMode === 'grid' ? (dark ? '#3F3F46' : '#FFFFFF') : 'transparent', border: 'none', width: 44, height: 44, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', boxShadow: viewMode === 'grid' ? '0 2px 4px rgba(0,0,0,0.05)' : 'none', transition: 'all 0.2s', color: viewMode === 'grid' ? (dark ? '#FFFFFF' : '#111111') : '#A1A1AA' }}
            >
              <Icon name="grid" size={18} color="currentColor" />
            </button>
          </div>
        </div>

        {/* Category Tabs */}
        {activeCategories.length > 1 && (
          <div ref={tabsRef} className="scroll-fade-x" style={{ padding: '0 16px', overflowX: 'auto', WebkitOverflowScrolling: 'touch', scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
            <SlidingCategoryTrack dark={dark} selectedKey={activeTabId} indicatorColor={menuTheme?.primary} style={{ display: 'inline-flex', gap: 8 }}>
              {[{id: 'all', name: 'Todos'}, ...activeCategories].map(cat => {
                const isActive = activeTabId === cat.id;
                // La pestaña de una sección fuera de horario se atenúa, pero
                // sigue siendo tocable: lleva a la sección atenuada.
                const tabOffHours = cat.id !== 'all' && isCatOffHours(cat);
                const activateTab = () => {
                  setMenuSearch('');
                  setActiveTabId(cat.id);
                  // S7: tocar una pestaña pide sus productos si aún no
                  // están (la sección puede no haberse acercado nunca).
                  if (cat.id !== 'all' && onCategoryNear) onCategoryNear(cat.id);
                  isClickScrolling.current = true;

                  if (cat.id === 'all') {
                    window.scrollTo({ top: tabsRef.current?.offsetTop - 160 || 0, behavior: 'smooth' });
                  } else {
                    const el = categoryRefs.current[cat.id];
                    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }

                  setTimeout(() => { isClickScrolling.current = false; }, 800);
                };
                return (
                  <button
                    key={cat.id}
                    id={`tab-${cat.id}`}
                    aria-pressed={isActive}
                    {...tapFor(`tab-${cat.id}`, activateTab)}
                    style={{
                      background: isActive ? (menuTheme ? menuTheme.primary : (dark ? '#FAFAFA' : '#18181B')) : (menuTheme ? 'transparent' : (dark ? '#27272A' : '#F4F4F5')),
                      color: isActive ? (menuTheme ? menuTheme.onPrimary : (dark ? '#18181B' : '#F4F4F5')) : (menuTheme ? textOnMenuSurface(menuTheme.firstColor) : (dark ? '#FAFAFA' : '#18181B')),
                      border: 'none',
                      padding: '6px 14px',
                      borderRadius: 16,
                      fontSize: 15,
                      fontWeight: 700,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                      transition: 'all 0.2s',
                      textTransform: 'uppercase',
                      opacity: tabOffHours ? 0.55 : 1,
                    }}
                  >
                    {cat.name}
                  </button>
                );
              })}
            </SlidingCategoryTrack>
          </div>
        )}
      </div>

      {filteredCategories.length === 0 && searchLower && allProductsReady && (
        <div style={{ padding: '40px 20px', textAlign: 'center' }}>
          <Icon name="search" size={32} color={menuT.border} />
          <p style={{ marginTop: 12, fontSize: 17, color: menuT.sub, fontWeight: 600 }}>No se encontraron productos para "{debouncedSearch}"</p>
        </div>
      )}

      {/* Buscando: las categorías aún cargan (S7) — skeleton en vez del
          «sin resultados», que solo sale cuando todo está listo. */}
      {searchLower && filteredCategories.length === 0 && !allProductsReady && (
        <div style={{ paddingTop: 16 }}>
          <MenuSectionSkeleton dark={dark} />
        </div>
      )}

      <div style={{ paddingTop: 16 }}>
      {displayedCategories.map(cat => {
        // Sección sin productos todavía (S7): skeleton con el nombre de
        // la categoría y la altura reservada (3 filas de 84 px), con el
        // mismo data-catid y ref que la sección real, para que el
        // scroll-spy y el observador de proximidad la vean igual.
        if (productsStateOf(cat) !== 'ready') {
          return (
            <div key={cat.id} data-catid={cat.id} ref={el => categoryRefs.current[cat.id] = el} style={{ scrollMarginTop: '160px' }}>
              <MenuSectionSkeleton title={cat.name} dark={dark} />
            </div>
          );
        }
        const displayedProducts = productsByCatId.get(cat.id) || [];
        // Sección fuera de horario: se muestra atenuada con su horario y
        // al tocar avisa que está fuera de servicio (opción A, nov 2026).
        const offHours = isCatOffHours(cat);

        return (
          <m.div
            // En la página del menú (inline) la sección pinta directa:
            // al pasar de esqueleto a lista se remontaba y este fundido
            // + subida se repetía sobre lo ya visto (14 dic 2026,
            // parpadeo en el menú de El Tentempié). En el modal de la
            // ficha la entrada se queda como estaba.
            initial={inline ? false : { opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-10px" }}
            transition={{ duration: 0.35, ease: "easeOut" }}
            key={cat.id} data-catid={cat.id} ref={el => categoryRefs.current[cat.id] = el} style={{ marginBottom: 24, scrollMarginTop: '160px' }}>
            <div style={{ margin: '0 16px 12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <h3 style={{ fontSize: 21, fontWeight: 800, color: menuTheme ? menuTheme.primary : (dark ? '#F87171' : '#EF4444'), margin: 0, letterSpacing: '-0.5px', textTransform: 'uppercase' }}>{cat.name}</h3>
              {(offHours || orderingBlocked) && (
                <span style={{ fontSize: 13, fontWeight: 700, color: menuTheme ? menuHexAlpha(menuTheme.text, 'B3') : (dark ? '#A1A1AA' : '#71717A'), whiteSpace: 'nowrap' }}>
                  {orderingBlocked
                    ? t('pedido_cerrado_corto', 'Cerrado ahora')
                    : `Fuera de servicio · ${categoryScheduleLabel12h(cat)}`}
                </span>
              )}
            </div>
            
            <div style={
              viewMode === 'list' ? { 
                display: 'flex', 
                flexDirection: 'column', 
                background: menuTheme ? 'transparent' : (dark ? '#27272A' : '#FFFFFF'),
                borderRadius: 20,
                margin: '0 16px',
                boxShadow: dark ? '0 2px 10px rgba(0,0,0,0.2)' : '0 2px 12px rgba(0,0,0,0.04)',
                border: menuTheme ? `1px solid ${menuHexAlpha(menuTheme.text, '33')}` : `1px solid ${dark ? '#3F3F46' : '#E4E4E7'}`,
                overflow: 'hidden',
                opacity: offHours ? 0.55 : orderingBlocked ? 0.7 : 1
              } : {
                display: 'grid',
                gridTemplateColumns: 'repeat(2, 1fr)',
                gap: 12,
                margin: '0 16px',
                opacity: offHours ? 0.55 : orderingBlocked ? 0.7 : 1
              }
            }>
              {displayedProducts.map((product, index) => {
                const cartEntry = cartByProduct.get(product.id);
                return (
                  <ProductRow
                    key={product.id}
                    product={product}
                    cat={cat}
                    isLast={index === displayedProducts.length - 1}
                    viewMode={viewMode}
                    dark={dark}
                    menuTheme={menuTheme}
                    menuIntent={menuIntent}
                    offHours={offHours || orderingBlocked}
                    businessId={business.id}
                    totalInCart={cartEntry?.total || 0}
                    firstCartId={cartEntry?.firstId}
                    firstCartQty={cartEntry?.firstQty || 0}
                    lastCartId={cartEntry?.lastId}
                    lastCartQty={cartEntry?.lastQty || 0}
                    tapFor={tapFor}
                    onAddRow={onAddRow}
                    onSelectProduct={setSelectedProduct}
                    showOffHoursNotice={showBlockedNotice}
                    removeItem={removeItem}
                    updateQuantity={updateQuantity}
                    soldOutLabel={t('pedidos_menu_agotado', 'Agotado')}
                  />
                );
              })}
            </div>
            

          </m.div>
        );
      })}
        {filteredCategories.length > 0 && (
          <div style={{ padding: '24px 20px 24px', textAlign: 'center' }}>
            <p style={{ fontSize: 13, color: menuTheme ? menuHexAlpha(menuTheme.text, 'B3') : (dark ? '#A1A1AA' : '#71717A'), lineHeight: 1.5, margin: 0, fontWeight: 500 }}>
              Aviso legal: Los precios, imágenes y descripciones son administrados por cada negocio y pueden cambiar. CityMap no se responsabiliza por diferencias al momento de la compra.
            </p>
            {menuCurrency === 'USD' && (
              <p style={{ fontSize: 13, color: menuTheme ? menuHexAlpha(menuTheme.text, 'B3') : (dark ? '#A1A1AA' : '#71717A'), lineHeight: 1.5, margin: '12px 0 0', fontWeight: 500 }}>
                Los precios están en dólares (USD) y pueden variar por el tipo de cambio.
              </p>
            )}
            <div style={{ marginTop: 24, display: 'flex', justifyContent: 'center', opacity: 1 }}>
              <img src="/citymap.mx.png" alt="CityMap" width={200} height={60} style={{ height: 60, width: 200, filter: menuTheme ? (textOnMenuSurface(menuTheme.lastColor) === '#FFFFFF' ? 'brightness(0) invert(1)' : 'brightness(0)') : (dark ? "brightness(0) invert(1)" : "brightness(0)") }} />
            </div>
          </div>
        )}
      </div>
            </div>
          </m.div>
        </m.div>
      </AnimatePresence>
    )}

      {/* Toast Notification */}
      {showToast && menuIntent !== 'local' && (
        <div style={{
          position: 'fixed',
          top: 40,
          left: '50%',
          transform: 'translateX(-50%)',
          background: dark ? 'rgba(30, 41, 59, 0.9)' : 'rgba(15, 23, 42, 0.85)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          color: '#ffffff',
          padding: '8px 16px 8px 12px',
          borderRadius: 30,
          fontSize: 15,
          fontWeight: 600,
          boxShadow: '0 12px 32px rgba(0,0,0,0.15), 0 0 0 1px rgba(255,255,255,0.1)',
          zIndex: 99999,
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          animation: 'toastIn 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
          whiteSpace: 'nowrap',
          maxWidth: '90%'
        }}>
          <div style={{ width: 22, height: 22, borderRadius: '50%', background: '#10B981', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="check" size={12} color="#fff" sw={2.5} />
          </div>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>Agregado: {toastName}</span>
        </div>
      )}

      {/* Aviso de sección fuera de horario: mismo toast, con reloj ámbar. */}
      {offHoursNotice && (
        <div role="status" aria-live="polite" style={{
          position: 'fixed',
          top: 40,
          left: '50%',
          transform: 'translateX(-50%)',
          background: dark ? 'rgba(30, 41, 59, 0.9)' : 'rgba(15, 23, 42, 0.85)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          color: '#ffffff',
          padding: '8px 16px 8px 12px',
          borderRadius: 30,
          fontSize: 15,
          fontWeight: 600,
          boxShadow: '0 12px 32px rgba(0,0,0,0.15), 0 0 0 1px rgba(255,255,255,0.1)',
          zIndex: 99999,
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          animation: 'toastIn 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
          whiteSpace: 'nowrap',
          maxWidth: '90%'
        }}>
          <div style={{ width: 22, height: 22, borderRadius: '50%', background: '#F59E0B', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Icon name="clock" size={12} color="#fff" sw={2.5} />
          </div>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{offHoursNotice}</span>
        </div>
      )}

      {/* Floating Cart Button */}
      {visibleCartCount > 0 && (showMenuModal || inline) && (
        <div style={{ position: 'fixed', bottom: 20, left: 0, right: 0, zIndex: 90000, display: 'flex', justifyContent: 'center', padding: '0 16px', pointerEvents: 'none' }}>
          <button onClick={() => setIsOpen(true)} style={{ width: '100%', maxWidth: 568, pointerEvents: 'auto', background: '#18181B', color: '#FFFFFF', border: 'none', borderRadius: 16, padding: '14px 20px', fontSize: 18, fontWeight: 800, cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', boxShadow: '0 8px 32px rgba(24, 24, 27, 0.4)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <div style={{ fontSize: 18, fontWeight: 900, color: '#FFFFFF' }}>{cartCount}</div>
              <span style={{ fontSize: 18, fontWeight: 600 }}>•</span>
              <span style={{ fontSize: 18 }}>Ver carrito</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span>${cartTotal.toFixed(2)}</span>
              <Icon name="chevron" size={16} color="#fff" />
            </div>
          </button>
        </div>
      )}

      {selectedProduct && (
        <Suspense fallback={null}>
          <ProductModal
            product={selectedProduct}
            businessId={business.id}
            onClose={() => setSelectedProduct(null)}
            T={menuT}
            menuIntent={menuIntent}
            orderingBlocked={orderingBlocked}
            closedStatusText={closedStatusText}
          />
        </Suspense>
      )}

      {cartMounted && menuIntent !== 'local' && (
        <Suspense fallback={null}>
          <CartDrawer business={business} T={menuT} />
        </Suspense>
      )}

      <style>{`
        @keyframes toastIn {
          from { opacity: 0; transform: translateX(-50%) translateY(-20px); }
          to { opacity: 1; transform: translateX(-50%) translateY(0); }
        }
      `}</style>
    </div>
  );
}

