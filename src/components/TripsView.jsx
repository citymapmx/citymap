import CivitatisWidget from './CivitatisWidget.jsx';
import { getCivitatisWidgetSrc } from '../lib/civitatisWidget.js';
import SectionCategoryBar from './ui/SectionCategoryBar.jsx';
import { useState, useEffect, useMemo, useRef } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { createPortal } from "react-dom";
import { AnimatePresence } from "framer-motion";
import Icon from "./ui/Icon.jsx";
import ExperienceViewer from "./ExperienceViewer.jsx";
import { useDataStore } from "../store/useDataStore.js";
import { ArticleSk } from "./ui/Skeleton.jsx";
import { useAppContext } from "../context/AppContext";
import { Helmet } from "react-helmet-async";
import { useTranslation } from "../hooks/useTranslation.js";
import { localizedTitle } from "../lib/i18nContent.js";
import { createSlug } from "../lib/utils.js";
import { buildExperienceLookupQuery, buildExperienceFallbackQuery } from "../lib/experienceLookup.js";
import { POST_TYPES, POST_THEMES, filterPostsByTypeAndTheme, themeBySlug, themeLabel } from "../lib/postTaxonomy.js";
import { tourDurationLabel, tourPriceLabel, hasTourBooking } from "../lib/tours.js";
import { currencyForCity } from "../lib/domain.js";
import { getThumbUrl, getThumbSrcSet, SRCSET_CARD, SRCSET_THUMB, METRO_ZONES, isNear } from "../lib/utils.js";
import { shouldShowCityEmptyState } from "../lib/cityEmptyState.js";
import { cascadeDelayS, CASCADE_WINDOW_MS } from "../lib/cascade.js";
import CityEmptyState from "./CityEmptyState.jsx";
import * as dbService from "../services/dbService.js";
import { sb } from "../lib/supabase.js";
import { isRevistaPath } from "../lib/revistaRoute.js";

// Widget de Tiqets — se inyecta como script dinámico para evitar problemas con React
function TiqetsWidget({ T, dark }) {
  const { t } = useTranslation();
  const containerId = "tiqets-widget-cdmx";
  useEffect(() => {
    const container = document.getElementById(containerId);
    if (!container || container.dataset.loaded) return;
    container.dataset.loaded = "true";
    const script = document.createElement("script");
    script.async = true;
    script.charset = "utf-8";
    script.src = "https://tpwdg.com/content?currency=USD&trs=555782&shmarker=757167.https%3A%2F%2Ftpmedia%2Fr%3Fmarker%3D757167%26trs%3D555782%26p%3D2074%26u%3Dhttps%253A%252F%252Fwww.tiqets.com%252Fes%252F&campaign_id%3D89&language=es&locale=74040&layout=full&cards=4&powered_by=true&campaign_id=89&promo_id=3947";
    container.appendChild(script);
    return () => { if (container) container.dataset.loaded = ""; };
  }, []);

  return (
    <div style={{ marginTop: 32, padding: "0 0 8px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 16, textAlign: "center" }}>
        <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: T.text }}>
          {t("tours_populares_en", "Tours populares en ")}<span className="exp-city-anim">Ciudad de México</span>
        </h3>
      </div>
      <div id={containerId} style={{ borderRadius: 16, overflow: "hidden" }} />
    </div>
  );
}

// Widget de Viator — Puerto Vallarta
function ViatorWidgetPV({ T, dark }) {
  const { t } = useTranslation();
  const containerId = "viator-widget-pv";
  useEffect(() => {
    const container = document.getElementById(containerId);
    if (!container || container.dataset.loaded) return;
    container.dataset.loaded = "true";
    const script = document.createElement("script");
    script.async = true;
    script.src = "https://www.viator.com/orion/partner/widget.js";
    container.appendChild(script);
    return () => { if (container) container.dataset.loaded = ""; };
  }, []);

  return (
    <div style={{ marginTop: 32, padding: "0 0 8px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 16, textAlign: "center" }}>
        <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: T.text }}>
          {t("tours_populares_en", "Tours populares en ")}<span className="exp-city-anim">Puerto Vallarta</span>
        </h3>
      </div>
      <div id={containerId} style={{ borderRadius: 16, overflow: "hidden" }}>
        <div data-vi-partner-id="U00845494" data-vi-widget-ref="W-f3da4858-a4be-4a0f-9bd8-65ce71caad9d"></div>
      </div>
    </div>
  );
}

// Widget de Viator — Los Ángeles
function ViatorWidgetLA({ T, dark }) {
  const { t } = useTranslation();
  const containerId = "viator-widget-la";
  useEffect(() => {
    const container = document.getElementById(containerId);
    if (!container || container.dataset.loaded) return;
    container.dataset.loaded = "true";
    const script = document.createElement("script");
    script.async = true;
    script.src = "https://www.viator.com/orion/partner/widget.js";
    container.appendChild(script);
    return () => { if (container) container.dataset.loaded = ""; };
  }, []);

  return (
    <div style={{ marginTop: 32, padding: "0 0 8px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 16, textAlign: "center" }}>
        <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: T.text }}>
          {t("tours_populares_en", "Tours populares en ")}<span className="exp-city-anim">Los Ángeles</span>
        </h3>
      </div>
      <div id={containerId} style={{ borderRadius: 16, overflow: "hidden" }}>
        <div data-vi-partner-id="U00845494" data-vi-widget-ref="W-4d13c84f-067e-4ba8-a488-4ca3b8e708bf"></div>
      </div>
    </div>
  );
}

