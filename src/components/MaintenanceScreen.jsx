import React, { useRef, useState } from 'react';
import { getT } from '../lib/constants.js';
import { setMaintenanceBypass } from '../lib/maintenanceBypass.js';

// Pantalla de mantenimiento a pantalla completa (29 nov 2026: Supabase
// restringido por exceed_egress_quota, 402 en PostgREST y Storage).
// No depende de Supabase ni de la red: solo texto y el logo local del repo
// (/logo-brand.png, servido por Vercel con la app). Se ve bien en modo claro
// y oscuro. Se activa con MAINTENANCE_MODE en src/lib/constants.js.
//
// Acceso de administrador: 5 toques seguidos en el logo revelan el botón
// «Ver el sitio», que guarda la marca local (localStorage) y recarga con
// el sitio normal en ese dispositivo. Es táctil a propósito: en la app
// (Capacitor) no se pueden agregar parámetros a la dirección.
const BYPASS_TAPS = 5;
const BYPASS_WINDOW_MS = 3000;

export default function MaintenanceScreen({ dark }) {
  const T = getT(!!dark);
  const [showAccess, setShowAccess] = useState(false);
  const tapsRef = useRef([]);

  const handleLogoTap = () => {
    const now = Date.now();
    const taps = tapsRef.current.filter((t) => now - t < BYPASS_WINDOW_MS);
    taps.push(now);
    tapsRef.current = taps;
    if (taps.length >= BYPASS_TAPS) setShowAccess(true);
  };

  const handleEnterSite = () => {
    setMaintenanceBypass(true);
    window.location.reload();
  };
  return (
    <div
      style={{
        minHeight: '100dvh',
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 18,
        padding: '24px',
        boxSizing: 'border-box',
        background: T.bg,
        fontFamily: "'DM Sans',system-ui,sans-serif",
        textAlign: 'center',
      }}
    >
      <img
        src="/logo-brand.png"
        alt="CityMap"
        onClick={handleLogoTap}
        style={{
          height: 44,
          width: 'auto',
          maxWidth: '70%',
          objectFit: 'contain',
          filter: dark ? 'brightness(0) invert(1)' : 'brightness(0)',
        }}
      />
      <h1 style={{ margin: 0, fontSize: 28, lineHeight: 1.2, fontWeight: 800, color: T.text }}>
        Estamos en mantenimiento
      </h1>
      <p style={{ margin: 0, fontSize: 16, lineHeight: 1.5, color: T.sub, maxWidth: 320 }}>
        Espera la próxima actualización. Volvemos pronto.
      </p>
      {showAccess && (
        <button
          type="button"
          onClick={handleEnterSite}
          style={{
            marginTop: 6,
            padding: '10px 18px',
            borderRadius: 999,
            border: `1px solid ${T.sub}`,
            background: 'transparent',
            color: T.text,
            fontSize: 14,
            fontWeight: 700,
            cursor: 'pointer',
            fontFamily: "'DM Sans',system-ui,sans-serif",
          }}
        >
          Ver el sitio
        </button>
      )}
      {showAccess && (
        <p style={{ margin: 0, fontSize: 12, lineHeight: 1.4, color: T.sub, maxWidth: 320 }}>
          Solo en este dispositivo. Para volver al mantenimiento usa el botón «Volver a mantenimiento» dentro del sitio.
        </p>
      )}
    </div>
  );
}
