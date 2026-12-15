import { Suspense, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import ErrorBoundary from '../components/ErrorBoundary.jsx';
import ThreeDots from '../components/ui/ThreeDots.jsx';
import { lazyWithTimeout } from '../lib/lazyWithTimeout.js';
import { useTranslation } from '../hooks/useTranslation.js';
import { useDataStore } from '../store/useDataStore.js';
import { canReceivePanelOrders } from '../lib/menuOrders.js';
import { resolveOwnerPanelBiz } from '../lib/ownerPanelLink.js';

// Enlace directo propio por negocio a su Panel de administración
// (15 dic 2026, Jonathan): citymap.mx/<slug>/panel, ruta corta sin
// prefijo de ciudad. Solo el dueño puede entrar: el negocio se
// resuelve únicamente entre los negocios del usuario en sesión
// (myBizList) y exigiendo ser el dueño; sin sesión se pide iniciar
// sesión y a quien no es el dueño no se le muestra ningún dato.
// La RLS de menu_orders sigue limitando la lectura en la base.
const OwnerOrdersPanel = lazyWithTimeout(() => import('../components/owner/OwnerOrdersPanel.jsx'));

export default function OwnerPanelView({ T, dark, user, authChecked, myBizList, setShowAuth, toast$, navigate }) {
  const { t } = useTranslation();
  const { slug } = useParams();
  const loadMyBiz = useDataStore((s) => s.loadMyBiz);
  const [bizListLoaded, setBizListLoaded] = useState(false);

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

  const biz = resolveOwnerPanelBiz(myBizList, slug, user?.id);
  const loading = !authChecked || (Boolean(user) && !biz && !bizListLoaded);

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

  if (loading) {
    return shell(<ThreeDots />);
  }

  if (!user) {
    return shell(
      <div style={{ maxWidth: 360, textAlign: 'center' }}>
        <div style={{ fontSize: 22, fontWeight: 900, color: T.text, marginBottom: 8 }}>
          {t('pedidos_panel_administracion', 'Panel de administración')}
        </div>
        <p style={{ fontSize: 15, color: T.sub, lineHeight: 1.5, margin: '0 0 20px' }}>
          {t('pedidos_panel_solo_dueno', 'Este panel es solo para el dueño del negocio. Inicia sesión con la cuenta del dueño para entrar.')}
        </p>
        <button
          type="button"
          onClick={() => setShowAuth?.(true)}
          style={{
            background: '#16A34A', color: '#fff', border: 'none', borderRadius: 14,
            padding: '14px 28px', fontSize: 16, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit',
          }}
        >
          {t('iniciar_sesion', 'Iniciar sesión')}
        </button>
      </div>,
    );
  }

  if (!biz || !canReceivePanelOrders(biz)) {
    return shell(
      <div style={{ maxWidth: 360, textAlign: 'center' }}>
        <div style={{ fontSize: 22, fontWeight: 900, color: T.text, marginBottom: 8 }}>
          {t('pedidos_panel_administracion', 'Panel de administración')}
        </div>
        <p style={{ fontSize: 15, color: T.sub, lineHeight: 1.5, margin: '0 0 20px' }}>
          {t('pedidos_panel_sin_acceso', 'Tu cuenta no es la dueña de este negocio, así que no puedes ver su panel.')}
        </p>
        <button
          type="button"
          onClick={() => navigate?.('/cuenta')}
          style={{
            background: T.text, color: T.bg, border: 'none', borderRadius: 14,
            padding: '14px 28px', fontSize: 16, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit',
          }}
        >
          {t('mi_perfil', 'Mi Perfil')}
        </button>
      </div>,
    );
  }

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
            onClose={() => navigate?.('/cuenta')}
          />
        </Suspense>
      </ErrorBoundary>
    </>
  );
}
