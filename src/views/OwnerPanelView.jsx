import { Suspense, useEffect, useRef, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import ErrorBoundary from '../components/ErrorBoundary.jsx';
import ThreeDots from '../components/ui/ThreeDots.jsx';
import { lazyWithTimeout } from '../lib/lazyWithTimeout.js';
import { useTranslation } from '../hooks/useTranslation.js';
import { useDataStore } from '../store/useDataStore.js';
import { myPanelState } from '../lib/ownerPanelLink.js';

// Enlace general al Panel de administración (15 dic 2026, Jonathan):
// citymap.mx/mipanel abre el panel del negocio del usuario en sesión
// solo si tiene un negocio registrado con plan que recibe pedidos;
// con varios, primero elige. Sin sesión se pide iniciar sesión y con
// sesión sin negocio no se muestra ningún dato. Reemplaza la ruta
// por negocio /<slug>/panel de la #773 (redirige aquí). La RLS de
// menu_orders sigue limitando la lectura en la base.
const OwnerOrdersPanel = lazyWithTimeout(() => import('../components/owner/OwnerOrdersPanel.jsx'));

export default function OwnerPanelView({ T, dark, user, authChecked, myBizList, setShowAuth, setShowAddBiz, toast$, navigate }) {
  const { t } = useTranslation();
  const loadMyBiz = useDataStore((s) => s.loadMyBiz);
  const [bizListLoaded, setBizListLoaded] = useState(false);
  const [selectedBizId, setSelectedBizId] = useState(null);
  const loginAutoOpenedRef = useRef(false);

  // Enlace externo sin sesión (15 dic 2026, Jonathan): se abre la
  // pantalla de iniciar sesión sobre /mipanel, sin salir de la ruta.
  // Al iniciar sesión el modal se cierra y esta misma vista carga
  // sus negocios y abre su panel: no se pierde el destino. Si cierra
  // el modal, queda la pantalla con el botón para reabrirlo.
  useEffect(() => {
    if (!authChecked || user || loginAutoOpenedRef.current) return;
    loginAutoOpenedRef.current = true;
    setShowAuth?.(true);
  }, [authChecked, user, setShowAuth]);

  // En enlace frío mis negocios pueden no estar cargados todavía:
  // se piden antes de decidir, para no negarle el panel al dueño.
  useEffect(() => {
    if (!user) { setBizListLoaded(false); return undefined; }
    let alive = true;
    setBizListLoaded(false);
    Promise.resolve(loadMyBiz(user.id))
      .catch(() => {})
      .finally(() => { if (alive) setBizListLoaded(true); });
    return () => { alive = false; };
  }, [user, loadMyBiz]);

  const state = myPanelState(myBizList, user?.id, selectedBizId);
  const loading = !authChecked || (Boolean(user) && state.status !== 'listo' && !bizListLoaded);

  const shell = (children) => (
    <div style={{
      minHeight: '100vh', background: dark ? '#18181B' : '#F4F4F5',
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24,
    }}>
      <Helmet>
        <title>{t('pedidos_panel_administracion', 'Panel de administración')} — CityMap</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      {children}
    </div>
  );

  const message = (text, buttonLabel, onClick) => shell(
    <div style={{ maxWidth: 360, textAlign: 'center' }}>
      <div style={{
          fontSize: 'clamp(15px, 5.4vw, 22px)', fontWeight: 900, color: T.text,
          marginBottom: 8, whiteSpace: 'nowrap',
        }}
        >
        {t('pedidos_panel_administracion', 'Panel de administración')}
      </div>
      <p style={{ fontSize: 15, color: T.sub, lineHeight: 1.5, margin: '0 0 20px' }}>
        {text}
      </p>
      <button
        type="button"
        onClick={onClick}
        style={{
          background: '#16A34A', color: '#fff', border: 'none', borderRadius: 14,
          padding: '14px 28px', fontSize: 16, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit',
        }}
      >
        {buttonLabel}
      </button>
    </div>,
  );

  if (loading) {
    return shell(<ThreeDots />);
  }

  if (state.status === 'sin_sesion') {
    return message(
      t('pedidos_panel_solo_dueno', 'Este panel es solo para quien tiene un negocio registrado en CityMap. Inicia sesión con la cuenta dueña de tu negocio para entrar.'),
      t('iniciar_sesion', 'Iniciar sesión'),
      () => setShowAuth?.(true),
    );
  }

  if (state.status === 'sin_negocio') {
    // Con sesión pero sin negocio registrado: mensaje claro y acción
    // al flujo existente de registrar negocio (AddBizModal sobre
    // /mipanel; al terminar, esta vista reevalúa y abre el panel si
    // el negocio quedó aprobado con plan que recibe pedidos).
    return message(
      t('pedidos_panel_sin_acceso', 'Tu cuenta aún no tiene un negocio registrado, así que no hay panel que mostrar. Registra tu negocio o inicia sesión con la cuenta dueña.'),
      t('pedidos_panel_registrar_negocio', 'Registrar mi negocio'),
      () => (setShowAddBiz ? setShowAddBiz(true) : navigate?.('/negocios')),
    );
  }

  if (state.status === 'sin_plan') {
    return message(
      t('pedidos_panel_sin_plan', 'Tu negocio todavía no tiene activo el Panel de administración. Cuando esté aprobado y con un plan que reciba pedidos, entrarás desde aquí.'),
      t('mi_perfil', 'Mi Perfil'),
      () => navigate?.('/cuenta'),
    );
  }

  if (state.status === 'elegir') {
    return shell(
      <div style={{ maxWidth: 360, width: '100%', textAlign: 'center' }}>
        <div style={{
          fontSize: 'clamp(15px, 5.4vw, 22px)', fontWeight: 900, color: T.text,
          marginBottom: 8, whiteSpace: 'nowrap',
        }}
        >
          {t('pedidos_panel_administracion', 'Panel de administración')}
        </div>
        <p style={{ fontSize: 15, color: T.sub, lineHeight: 1.5, margin: '0 0 20px' }}>
          {t('pedidos_panel_elegir_negocio', 'Elige tu negocio')}
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {state.options.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => setSelectedBizId(b.id)}
              style={{
                background: T.white, color: T.text, border: `1px solid ${T.border}`,
                borderRadius: 14, padding: '16px 20px', fontSize: 16, fontWeight: 800,
                cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left',
              }}
            >
              {b.name}
            </button>
          ))}
        </div>
      </div>,
    );
  }

  const biz = state.biz;
  return (
    <>
      <Helmet>
        <title>{t('pedidos_panel_administracion', 'Panel de administración')} — {biz.name}</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      <ErrorBoundary autoRetry={false}>
        <Suspense fallback={shell(<ThreeDots />)}>
          <OwnerOrdersPanel
            key={biz.id}
            biz={biz}
            T={T}
            dark={dark}
            toast$={toast$}
            initialTab="pedidos"
            onClose={() => {
              // Con varios negocios, volver regresa al selector;
              // con uno solo, a Mi Perfil como siempre.
              if (state.options.length > 1) setSelectedBizId(null);
              else navigate?.('/cuenta');
            }}
          />
        </Suspense>
      </ErrorBoundary>
    </>
  );
}