// Widget de Tiqets — Madrid
function TiqetsMadridWidget({ T, dark }) {
  const { t } = useTranslation();
  const containerId = "tiqets-widget-madrid";
  useEffect(() => {
    const container = document.getElementById(containerId);
    if (!container || container.dataset.loaded) return;
    container.dataset.loaded = "true";
    const script = document.createElement("script");
    script.async = true;
    script.charset = "utf-8";
    script.src = "https://tpwdg.com/content?currency=EUR&trs=555782&shmarker=757167&language=es&locale=66254&layout=responsive&cards=10&powered_by=true&campaign_id=89&promo_id=3947";
    container.appendChild(script);
    return () => { if (container) container.dataset.loaded = ""; };
  }, []);

  return (
    <div style={{ marginTop: 32, padding: "0 0 8px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 16, textAlign: "center" }}>
        <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: T.text }}>
          {t("tours_populares_en", "Tours populares en ")}<span className="exp-city-anim">Madrid</span>
        </h3>
      </div>
      <div id={containerId} style={{ borderRadius: 16, overflow: "hidden" }} />
    </div>
  );
}

// Widget de Tiqets — Madrid (compacto vertical, producto específico)
function TiqetsMadridWidget2({ T, dark }) {
  const { t } = useTranslation();
  const containerId = "tiqets-widget-madrid-2";
  useEffect(() => {
    const container = document.getElementById(containerId);
    if (!container || container.dataset.loaded) return;
    container.dataset.loaded = "true";
    const script = document.createElement("script");
    script.async = true;
    script.charset = "utf-8";
    script.src = "https://tpwdg.com/content?currency=EUR&trs=555782&shmarker=757167&product=1128464&language=es&layout=compact&orientation=vertical&powered_by=true&campaign_id=89&promo_id=3984";
    container.appendChild(script);
    return () => { if (container) container.dataset.loaded = ""; };
  }, []);

  return (
    <div style={{ marginTop: 20, padding: "0 0 8px" }}>
      <div id={containerId} style={{ borderRadius: 16, overflow: "hidden" }} />
    </div>
  );
}

// Widget de Tiqets — París
function TiqetsParisWidget({ T, dark }) {
  const { t } = useTranslation();
  const containerId = "tiqets-widget-paris";
  useEffect(() => {
    const container = document.getElementById(containerId);
    if (!container || container.dataset.loaded) return;
    container.dataset.loaded = "true";
    const script = document.createElement("script");
    script.async = true;
    script.charset = "utf-8";
    script.src = "https://tpwdg.com/content?currency=EUR&trs=555782&shmarker=757167&language=en&locale=66746&layout=horizontal&cards=20&powered_by=true&campaign_id=89&promo_id=3947";
    container.appendChild(script);
    return () => { if (container) container.dataset.loaded = ""; };
  }, []);

  return (
    <div style={{ marginTop: 32, padding: "0 0 8px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 16, textAlign: "center" }}>
        <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: T.text }}>
          {t("tours_populares_en", "Tours populares en ")}<span className="exp-city-anim">París</span>
        </h3>
      </div>
      <div id={containerId} style={{ borderRadius: 16, overflow: "hidden" }} />
    </div>
  );
}

