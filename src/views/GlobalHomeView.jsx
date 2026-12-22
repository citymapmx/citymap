import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAppContext } from '../context/AppContext';
import { useDataStore } from '../store/useDataStore.js';
import { useAuthStore } from '../store/useAuthStore.js';
import { sb } from '../lib/supabase.js';
import { createSlug, getThumbUrl, SRCSET_THUMB } from '../lib/utils.js';
import OptimizedImage from '../components/ui/OptimizedImage.jsx';
import LoadFailureView from '../components/LoadFailureView.jsx';
import { isOnline } from '../lib/loadRecovery.js';
import DebouncedSearchBar from '../components/home/DebouncedSearchBar.jsx';
import { useTranslation } from '../hooks/useTranslation.js';
import { localizedTitle } from '../lib/i18nContent.js';
import { hostIncludesCity, hostIncludesCityList } from '../lib/domain.js';
import { readCachedPopCounts, savePopCounts, isPlainRootWithSavedCity } from '../lib/arranque.js';
import { useTouchTapList } from '../lib/touchTap.js';
import { todayLocalStr } from '../lib/negociosStats.js';
import {
  FEATURED_CITY_SLUGS,
  pickFeaturedCities,
  sortCitiesForAll,
  filterCities,
  cityCountQueries,
  mergeCityCount,
} from '../lib/inicioGlobal.js';

// Inicio global simple «A» (21 dic 2026, Jonathan eligió la preview A):
// logotipo, «¿A dónde vas?», buscador grande protagonista y parrilla
// limpia de ciudades con foto real, nombre y conteos reales. Nada más:
// sin héroe rotando, sin Destacados y sin el muro de secciones (eventos,
// lugares, restaurantes, tours y guías ya no se descargan aquí).
// Solo es el inicio global: el inicio de cada ciudad no se toca.

function bizImage(b) {
  const photo = b.photos?.[0];
  if (photo?.url) return photo.url;
  if (typeof photo === 'string') return photo;
  return b.banner_url || b.logo_url || null;
}

function parseGallery(exp) {
  if (Array.isArray(exp.gallery)) return exp.gallery;
  if (typeof exp.gallery === 'string') {
    try { const g = JSON.parse(exp.gallery); return Array.isArray(g) ? g : []; } catch { return []; }
  }
  return [];
}

