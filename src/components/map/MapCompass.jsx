import React, { useCallback, useEffect, useRef } from 'react';
import useCompass from '../../hooks/useCompass.js';
import { headingDelta } from '../../lib/compass.js';
import { useTranslation } from '../../hooks/useTranslation.js';

// Pulsación larga para el norte arriba en navegación (6 dic 2026):
// 600 ms manteniendo pulsada la brújula. Un tap accidental no puede
// dejar el mapa en norte arriba: el tap recentra y vuelve al giro.
export const NAV_COMPASS_LONG_PRESS_MS = 600;
// Desplazamiento que cancela la pulsación larga (MAPA-N10, tanda 2):
// si el dedo se mueve más de 10 px ya no es una pulsación, es un
// arrastre que empezó sobre el botón.
export const NAV_COMPASS_LONG_PRESS_MOVE_PX = 10;

export default function MapCompass({ map, location, navMode = false, heading = null, mapHeading = 0, bottom = 82, onRecenter, onToggleNorthUp = null, northUp = false, canRotate = true }) {
  const { t } = useTranslation();
  const messages = {
    requesting: t('mapa_brujula_permiso', 'Permite el acceso a la orientación del teléfono.'),
    waiting: t('mapa_brujula_buscando', 'Buscando dirección… Si no aparece, prueba al aire libre con el teléfono plano.'),
    denied: t('mapa_brujula_denegada', 'Activa el permiso de movimiento y orientación en los ajustes del navegador.'),
    unavailable: t('mapa_brujula_no_disponible', 'La brújula no está disponible en este dispositivo o navegador.'),
  };
  // En navegación (30 nov 2026, Jonathan: la brújula no se podía
  // pulsar; 6 dic 2026, Jonathan: el mapa no giraba) el botón NO
  // alterna la brújula del teléfono: el TAP recentra el mapa en el
  // usuario (zoom 18), reanuda el seguimiento y DEVUELVE el mapa al
  // giro con el rumbo. El norte arriba es solo por PULSACIÓN LARGA
  // (600 ms): un tap para recentrarse ya no puede apagar el giro en
  // silencio. La aguja marca el norte en pantalla: con el mapa
  // girado al rumbo H, el norte queda a -H; con norte arriba (o mapa
  // raster, sin giro) queda arriba. Fuera de navegación sigue
  // alternando la brújula como siempre.
  const overlay = useRef(null);
  const bearing = useRef(null);
  // En navegación el rumbo tiene UNA sola fuente de verdad: el rumbo
  // del GPS (prop `heading`, que MapView saca de coords.heading o del
  // desplazamiento entre posiciones). Los refs espejan las props
  // porque los callbacks y el overlay viven fuera del render.
  const navModeRef = useRef(navMode);
  navModeRef.current = navMode;
  const headingRef = useRef(heading);
  headingRef.current = heading;
  const hasLocation = Number.isFinite(location?.lat) && Number.isFinite(location?.lng);
  // Norte arriba en navegación (30 nov 2026, Jonathan: no se veía
  // que girara; 6 dic 2026, Jonathan: el mapa no giraba): el norte
  // arriba ya NO se entra con un tap — el tap recentra y vuelve al
  // giro con el rumbo —, solo con pulsación larga (600 ms). Con
  // norte arriba el botón se pinta destacado (mismo azul que la
  // brújula activa fuera de navegación) Y lleva una insignia «N»:
  // el fondo azul solo no se notaba (la captura de Jonathan). Girado
  // al rumbo va normal, con la aguja marcando el norte.
  // En mapa raster (MAPA-M14, tanda 2) no hay giro: `setHeading` no
  // existe, el efecto de giro retorna y el mapa queda en norte
  // arriba siempre — el toggle no cambia nada visual, así que ni la
  // insignia ni el destacado se muestran y la pulsación larga no se
  // arma: el botón solo recentra.
  const canRotateRef = useRef(canRotate);
  canRotateRef.current = canRotate;
  const northUpActive = navMode && northUp && canRotate;
  // Pulsación larga en navegación (6 dic 2026): el temporizador se
  // arma en pointerdown y se cancela al soltar, mover el dedo fuera
  // o cancelar el gesto. Si dispara, alterna el norte arriba y el
  // click que sigue al soltar se traga (longPressedRef) para no
  // recentrar y devolver el giro en el acto, que lo desharía.
  // Fuera de navegación no hay pulsación larga: el tap alterna la
  // brújula del teléfono como siempre. El teclado no dispara
  // pointerdown, así que Enter/Espacio siguen haciendo el tap
  // (recentrar + giro); el norte arriba por teclado se entra con el
  // mismo botón solo si ya está activo se sale con un tap.
  // MAPA-N10 (tanda 2): un tap lento (>600 ms) sin moverse disparaba
  // el norte arriba sin querer y ni siquiera recentraba. Ahora el
  // temporizador se cancela si el dedo se mueve más de 10 px
  // (handlePointerMove) y, al disparar, ADEMÁS recentra el mapa
  // (onRecenter con keepNorthUp, para no deshacer el toggle): el
  // tap lento hace al menos lo que el usuario quería — recentrar.
  const longPressTimerRef = useRef(null);
  const longPressedRef = useRef(false);
  const pressStartRef = useRef(null);
  const clearLongPressTimer = useCallback(() => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);
  useEffect(() => clearLongPressTimer, [clearLongPressTimer]);
  const handlePointerDown = useCallback((e) => {
    if (!navModeRef.current || !onToggleNorthUp || !canRotateRef.current) return;
    clearLongPressTimer();
    if (e && Number.isFinite(e.clientX) && Number.isFinite(e.clientY)) {
      pressStartRef.current = { x: e.clientX, y: e.clientY };
    } else {
      pressStartRef.current = null;
    }
    longPressTimerRef.current = setTimeout(() => {
      longPressTimerRef.current = null;
      longPressedRef.current = true;
      onToggleNorthUp();
      onRecenter?.({ keepNorthUp: true });
    }, NAV_COMPASS_LONG_PRESS_MS);
  }, [clearLongPressTimer, onToggleNorthUp, onRecenter]);
  const handlePointerMove = useCallback((e) => {
    const start = pressStartRef.current;
    if (!start || !longPressTimerRef.current) return;
    if (!Number.isFinite(e?.clientX) || !Number.isFinite(e?.clientY)) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (dx * dx + dy * dy > NAV_COMPASS_LONG_PRESS_MOVE_PX * NAV_COMPASS_LONG_PRESS_MOVE_PX) {
      clearLongPressTimer();
    }
  }, [clearLongPressTimer]);
  const updateHeading = useCallback(heading => {
    // En navegación la orientación del teléfono NO mueve el cono: lo
    // mueve el rumbo del GPS (efecto de abajo). Si no, con el teléfono
    // girado en la mano el cono marcaba un lado y la flecha azul otro.
    if (navModeRef.current) return;
    bearing.current = heading;
    overlay.current?.updateHeading(heading);
  }, []);
  const { status, enabled, toggle } = useCompass(updateHeading);

  // El click va DESPUÉS de useCompass: el array de dependencias
  // evalúa `toggle` al crear el callback y antes de esta línea
  // estaría en zona muerta temporal (ReferenceError al renderizar).
  // Si la pulsación larga acaba de disparar, se traga el click.
  const handleCompassClick = useCallback((e) => {
    if (longPressedRef.current) {
      longPressedRef.current = false;
      return;
    }
    if (navModeRef.current) onRecenter?.(e);
    else toggle();
  }, [onRecenter, toggle]);

  useEffect(() => {
    if (!map || !hasLocation) return;
    const maps = window.google.maps;
    class DirectionOverlay extends maps.OverlayView {
      constructor() {
        super();
        this.position = new maps.LatLng(location.lat, location.lng);
        this.angle = null;
        this.div = document.createElement('div');
        this.div.className = 'citymap-direction-cone';
        this.div.setAttribute('aria-hidden', 'true');
        this.div.style.cssText = 'position:absolute;width:96px;height:96px;pointer-events:none;transform:translate(-50%,-50%);display:none;';
        this.div.innerHTML = '<svg width="96" height="96" viewBox="0 0 96 96"><defs><linearGradient id="citymap-compass-blue" x1="0" y1="1" x2="0" y2="0"><stop stop-color="#3b82f6" stop-opacity=".45"/><stop offset="1" stop-color="#3b82f6" stop-opacity=".04"/></linearGradient></defs><path d="M48 48 L16 9 Q48 -8 80 9 Z" fill="url(#citymap-compass-blue)"/></svg>';
      }
      onAdd() { this.getPanes().overlayLayer.appendChild(this.div); }
      onRemove() { this.div.remove(); }
      draw() {
        const point = this.getProjection()?.fromLatLngToDivPixel(this.position);
        if (point) { this.div.style.left = `${point.x}px`; this.div.style.top = `${point.y}px`; }
      }
      updateHeading(heading) {
        this.div.style.display = heading === null ? 'none' : 'block';
        if (heading === null) { this.angle = null; return; }
        const target = heading - (map.getHeading?.() || 0);
        this.angle = this.angle === null ? target : this.angle + headingDelta(this.angle, target);
        this.div.firstElementChild.style.transform = `rotate(${this.angle}deg)`;
      }
    }
    const cone = new DirectionOverlay();
    overlay.current = cone;
    cone.setMap(map);
    cone.updateHeading(navModeRef.current ? (headingRef.current ?? null) : bearing.current);
    const headingListener = map.addListener('heading_changed', () => cone.updateHeading(bearing.current));
    return () => { headingListener.remove(); cone.setMap(null); overlay.current = null; };
    // Position is updated separately so GPS changes never recreate the cone.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, hasLocation]);

  // Una sola fuente de verdad para el rumbo en navegación (30 nov
  // 2026, revisión de la sección): el rumbo del GPS (`heading`) mueve
  // el cono, la aguja de la brújula y la flecha azul con la misma
  // convención (0° = norte, sentido horario). Antes el cono seguía la
  // orientación del teléfono (useCompass) y la flecha el rumbo del
  // GPS: con el teléfono girado en la mano marcaban lados distintos
  // (eso era la captura de Jonathan). Sin rumbo válido el cono se
  // esconde y la aguja queda en norte. Al salir de navegación el cono
  // se esconde y la orientación del teléfono lo vuelve a mover si la
  // brújula está activada.
  useEffect(() => {
    if (!navMode) {
      overlay.current?.updateHeading(null);
      return;
    }
    bearing.current = heading ?? null;
    overlay.current?.updateHeading(heading ?? null);
  }, [navMode, heading]);

  useEffect(() => {
    if (overlay.current && hasLocation) {
      overlay.current.position = new window.google.maps.LatLng(location.lat, location.lng);
      overlay.current.draw();
    }
  }, [hasLocation, location?.lat, location?.lng]);

  return <>
    <style>{`.citymap-direction-cone svg{transition:transform 160ms linear;transform-origin:48px 48px}@media(prefers-reduced-motion:reduce){.citymap-direction-cone svg{transition:none}}`}</style>
    {messages[status] && <div role="status" style={{ position: 'absolute', right: 66, bottom, maxWidth: 'min(260px, calc(100% - 85px))', padding: '10px 12px', background: '#fff', color: '#3F3F46', borderRadius: 12, fontSize: 12, lineHeight: 1.4, boxShadow: '0 3px 16px #0002', zIndex: 10 }}>{messages[status]}</div>}
    {/* La subida al aparecer la barra de ruta va por transform, no
        animando `bottom` (14 dic 2026, parpadeo de botones blancos al
        seleccionar un pin): bottom es layout + repintado de sombra
        por frame sobre el canvas WebGL; transform es compositor. La
        prop `bottom` sigue siendo el destino (82 o 152). */}
    <button type="button" onClick={handleCompassClick} onPointerDown={handlePointerDown} onPointerMove={handlePointerMove} onPointerUp={clearLongPressTimer} onPointerLeave={clearLongPressTimer} onPointerCancel={clearLongPressTimer} onContextMenu={navMode ? (e) => e.preventDefault() : undefined} disabled={navMode ? !hasLocation : (status === 'requesting' || !hasLocation)}
      aria-label={navMode ? (northUpActive ? t('mapa_brujula_volver_giro', 'Volver al mapa girado al rumbo') : canRotate ? t('mapa_brujula_centrar_giro', 'Centrar en mi ubicación y girar el mapa con el rumbo. Mantén pulsado para norte arriba.') : t('mapa_brujula_centrar', 'Centrar en mi ubicación')) : (enabled ? t('mapa_brujula_desactivar', 'Desactivar brújula') : t('mapa_brujula_activar', 'Activar brújula'))} aria-pressed={navMode ? undefined : enabled}
      title={navMode ? (northUpActive ? t('mapa_brujula_norte_arriba', 'Norte arriba. Mantén pulsado para volver al mapa girado.') : canRotate ? t('mapa_brujula_centrar_giro', 'Centrar en mi ubicación y girar el mapa con el rumbo. Mantén pulsado para norte arriba.') : t('mapa_brujula_centrar', 'Centrar en mi ubicación')) : (!hasLocation ? t('mapa_brujula_activa_ubicacion', 'Activa tu ubicación para usar la brújula') : enabled ? t('mapa_brujula_desactivar', 'Desactivar brújula') : t('mapa_brujula_activar', 'Activar brújula'))}
      style={{ position: 'absolute', right: 14, bottom: 82, transform: `translateY(${82 - bottom}px)`, width: 42, height: 42, display: 'flex', alignItems: 'center', justifyContent: 'center', background: (enabled && !navMode) || northUpActive ? '#eff6ff' : 'rgba(255,255,255,.95)', border: `1px solid ${(enabled && !navMode) || northUpActive ? '#93c5fd' : 'rgba(0,0,0,.08)'}`, borderRadius: 14, boxShadow: '0 4px 16px #0002', color: (enabled && !navMode) || northUpActive ? '#2563eb' : '#1f2937', opacity: hasLocation ? 1 : .5, cursor: hasLocation ? 'pointer' : 'default', zIndex: 10, willChange: 'transform', transition: 'transform 0.3s ease', WebkitTouchCallout: navMode ? 'none' : undefined, userSelect: 'none', touchAction: navMode ? 'manipulation' : undefined }}>
      {/* Insignia «N» con norte arriba (6 dic 2026): el fondo azul
          solo no se notaba (la captura de Jonathan). */}
      {northUpActive && (<span aria-hidden="true" style={{ position: 'absolute', top: -6, right: -6, width: 18, height: 18, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#2563eb', color: '#fff', fontSize: 11, fontWeight: 800, lineHeight: 1, borderRadius: '50%', border: '2px solid #fff', boxShadow: '0 1px 4px #0003' }}>N</span>)}
      {/* La aguja marca el norte en pantalla (30 nov 2026, mapa que
          gira en navegación): con el mapa girado al rumbo H, el norte
          queda a -H (el mapa gira en sentido horario con el rumbo, así
          que el norte se mueve en sentido contrario en pantalla); con
          norte arriba (o mapa raster, sin giro) el norte queda arriba
          y la aguja no gira. La flecha azul y el cono ya apuntan hacia
          donde vas; la aguja no es otro rumbo, es el norte. El giro
          -45° del rombo lo deja en el norte en reposo (su eje largo va
          de (8.5,15.5) a (15.5,8.5), 45°): sin él marcaba 45° de más. */}
      <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" style={navMode ? { transform: `rotate(${-mapHeading}deg)`, transition: 'transform 160ms linear' } : undefined}><circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.5"/><g transform="rotate(-45 12 12)"><path d="m15.5 8.5-2 5-5 2 2-5Z" fill="currentColor"/></g><path d="M12 1v2" stroke="currentColor" strokeWidth="1.5"/></svg>
    </button>
    <span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)' }} role="status">{status === 'active' ? t('mapa_brujula_activa', 'Brújula activa. El cono azul indica hacia dónde apunta tu teléfono.') : ''}</span>
  </>;
}
