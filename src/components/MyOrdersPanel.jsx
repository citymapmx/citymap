import { useCallback, useEffect, useRef, useState } from 'react';
import Icon from './ui/Icon.jsx';
import { sb } from '../lib/supabase.js';
import { useTranslation } from '../hooks/useTranslation.js';
import { CITY_TZ } from '../lib/constants.js';
import { safeAreaTop } from '../lib/safeArea.js';
import {
  fetchMyOrders,
  formatOrderDateTime,
  formatOrderMoney,
  orderFolioDisplay,
  visibleOrderStatus,
} from '../lib/menuOrders.js';

// «Mis pedidos» del cliente (14 dic 2026, Jonathan): vive en Mi
// Perfil → Mi actividad y muestra los pedidos que hizo con sesión
// iniciada, cada uno con su estado del flujo de cocina (nuevo /
// preparando / listo / entregado / cancelado, el que mueve el
// negocio en su panel).
// Solo lectura: el estado lo cambia el negocio, aquí se refleja.
// Se carga lazy desde AccountView y refresca cada 30 s mientras
// está abierto, igual que el panel del dueño.
const STATUS_STYLE = {
  nuevo: { bg: '#FEF3C7', color: '#92400E', border: '#FDE68A' },
  en_preparacion: { bg: '#DBEAFE', color: '#1D4ED8', border: '#BFDBFE' },
  listo: { bg: '#EDE9FE', color: '#6D28D9', border: '#DDD6FE' },
  entregado: { bg: '#DCFCE7', color: '#166534', border: '#BBF7D0' },
  cancelado: { bg: '#FEE2E2', color: '#991B1B', border: '#FECACA' },
};

