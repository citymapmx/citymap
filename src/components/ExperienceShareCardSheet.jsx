// Hoja para compartir el artículo / experiencia como imagen: la misma
// hoja centrada de la tarjeta de eventos (PR #152) y de negocios
// (PR #147) — tarjeta con las 4 esquinas redondeadas, entrada con
// scale-in-center, vista previa chica y botones en flujo normal al
// final — con la tarjeta del artículo en 2 estilos: «Foto completa»
// (EXACTAMENTE como la propuesta 2 de la demo, corrección de Jonathan
// 10 Nov ~10:54: sin el segundo estilo ni selector de estilo) y «Grid»
// (demo `propuestas-de-tarjetas-con-grid`, 10 nov 2026: 1 foto grande
// arriba y 2 chicas abajo, sobre fondo blanco). El selector de estilo
// (chevrones + puntos) solo aparece cuando el tour tiene 2 o más fotos
// en su galería; si no, la hoja ofrece solo «Foto completa» (sin
// selector). En 3 formatos: Historia IG 1080×1920, Post IG 1080×1080
// y Horizontal IG 1080×566 (el tamaño oficial de Instagram para post
// horizontal). Al presionar Compartir se genera un PNG con la foto y
// los datos del artículo, listo para Instagram/Facebook. El «Compartir
// enlace» de abajo conserva el comportamiento anterior (compartir la
// liga del artículo).
// En web NO se puede publicar directo a Instagram: la hoja comparte la
// imagen con el menú del sistema o la descarga, nunca promete publicarla.
// Sin foto la tarjeta sale con el bloque de la inicial, nunca rota.
import React, { useState } from 'react';
import { useDataStore } from '../store/useDataStore.js';
import { useUIStore } from '../store/useUIStore.js';
import ExperienceShareCardTemplate from './ExperienceShareCardTemplate.jsx';
import {
  canShareImageFiles,
  isPhotoFetchable,
  shareOrDownloadPng,
} from '../lib/shareCard.js';
import {
  EXPERIENCE_SHARE_CARD_FORMAT_LIST,
  buildExperienceShareCardData,
  experienceShareCardFileName,
  experienceShareCardStyleList,
  exportExperienceShareCardPng,
} from '../lib/experienceShareCard.js';
import { currencyForCity } from '../lib/domain.js';

const PREVIEW_W = 200;

// La tarjeta es compacta a propósito (igual que la de negocios, PR
// #144): vista previa chica y espacios apretados para que en cualquier
// teléfono se vean la vista previa y los dos botones sin tener que
// bajar. Si aparece un aviso (foto sin cargar o error) o la pantalla es
// muy chica, TODO el panel hace scroll como una unidad (sin pie sticky:
// los botones nunca quedan en medio de la vista previa).

