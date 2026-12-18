import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { sb } from '../lib/supabase.js';
import { trackAnalyticsEvent } from '../services/dbService.js';
import Icon from '../components/ui/Icon.jsx';
import BusinessStore from '../components/store/BusinessStore.jsx';
import MenuLoadingScreen from '../components/store/MenuLoadingScreen.jsx';
import { fetchStoreCategoryNames, fetchStoreProductsByCategory, fetchStorePromotions } from '../lib/storeCategories.js';
import NoMenuLanding from '../components/store/NoMenuLanding.jsx';
import { isOpenNow, cleanCityPrefix } from '../lib/utils.js';
import { Helmet } from 'react-helmet-async';
import { useUIStore } from '../store/useUIStore.js';
import { useDataStore } from '../store/useDataStore.js';
import { buildCityPath } from '../lib/domain.js';
import { useTranslation } from '../hooks/useTranslation.js';
import { useQuery, useQueries, useQueryClient } from '@tanstack/react-query';
import {
  readBizCacheEntry,
  readBizCacheEntryBySlug,
  mergeCachedBusiness,
  saveBizCache,
  readMenuNamesCacheEntry,
  readMenuCategoryProductsEntries,
  readCachedMenuPromotionsEntry,
} from '../lib/offlineCache.js';
import { BIZ_DETAIL_CACHE_TTL_MS } from '../lib/cacheTtl.js';

// Caché del menú (hallazgo #5, nov 2026): el contenido del menú (negocio +
// categorías/productos) casi no cambia, así que una segunda visita al menú
// dentro de la sesión no vuelve a pedirlo a la API. 30 min de frescura
// (antes 5) y 60 min de retención para que la caché sobreviva a ir y volver
// entre ficha y menú. El dueño que edita su menú lo ve actualizado al
// instante: el panel del dueño invalida estas consultas al guardar (S7).
// Opción B (13 dic 2026): lo guardado en el teléfono (ficha, nombres,
// productos por categoría y promos, lib/offlineCache.js) se pinta al
// instante con initialData + su sello, sin pantalla de carga ni
// esqueleto teniendo datos, y se revalida por detrás solo si pasó el
// TTL de 30 min de cada sección. Sin nada guardado, la carga es la de
// siempre.
const MENU_STALE_TIME = 30 * 60 * 1000;
const MENU_GC_TIME = 60 * 60 * 1000;

// Reintento silencioso del menú (EVENTOS-R1, tanda 3, 4 dic 2026): un
// fallo de red ya no se traga como lista vacía —storeCategories lanza
// cuando no hay copia guardada— y react-query reintenta 2 veces con
// espera creciente mientras la sección sigue en skeleton. Sin botón
// visible de reintento (regla de la casa): el arreglo es invisible. Si se
// agotan los reintentos, cae al comportamiento de hoy (vacío → «Menú no
// disponible» solo si fallan todas las categorías).
const MENU_QUERY_RETRY = 2;
const MENU_RETRY_DELAY = (attempt) => Math.min(1000 * 2 ** attempt, 4000);