export default function MyOrdersPanel({ T, dark = false, onClose }) {
  const { t, lang } = useTranslation();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [expandedOrderId, setExpandedOrderId] = useState(null);
  const aliveRef = useRef(true);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      // Token vigente antes de pedir: con la app abierta horas el JWT
      // vence y la ruta respondería 401 (misma lección que el Admin).
      await sb.ensureFreshSession().catch(() => false);
      const token = sb._token || localStorage.getItem('cg_t');
      const rows = await fetchMyOrders({ token });
      if (!aliveRef.current) return;
      setOrders(rows);
      setLoadError(false);
    } catch {
      if (!aliveRef.current) return;
      if (!silent) setLoadError(true);
    } finally {
      if (aliveRef.current && !silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    aliveRef.current = true;
    load();
    const id = setInterval(() => load({ silent: true }), 30000);
    return () => { aliveRef.current = false; clearInterval(id); };
  }, [load]);

  const statusLabel = (status) => {
    const visible = visibleOrderStatus(status);
    return t(`pedidos_estado_${visible}`, {
      nuevo: 'Nuevo',
      en_preparacion: 'Preparando',
      listo: 'Listo',
      entregado: 'Entregado',
      cancelado: 'Cancelado',
    }[visible] || visible);
  };

  const orderTypeLabel = (type) => t(`pedidos_tipo_${type}`, {
    pickup: 'Recoger',
    delivery: 'Domicilio',
    dinein: 'Comer en el lugar',
  }[type] || type);

  const paymentLabel = (method) => t(`pedido_pago_${method}`, {
    efectivo: 'Efectivo',
    transferencia: 'Transferencia',
    tarjeta: 'Tarjeta',
  }[method] || method);

  // El mismo folio que ve el negocio en su panel y en el ticket
  // (consecutivo por negocio guardado en la fila); sin el SQL
  // corrido, la referencia del id etiquetada como referencia.
  const folioText = (order) => {
    const display = orderFolioDisplay(order);
    if (!display) return '';
    return display.kind === 'folio'
      ? `${t('pedidos_ticket_folio', 'Folio')} ${display.text}`
      : `${t('pedidos_ref', 'Ref.')} ${display.text}`;
  };

  const cardStyle = {
    background: T.white, border: `1px solid ${T.border}`, borderRadius: 16,
    padding: 16, marginBottom: 12,
  };

  const renderOrder = (order) => {
    const style = STATUS_STYLE[visibleOrderStatus(order.status)] || STATUS_STYLE.nuevo;
    const expanded = expandedOrderId === order.id;
    const currency = order.currency || 'MXN';
    const timeZone = CITY_TZ[order.city_slug] || null;
    const items = Array.isArray(order.items) ? order.items : [];
    const itemCount = items.reduce((sum, i) => sum + (Number(i.quantity) || 0), 0);
    return (
      <div key={order.id} style={cardStyle}>
        <button
          type="button"
          onClick={() => setExpandedOrderId(expanded ? null : order.id)}
          style={{
            width: '100%', background: 'transparent', border: 'none', padding: 0,
            cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 16, fontWeight: 900, color: T.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {order.biz_name || t('mis_pedidos_negocio', 'Negocio')}
              </div>
              <div style={{ fontSize: 13, color: T.sub, marginTop: 2 }}>
                {formatOrderDateTime(order.created_at, { lang, timeZone })}
                {' · '}{orderTypeLabel(order.order_type)}
                {order.payment_method ? <>{' · '}{paymentLabel(order.payment_method)}</> : null}
                {folioText(order) ? ` · ${folioText(order)}` : ''}
              </div>
              <div style={{ fontSize: 13, color: T.sub, marginTop: 2 }}>
                {itemCount} {itemCount === 1 ? t('pedidos_articulo', 'artículo') : t('pedidos_articulos', 'artículos')}
                {items.length ? `: ${items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}` : ''}
              </div>
            </div>
            <div style={{ textAlign: 'right', flexShrink: 0 }}>
              <div style={{ fontSize: 16, fontWeight: 900, color: T.text }}>
                {formatOrderMoney(order.total, currency)}
              </div>
              <span style={{
                display: 'inline-block', marginTop: 6, padding: '3px 10px', borderRadius: 999,
                fontSize: 11, fontWeight: 900, background: style.bg, color: style.color,
                border: `1px solid ${style.border}`,
              }}
              >
                {statusLabel(order.status)}
              </span>
            </div>
          </div>
        </button>

        {expanded && (
          <div style={{ marginTop: 10 }}>
            {items.map((item, idx) => (
              <div key={idx} style={{ padding: '8px 0', borderTop: idx ? `1px solid ${T.border}` : 'none' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                  <span style={{ fontSize: 14, fontWeight: 700, color: T.text }}>
                    {item.quantity}× {item.name}
                  </span>
                  <span style={{ fontSize: 14, fontWeight: 700, color: T.text, flexShrink: 0 }}>
                    {formatOrderMoney(item.line_total, currency)}
                  </span>
                </div>
                {(item.options || []).map((opt, oi) => (
                  <div key={oi} style={{ fontSize: 13, color: T.sub, marginTop: 2 }}>
                    • {opt.name ? `${opt.name}: ` : ''}{(opt.labels || []).join(', ')}
                    {Number(opt.extra_price) > 0 ? ` (+${formatOrderMoney(opt.extra_price, currency)})` : ''}
                  </div>
                ))}
                {item.notes && (
                  <div style={{ fontSize: 13, color: T.sub, marginTop: 2 }}>
                    {t('pedidos_nota', 'Nota')}: {item.notes}
                  </div>
                )}
              </div>
            ))}
            {order.address && (
              <div style={{ fontSize: 14, color: T.text, marginTop: 10 }}>
                <strong>{t('pedido_direccion', 'Dirección de envío')}:</strong> {order.address}
              </div>
            )}
            {order.notes && (
              <div style={{ fontSize: 14, color: T.text, marginTop: 6 }}>
                <strong>{t('pedido_notas', 'Notas para el negocio')}:</strong> {order.notes}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 9500, overflowY: 'auto',
      background: dark ? '#18181B' : '#F4F4F5',
    }}
    >
      <div style={{ maxWidth: 640, margin: '0 auto', paddingBottom: 40 }}>
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8,
          padding: `${safeAreaTop(16)} 16px 12px`,
        }}
        >
          <button
            type="button"
            aria-label={t('volver', 'Volver')}
            onClick={onClose}
            style={{
              background: 'transparent', border: 'none', color: T.text, cursor: 'pointer',
              padding: '8px 8px 8px 0', display: 'flex', alignItems: 'center', fontFamily: 'inherit',
            }}
          >
            <Icon name="arrow_left" size={24} color={T.text} />
          </button>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 22, fontWeight: 900, color: T.text, letterSpacing: '-0.5px' }}>
              {t('mis_pedidos', 'Mis pedidos')}
            </div>
          </div>
          <button
            type="button"
            aria-label={t('pedidos_actualizar', 'Actualizar')}
            onClick={() => load()}
            style={{
              width: 40, height: 40, borderRadius: '50%', background: T.white,
              border: `1px solid ${T.border}`, cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
            }}
          >
            <Icon name="refresh" size={18} color={T.text} />
          </button>
        </div>

        <div style={{ padding: '0 16px' }}>
          {loadError && (
            <div style={{ ...cardStyle, fontSize: 14, lineHeight: 1.5, color: T.text }}>
              {t('mis_pedidos_error', 'No se pudieron cargar tus pedidos. Revisa tu conexión e inténtalo de nuevo.')}
              <button
                type="button"
                onClick={() => load()}
                style={{
                  width: '100%', marginTop: 12, padding: '11px 10px', borderRadius: 12,
                  cursor: 'pointer', fontFamily: 'inherit', fontSize: 14, fontWeight: 800,
                  border: 'none', background: '#16A34A', color: '#FFFFFF',
                }}
              >
                {t('pedidos_reintentar', 'Reintentar')}
              </button>
            </div>
          )}

          {loading && orders.length === 0 && !loadError && (
            <div style={{ textAlign: 'center', padding: 32, color: T.sub, fontSize: 15, fontWeight: 600 }}>
              {t('pedidos_cargando', 'Cargando pedidos…')}
            </div>
          )}

          {!loading && !loadError && orders.length === 0 && (
            <div style={{ ...cardStyle, textAlign: 'center', padding: 32 }}>
              <Icon name="shopping-bag" size={40} color={T.border} />
              <div style={{ marginTop: 12, fontSize: 15, fontWeight: 700, color: T.sub }}>
                {t('mis_pedidos_vacio', 'Todavía no tienes pedidos.')}
              </div>
              <div style={{ marginTop: 6, fontSize: 13, color: T.sub, lineHeight: 1.5 }}>
                {t('mis_pedidos_vacio_desc', 'Cuando pidas desde el menú de un negocio con tu sesión iniciada, tu pedido y su estado aparecerán aquí.')}
              </div>
            </div>
          )}

          {!loadError && orders.map(renderOrder)}
        </div>
      </div>
    </div>
  );
}