export default function GlobalHomeView() {
  const { t, lang } = useTranslation();
  const { T, dark, user, handleCardTap, handleEventTap, navigate } = useAppContext();
  const setShowAuth = useAuthStore((s) => s.setShowAuth);
  const cities = useDataStore((s) => s.cities);
  const tapFor = useTouchTapList();
  const [allCities, setAllCities] = useState([]);
  const [counts, setCounts] = useState({});
  const countsRef = useRef({});
  const countsRequestedRef = useRef(new Set());
  const [searchResults, setSearchResults] = useState(null);
  const [searching, setSearching] = useState(false);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [cityQuery, setCityQuery] = useState('');

  // Conteos reales por ciudad (HEAD, solo un número): primero las 8 de
  // la parrilla; el resto solo si se abre «Ver todas». Caché de 6 h
  // compartida (arranque.js). Si una consulta falla, esa ciudad va sin
  // línea de conteos: nunca un número inventado.
  const fetchCounts = useCallback((slugs) => {
    const pending = (slugs || []).filter((slug) => slug
      && !countsRef.current[slug] && !countsRequestedRef.current.has(slug));
    if (pending.length === 0) return;
    pending.forEach((slug) => countsRequestedRef.current.add(slug));
    const today = todayLocalStr();
    Promise.all(pending.map(async (slug) => {
      const q = cityCountQueries(slug, today);
      const [biz, ev] = await Promise.all([
        sb.count('businesses', q.biz).catch(() => null),
        sb.count('events', q.ev).catch(() => null),
      ]);
      return [slug, mergeCityCount(biz, ev)];
    })).then((entries) => {
      const next = { ...countsRef.current };
      let changed = false;
      entries.forEach(([slug, count]) => {
        if (count) { next[slug] = count; changed = true; }
      });
      if (changed) {
        countsRef.current = next;
        setCounts(next);
        savePopCounts(next);
      }
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    let retryTimer = null;
    const load = async (attempt) => {
      try {
        const citiesRes = (cities && cities.length > 0)
          ? cities
          : await sb.get('cities', '?active=eq.true&select=id,name,slug,state,country,country_code,bg_image&order=name.asc');
        if (cancelled) return;
        const cityList = Array.isArray(citiesRes) ? citiesRes : [];
        // Con ciudad guardada en la raíz, la visita redirige a esa
        // ciudad y esta vista se desmonta en milisegundos: no se pide
        // nada más (mismo salto que tenía el muro).
        const savedCity = typeof localStorage !== 'undefined' ? localStorage.getItem('cg_city_slug') : null;
        if (savedCity && isPlainRootWithSavedCity(window.location.pathname, window.location.search, window.location.hash, savedCity) && cityList.some((c) => c.slug === savedCity)) {
          setLoading(false);
          return;
        }
        if (cityList.length === 0) throw new Error('sin ciudades');
        setAllCities(cityList);
        setFailed(false);
        setLoading(false);
        const cached = readCachedPopCounts();
        if (cached) {
          countsRef.current = cached;
          setCounts(cached);
        }
        fetchCounts(FEATURED_CITY_SLUGS.filter((slug) => cityList.some((c) => c.slug === slug)));
      } catch (e) {
        if (cancelled) return;
        // Error nunca visible: reintento silencioso con espera; si no
        // hay red, LoadFailureView espera a que vuelva la conexión.
        if (attempt < 3 && isOnline()) {
          retryTimer = setTimeout(() => load(attempt + 1), 1500 * (attempt + 1));
          return;
        }
        console.warn('Error cargando inicio global', e);
        setFailed(true);
        setLoading(false);
      }
    };
    load(0);
    return () => { cancelled = true; if (retryTimer) clearTimeout(retryTimer); };
    // Solo al montar: `cities` del store ya viene cargado o se pide aquí.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cityBySlug = useMemo(() => {
    const map = new Map();
    (allCities || []).forEach((c) => map.set(c.slug, c));
    return map;
  }, [allCities]);

  const featuredCities = useMemo(() => pickFeaturedCities(allCities), [allCities]);
  const allSorted = useMemo(() => sortCitiesForAll(allCities, counts), [allCities, counts]);
  const visibleCities = showAll ? filterCities(allSorted, cityQuery) : featuredCities;

  const openAll = () => {
    setShowAll(true);
    fetchCounts(allCities.map((c) => c.slug));
  };
  const closeAll = () => { setShowAll(false); setCityQuery(''); };

  // Buscador global en vivo (todas las ciudades), el mismo de antes:
  // DebouncedSearchBar ya espera 300 ms antes de avisar.
  useEffect(() => {
    const q = query.trim().replace(/^(buscar|busca)\s+/i, '').trim();
    if (q.length < 2) { setSearchResults(null); setSearching(false); return; }
    setSearching(true);
    let cancelled = false;
    (async () => {
      const enc = encodeURIComponent(q);
      try {
        const [b, e, x] = await Promise.all([
          sb.get('businesses', `?select=id,name,slug,category,city_slug,photos,logo_url,banner_url,is_place,created_at&status=eq.approved&plan=neq.menu&or=(name.ilike.*${enc}*,category.ilike.*${enc}*,tagline.ilike.*${enc}*)&order=plan.desc,rating.desc.nullslast&limit=15`).catch(() => []),
          sb.get('events', `?select=id,title,title_en,description_en,slug,date,end_date,time,end_time,venue_name,venue_address,lat,lng,city_slug,img_url,img,status,visibility,description,event_category,biz_id,price,price_type,currency,website&status=eq.approved&visibility=neq.private&title=ilike.*${enc}*&order=date.asc&limit=10`).catch(() => []),
          sb.get('experiences', `?select=id,title,title_en,description_en,city_slug,gallery,created_at&status=eq.approved&title=ilike.*${enc}*&order=created_at.desc&limit=10`).catch(() => []),
        ]);
        if (cancelled) return;
        const norm = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        const qn = norm(q);
        const lookupCities = (cities && cities.length > 0) ? cities : allCities;
        setSearchResults({
          cities: (allCities || []).filter((c) => norm(c.name).includes(qn)),
          biz: Array.isArray(b) ? b.filter((v) => hostIncludesCity(v.city_slug, lookupCities)) : [],
          events: Array.isArray(e) ? e.filter((ev) => ev.visibility !== 'private' && hostIncludesCityList(ev.city_slug, lookupCities)) : [],
          exps: Array.isArray(x) ? x.filter((v) => hostIncludesCityList(v.city_slug, lookupCities)) : [],
        });
      } catch (err) {
        console.warn('Error en búsqueda global', err);
        if (!cancelled) setSearchResults({ cities: [], biz: [], events: [], exps: [] });
      } finally {
        if (!cancelled) setSearching(false);
      }
    })();
    return () => { cancelled = true; };
  }, [query, allCities, cities]);

  const fmtDate = (d) => {
    try {
      return new Date(`${d}T12:00:00`).toLocaleDateString(lang === 'en' ? 'en-US' : 'es-MX', { weekday: 'short', day: 'numeric', month: 'short' });
    } catch { return d; }
  };

  const isSearching = query.trim().length >= 2;
  const offlineEmpty = !loading && failed && !isOnline() && allCities.length === 0;
  const initial = (user?.user_metadata?.name || user?.email || '').trim().charAt(0).toUpperCase();

  const cityCard = (city) => {
    const count = counts[city.slug];
    const label = count
      ? `${city.name}, ${count.biz} ${t('home_negocios', 'negocios')}, ${count.ev} ${t('eventos', 'eventos')}`
      : city.name;
    return (
      <button
        key={city.id || city.slug}
        type="button"
        aria-label={label}
        {...tapFor(`ciudad-${city.slug}`, () => navigate(`/${city.slug}`))}
        style={{ position: 'relative', aspectRatio: '0.92', borderRadius: 22, overflow: 'hidden', border: 'none', padding: 0, cursor: 'pointer', background: dark ? '#27272A' : '#E4E4E7', textAlign: 'left', minHeight: 44 }}
      >
        {city.bg_image && (
          <OptimizedImage
            src={city.bg_image}
            alt={city.name}
            widthRequest={600}
            srcSetWidths={SRCSET_THUMB}
            sizes="(max-width: 640px) 50vw, 260px"
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
          />
        )}
        <span aria-hidden="true" style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(0,0,0,0.62), transparent 55%)' }} />
        <span style={{ position: 'absolute', left: 14, right: 10, bottom: 12, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ color: '#fff', fontSize: 'clamp(17px, 4.6vw, 21px)', fontWeight: 800, lineHeight: 1.12, textShadow: '0 1px 8px rgba(0,0,0,0.45)' }}>{city.name}</span>
          {count && (
            <span style={{ color: 'rgba(255,255,255,0.92)', fontSize: 11.5, fontWeight: 600, lineHeight: 1.25, letterSpacing: '-0.2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', textShadow: '0 1px 6px rgba(0,0,0,0.5)' }}>
              {count.biz} {t('home_negocios', 'negocios')} · {count.ev} {t('eventos', 'eventos')}
            </span>
          )}
        </span>
      </button>
    );
  };

  const resultRow = (key, img, fallback, title, subtitle, onTap) => (
    <button key={key} type="button" onClick={onTap} style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', minHeight: 64, textAlign: 'left', padding: '10px 0', background: 'none', border: 'none', borderBottom: `1px solid ${T.border}`, cursor: 'pointer' }}>
      <span style={{ width: 52, height: 52, borderRadius: 12, overflow: 'hidden', background: dark ? '#27272A' : '#E4E4E7', flex: '0 0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22 }}>
        {img ? <img src={getThumbUrl(img, 200)} alt="" width={52} height={52} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : fallback}
      </span>
      <span style={{ minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 15, fontWeight: 700, color: T.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{title}</span>
        <span style={{ display: 'block', fontSize: 13, color: T.sub }}>{subtitle}</span>
      </span>
    </button>
  );

  return (
    <div style={{ background: 'transparent', minHeight: '100vh' }}>
      <style>{`
        .inicio-global-grid {
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 14px;
        }
        @media (min-width: 900px) {
          .inicio-global-grid { grid-template-columns: repeat(4, 1fr); }
        }
        .inicio-global-search .hero-search-input::placeholder {
          color: ${dark ? '#A1A1AA' : '#71717A'} !important;
          -webkit-text-fill-color: ${dark ? '#A1A1AA' : '#71717A'} !important;
          opacity: 1;
        }
        .inicio-global-search .hero-search-input:focus {
          outline: 2px solid ${dark ? '#A1A1AA' : '#71717A'} !important;
          outline-offset: 2px;
        }
      `}</style>
      {/* 64 px: la barra superior de la app (menú y globo, 50 px) flota
          encima; el logotipo va debajo para no encimarse con ella. */}
      <div style={{ maxWidth: 1100, margin: '0 auto', padding: 'calc(env(safe-area-inset-top, 0px) + 64px) 18px 110px' }}>
        {/* Logotipo y cuenta, como la preview aprobada */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 }}>
          <img
            src="/citymap.mx.png"
            alt="CityMap"
            width={127}
            height={38}
            style={{ height: 34, width: 'auto', objectFit: 'contain', filter: dark ? 'brightness(0) invert(1)' : 'brightness(0)', display: 'block' }}
          />
          <button
            type="button"
            aria-label={user ? t('cuenta', 'Cuenta') : t('iniciar_sesion', 'Iniciar sesión')}
            onClick={() => { if (user) navigate('/cuenta'); else setShowAuth(true); }}
            style={{ width: 44, height: 44, borderRadius: '50%', border: 'none', cursor: 'pointer', background: dark ? '#FAFAFA' : '#18181B', color: dark ? '#18181B' : '#fff', fontSize: 17, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
          >
            {initial || '👤'}
          </button>
        </div>

        <h1 style={{ fontFamily: "'Montserrat', sans-serif", fontSize: 'clamp(32px, 8.5vw, 44px)', fontWeight: 800, lineHeight: 1.08, letterSpacing: '-0.5px', margin: '26px 0 18px', color: dark ? '#fff' : T.text }}>
          {t('home_a_donde_vas', '¿A dónde vas?')}
        </h1>

        {/* Buscador grande protagonista. Sin micrófono: el reconocimiento
            de voz no existe en la app y un botón muerto no va. */}
        <div
          className="inicio-global-search"
          style={{
            position: 'relative',
            borderRadius: 999,
            background: dark ? 'rgba(24,24,27,0.82)' : 'rgba(255,255,255,0.82)',
            backdropFilter: 'blur(8px)',
            WebkitBackdropFilter: 'blur(8px)',
            border: dark ? '1px solid #3F3F46' : '1px solid #E4E4E7',
            boxShadow: dark ? '0 8px 24px rgba(0,0,0,0.35)' : '0 8px 24px rgba(24,24,27,0.10)',
          }}
        >
          <DebouncedSearchBar
            initialValue={query}
            onSearch={(v) => setQuery(v)}
            dark={dark}
            fixedPlaceholder={t('home_buscar_ciudad_negocio_evento', 'Ciudad, negocio o evento')}
            tall
          />
        </div>

        {offlineEmpty && !isSearching && <LoadFailureView />}

        {isSearching && !offlineEmpty && (
          <section style={{ marginTop: 26 }}>
            <h2 style={{ fontSize: 22, fontWeight: 800, color: T.text, margin: '0 0 4px' }}>{t('home_resultados_para', 'Resultados para')} “{query.trim()}”</h2>
            <p style={{ fontSize: 13, color: T.sub, margin: '0 0 14px' }}>{searching ? t('home_buscando_todas_ciudades', 'Buscando en todas las ciudades...') : t('home_buscamos_en', 'Buscamos en negocios, eventos y artículos de todas las ciudades.')}</p>
            {searchResults && searchResults.cities.length === 0 && searchResults.biz.length === 0 && searchResults.events.length === 0 && searchResults.exps.length === 0 && !searching && (
              <p style={{ color: T.sub }}>{t('home_no_encontramos_busqueda', 'No encontramos nada con esa búsqueda. Prueba con otra palabra.')}</p>
            )}
            {searchResults && searchResults.cities.length > 0 && (
              <div style={{ marginBottom: 18 }}>
                <h3 style={{ fontSize: 15, fontWeight: 800, color: T.text, margin: '0 0 10px' }}>{t('home_ciudades', 'Ciudades')}</h3>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  {searchResults.cities.map((c) => (
                    <button key={c.slug} type="button" onClick={() => navigate(`/${c.slug}`)} style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 44, padding: '6px 14px 6px 8px', borderRadius: 999, border: `1px solid ${T.border}`, background: dark ? '#27272A' : '#fff', cursor: 'pointer' }}>
                      {c.bg_image && <img src={getThumbUrl(c.bg_image, 100)} alt="" width={30} height={30} loading="lazy" style={{ width: 30, height: 30, borderRadius: '50%', objectFit: 'cover' }} />}
                      <span style={{ fontSize: 14, fontWeight: 700, color: T.text }}>{c.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {searchResults && searchResults.biz.length > 0 && (
              <div style={{ marginBottom: 18 }}>
                <h3 style={{ fontSize: 15, fontWeight: 800, color: T.text, margin: '0 0 6px' }}>{t('home_negocios_lugares', 'Negocios y lugares')}</h3>
                {searchResults.biz.map((b) => resultRow(
                  `sb-${b.id}`, bizImage(b), '📍', b.name,
                  `${b.category || t('home_negocio', 'Negocio')} · ${cityBySlug.get(b.city_slug)?.name || ''}`,
                  () => handleCardTap(b),
                ))}
              </div>
            )}
            {searchResults && searchResults.events.length > 0 && (
              <div style={{ marginBottom: 18 }}>
                <h3 style={{ fontSize: 15, fontWeight: 800, color: T.text, margin: '0 0 6px' }}>{t('eventos', 'Eventos')}</h3>
                {searchResults.events.map((ev) => resultRow(
                  `se-${ev.id}`, ev.img_url || ev.img, '🎟️', localizedTitle(ev, lang),
                  `📅 ${fmtDate(ev.date)}${ev.venue_name ? ` · ${ev.venue_name}` : ''}`,
                  () => handleEventTap(ev),
                ))}
              </div>
            )}
            {searchResults && searchResults.exps.length > 0 && (
              <div style={{ marginBottom: 18 }}>
                <h3 style={{ fontSize: 15, fontWeight: 800, color: T.text, margin: '0 0 6px' }}>{t('home_articulos_guias', 'Artículos y guías')}</h3>
                {searchResults.exps.map((exp) => {
                  const g = parseGallery(exp);
                  const img = g[0]?.url || g[0] || null;
                  return resultRow(
                    `sx-${exp.id}`, typeof img === 'string' ? img : null, '📝', localizedTitle(exp, lang),
                    `${t('home_guia_viaje', 'Guía de viaje')}${cityBySlug.get(exp.city_slug)?.name ? ` · ${cityBySlug.get(exp.city_slug).name}` : ''}`,
                    () => navigate(`/revista/${exp.city_slug || ''}/${createSlug(exp.title || '')}`),
                  );
                })}
              </div>
            )}
          </section>
        )}

        {!isSearching && !offlineEmpty && (
          <section style={{ marginTop: 30 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 14 }}>
              <h2 style={{ fontSize: 'clamp(24px, 6vw, 30px)', fontWeight: 800, color: T.text, margin: 0 }}>{t('home_ciudades', 'Ciudades')}</h2>
              {!loading && allCities.length > featuredCities.length && (
                <button
                  type="button"
                  onClick={showAll ? closeAll : openAll}
                  style={{ background: 'none', border: 'none', minHeight: 44, padding: '0 2px', color: T.text, fontSize: 15, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}
                >
                  {showAll ? <>{t('home_volver', 'Volver')} ←</> : <>{t('detalle_ver_todas', 'Ver todas')} →</>}
                </button>
              )}
            </div>

            {showAll && (
              <input
                type="search"
                role="searchbox"
                aria-label={t('home_buscar_ciudad', 'Buscar ciudad')}
                placeholder={t('home_buscar_ciudad', 'Buscar ciudad')}
                value={cityQuery}
                onChange={(e) => setCityQuery(e.target.value)}
                autoComplete="off"
                enterKeyHint="search"
                style={{
                  width: '100%', minHeight: 48, boxSizing: 'border-box', marginBottom: 16,
                  padding: '10px 18px', borderRadius: 999, fontSize: 16,
                  border: dark ? '1px solid #3F3F46' : '1px solid #E4E4E7',
                  background: dark ? 'rgba(24,24,27,0.82)' : '#fff',
                  color: dark ? '#FAFAFA' : '#18181B',
                }}
              />
            )}

            {loading ? (
              <div className="inicio-global-grid" aria-hidden="true">
                {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
                  <div key={i} style={{ aspectRatio: '0.92', borderRadius: 22, background: dark ? '#27272A' : '#E4E4E7' }} />
                ))}
              </div>
            ) : visibleCities.length > 0 ? (
              <div className="inicio-global-grid">
                {visibleCities.map(cityCard)}
              </div>
            ) : (
              <p style={{ color: T.sub }}>{t('home_sin_ciudades_busqueda', 'No encontramos esa ciudad. Prueba con otro nombre.')}</p>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
