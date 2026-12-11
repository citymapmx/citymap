// Una sola pantalla de carga del menú (hallazgo #2, nov 2026).
//
// Antes había dos esqueletos en secuencia: el del negocio en MenuView
// (mientras cargaba el negocio) y «Cargando menú…» en BusinessStore
// (mientras cargaban las categorías). Ahora MenuView muestra ESTA
// pantalla mientras cargan negocio y categorías, y BusinessStore la
// reutiliza cuando carga solo (ficha del negocio).
//
// Es la misma pantalla todo el tiempo: fondo con el tema del negocio
// (degradado) cuando ya se conoce, logo + nombre + «Cargando menú…»
// y barras con el color del tema atenuado (diseño de la PR #306). Sin
// negocio todavía, la misma pantalla en neutro (círculo y nombre como
// huecos): el contenido se rellena en la misma pantalla, no aparece
// un segundo esqueleto distinto.

import { resolveMenuTheme, menuHexAlpha } from '../../lib/menuColorStyles.js';
import OptimizedImage from '../ui/OptimizedImage.jsx';

export default function MenuLoadingScreen({ business = null, storeLabel = 'menú', dark = false }) {
  const menuTheme = resolveMenuTheme(business);
  // El menú público NUNCA va en modo oscuro sin estilo (nov 2026):
  // sin tema, siempre claro aunque la app esté en oscuro.
  const effectiveDark = menuTheme ? dark : false;
  const loadBg = menuTheme ? menuTheme.background : (effectiveDark ? '#18181B' : '#FFFFFF');
  const loadText = menuTheme ? menuTheme.text : (effectiveDark ? '#FAFAFA' : '#18181B');
  const loadSub = menuTheme ? menuHexAlpha(menuTheme.text, 'B3') : (effectiveDark ? '#A1A1AA' : '#71717A');
  const loadBar = menuTheme ? menuHexAlpha(menuTheme.text, '26') : (effectiveDark ? '#232326' : '#F4F4F5');
  const hasLogo = !!(business?.logo_url || business?.logo);

  return (
    <div role="status" aria-label={`Cargando productos del ${storeLabel}`} style={{ minHeight: '100dvh', background: loadBg, color: loadSub, padding: '32px 20px', boxSizing: 'border-box' }}>
      <style>{`@keyframes menuSkeletonPulse { 0%,100% { opacity: 1; } 50% { opacity: 0.55; } }`}</style>
      {hasLogo ? (
        <div style={{ width: 72, height: 72, borderRadius: '50%', background: '#FFFFFF', overflow: 'hidden', margin: '8px auto 16px', boxShadow: '0 4px 12px rgba(0,0,0,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {/* El logo llena el círculo (cover) SIN padding y con zoom
              1.12 (verificado en la #306 con los dos logos reales):
              sin zoom el emblema llega al 86% del círculo; con 1.12
              llega al borde, recortando los textos diagonales de
              Carrito La Paz y las esquinas negras de KAVA. Igual que
              el logo del encabezado del menú. Con prioridad (hallazgo
              #7): es lo primero que se ve al abrir el menú. */}
          <OptimizedImage src={business.logo_url || business.logo} widthRequest={200} heightRequest={200} priority style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'translateZ(0) scale(1.12)' }} alt={business.name} />
        </div>
      ) : (
        <div aria-hidden="true" style={{ width: 72, height: 72, borderRadius: '50%', background: loadBar, margin: '8px auto 16px', animation: 'menuSkeletonPulse 1.4s ease-in-out infinite' }} />
      )}
      {business?.name ? (
        <p style={{ fontSize: 20, fontWeight: 800, margin: '0 0 4px', color: loadText, textAlign: 'center' }}>{business.name}</p>
      ) : (
        <div aria-hidden="true" style={{ width: '60%', height: 24, background: loadBar, borderRadius: 8, margin: '0 auto 4px', animation: 'menuSkeletonPulse 1.4s ease-in-out infinite' }} />
      )}
      <p style={{ fontSize: 14, margin: '0 0 24px', textAlign: 'center' }}>Cargando {storeLabel}…</p>
      {/* Esqueleto con forma de menú (opción A, dic 2026, elegida por
          Jonathan): en vez de 3 cuadros grises, títulos de categoría
          + filas de platillo (nombre, descripción, precio) con las
          mismas medidas del menú real (BusinessStore, vista lista):
          título 21 px, nombre 17 px, descripción 15 px, precio 18 px.
          Las barras usan el color del tema atenuado (loadBar) con el
          pulso de siempre; sin foto ni animación de logo. El logo y el
          nombre de arriba no cambian. */}
      {[0, 1].map((cat) => (
        <div key={cat} aria-hidden="true" style={{ marginBottom: 24 }}>
          <div style={{ height: 21, width: cat === 0 ? '46%' : '38%', background: loadBar, borderRadius: 6, marginBottom: 12, animation: 'menuSkeletonPulse 1.4s ease-in-out infinite' }} />
          <div style={{ borderRadius: 20, border: menuTheme ? `1px solid ${menuHexAlpha(menuTheme.text, '33')}` : `1px solid ${effectiveDark ? '#3F3F46' : '#F3F4F6'}`, background: menuTheme ? 'transparent' : (effectiveDark ? '#232326' : '#FFFFFF'), overflow: 'hidden' }}>
            {[0, 1, 2].map((row) => (
              <div key={row} style={{ padding: '12px 16px', borderBottom: row < 2 ? `1px solid ${menuTheme ? menuHexAlpha(menuTheme.text, '14') : (effectiveDark ? '#3F3F46' : '#F3F4F6')}` : 'none' }}>
                <div style={{ height: 17, width: `${[62, 48, 70][row]}%`, background: loadBar, borderRadius: 4, animation: 'menuSkeletonPulse 1.4s ease-in-out infinite' }} />
                <div style={{ height: 15, width: '88%', background: loadBar, borderRadius: 4, marginTop: 6, animation: 'menuSkeletonPulse 1.4s ease-in-out infinite' }} />
                <div style={{ height: 18, width: 56, background: loadBar, borderRadius: 4, marginTop: 8, animation: 'menuSkeletonPulse 1.4s ease-in-out infinite' }} />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// Skeleton de UNA sección del menú (S7, ficha lenta): las mismas filas
// de 84 px de la pantalla de carga, con el título de la categoría y la
// altura reservada, para que al cargar los productos por categoría la
// sección no brinque: el skeleton ocupa lo mismo que ~3 productos y se
// sustituye por el contenido real sin mover el resto de la página.
// Sin logo ni fondo de pantalla completa: vive dentro del menú.
export function MenuSectionSkeleton({ title = null, dark = false }) {
  const bar = dark ? '#232326' : '#F4F4F5';
  return (
    <div role="status" aria-label={title ? `Cargando ${title}…` : 'Cargando productos…'} style={{ marginBottom: 24 }}>
      <style>{`@keyframes menuSkeletonPulse { 0%,100% { opacity: 1; } 50% { opacity: 0.55; } }`}</style>
      {title && (
        <div style={{ margin: '0 16px 12px 16px', display: 'flex', alignItems: 'center' }}>
          <h3 style={{ fontSize: 21, fontWeight: 800, color: dark ? '#F87171' : '#EF4444', margin: 0, letterSpacing: '-0.5px', textTransform: 'uppercase' }}>{title}</h3>
        </div>
      )}
      {[1, 2, 3].map((row) => (
        <div key={row} aria-hidden="true" style={{ height: 84, borderRadius: 14, margin: '0 16px 12px 16px', background: bar, animation: 'menuSkeletonPulse 1.4s ease-in-out infinite' }} />
      ))}
    </div>
  );
}
