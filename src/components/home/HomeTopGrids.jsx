import React, { memo } from 'react';
import CompactCard from '../cards/CompactCard.jsx';
import { useFlipList } from '../../lib/useFlipList.js';
import { smoothScrollIntoView } from '../../lib/smoothScroll.js';
import { useDataStore } from "../../store/useDataStore.js";
import { useUIStore } from "../../store/useUIStore.js";
import Icon from '../ui/Icon.jsx';
import { cascadeDelayS, CASCADE_WINDOW_MS, loadMoreDelayS, LOAD_MORE_WINDOW_MS } from '../../lib/cascade.js';

export default memo(function HomeTopGrids({
  topFavs, showMoreTopFavs, setShowMoreTopFavs,
  topRated, showMoreTopRated, setShowMoreTopRated,
  userCoords, getKm, dark, T, favIds, toggleFav, handleCardTap, globalFavCounts, t, ratedStatus
}) {
  // Al expandir ("Ver 5 más") la vista se desliza suave hasta la primera
  // tarjeta nueva (la 6ª); al contraer ("Ver menos") no se desplaza.
  const firstNewFavRef = React.useRef(null);
  const firstNewRatedRef = React.useRef(null);
  const prevShowMoreTopFavs = React.useRef(showMoreTopFavs);
  const prevShowMoreTopRated = React.useRef(showMoreTopRated);
  // "Ver 5 más": las 5 tarjetas nuevas entran con load-more-in (fade +
  // bajada escalonada desde donde estaba el botón). La marca se limpia
  // LOAD_MORE_WINDOW_MS después de expandir para que no quede puesta.
  const [freshFavs, setFreshFavs] = React.useState(false);
  const [freshRated, setFreshRated] = React.useState(false);
  // Cascada del lote inicial (demo #2 de "15 animaciones"): al entrar,
  // las 5 primeras tarjetas de cada sección suben una tras otra. Solo el
  // lote inicial; las 5 nuevas de "Ver 5 más" siguen con load-more-in.
  const [cascadeActive, setCascadeActive] = React.useState(false);
  const cascadeStartedRef = React.useRef(false);
  React.useEffect(() => {
    if (cascadeStartedRef.current || (topFavs.length === 0 && topRated.length === 0)) return;
    cascadeStartedRef.current = true;
    setCascadeActive(true);
    const t = window.setTimeout(() => setCascadeActive(false), CASCADE_WINDOW_MS);
    return () => window.clearTimeout(t);
  }, [topFavs.length, topRated.length]);
  React.useEffect(() => {
    if (showMoreTopFavs && !prevShowMoreTopFavs.current) {
      smoothScrollIntoView(firstNewFavRef.current, 'nearest');
      setFreshFavs(true);
      window.setTimeout(() => setFreshFavs(false), LOAD_MORE_WINDOW_MS);
    }
    prevShowMoreTopFavs.current = showMoreTopFavs;
  }, [showMoreTopFavs]);
  React.useEffect(() => {
    if (showMoreTopRated && !prevShowMoreTopRated.current) {
      smoothScrollIntoView(firstNewRatedRef.current, 'nearest');
      setFreshRated(true);
      window.setTimeout(() => setFreshRated(false), LOAD_MORE_WINDOW_MS);
    }
    prevShowMoreTopRated.current = showMoreTopRated;
  }, [showMoreTopRated]);
  const sectionRef = React.useRef(null);
  const activeCity = useUIStore(s => s.activeCity);
  const loadHighlights = useDataStore(s => s.loadHomeHighlights);
  const dbReady = useDataStore(s => s.dbReady);
  React.useEffect(() => {
    if (!dbReady || !activeCity) return;
    const node = sectionRef.current;
    if (!node) return;
    if (typeof IntersectionObserver === 'undefined') {
      loadHighlights(activeCity);
      return;
    }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        loadHighlights(activeCity);
        observer.disconnect();
      }
    }, { rootMargin: '300px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [activeCity, dbReady, loadHighlights]);

  const visibleFavs = topFavs.slice(0, showMoreTopFavs ? 10 : 5);
  const visibleRated = topRated.slice(0, showMoreTopRated ? 10 : 5);
  // FLIP: cuando llegan las calificaciones de Google y la lista se
  // reordena, las tarjetas se deslizan a su nuevo lugar en vez de saltar.
  const registerRated = useFlipList(visibleRated.map(b => b.id).join(','));
  // Igual en «Los más guardados» (14 dic 2026, parpadeos): al llegar
  // los conteos de favoritos o los destacados, la lista se reordenaba
  // de golpe; ahora se desliza como la de valorados.
  const registerFavs = useFlipList(visibleFavs.map(b => b.id).join(','));

  return (
    <div ref={sectionRef} style={{ minHeight: 1 }}>
      {topFavs.length > 0 && (
        <div style={{ margin: "32px 20px 24px" }}>
          <div style={{ textAlign: "center", marginBottom: 16 }}>
            <h2 style={{ fontFamily: "var(--heading)", fontWeight: 900, fontSize: 22, color: T.text, letterSpacing: "-0.5px", margin: 0, display: "flex", alignItems: "center", justifyContent: "center", gap: 10, textTransform: "uppercase" }}>
              <div style={{ filter: "drop-shadow(0 2px 4px rgba(0,0,0,0.2))", display: "flex" }}><Icon name="heart_overlay_f" size={20} color="#EF4444" /></div>
              {t("los_mas_guardados", "Los más guardados")}
            </h2>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {visibleFavs.map((b, index) => {
              const dist = userCoords ? getKm(userCoords.lat, userCoords.lng, parseFloat(b.lat), parseFloat(b.lng)) : null;
              const distStr = dist !== null ? (dist < 1 ? `${Math.round(dist * 1000)}m` : `${dist.toFixed(1)}km`) : null;
              
              const numColor = dark ? "#fff" : "#4B5563";
              const pillBg = dark ? "#333" : "#F3F4F6";

              return (
                <div key={b.id} ref={el => { registerFavs(b.id)(el); if (index === 5) firstNewFavRef.current = el; }} style={{ position: "relative", paddingBottom: 0 }}>
                  {/* Solo las 5 nuevas de "Ver 5 más" bajan escalonadas a
                      su sitio; las 5 primeras entran en cascada al cargar.
                      La clase va en este envoltorio interior con la
                      insignia y la tarjeta juntas, para que toda la fila
                      anime como una sola pieza. */}
                  <div className={freshFavs && index >= 5 ? 'load-more-in' : cascadeActive && index < 5 ? 'cascade-in' : undefined} style={{ position: "relative", ...(freshFavs && index >= 5 ? { animationDelay: `${loadMoreDelayS(index - 5)}s` } : cascadeActive && index < 5 ? { animationDelay: `${cascadeDelayS(index)}s` } : {}) }}>
                  <div style={{ position: "absolute", top: index < 3 ? -2 : -2, left: index < 3 ? -2 : -2, width: index < 3 ? 38 : 34, height: index < 3 ? 38 : 34, borderRadius: "50%", background: index < 3 ? "transparent" : pillBg, color: numColor, display: "flex", alignItems: "center", justifyContent: "center", fontSize: index < 3 ? 32 : 15, fontWeight: 900, boxShadow: index < 3 ? "none" : "0 4px 10px rgba(0,0,0,0.15)", zIndex: 10, border: index < 3 ? "none" : `2.5px solid ${dark ? "#111" : "#f4f4f5"}`, filter: index < 3 ? "drop-shadow(0 4px 6px rgba(0,0,0,0.2))" : "none" }}>
                    {index === 0 ? "🥇" : index === 1 ? "🥈" : index === 2 ? "🥉" : index + 1}
                  </div>
                  <CompactCard b={b} T={T} dark={dark} isFav={favIds.includes(b.id)} toggleFav={toggleFav} onTap={handleCardTap} distStr={distStr} realFavs={globalFavCounts[b.id] || 0} hideReviews={true} hideSchedule={true} revealInstant={cascadeActive && index < 5} />
                  </div>
                </div>
              );
            })}
          </div>
          
          {topFavs.length > 5 && (
            <button onClick={() => setShowMoreTopFavs(v => !v)} className="press" style={{ width: "100%", padding: "12px", background: "none", border: `1px solid ${T.border}`, borderRadius: 12, marginTop: 12, fontSize: 13, fontWeight: 700, color: T.green, cursor: "pointer", fontFamily: "inherit" }}>
              {showMoreTopFavs ? t("ver_menos", "Ver menos") : t("home_ver_5_mas", "Ver 5 más")}
            </button>
          )}
        </div>
      )}

      <div id="mejor-calificados" style={{scrollMarginTop:20}} />
      {ratedStatus && topRated.length === 0 && <section style={{margin:'32px 20px 24px',textAlign:'center'}}>
        <h2 style={{fontFamily: "var(--heading)", fontSize:22,fontWeight:900,color:T.text,letterSpacing:"-0.5px",textTransform:"uppercase"}}>{t('los_mas_valorados','Los más valorados')}</h2>
        <p role="status" style={{fontSize:14,color:T.sub}}>{ratedStatus === 'loading' ? t("home_cargando_calificaciones", "Cargando calificaciones…") : ratedStatus === 'error' ? t("home_error_calificaciones", "No pudimos cargar las calificaciones. Vuelve a intentarlo cuando tengas conexión.") : t("home_sin_resenas_ciudad", "Todavía no hay negocios con reseñas en esta ciudad.")}</p>
      </section>}
      {topRated.length > 0 && (
        <div style={{ margin: "32px 20px 24px" }}>
          <div style={{ textAlign: "center", marginBottom: 16 }}>
            <h2 style={{ fontFamily: "var(--heading)", fontWeight: 900, fontSize: 22, color: T.text, letterSpacing: "-0.5px", margin: 0, textTransform: "uppercase" }}>{t("los_mas_valorados", "Los más valorados")}</h2>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {visibleRated.map((b, index) => {
              const dist = userCoords ? getKm(userCoords.lat, userCoords.lng, parseFloat(b.lat), parseFloat(b.lng)) : null;
              const distStr = dist !== null ? (dist < 1 ? `${Math.round(dist * 1000)}m` : `${dist.toFixed(1)}km`) : null;
              
              const numColor = dark ? "#fff" : "#4B5563";
              const pillBg = dark ? "#333" : "#F3F4F6";

              return (
                <div key={b.id} ref={el => { registerRated(b.id)(el); if (index === 5) firstNewRatedRef.current = el; }} style={{ position: "relative", paddingBottom: 0 }}>
                  {/* Solo las 5 nuevas de "Ver 5 más" bajan escalonadas a
                      su sitio; las 5 primeras entran en cascada al cargar.
                      La clase va en este envoltorio interior, nunca
                      en el div de FLIP (registerRated escribe transform
                      inline ahí y la animación con fill both lo taparía
                      para siempre). La insignia va dentro para que toda la
                      fila anime como una sola pieza. */}
                  <div className={freshRated && index >= 5 ? 'load-more-in' : cascadeActive && index < 5 ? 'cascade-in' : undefined} style={{ position: "relative", ...(freshRated && index >= 5 ? { animationDelay: `${loadMoreDelayS(index - 5)}s` } : cascadeActive && index < 5 ? { animationDelay: `${cascadeDelayS(index)}s` } : {}) }}>
                  <div style={{ position: "absolute", top: index < 3 ? -2 : -2, left: index < 3 ? -2 : -2, width: index < 3 ? 38 : 34, height: index < 3 ? 38 : 34, borderRadius: "50%", background: index < 3 ? "transparent" : pillBg, color: numColor, display: "flex", alignItems: "center", justifyContent: "center", fontSize: index < 3 ? 32 : 15, fontWeight: 900, boxShadow: index < 3 ? "none" : "0 4px 10px rgba(0,0,0,0.15)", zIndex: 10, border: index < 3 ? "none" : `2.5px solid ${dark ? "#111" : "#f4f4f5"}`, filter: index < 3 ? "drop-shadow(0 4px 6px rgba(0,0,0,0.2))" : "none" }}>
                    {index === 0 ? "🥇" : index === 1 ? "🥈" : index === 2 ? "🥉" : index + 1}
                  </div>
                  <CompactCard b={b} T={T} dark={dark} isFav={favIds.includes(b.id)} toggleFav={toggleFav} onTap={handleCardTap} distStr={distStr} realFavs={globalFavCounts[b.id] || 0} hideFavs={true} hideSchedule={true} revealInstant={cascadeActive && index < 5} />
                  </div>
                </div>
              );
            })}
          </div>
          
          {topRated.length > 5 && (
            <button onClick={() => setShowMoreTopRated(v => !v)} className="press" style={{ width: "100%", padding: "12px", background: "none", border: `1px solid ${T.border}`, borderRadius: 12, marginTop: 12, fontSize: 13, fontWeight: 700, color: T.green, cursor: "pointer", fontFamily: "inherit" }}>
              {showMoreTopRated ? t("ver_menos", "Ver menos") : t("home_ver_5_mas", "Ver 5 más")}
            </button>
          )}
        </div>
      )}
    </div>
  );
});