export default function ExperienceShareCardSheet({ experience, onClose, onShareLink }) {
  const dark = useUIStore((s) => s.dark);
  const toast$ = useUIStore((s) => s.toast$);
  const cities = useDataStore((s) => s.cities);
  const [formatId, setFormatId] = useState('story');
  const [styleId, setStyleId] = useState('foto');
  const [status, setStatus] = useState('idle'); // idle | generating | error
  const [error, setError] = useState('');
  const [photoFailed, setPhotoFailed] = useState(false);

  const format =
    EXPERIENCE_SHARE_CARD_FORMAT_LIST.find((f) => f.id === formatId) ||
    EXPERIENCE_SHARE_CARD_FORMAT_LIST[0];
  const expCitySlug = String(experience?.city_slug || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)[0] || '';
  const cityName =
    cities.find((c) => c.slug === expCitySlug)?.name ||
    expCitySlug.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  // Moneda del precio según la ciudad (USD fuera de México, MXN en
  // México — regla 19 Nov 2026).
  const data = buildExperienceShareCardData(experience, { cityName, currency: currencyForCity(expCitySlug, cities) });
  // Sin foto, la tarjeta sale sin esa parte (nunca rota): el fallo de
  // carga quita el dato y la geometría se recalcula sin él. En el Grid,
  // una foto que falla quita TODAS las fotos del grid (igual que la foto
  // única en «Foto completa»): las celdas salen con el bloque de la
  // inicial, nunca rotas.
  let exportData = data;
  if (photoFailed) {
    exportData = { ...exportData, photoUrl: null, photoUrls: [] };
  }
  // Estilos de la tarjeta: «Foto completa» siempre y «Grid» solo cuando
  // el tour tiene 2 o más fotos en su galería (demo
  // `propuestas-de-tarjetas-con-grid`). Con 1 foto o sin fotos, la hoja
  // ofrece solo «Foto completa» (sin selector).
  const availableStyles = experienceShareCardStyleList(data?.photoUrls?.length || 0);
  const styleIndex = Math.max(
    0,
    availableStyles.findIndex((s) => s.id === styleId),
  );
  const styleCount = availableStyles.length;
  const goStyle = (delta) => {
    const next = (styleIndex + delta + styleCount) % styleCount;
    setStyleId(availableStyles[next].id);
  };
  const goToStyle = (index) => {
    if (index === styleIndex) return;
    setStyleId(availableStyles[index].id);
  };

  const onExport = async () => {
    if (status === 'generating') return;
    setError('');
    setStatus('generating');
    try {
      // Si la foto no se puede leer con CORS, la tarjeta sale sin foto
      // (nunca rota): se quita y se exporta el resto.
      let dataToExport = exportData;
      if (exportData.photoUrl) {
        const ok = await isPhotoFetchable(exportData.photoUrl);
        if (!ok) {
          setPhotoFailed(true);
          dataToExport = { ...exportData, photoUrl: null, photoUrls: [] };
        }
      }
      // Las fotos del Grid: si UNA no se puede leer, salen todas (igual
      // que la foto única de arriba): las celdas salen con el bloque de
      // la inicial, nunca rotas.
      if (dataToExport.photoUrls?.length) {
        const checks = await Promise.all(
          dataToExport.photoUrls.map((u) => isPhotoFetchable(u)),
        );
        if (checks.some((ok) => !ok)) {
          setPhotoFailed(true);
          dataToExport = { ...dataToExport, photoUrl: null, photoUrls: [] };
        }
      }
      // La imagen se dibuja directo en canvas (PR #143): lo que se
      // descarga es lo mismo que la vista previa, nunca en blanco.
      // El PNG es del estilo elegido en la hoja («Foto completa» o
      // «Grid»).
      const blob = await exportExperienceShareCardPng(dataToExport, format, styleId);
      const how = await shareOrDownloadPng(blob, experienceShareCardFileName(experience));
      toast$(how === 'shared' ? 'Imagen lista para compartir' : 'Imagen descargada');
      setStatus('idle');
      onClose();
    } catch (e) {
      // El usuario cerró el menú de compartir: no es un error.
      if (e?.name === 'AbortError') {
        setStatus('idle');
        return;
      }
      setStatus('error');
      setError('No se pudo crear la imagen. Revisa tu conexión e inténtalo de nuevo.');
    }
  };

  const previewScale = PREVIEW_W / format.width;
  const previewH = Math.round(format.height * previewScale);
  const shareLabel = canShareImageFiles() ? 'Compartir imagen' : 'Descargar imagen';

  return (
    <div
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100000,
        background: 'rgba(0,0,0,0.6)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '0 16px',
        boxSizing: 'border-box',
      }}
    >
      <div
        className="scale-in-center"
        onClick={(e) => e.stopPropagation()}
        style={{
          background: dark ? '#27272A' : '#FFFFFF',
          width: 'calc(100vw - 32px)',
          maxWidth: 460,
          borderRadius: 24,
          padding: '12px 16px calc(10px + env(safe-area-inset-bottom, 0px))',
          boxShadow: '0 24px 48px rgba(0,0,0,0.2)',
          maxHeight: '92dvh',
          overflowY: 'auto',
          boxSizing: 'border-box',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 0,
          }}
        >
          <h2
            style={{
              margin: 0,
              fontSize: 18,
              fontWeight: 800,
              color: dark ? '#FAFAFA' : '#18181B',
            }}
          >
            Compartir
          </h2>
          <button
            aria-label="Cerrar"
            onClick={onClose}
            className="press"
            style={{
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              fontSize: 22,
              lineHeight: 1,
              color: dark ? '#A1A1AA' : '#71717A',
              padding: 4,
            }}
          >
            ×
          </button>
        </div>

        <div style={{ display: 'flex', gap: 8, marginBottom: 8, marginTop: 10 }}>
          {EXPERIENCE_SHARE_CARD_FORMAT_LIST.map((f) => (
            <button
              key={f.id}
              onClick={() => setFormatId(f.id)}
              className="press"
              style={{
                flex: 1,
                padding: '8px',
                borderRadius: 14,
                border: `1.5px solid ${formatId === f.id ? '#000000' : dark ? '#3F3F46' : '#E4E4E7'}`,
                background: formatId === f.id ? '#000000' : 'transparent',
                color: formatId === f.id ? '#FFFFFF' : dark ? '#FAFAFA' : '#18181B',
                cursor: 'pointer',
                fontFamily: 'inherit',
              }}
            >
              <div style={{ fontSize: 14, fontWeight: 800 }}>{f.label}</div>
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  color: formatId === f.id ? 'rgba(255,255,255,0.7)' : dark ? '#A1A1AA' : '#71717A',
                  marginTop: 2,
                }}
              >
                {f.width} × {f.height}
              </div>
            </button>
          ))}
        </div>

        {/* Selector de estilo (como el de negocios, PR #155): chevrones
            ‹ › a los lados de la vista previa y puntos debajo indicando
            cuántas hay. Con 1 solo estilo («Foto completa», sin fotos
            suficientes para el Grid) no hay selector: solo la vista
            previa. El cambio es instantáneo (sin pista deslizante). */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 14,
            marginBottom: 8,
          }}
        >
          {styleCount > 1 ? (
            <button
              aria-label="Estilo anterior"
              onClick={() => goStyle(-1)}
              className="press"
              style={{
                background: 'transparent',
                border: 'none',
                cursor: 'pointer',
                fontSize: 26,
                lineHeight: 1,
                color: dark ? '#A1A1AA' : '#71717A',
                padding: '8px 8px',
                fontFamily: 'inherit',
                flexShrink: 0,
              }}
            >
              ‹
            </button>
          ) : null}
          <div
            style={{
              width: PREVIEW_W,
              height: previewH,
              borderRadius: 20,
              overflow: 'hidden',
              boxShadow: '0 10px 30px rgba(0,0,0,0.25)',
              background: '#0B0B0B',
              flexShrink: 0,
            }}
          >
            <div
              style={{
                width: format.width,
                height: format.height,
                transform: `scale(${previewScale})`,
                transformOrigin: 'top left',
              }}
            >
              <ExperienceShareCardTemplate
                data={exportData}
                format={format}
                styleId={styleId}
                onPhotoError={() => setPhotoFailed(true)}
              />
            </div>
          </div>
          {styleCount > 1 ? (
            <button
              aria-label="Estilo siguiente"
              onClick={() => goStyle(1)}
              className="press"
              style={{
                background: 'transparent',
                border: 'none',
                cursor: 'pointer',
                fontSize: 26,
                lineHeight: 1,
                color: dark ? '#A1A1AA' : '#71717A',
                padding: '8px 8px',
                fontFamily: 'inherit',
                flexShrink: 0,
              }}
            >
              ›
            </button>
          ) : null}
        </div>

        {styleCount > 1 ? (
          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              gap: 6,
              marginBottom: 8,
            }}
          >
            {availableStyles.map((s, n) => (
              <button
                key={s.id}
                aria-label={`Estilo ${s.label}`}
                onClick={() => goToStyle(n)}
                style={{
                  width: n === styleIndex ? 16 : 6,
                  height: 6,
                  borderRadius: 3,
                  border: 'none',
                  padding: 0,
                  background: dark ? '#FAFAFA' : '#18181B',
                  opacity: n === styleIndex ? 1 : 0.25,
                  cursor: 'pointer',
                }}
              />
            ))}
          </div>
        ) : null}

        {photoFailed ? (
          <p style={{ margin: '0 0 8px 0', fontSize: 12, color: '#B45309', textAlign: 'center' }}>
            La foto no se pudo cargar: la tarjeta se genera sin foto.
          </p>
        ) : null}
        {status === 'error' && error ? (
          <p style={{ margin: '0 0 8px 0', fontSize: 13, color: '#DC2626', textAlign: 'center' }}>
            {error}
          </p>
        ) : null}

        {/* Botones en flujo normal (PR #147): nada de position sticky
            dentro del panel animado — el pie fijo partía la animación
            en dos y los botones salían a la mitad de la vista previa.
            Si la tarjeta desborda, todo el panel hace scroll junto. */}
        <div
          style={{
            marginTop: 6,
            paddingTop: 10,
            borderTop: `1px solid ${dark ? '#3F3F46' : '#E4E4E7'}`,
          }}
        >
          <button
            onClick={onExport}
            disabled={status === 'generating'}
            className="press"
            style={{
              width: '100%',
              padding: 13,
              background: '#000000',
              color: '#FFFFFF',
              border: 'none',
              borderRadius: 16,
              fontSize: 15,
              fontWeight: 800,
              cursor: status === 'generating' ? 'wait' : 'pointer',
              opacity: status === 'generating' ? 0.7 : 1,
              fontFamily: 'inherit',
            }}
          >
            {status === 'generating' ? 'Creando imagen…' : shareLabel}
          </button>
          <button
            onClick={() => {
              if (onShareLink) onShareLink(experience);
              onClose();
            }}
            className="press"
            style={{
              width: '100%',
              padding: 13,
              marginTop: 8,
              // Resalta como botón de verdad (16 dic 2026,
              // Jonathan), igual que en la hoja de eventos:
              // mismo alto y radio
              // que «Compartir imagen».
              // Color del reproductor de Apple Music (16 dic 2026,
              // Jonathan: «Ponle el color que usamos para el
              // reproductor de imusic»), el mismo #FA2D48 de la
              // tarjeta «Música del artista», con texto blanco.
              background: '#FA2D48',
              color: '#FFFFFF',
              border: 'none',
              borderRadius: 16,
              fontSize: 15,
              fontWeight: 800,
              cursor: 'pointer',
              fontFamily: 'inherit',
            }}
          >
            Compartir enlace
          </button>
        </div>
      </div>
    </div>
  );
}