function ExperienceCard({ exp, href, onClick, isSaved, onToggleSave, T, dark, priority, currency = 'MXN' }) {
  const { t, lang } = useTranslation();
  // La galería puede traer objetos {url} además de strings (INICIO-E5):
  // se normaliza a strings aquí, como hace Gallery.jsx:42 — si no, el
  // objeto llegaba tal cual al <img src> y la foto se rompía.
  const photos = (Array.isArray(exp.gallery) ? exp.gallery : []).map(p => typeof p === 'string' ? p : p?.url).filter(Boolean);
  // Precio con moneda y formato (DATOS-T-1): la moneda se deriva de la
  // ciudad (MXN en México, USD fuera) y el importe lleva separador de
  // miles. Solo se muestra en tours con precio o con reserva: los
  // artículos sin precio no llevan fila de precio.
  const priceLabel = tourPriceLabel(exp, lang, currency);
  const showPrice = exp.price > 0 || hasTourBooking(exp);
  const theme = themeBySlug(exp.theme);
  // Duración real (columna duration o «⏱️ Tiempo:» de quick_facts);
  // si no hay, la tarjeta no la muestra (nunca se inventa).
  const duration = tourDurationLabel(exp);

  const showGrid = photos.length >= 3;

  return (
    <a href={href} onClick={(e) => { e.preventDefault(); onClick(); }} className="press" style={{ display: "block", textDecoration: "none", background: dark ? "rgba(255,255,255,0.03)" : "#fff", borderRadius: 20, overflow: "hidden", cursor: "pointer", boxShadow: "0 4px 16px rgba(0,0,0,0.08)", border: `1px solid ${T.border}`, position: "relative" }}>
      <div style={{ display: showGrid ? "grid" : "block", gridTemplateColumns: showGrid ? "1.5fr 1fr" : "none", gridTemplateRows: showGrid ? "1fr 1fr" : "none", aspectRatio: "21/9", width: "100%", gap: 3, position: "relative", background: T.border }}>
        <div style={{ gridRow: showGrid ? "1 / 3" : "auto", height: showGrid ? "auto" : "100%", background: T.border, position: "relative", overflow: "hidden" }}>
          {photos[0] && <img src={getThumbUrl(photos[0], 800)} alt="" srcSet={getThumbSrcSet(photos[0], SRCSET_CARD)} sizes="(max-width: 640px) 100vw, 800px" loading={priority ? "eager" : "lazy"} decoding="async" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />}
        </div>
        {showGrid && (
          <>
            <div style={{ background: T.border, position: "relative", overflow: "hidden" }}>
              {photos[1] && <img src={getThumbUrl(photos[1], 400)} alt="" srcSet={getThumbSrcSet(photos[1], SRCSET_THUMB)} sizes="(max-width: 640px) 50vw, 400px" loading="lazy" decoding="async" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />}
            </div>
            <div style={{ background: T.border, position: "relative", overflow: "hidden" }}>
              {photos[2] && <img src={getThumbUrl(photos[2], 400)} alt="" srcSet={getThumbSrcSet(photos[2], SRCSET_THUMB)} sizes="(max-width: 640px) 50vw, 400px" loading="lazy" decoding="async" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />}
            </div>
          </>
        )}
        {/* Activity type badge removed as per user request */}
        
        <button 
          onClick={e => { e.preventDefault(); e.stopPropagation(); onToggleSave(); }}
          style={{ position: "absolute", top: 12, right: 12, background: "transparent", border: "none", cursor: "pointer", width: 44, height: 44, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", transition: "all 0.2s", zIndex: 10, filter: "drop-shadow(0 2px 4px rgba(0,0,0,0.6))" }}
        >
          <Icon name={isSaved ? "heart_overlay_f" : "heart_overlay"} size={26} color="none" />
        </button>
        
        <div style={{ position: "absolute", bottom: 12, left: 12, right: 12, display: "flex", gap: 12, zIndex: 10 }}>
          {duration && (
            <span style={{ fontSize: 12, color: "#fff", fontWeight: 600, display: "flex", alignItems: "center", gap: 4, textShadow: "0 1px 3px rgba(0,0,0,0.8)" }}>
              <Icon name="clock" size={12} color="#fff" /> {duration}
            </span>
          )}
          {exp.people && (
            <span style={{ fontSize: 12, color: "#fff", fontWeight: 600, display: "flex", alignItems: "center", gap: 4, textShadow: "0 1px 3px rgba(0,0,0,0.8)" }}>
              <Icon name="user" size={12} color="#fff" /> {exp.people}
            </span>
          )}
        </div>
        
      </div>

      <div style={{ padding: "14px 16px", textAlign: "left" }}>
        {exp.activity_type && (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
            <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", padding: "3px 8px", borderRadius: 6, background: dark ? "#FFFFFF" : "#0F172A", color: dark ? "#18181B" : "#FFFFFF", lineHeight: 1.4 }}>
              {exp.activity_type.toUpperCase()}
            </span>
            {theme && (
              <span style={{ fontSize: 10, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", padding: "3px 8px", borderRadius: 6, background: "transparent", border: `1px solid ${T.border}`, color: T.sub, lineHeight: 1.4 }}>
                {theme.label.toUpperCase()}
              </span>
            )}
          </div>
        )}
        <h3 style={{ margin: 0, fontFamily: "var(--heading)", fontWeight: 900, fontSize: 19, color: T.text, lineHeight: 1.1, letterSpacing: "-0.5px" }}>
          {localizedTitle(exp, lang)}
        </h3>
        {showPrice && (
          <p style={{ margin: "8px 0 0", fontSize: 14, fontWeight: 800, color: T.text }}>
            {priceLabel || t("revista_precio_no_publicado", "Precio no publicado")}
          </p>
        )}
      </div>
    </a>
  );
}

export default function TripsView({ T, dark, navigate, mapPins = [], activeCity = "", cities = [], user, userCoords = null, profile, initialPlanId, initialJoinToken, onInitialPlanOpened, routeCity: routeCityProp, routeSlug: routeSlugProp }) {
  const { t, lang } = useTranslation();
  const ctx = useAppContext();
  const isAdmin = ctx?.isAdmin || false;
  const savedExpIds = ctx?.savedExpIds || [];
  const setSavedExpIds = ctx?.setSavedExpIds || (() => {});
  
  const { experiences, setExperiences, dbReady } = useDataStore();
  const routerNavigate = useNavigate();
  const location = useLocation();
  const routeParams = useParams();
  // Cuando la vista vive fuera de <Routes> (keep-alive en AppRouter), la
  // ciudad y el artículo llegan por props; useParams queda como respaldo.
  const routeSlug = routeSlugProp ?? routeParams?.slug;
  const routeCity = routeCityProp ?? routeParams?.city;

  const initialMatch = useMemo(() => {
    if (!routeSlug || !experiences || experiences.length === 0) return null;
    return experiences.find(e => e.id === routeSlug || e.slug === routeSlug || createSlug(e.title) === routeSlug) || null;
  }, [routeSlug, experiences]);

  const [fetchedPlan, setFetchedPlan] = useState(null);
  // R6 (UX 26 nov 2026): si la búsqueda del slug termina sin encontrar
  // nada, la vista dejaba el spinner para siempre. lookupFailed marca
  // ese final para pintar la página «no existe» en vez del spinner.
  const [lookupFailed, setLookupFailed] = useState(false);
  // La fila completa pedida bajo demanda manda sobre la ligera del store:
  // si no, el detalle seguiría mostrando la fila ligera (sin descripción)
  // aunque ya hubiera llegado la completa.
  const viewingPlan = (fetchedPlan && fetchedPlan.slug === routeSlug ? fetchedPlan.exp : null) || initialMatch;
  const isViewing = Boolean(routeSlug);
  // El visor del artículo/tour vive en un portal a document.body: escapa
  // del display:none con el que AppRouter oculta esta vista keep-alive al
  // salir de la sección. Si la animación de salida de AnimatePresence no
  // termina (pasa a veces al salir con la barra inferior), el portal
  // queda fijo sobre la nueva ruta capturando todos los toques y la
  // barra global reaparece encima de sus botones Volver/Compartir
  // (captura de Jonathan, 11 dic 2026, tour del Prado con Mapa activo).
  // Fuera de la sección no se monta ni el visor ni su AnimatePresence:
  // salir de Revista lo desmonta al instante, sin depender de que la
  // animación de salida se complete. Dentro de la sección (volver a la
  // lista) la salida animada se conserva.
  const inRevistaSection = isRevistaPath(location.pathname);

  // Al volver de un artículo, la tarjeta que se abrió quedaba a medias
  // bajo la barra global fija: al cerrar, se vuelve a ella con el offset
  // de la barra global (scrollMarginTop en la tarjeta).
  const lastViewedIdRef = useRef(null);
  if (isViewing && viewingPlan) lastViewedIdRef.current = viewingPlan.id;
  useEffect(() => {
    if (isViewing) return;
    const id = lastViewedIdRef.current;
    if (!id) return;
    lastViewedIdRef.current = null;
    const raf = requestAnimationFrame(() => {
      document.getElementById(`revista-card-${id}`)?.scrollIntoView({ block: "nearest" });
    });
    return () => cancelAnimationFrame(raf);
  }, [isViewing]);
  
  const [publicPlans, setPublicPlans] = useState([]);
  
  const handleAdminDeletePlan = async (planId, e) => {
    e.stopPropagation();
    if (!window.confirm(t("confirm_delete_plan", "¿Seguro que deseas eliminar este plan público? (Acción de administrador)"))) return;
    try {
      await dbService.deleteItinerary(planId);
      setPublicPlans(prev => prev.filter(p => p.id !== planId));
    } catch (err) {
      alert(t("error_delete_plan", "Error al eliminar plan: ") + err.message);
    }
  };
  
  useEffect(() => {
    dbService.getPublicItineraries().then(res => setPublicPlans(res));
  }, []);
  
  // Auto-open or fetch experience directly from URL slug
  useEffect(() => {
    if (!routeSlug) {
      return;
    }
    // Nuevo slug: la búsqueda anterior ya no vale.
    setLookupFailed(false);

    // La fila del store es ligera (sin description/faq/includes: auditoría
    // Supabase 24 nov 2026, PR #464). La ficha necesita la fila completa:
    // si el store ya la tiene (caché anterior al recorte), no se pide nada;
    // si está ligera, se pide por id y se mezcla en el store (sobre la
    // ligera, que conserva title_en) para no volver a pedirla.
    let match = null;
    if (experiences && experiences.length > 0) {
      match = experiences.find(e => e.id === routeSlug || e.slug === routeSlug || createSlug(e.title) === routeSlug) || null;
      if (match && 'description' in match) {
        return;
      }
    }

    // Direct fetch from Supabase if refreshed or experiences array not populated yet
    // (consultas acotadas: select recortado, solo aprobadas, con limit —
    // antes era `select=*` sin limit y el fallback descargaba toda la tabla).
    let cancelled = false;
    const lookupSlug = match ? match.id : routeSlug;

    sb.get("experiences", buildExperienceLookupQuery(lookupSlug)).then(res => {
      if (cancelled) return;
      if (Array.isArray(res) && res.length > 0) {
        const exact = res.find(e => e.id === lookupSlug || e.slug === routeSlug || createSlug(e.title) === routeSlug) || res[0];
        setFetchedPlan({ slug: routeSlug, exp: exact });
        if (match) {
          setExperiences(prev => Array.isArray(prev) ? prev.map(e => (e.id === exact.id ? { ...e, ...exact } : e)) : prev);
        }
      } else {
        sb.get("experiences", buildExperienceFallbackQuery()).then(allRes => {
          if (cancelled) return;
          if (Array.isArray(allRes)) {
            const found = allRes.find(e => e.id === routeSlug || e.slug === routeSlug || createSlug(e.title) === routeSlug);
            if (found) {
              setFetchedPlan({ slug: routeSlug, exp: found });
            } else {
              setFetchedPlan(null);
              setLookupFailed(true);
            }
          }
        }).catch(() => {
          if (!cancelled) { setFetchedPlan(null); setLookupFailed(true); }
        });
      }
    }).catch(err => {
      console.warn("Error fetching experience directly:", err);
      if (!cancelled) { setFetchedPlan(null); setLookupFailed(true); }
    });

    return () => {
      cancelled = true;
    };
  }, [routeSlug, experiences]);

  const [typeFilter, setTypeFilter] = useState("all");
  const [themeFilter, setThemeFilter] = useState(null);
  // Píldoras de categorías: se ocultan al BAJAR y reaparecen al SUBIR
  const [searchQ, setSearchQ] = useState("");
  const [visibleCount, setVisibleCount] = useState(6);
  // "Cargar más artículos": índice del primer artículo del lote recién
  // cargado. Solo ese lote entra con scale-in-ver-top (se desenrolla desde
  // arriba). Se limpia 600 ms después de que el lote llega (la animación
  // dura 0.5 s) para que la clase no quede puesta.
  const [newBatchFrom, setNewBatchFrom] = useState(null);
  // Cascada del lote inicial (demo #2 de "15 animaciones"): al entrar,
  // los 6 primeros artículos suben uno tras otro. Solo el lote inicial;
  // lo que llega con "Cargar más artículos" sigue con scale-in-ver-top.
  const [cascadeActive, setCascadeActive] = useState(false);
  const cascadeStartedRef = useRef(false);
  // El useEffect que abre la ventana vive DESPUÉS de filteredDiscover:
  // su arreglo de dependencias lee filteredDiscover.length, y leerlo
  // antes de su const rompería la vista al montar (lección del PR #137).
  useEffect(() => {
    if (newBatchFrom === null) return;
    const t = window.setTimeout(() => setNewBatchFrom(null), 600);
    return () => window.clearTimeout(t);
  }, [visibleCount, newBatchFrom]);

  const clearFilters = () => { setTypeFilter("all"); setThemeFilter(null); setSearchQ(""); };
  const hasActiveFilters = typeFilter !== "all" || Boolean(themeFilter);

  useEffect(() => {

    setVisibleCount(6);
    setNewBatchFrom(null);
  }, [typeFilter, themeFilter, searchQ]);

  // El código del widget de Civitatis (38 kB por ciudad) ya NO viene en
  // la consulta de ciudades del arranque (nov 2026, optimización 1: era
  // el 79 % del payload de cities): se pide bajo demanda solo al abrir
  // la revista, para la ciudad activa. Si la ciudad lo trae en el store
  // (caché vieja), se usa directo sin pedirlo.
  const [lazyWidget, setLazyWidget] = useState({ city: '', code: '' });
  useEffect(() => {
    if (!activeCity) return;
    const fromStore = cities.find(c => c.slug === activeCity)?.civitatis_widget_code;
    if (fromStore) { setLazyWidget({ city: activeCity, code: fromStore }); return; }
    let cancelled = false;
    sb.get('cities', `?select=civitatis_widget_code&slug=eq.${activeCity}&limit=1`)
      .then(rows => { if (!cancelled && Array.isArray(rows) && rows[0]?.civitatis_widget_code) setLazyWidget({ city: activeCity, code: rows[0].civitatis_widget_code }); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [activeCity, cities]);
  const widgetCode = (lazyWidget.city === activeCity ? lazyWidget.code : '') || cities.find(c => c.slug === activeCity)?.civitatis_widget_code || '';
  const hasCivitatisWidget = Boolean(getCivitatisWidgetSrc(widgetCode));
  const showCivitatisWidget = typeFilter === 'Tour' && hasCivitatisWidget;
  const cityName = cities.find(c => c.slug === activeCity)?.name || (activeCity ? activeCity.charAt(0).toUpperCase() + activeCity.slice(1) : t("tu_ciudad", "tu ciudad"));

  const toggleSaveExp = (exp) => {
    const isSaved = savedExpIds.includes(exp.id);
    const nw = isSaved ? savedExpIds.filter(x => x !== exp.id) : [...savedExpIds, exp.id];
    setSavedExpIds(nw);
    localStorage.setItem("cg_saved_exp", JSON.stringify(nw));
  };

  const filteredDiscover = useMemo(() => {
    let filtered = experiences.filter(e => isNear(e, userCoords, activeCity));
    
    filtered = filterPostsByTypeAndTheme(filtered, typeFilter, themeFilter);
    
    if (searchQ) {
      const q = searchQ.toLowerCase();
      filtered = filtered.filter(p =>
        (p.title && p.title.toLowerCase().includes(q)) ||
        (p.title_en && p.title_en.toLowerCase().includes(q)) ||
        (p.description && p.description.toLowerCase().includes(q)) ||
        (p.description_en && p.description_en.toLowerCase().includes(q)) ||
        (p.activity_type && p.activity_type.toLowerCase().includes(q)) ||
        (p.theme && ((themeLabel(p.theme) || "").toLowerCase().includes(q) || p.theme.toLowerCase().includes(q)))
      );
    }
    
    // Sort by publication date (newest first)
    return filtered.sort((a, b) => {
      const dateA = new Date(a.created_at || 0).getTime();
      const dateB = new Date(b.created_at || 0).getTime();
      return dateB - dateA;
    });
  }, [experiences, searchQ, activeCity, typeFilter, themeFilter, userCoords]);

  // Cascada del lote inicial: la ventana se abre cuando aparecen los
  // primeros artículos y se cierra 1,3 s después (retraso máximo +
  // duración), para que la clase no quede puesta.
  useEffect(() => {
    if (cascadeStartedRef.current || filteredDiscover.length === 0) return;
    cascadeStartedRef.current = true;
    setCascadeActive(true);
    const t = window.setTimeout(() => setCascadeActive(false), CASCADE_WINDOW_MS);
    return () => window.clearTimeout(t);
  }, [filteredDiscover.length]);

  // Temáticas con publicaciones en la ciudad actual (las vacías no se muestran).
  const availableThemes = useMemo(() => {
    const cityExps = experiences.filter(e => isNear(e, userCoords, activeCity));
    const present = new Set(cityExps.map(e => e.theme).filter(Boolean));
    return POST_THEMES.filter(t => present.has(t.slug));
  }, [experiences, activeCity, userCoords]);

  useEffect(() => {
    if (themeFilter && !availableThemes.some(t => t.slug === themeFilter)) setThemeFilter(null);
  }, [availableThemes, themeFilter]);

  const shortCity = cityName.split(",")[0];

  // La ciudad solo está vacía si no tiene ningún contenido: ni negocios,
  // ni experiences (tours/artículos) en la ciudad, ni widget de Civitatis.
  // Antes solo se miraban los negocios, así que ciudades nuevas con tours
  // (p. ej. Bogotá, Londres) mostraban el estado vacío por error.
  const hasCityExperiences = experiences.some(e => isNear(e, userCoords, activeCity));
  if (!routeSlug && dbReady && shouldShowCityEmptyState({ hasBusinesses: mapPins.length > 0, hasExperiences: hasCityExperiences, hasEvents: false, hasWidget: hasCivitatisWidget })) {
    return (
      <div style={{ paddingBottom: 84, minHeight: "100vh", display: "flex", flexDirection: "column", background: dark ? "transparent" : "#F7F8F6" }}>
        <div style={{ padding: "16px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", position: "relative" }}>
          <h1 style={{ fontFamily: "var(--heading)", letterSpacing: 0.5, fontSize: 32, color: T.text, margin: 0, lineHeight: 1.15 }}>{t("revista", "Revista")}</h1>
        </div>
        <CityEmptyState activeCity={activeCity} userCoords={userCoords} cities={cities} T={T} dark={dark} onSelectCity={ctx?.handleCitySelect} />
      </div>
    );
  }

  // Fondo en oscuro: TRANSPARENTE (30 nov 2026, Jonathan: «Aún no
  // tiene la aurora boreal la sección de artículos»). La #520 solo
  // transparentó el DETALLE (`ExperienceViewer`); la lista seguía con
  // la raíz opaca `T.bg` (#18181B) y tapaba la aurora en toda la
  // sección. En Inicio la raíz es transparente en oscuro
  // (`GlobalHomeView.jsx`: `dark ? 'transparent' : '#fff'`) y por eso
  // ahí sí se ve. Aquí igual: solo el fondo de la página deja pasar
  // la aurora; las tarjetas conservan su superficie. En claro nada
  // cambia.
  return (
    <div style={{ paddingBottom: 100, minHeight: "100vh", background: dark ? "transparent" : T.bg, fontFamily: "inherit" }}>
      {/* ── ENCABEZADO DE MARCA (29 nov 2026, Jonathan: «Fíjate
          primero como funciona el inicio, así está perfecto») ──
          En Inicio el hero completo se desplaza con la página y NADA
          queda pegado salvo la barra global. Aquí igual: la marca NO
          es sticky y se desplaza con la página como el hero del
          inicio. Solo queda la barra global de App.jsx. ── */}
      {/* Cristal translúcido en oscuro (30 nov 2026, aurora en
          Revista): el mismo `rgba(6,11,20,0.82)` de la barra global
          de App.jsx (#514) para que la aurora se vea también detrás
          de la marca; con `T.glassBg` (0.92) quedaba tapada. El blur
          mantiene legible el logo y el subtítulo. En claro nada
          cambia. */}
      <div style={{ background: dark ? "rgba(6,11,20,0.82)" : T.glassBg, backdropFilter: "blur(8px) saturate(140%)", WebkitBackdropFilter: "blur(8px) saturate(140%)" }}>
        <style>{`
          @keyframes expGradientFlow {
            0% { background-position: 100% center; }
            100% { background-position: 0% center; }
          }
          @keyframes expFadeUp {
            0% { opacity: 0; transform: translateY(10px); }
            100% { opacity: 1; transform: translateY(0); }
          }
          .exp-city-anim {
            display: inline;
            background: linear-gradient(90deg, #34D399 0%, #38BDF8 25%, #818CF8 50%, #38BDF8 75%, #34D399 100%);
            background-size: 200% auto;
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
            background-clip: text;
            animation: expGradientFlow 4s linear 2;
            font-weight: 900;
          }
          .exp-subtitle-anim {
            animation: expFadeUp 0.8s cubic-bezier(0.16, 1, 0.3, 1) forwards;
          }
        `}</style>
        <div style={{ padding: "calc(env(safe-area-inset-top, 0px) + 10px) 20px 10px", textAlign: "center" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, marginBottom: 4 }}>
            <img
              src="/citymap.mx.png"
              alt="CityMap"
              width={127}
              height={38}
              style={{ height: 38, width: 127, objectFit: "contain", filter: dark ? "brightness(0) invert(1)" : "brightness(0)", display: "block" }}
            />
            <span style={{ 
              fontSize: 10, 
              fontWeight: 900, 
              letterSpacing: "0.16em", 
              textTransform: "uppercase", 
              padding: "3px 8px", 
              borderRadius: 6, 
              background: dark ? "rgba(255,255,255,0.15)" : "#0f172a", 
              color: "#FFFFFF",
              lineHeight: 1
            }}>
              {t("revista", "Revista")}
            </span>
          </div>
          <p className="exp-subtitle-anim section-category-subtitle" style={{ margin: 0, fontSize: 13, fontWeight: 600, color: T.sub, lineHeight: 1.4 }}>
            {t("revista_subtitulo", "Historias, recomendaciones y notas locales de ")}<span className="exp-city-anim">{shortCity}</span>
          </p>
        </div>
      </div>

      {/* ── PÍLDORAS, EN FLUJO NORMAL (29 nov 2026, Jonathan:
          «Fíjate primero como funciona el inicio, así está perfecto»):
          en Inicio el hero completo se desplaza con la página y NADA
          queda pegado salvo la barra global. Las DOS filas (tipos y
          temas) quedan fijas en su lugar dentro de la página y al bajar
          se van con ella, como cualquier contenido — nada de colapso
          rápido con maxHeight/opacidad. Solo queda la barra global. ── */}
      <div style={{ background: dark ? "rgba(6,11,20,0.82)" : T.glassBg, backdropFilter: "blur(8px) saturate(140%)", WebkitBackdropFilter: "blur(8px) saturate(140%)", borderBottom: `1px solid ${T.glassBorder}`, paddingTop: 8 }}>
        <style>{`
          @keyframes pillGradientFlow {
            0% { background-position: 0% 50%; }
            50% { background-position: 100% 50%; }
            100% { background-position: 0% 50%; }
          }
        `}</style>
        {/* Buscador (INICIO-E3, 4 dic 2026): el estado `searchQ` y el
            filtro por cuerpo ya existían, pero NINGÚN input lo
            alimentaba — en la Revista no se podía buscar nada. Mismo
            patrón que el buscador de Eventos (píldora con lupa y ×).
            Busca por título, descripción (también en inglés),
            actividad y tema: con las descripciones ya en
            EXPERIENCES_SELECT, una palabra del cuerpo sí encuentra. */}
        <div style={{ margin: "0 20px 8px", display: "flex", alignItems: "center", gap: 8, background: dark ? "rgba(255,255,255,0.06)" : "#F1F5F9", border: `1px solid ${T.border}`, borderRadius: 9999, padding: "2px 2px 2px 14px" }}>
          <Icon name="search" size={18} color={T.sub} />
          <input
            value={searchQ}
            onChange={e => setSearchQ(e.target.value)}
            placeholder={t("revista_buscar_placeholder", "Buscar en Revista…")}
            aria-label={t("revista_buscar", "Buscar en Revista")}
            style={{ flex: 1, minWidth: 0, border: "none", outline: "none", background: "transparent", color: T.text, fontSize: 15, fontFamily: "inherit", minHeight: 40 }}
          />
          {searchQ && (
            <button onClick={() => setSearchQ("")} aria-label={t("revista_limpiar_busqueda", "Limpiar búsqueda")} style={{ border: "none", background: "transparent", color: T.sub, fontSize: 20, lineHeight: 1, cursor: "pointer", padding: "0 8px 0 0" }}>×</button>
          )}
        </div>
        <SectionCategoryBar dark={dark} selectedKey={typeFilter} style={{ margin: "0 20px 8px" }}>
          {[{ value: "all", label: t("todos_filter", "✨ Todos"), plural: t("todos_filter", "✨ Todos") }, ...POST_TYPES].map(f => {
            const isActive = typeFilter === f.value;
            return (
              <button key={f.value} onClick={() => setTypeFilter(f.value)} className="press" aria-pressed={isActive} style={{ padding: "8px 16px", background: isActive ? (dark ? "#FFFFFF" : "#0F172A") : "transparent", color: isActive ? (dark ? "#18181B" : "#FFFFFF") : T.sub, border: "none", borderRadius: 9999, fontSize: 13, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap", flexShrink: 0, transition: "all 0.2s" }}>
                {f.plural}
              </button>
            );
          })}
          {hasActiveFilters && (
            <button key="clear" onClick={clearFilters} className="press" style={{ padding: "8px 16px", background: "transparent", color: T.sub, border: `1px solid ${T.border}`, borderRadius: 9999, fontSize: 13, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap", flexShrink: 0, transition: "all 0.2s" }}>
              ✕ {t("limpiar_filtros", "Limpiar")}
            </button>
          )}
        </SectionCategoryBar>
        {availableThemes.length > 0 && (
          <SectionCategoryBar dark={dark} selectedKey={themeFilter || ""} style={{ margin: "0 20px 12px" }}>
            {availableThemes.map(th => {
              const isActive = themeFilter === th.slug;
              return (
                <button key={th.slug} onClick={() => setThemeFilter(isActive ? null : th.slug)} className="press" aria-pressed={isActive} style={{ padding: "8px 16px", background: isActive ? (dark ? "#FFFFFF" : "#0F172A") : "transparent", color: isActive ? (dark ? "#18181B" : "#FFFFFF") : T.sub, border: "none", borderRadius: 9999, fontSize: 13, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap", flexShrink: 0, transition: "all 0.2s" }}>
                  {th.emoji} {th.label}
                </button>
              );
            })}
          </SectionCategoryBar>
        )}
      </div>
      <div style={{ padding: "16px 20px" }}>
        {/* Planes de la Comunidad */}
        {publicPlans.length > 0 && (
          <div style={{ marginBottom: 32 }}>
            <h3 style={{ margin: "0 0 12px 0", fontFamily: "var(--heading)", fontWeight: 900, fontSize: 19, color: T.text, lineHeight: 1.1, letterSpacing: "-0.5px" }}>
              {t("planes_comunidad", "Planes de la Comunidad 🗺️")}
            </h3>
            <div className="scroll-fade-x" style={{ display: "flex", gap: 12, overflowX: "auto", paddingBottom: 16, scrollbarWidth: "none" }}>
              {publicPlans.map(plan => (
                <div 
                  key={plan.id}
                  onClick={() => navigate(`plan_${plan.share_token}`)}
                  className="press"
                  style={{ width: 220, flexShrink: 0, background: dark ? "rgba(255,255,255,0.03)" : "#fff", borderRadius: 20, border: `1px solid ${T.border}`, cursor: "pointer", boxShadow: "0 4px 16px rgba(0,0,0,0.04)", overflow: "hidden", display: "flex", flexDirection: "column", position: "relative" }}
                >
                  {isAdmin && (
                    <button 
                      onClick={(e) => handleAdminDeletePlan(plan.id, e)}
                      style={{ position: "absolute", top: 8, right: 8, zIndex: 10, background: "rgba(239, 68, 68, 0.9)", border: "none", color: "white", borderRadius: "50%", width: 28, height: 28, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}
                    >
                      <Icon name="trash" size={14} />
                    </button>
                  )}
                  {plan.cover_image ? (
                    <img src={plan.cover_image} alt="" style={{ width: "100%", height: 120, objectFit: "cover" }} loading="lazy" />
                  ) : (
                    <div style={{ height: 120, background: `linear-gradient(135deg, ${T.text} 0%, ${T.sub} 100%)` }} />
                  )}
                  <div style={{ padding: "12px 16px 16px", flex: 1, display: "flex", flexDirection: "column", textAlign: "left", gap: 10 }}>
                    <h4 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: T.text, lineHeight: 1.2, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                      {plan.title || t("plan_sin_titulo", "Plan sin título")}
                    </h4>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: T.sub, fontWeight: 600, marginTop: "auto" }}>
                      <div style={{ width: 20, height: 20, borderRadius: "50%", background: T.border, display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <Icon name="user" size={12} color={T.sub} />
                      </div>
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {plan.author_name || t("comunidad", "Comunidad")}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {filteredDiscover.length > 0 ? (
          <>
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {filteredDiscover.slice(0, visibleCount).map((exp, idx) => {
                const href = `/revista/${activeCity}/${createSlug(exp.title)}`;
                return (
                <div key={exp.id} id={`revista-card-${exp.id}`} className={newBatchFrom !== null && idx >= newBatchFrom ? 'scale-in-ver-top' : cascadeActive && idx < 6 ? 'cascade-in' : undefined} style={{ scrollMarginTop: "calc(50px + env(safe-area-inset-top, 0px) + 12px)", ...(cascadeActive && idx < 6 ? { animationDelay: `${cascadeDelayS(idx)}s` } : {}) }}>
                <ExperienceCard
                  exp={exp}
                  href={href}
                  priority={idx < 2}
                  currency={currencyForCity(exp.city_slug, cities)}
                  onClick={() => routerNavigate(href, { state: { articleOrigin: true } })}
                  isSaved={savedExpIds.includes(exp.id)}
                  onToggleSave={() => toggleSaveExp(exp)}
                  T={T}
                  dark={dark}
                />
                </div>
                );
              })}
            </div>
            {visibleCount < filteredDiscover.length && (
              <div style={{ display: "flex", justifyContent: "center", marginTop: 24, marginBottom: 8 }}>
                <button
                  onClick={() => { setNewBatchFrom(visibleCount); setVisibleCount(prev => prev + 6); }}
                  className="press"
                  style={{ padding: "14px 28px", background: dark ? "#333" : "#fff", border: `1px solid ${T.border}`, borderRadius: 24, color: T.text, fontSize: 15, fontWeight: 700, cursor: "pointer", boxShadow: "0 2px 8px rgba(0,0,0,0.05)" }}
                >
                  {t("cargar_mas_articulos", "Cargar más artículos")}
                </button>
              </div>
            )}
          </>
        ) : (
          // Mientras los artículos todavía están cargando, las siluetas
          // con brillo (demo #3) en vez del "Pronto habrá experiencias".
          !dbReady ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {[1, 2, 3].map(i => <ArticleSk key={i} dark={dark} />)}
            </div>
          ) : (
          // Solo mostrar el empty state si la ciudad NO tiene widgets propios
          !showCivitatisWidget && ![ "ciudad-de-mexico", "puerto-vallarta", "los-angeles", "madrid", "paris"].includes(activeCity) && (
            <div style={{ textAlign: "center", padding: "60px 20px", color: T.sub }}>
              <span style={{ fontSize: 48 }}>🌅</span>
              <h3 style={{ marginTop: 16, fontWeight: 800, color: T.text }}>{(searchQ || hasActiveFilters) ? t("revista_sin_resultados", "No hay resultados") : t("pronto_experiencias", "Pronto habrá experiencias")}</h3>
              <p style={{ fontSize: 14, lineHeight: 1.6 }}>{searchQ ? t("buscar_otras_palabras", "Intenta buscando con otras palabras.") : hasActiveFilters ? t("prueba_otros_filtros", "Prueba con otros filtros o limpia la selección.") : `${t("preparando_experiencias", "Estamos preparando las mejores experiencias en")} ${cityName}.`}</p>
              {hasActiveFilters && (
                <button onClick={clearFilters} className="press" style={{ marginTop: 16, padding: "12px 24px", background: dark ? "#FFFFFF" : "#0F172A", color: dark ? "#18181B" : "#FFFFFF", border: "none", borderRadius: 24, fontSize: 14, fontWeight: 700, cursor: "pointer" }}>
                  ✕ {t("revista_limpiar_filtros", "Limpiar filtros")}
                </button>
              )}
            </div>
          )
          )
        )}
        
        {/* Lista larga de Civitatis: DESPUÉS de nuestros artículos, no antes.
            Cuando el filtro es Tours, primero salen los tours que subimos
            nosotros y abajo la lista del widget. */}
        {showCivitatisWidget && <CivitatisWidget key={activeCity} code={widgetCode} cityName={cityName} T={T} />}

        {/* Banner Final CTA */}
        {/* Tiqets widget — solo en Ciudad de México */}
        {activeCity === "ciudad-de-mexico" && <TiqetsWidget T={T} dark={dark} />}
        {/* Viator widget — solo en Puerto Vallarta */}
        {activeCity === "puerto-vallarta" && <ViatorWidgetPV T={T} dark={dark} />}
        {/* Viator widget — solo en Los Ángeles */}
        {activeCity === "los-angeles" && <ViatorWidgetLA T={T} dark={dark} />}
        {/* Tiqets widgets — solo en Madrid */}
        {activeCity === "madrid" && <TiqetsMadridWidget T={T} dark={dark} />}
        {activeCity === "madrid" && <TiqetsMadridWidget2 T={T} dark={dark} />}
        {/* Tiqets widget — solo en París */}
        {activeCity === "paris" && <TiqetsParisWidget T={T} dark={dark} />}
      </div>
      {inRevistaSection && routeSlug && !viewingPlan && !lookupFailed && createPortal(
        <div role="status" aria-label={t("revista_cargando_articulo", "Cargando artículo")} style={{ position: "fixed", inset: 0, bottom: "calc(57px + env(safe-area-inset-bottom, 8px))", zIndex: 40, background: dark ? "transparent" : T.bg, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div style={{ width: 32, height: 32, border: `3px solid ${T.border}`, borderTopColor: T.text, borderRadius: "50%", animation: "spin .8s linear infinite" }} />
        </div>, document.body
      )}
      {/* R6 (UX 26 nov 2026): artículo inexistente — página «no existe»
          con salida, mismo patrón que EventNotFound, en vez del spinner
          infinito. */}
      {inRevistaSection && routeSlug && !viewingPlan && lookupFailed && createPortal(
        <div role="status" aria-label={t("revista_articulo_no_existe", "Este artículo ya no está disponible")} style={{ position: "fixed", inset: 0, bottom: "calc(57px + env(safe-area-inset-bottom, 8px))", zIndex: 40, background: dark ? "transparent" : T.bg, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, padding: 24, textAlign: "center" }}>
          <div style={{ fontSize: 44 }}>📰</div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 900, color: T.text }}>{t("revista_articulo_no_existe", "Este artículo ya no está disponible")}</h1>
          <p style={{ margin: 0, fontSize: 15, lineHeight: 1.5, color: T.sub, maxWidth: 360 }}>{t("revista_articulo_no_existe_desc", "Puede que se haya eliminado o que el enlace tenga un error.")}</p>
          <button type="button" onClick={() => { if (location.state?.articleOrigin) routerNavigate(-1); else routerNavigate(`/revista/${routeCity || activeCity || ''}`, { replace: true }); }} className="press" style={{ marginTop: 8, minHeight: 48, padding: "12px 24px", border: "none", borderRadius: 12, background: T.green, color: dark ? "#18181B" : "#FFFFFF", fontSize: 15, fontWeight: 800, cursor: "pointer", fontFamily: "inherit" }}>{t("revista_explorar", "Explorar la Revista")}</button>
        </div>, document.body
      )}
      {inRevistaSection && (
      <AnimatePresence>
        {isViewing && viewingPlan && (
          <ExperienceViewer 
            exp={viewingPlan} 
            T={T} 
            dark={dark} 
            onClose={() => {
              if (location.state?.articleOrigin) routerNavigate(-1);
              else routerNavigate(`/revista/${routeCity || activeCity || ''}`, { replace: true });
            }}
          />
        )}
      </AnimatePresence>
      )}
    </div>
  );
}