export default function MenuView({ T, dark, navigate: propNavigate }) {
  const { t } = useTranslation();
  const { city, slug } = useParams();
  const cities = useDataStore(s => s.cities);
  const setSelected = useUIStore(s => s.setSelected);
  const selected = useUIStore(s => s.selected);
  const routerNavigate = useNavigate();
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const navigate = propNavigate || routerNavigate;
  const initialIntent = location.state?.intent || searchParams.get('intent') || null;

  const isMatch = selected && (selected.slug === slug || selected.id === slug || selected.slug === `${city}-${slug}`);

  // Ficha guardada de este negocio (por id si se llegó desde la
  // tarjeta, por slug si es enlace directo al menú): pinta el menú
  // con su tema/logo/nombre sin esperar a la red.
  const selectedId = selected?.id;
  const cachedBizEntry = useMemo(() => (
    isMatch && selectedId
      ? readBizCacheEntry(selectedId)
      : readBizCacheEntryBySlug([slug, `${city}-${slug}`], { citySlug: city })
  ), [city, slug, isMatch, selectedId]);

  const { data: biz, isLoading: loading, error: queryError } = useQuery({
    queryKey: ['business-menu', slug],
    initialData: cachedBizEntry
      ? mergeCachedBusiness(isMatch ? selected : null, cachedBizEntry.data)
      : (isMatch ? selected : undefined),
    // Con sello guardado, el TTL decide si se revalida por detrás.
    // Solo con la fila parcial de la tarjeta (sin guardar) se pide
    // la completa por detrás mientras se pinta lo que hay; si ya es
    // la fila completa de la ficha, no se repite la petición.
    initialDataUpdatedAt: cachedBizEntry
      ? cachedBizEntry.savedAt
      : (isMatch && !selected?._fullFetched ? 0 : undefined),
    queryFn: async () => {
      const dataList = await sb.get('businesses', `?select=*&or=(slug.eq.${slug},slug.eq.${city}-${slug})&limit=1`);
      if (!dataList || dataList.length === 0) throw new Error("Not found");

      let businessData = dataList[0];
      if (typeof businessData.schedule === 'string') {
        try {
          businessData.schedule = JSON.parse(businessData.schedule);
        } catch(e) {
          businessData.schedule = {};
        }
      }
      // Guardar para la próxima apertura (antes solo la ficha
      // guardaba: llegar directo al menú no dejaba copia).
      saveBizCache(businessData.id, businessData);
      return businessData;
    },
    // La fila del negocio (tema/logo/nombre) revalida como la ficha:
    // 1 min (18 dic 2026, caso Tela), no los 30 min del contenido
    // del menú, que sigue en MENU_STALE_TIME en sus consultas.
    staleTime: BIZ_DETAIL_CACHE_TTL_MS,
    gcTime: MENU_GC_TIME,
  });

  // Un fallo de red revalidando por detrás no borra el menú ya
  // pintado desde lo guardado; solo un «no existe» confirmado por
  // el servidor (o no tener nada que pintar) muestra el error.
  const error = queryError && (!biz || queryError.message === "Not found")
    ? "Negocio no encontrado"
    : null;

  // Carga por categoría (S7, ficha lenta, 2 dic 2026): antes se pedía
  // el menú COMPLETO en una sola consulta (categorías + productos +
  // opciones embebidos, ~272 KB en Barbarella: 38 categorías, 893
  // productos) y la ficha lo pedía OTRA vez al montar BusinessStore.
  // Ahora la primera carga solo trae los NOMBRES de categoría
  // (id, nombre, orden, imagen, horario — ~5 KB en Barbarella) para
  // pintar pestañas y skeleton al instante; los productos llegan por
  // categoría, cuando su sección se acerca al viewport o se toca su
  // pestaña, con prefetch de la siguiente. El menú completo solo se
  // descarga si el usuario busca (BusinessStore pide entonces todas
  // las categorías y filtra en memoria, como antes) o si baja hasta
  // el final. Sin menú (plan sin acceso) no se pide nada: va directo
  // al landing.
  // 15 nov 2026: la migración de planes (#364) renombró premium→fideliza
  // y destacado→pro, pero este gate seguía con las claves viejas
  // (destacado/premium/pro) y dejaba FUERA a elite (Ventas) y fideliza
  // (Fideliza): Akami Sushi (fideliza, 158 productos) veía «Menú no
  // disponible» aunque su menú existe. Ventas y Fideliza deben tener el
  // menú 100% funcional como antes; Presencia conserva el acceso que
  // ya tenía. Las claves viejas se quedan por compatibilidad.
  const isElite = !!biz && ['pro', 'elite', 'fideliza', 'destacado', 'premium'].includes(biz.plan);
  const bizId = biz?.id;
  const cachedNamesEntry = useMemo(
    () => (bizId ? readMenuNamesCacheEntry(bizId) : null),
    [bizId],
  );
  const { data: categoryNames, isLoading: namesLoading } = useQuery({
    queryKey: ['store-category-names', biz?.id],
    queryFn: () => fetchStoreCategoryNames(biz.id),
    initialData: cachedNamesEntry ? cachedNamesEntry.data : undefined,
    initialDataUpdatedAt: cachedNamesEntry ? cachedNamesEntry.savedAt : undefined,
    enabled: !!biz?.id && isElite,
    staleTime: MENU_STALE_TIME,
    gcTime: MENU_GC_TIME,
    retry: MENU_QUERY_RETRY,
    retryDelay: MENU_RETRY_DELAY,
  });
  const names = useMemo(() => categoryNames || [], [categoryNames]);

  // Productos guardados por categoría (una sola lectura del árbol):
  // pintan cada sección al instante aunque su consulta aún no se
  // haya habilitado, y siembran el initialData cuando se habilita.
  // Habilitar todas las consultas solo por pintar dispararía la
  // revalidación del menú entero, que es lo que S7 evita.
  const cachedProductsByCat = useMemo(
    () => (bizId ? readMenuCategoryProductsEntries(bizId, names.map((c) => c.id)) : new Map()),
    [bizId, names],
  );

  // Categorías cuyos productos ya se pidieron (o se están pidiendo).
  // La primera se pide al conocer los nombres; las demás, cuando su
  // sección se acerca (onCategoryNear, desde BusinessStore) o al tocar
  // su pestaña. Buscar pide todas (onNeedAllProducts).
  const [enabledCatIds, setEnabledCatIds] = useState([]);
  const requestCategory = useCallback((catId) => {
    if (!catId) return;
    setEnabledCatIds((prev) => (prev.includes(catId) ? prev : [...prev, catId]));
  }, []);
  const requestAllCategories = useCallback(() => {
    setEnabledCatIds((prev) => {
      const all = names.map((c) => c.id);
      return prev.length === all.length && all.every((id) => prev.includes(id)) ? prev : all;
    });
  }, [names]);
  useEffect(() => {
    if (names.length > 0) requestCategory(names[0].id);
  }, [names, requestCategory]);

  const productQueries = useQueries({
    queries: enabledCatIds.map((catId) => {
      const cached = cachedProductsByCat.get(catId);
      return {
        queryKey: ['store-products', biz?.id, catId],
        queryFn: () => fetchStoreProductsByCategory(biz.id, catId),
        initialData: cached ? cached.data : undefined,
        initialDataUpdatedAt: cached ? cached.savedAt : undefined,
        enabled: !!biz?.id,
        staleTime: MENU_STALE_TIME,
        gcTime: MENU_GC_TIME,
        retry: MENU_QUERY_RETRY,
        retryDelay: MENU_RETRY_DELAY,
      };
    }),
  });

  // Nombres + productos ensamblados para BusinessStore: cada categoría
  // lleva `_productsState` ('pending' | 'loading' | 'ready') para que
  // pinte skeleton mientras sus productos no están. Un error de red no
  // deja skeleton infinito: el fetcher nunca lanza (devuelve [] desde
  // la caché offline) y la sección se trata como lista y vacía. Con
  // productos guardados la sección pinta 'ready' al instante aunque
  // su consulta aún no se habilite o esté revalidando por detrás:
  // teniendo datos no hay esqueleto.
  const categoriesData = useMemo(() => names.map((cat) => {
    const idx = enabledCatIds.indexOf(cat.id);
    const q = idx >= 0 ? productQueries[idx] : null;
    const cached = cachedProductsByCat.get(cat.id);
    return {
      ...cat,
      store_products: q?.data ?? cached?.data ?? [],
      _productsState: (q?.isSuccess || q?.isError || cached)
        ? 'ready'
        : (!q ? 'pending' : 'loading'),
    };
  }), [names, enabledCatIds, productQueries, cachedProductsByCat]);

  // Prefetch de la siguiente categoría: en cuanto una categoría tiene
  // sus productos, la siguiente se pide en segundo plano y queda en
  // caché (fresca 30 min), así que al bajar ya está. Solo se prefetch
  // si no está pedida ni en caché.
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!biz?.id || names.length === 0) return;
    enabledCatIds.forEach((catId) => {
      const idx = names.findIndex((c) => c.id === catId);
      const next = names[idx + 1];
      if (!next) return;
      const state = queryClient.getQueryState(['store-products', biz.id, next.id]);
      if (state && (state.status === 'success' || state.fetchStatus === 'fetching')) return;
      const cached = cachedProductsByCat.get(next.id);
      queryClient.prefetchQuery({
        queryKey: ['store-products', biz.id, next.id],
        queryFn: () => fetchStoreProductsByCategory(biz.id, next.id),
        initialData: cached ? cached.data : undefined,
        initialDataUpdatedAt: cached ? cached.savedAt : undefined,
        staleTime: MENU_STALE_TIME,
        retry: MENU_QUERY_RETRY,
        retryDelay: MENU_RETRY_DELAY,
      });
    });
  }, [enabledCatIds, names, biz?.id, queryClient, cachedProductsByCat]);

  // Promos con consulta propia y ligera (S7): solo productos con
  // promoción activada, para que el carrusel no dependa de haber
  // cargado todas las categorías. BusinessStore las mezcla con las de
  // las categorías ya cargadas (sin duplicar).
  const cachedPromotionsEntry = useMemo(
    () => (bizId ? readCachedMenuPromotionsEntry(bizId) : null),
    [bizId],
  );
  const { data: promotionsData } = useQuery({
    queryKey: ['store-promotions', biz?.id],
    queryFn: () => fetchStorePromotions(biz.id),
    initialData: cachedPromotionsEntry ? cachedPromotionsEntry.data : undefined,
    initialDataUpdatedAt: cachedPromotionsEntry ? cachedPromotionsEntry.savedAt : undefined,
    enabled: !!biz?.id && isElite,
    staleTime: MENU_STALE_TIME,
    gcTime: MENU_GC_TIME,
  });

  useEffect(() => {
    if (biz && (!selected || selected.id !== biz.id)) {
      setSelected(biz);
    }
  }, [biz, selected, setSelected]);

  // Visita al menú (23 Nov 2026): el contador solo registraba la ficha,
  // así que quien llegaba directo al menú (Google, QR del menú, enlace
  // compartido) no aparecía. Cada carga de la página del menú cuenta
  // como una vista, igual que cada toque en la tarjeta. El ref evita
  // contar doble si el efecto se invoca dos veces en el mismo montaje.
  const menuViewTracked = useRef(false);
  useEffect(() => {
    if (!biz?.id || menuViewTracked.current) return;
    menuViewTracked.current = true;
    trackAnalyticsEvent(biz.id, "view", city);
  }, [biz?.id, city]);

  if (loading || (biz && namesLoading)) {
    // Una sola pantalla de carga: con el negocio ya conocido muestra
    // su tema, su logo y su nombre; sin él, la misma pantalla en
    // neutro. El contenido se rellena en la misma pantalla, no hay
    // un segundo esqueleto distinto después.
    return (
      <>
        <Helmet><title>Cargando productos… - CityMap</title></Helmet>
        <MenuLoadingScreen business={biz || null} storeLabel="menú" dark={dark} />
      </>
    );
  }

  if (error || !biz) {
    return <div style={{ minHeight: '100vh', background: dark ? '#18181B' : '#F4F4F5', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: dark ? '#FAFAFA' : '#18181B' }}>
      <Helmet>
        <title>{t('menu_no_encontrado_titulo', 'Menú no encontrado')} - CityMap</title>
      </Helmet>
      <Icon name="store" size={48} color={dark ? '#3F3F46' : '#D4D4D8'} />
      <h3 style={{ marginTop: 16 }}>{error ? t('menu_negocio_no_encontrado', 'Negocio no encontrado') : t('menu_no_encontrado', 'No encontrado')}</h3>
      {/* Botón invisible en oscuro (auditoría 15 dic 2026): con los
          colores neutros B, T.green en oscuro es #FAFAFA y el texto
          blanco no se veía. El texto va en T.bg, como .btn-g de
          App.jsx: grafito sobre claro en oscuro, claro sobre
          grafito en claro. */}
      <button onClick={() => navigate('/')} style={{ marginTop: 16, padding: '10px 20px', background: T.green, color: T.bg, border: 'none', borderRadius: 20, fontWeight: 700, cursor: 'pointer' }}>{t('menu_volver_inicio', 'Volver al inicio')}</button>
    </div>;
  }

  if (!isElite) {
    return (
      <NoMenuLanding business={biz} T={T} dark={dark} onBack={() => {
        const navCity = biz.city_slug || city;
        const navSlug = cleanCityPrefix(biz.slug || '', navCity) || slug;
        navigate(`${buildCityPath(navCity, cities)}/${navSlug}`);
      }} />
    );
  }

  return (
    <div style={{ minHeight: '100vh', background: dark ? '#18181B' : '#FFFFFF', display: 'flex', flexDirection: 'column' }}>
      <div style={{ flex: 1, position: 'relative' }}>
        <BusinessStore business={biz} T={T} isElite={isElite} inline={true} initialIntent={initialIntent} initialCategories={categoriesData} initialPromotions={promotionsData || []} onCategoryNear={requestCategory} onNeedAllProducts={requestAllCategories} onBack={() => {
          setSelected(biz);
          const navCity = biz.city_slug || city;
          const navSlug = cleanCityPrefix(biz.slug || '', navCity) || slug;
          navigate(`${buildCityPath(navCity, cities)}/${navSlug}`);
        }} />
      </div>
    </div>
  );
}

