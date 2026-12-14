import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Icon from '../ui/Icon.jsx';
import { sb } from '../../lib/supabase.js';
import { useTranslation } from '../../hooks/useTranslation.js';
import { useDataStore } from '../../store/useDataStore.js';
import { currencyForCity, getCountryCode } from '../../lib/domain.js';
import { CITY_TZ } from '../../lib/constants.js';
import { safeAreaTop } from '../../lib/safeArea.js';
import { whatsappNumberForCountry } from '../../lib/storeUtils.js';
import {
  canTransitionOrder,
  countOrdersByStatus,
  fetchOwnerOrders,
  formatOrderDateTime,
  formatOrderMoney,
  groupCustomers,
  isMissingOrdersTableError,
  summarizeDayOrders,
  updateOrderStatus,
} from '../../lib/menuOrders.js';

// Panel de pedidos y clientes del negocio (14 dic 2026, Jonathan):
// vive en Mi Perfil → Mi Negocio y solo lo abre el dueño (o admin).
// Copia lo útil de WEED DEM BOYZ — pedidos guardados con estados
// nuevo/en preparación/entregado, historial, resumen del día y
// clientes — adaptado a muchos negocios: la RLS de menu_orders solo
// deja leer los pedidos de ESTE negocio a su dueño. Los datos de
// clientes (nombre/teléfono) nunca salen de aquí.
//
// Se carga lazy desde AccountView: no pesa en el arranque. Mientras
// está abierto refresca cada 30 s (sin blur ni animaciones caras:
// gama baja). Si la tabla aún no existe, avisa que falta activar.
const STATUS_STYLE = {
  nuevo: { bg: '#FEF3C7', color: '#92400E', border: '#FDE68A' },
  en_preparacion: { bg: '#DBEAFE', color: '#1E40AF', border: '#BFDBFE' },
  entregado: { bg: '#DCFCE7', color: '#166534', border: '#BBF7D0' },
  cancelado: { bg: '#FEE2E2', color: '#991B1B', border: '#FECACA' },
};

export default function OwnerOrdersPanel({ biz, T, dark = false, toast$, initialTab = 'pedidos', onClose }) {
  const { t, lang } = useTranslation();
  const cities = useDataStore((s) => s.cities);
  const [tab, setTab] = useState(initialTab === 'clientes' ? 'clientes' : 'pedidos');
  const [filter, setFilter] = useState('todos');
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [missingTable, setMissingTable] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [expandedOrderId, setExpandedOrderId] = useState(null);
  const [expandedCustomerKey, setExpandedCustomerKey] = useState(null);
  const [savingId, setSavingId] = useState(null);
  const aliveRef = useRef(true);

  // «Clientes» de Mi Negocio abre directo en Clientes y «Pedidos» en
  // Pedidos (14 dic 2026, Jonathan): si el panel ya estaba montado y
  // cambia la pestaña pedida, se sigue; AccountView además lo remonta
  // con key por negocio+pestaña.
  useEffect(() => {
    setTab(initialTab === 'clientes' ? 'clientes' : 'pedidos');
  }, [initialTab]);

  const bizId = biz?.id;
  const currency = currencyForCity(biz?.city_slug, cities || []);
  const timeZone = CITY_TZ[biz?.city_slug] || null;
  const countryCode = getCountryCode(biz?.city_slug, cities || []);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!bizId) return;
    if (!silent) setLoading(true);
    try {
      const rows = await fetchOwnerOrders(sb, bizId);
      if (!aliveRef.current) return;
      setOrders(rows);
      setMissingTable(false);
      setLoadError(false);
    } catch (err) {
      if (!aliveRef.current) return;
      if (isMissingOrdersTableError(err)) setMissingTable(true);
      else if (!silent) setLoadError(true);
    } finally {
      if (aliveRef.current && !silent) setLoading(false);
    }
  }, [bizId]);

  useEffect(() => {
    aliveRef.current = true;
    load();
    const id = setInterval(() => load({ silent: true }), 30000);
    return () => { aliveRef.current = false; clearInterval(id); };
  }, [load]);

  const summary = useMemo(
    () => summarizeDayOrders(orders, { timeZone }),
    [orders, timeZone],
  );
  const counts = useMemo(() => countOrdersByStatus(orders), [orders]);
  const customers = useMemo(() => groupCustomers(orders), [orders]);
  const visibleOrders = useMemo(
    () => (filter === 'todos' ? orders : orders.filter((o) => o.status === filter)),
    [orders, filter],
  );

  const statusLabel = (status) => t(`pedidos_estado_${status}`, {
    nuevo: 'Nuevo',
    en_preparacion: 'En preparación',
    entregado: 'Entregado',
    cancelado: 'Cancelado',
  }[status] || status);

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

  const changeStatus = async (order, next) => {
    if (savingId || !canTransitionOrder(order.status, next)) return;
    if (next === 'cancelado'
      && !window.confirm(t('pedidos_cancelar_confirmar', '¿Cancelar este pedido? Quedará en el historial como cancelado.'))) return;
    setSavingId(order.id);
    try {
      const saved = await updateOrderStatus(sb, order, next);
      setOrders((prev) => prev.map((o) => (o.id === order.id ? saved : o)));
      toast$?.(t('pedidos_estado_guardado', 'Pedido actualizado'));
    } catch {
      toast$?.(t('pedidos_estado_error', 'No se pudo actualizar el pedido, inténtalo de nuevo'));
    } finally {
      setSavingId(null);
    }
  };

  const cardStyle = {
    background: T.white, border: `1px solid ${T.border}`, borderRadius: 16,
    padding: 16, marginBottom: 12,
  };
  const chipStyle = (active) => ({
    padding: '8px 14px', borderRadius: 999, cursor: 'pointer', fontFamily: 'inherit',
    fontSize: 13, fontWeight: 800, whiteSpace: 'nowrap',
    border: `1.5px solid ${active ? T.text : T.border}`,
    background: active ? T.text : 'transparent',
    color: active ? T.bg : T.sub,
  });
  const actionBtn = (primary) => ({
    flex: 1, padding: '11px 10px', borderRadius: 12, cursor: 'pointer', fontFamily: 'inherit',
    fontSize: 14, fontWeight: 800,
    border: primary ? 'none' : `1px solid ${T.border}`,
    background: primary ? '#16A34A' : 'transparent',
    color: primary ? '#FFFFFF' : T.text,
  });

  const renderItems = (order) => (
    <div style={{ marginTop: 10 }}>
      {(Array.isArray(order.items) ? order.items : []).map((item, idx) => (
        <div key={idx} style={{ padding: '8px 0', borderTop: idx ? `1px solid ${T.border}` : 'none' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
            <span style={{ fontSize: 14, fontWeight: 700, color: T.text }}>
              {item.quantity}× {item.name}
            </span>
            <span style={{ fontSize: 14, fontWeight: 700, color: T.text, flexShrink: 0 }}>
              {formatOrderMoney(item.line_total, order.currency || currency)}
            </span>
          </div>
          {(item.options || []).map((opt, oi) => (
            <div key={oi} style={{ fontSize: 13, color: T.sub, marginTop: 2 }}>
              • {opt.name ? `${opt.name}: ` : ''}{(opt.labels || []).join(', ')}
              {Number(opt.extra_price) > 0 ? ` (+${formatOrderMoney(opt.extra_price, order.currency || currency)})` : ''}
            </div>
          ))}
          {item.notes && (
            <div style={{ fontSize: 13, color: T.sub, marginTop: 2 }}>
              {t('pedidos_nota', 'Nota')}: {item.notes}
            </div>
          )}
        </div>
      ))}
    </div>
  );

  const renderContactButtons = (phone) => {
    if (!phone) return null;
    const wa = whatsappNumberForCountry(phone, countryCode);
    return (
      <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        <a href={`tel:${phone}`} style={{ ...actionBtn(false), textAlign: 'center', textDecoration: 'none' }}>
          {t('pedidos_llamar', 'Llamar')}
        </a>
        {wa && (
          <a
            href={`https://wa.me/${wa}`}
            target="_blank"
            rel="noreferrer"
            style={{ ...actionBtn(true), textAlign: 'center', textDecoration: 'none' }}
          >
            WhatsApp
          </a>
        )}
      </div>
    );
  };

  const renderOrder = (order) => {
    const style = STATUS_STYLE[order.status] || STATUS_STYLE.nuevo;
    const expanded = expandedOrderId === order.id;
    const itemCount = (Array.isArray(order.items) ? order.items : [])
      .reduce((sum, i) => sum + (Number(i.quantity) || 0), 0);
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
                {order.customer_name || t('pedidos_cliente', 'Cliente')}
              </div>
              <div style={{ fontSize: 13, color: T.sub, marginTop: 2 }}>
                {formatOrderDateTime(order.created_at, { lang, timeZone })}
                {' · '}{orderTypeLabel(order.order_type)}
                {order.payment_method ? <>{' · '}{paymentLabel(order.payment_method)}</> : null}
              </div>
              <div style={{ fontSize: 13, color: T.sub, marginTop: 2 }}>
                {itemCount} {itemCount === 1 ? t('pedidos_articulo', 'artículo') : t('pedidos_articulos', 'artículos')}
                {order.customer_phone ? ` · ${order.customer_phone}` : ''}
              </div>
            </div>
            <div style={{ textAlign: 'right', flexShrink: 0 }}>
              <div style={{ fontSize: 16, fontWeight: 900, color: T.text }}>
                {formatOrderMoney(order.total, order.currency || currency)}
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
          <div>
            {renderItems(order)}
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
            {renderContactButtons(order.customer_phone)}
          </div>
        )}

        {(canTransitionOrder(order.status, 'en_preparacion')
          || canTransitionOrder(order.status, 'entregado')
          || canTransitionOrder(order.status, 'cancelado')) && (
          <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
            {canTransitionOrder(order.status, 'en_preparacion') && (
              <button
                type="button"
                disabled={savingId === order.id}
                onClick={() => changeStatus(order, 'en_preparacion')}
                style={{ ...actionBtn(false), opacity: savingId === order.id ? 0.6 : 1 }}
              >
                {t('pedidos_marcar_preparacion', 'En preparación')}
              </button>
            )}
            {canTransitionOrder(order.status, 'entregado') && (
              <button
                type="button"
                disabled={savingId === order.id}
                onClick={() => changeStatus(order, 'entregado')}
                style={{ ...actionBtn(true), opacity: savingId === order.id ? 0.6 : 1 }}
              >
                {t('pedidos_marcar_entregado', 'Entregado')}
              </button>
            )}
            {canTransitionOrder(order.status, 'cancelado') && (
              <button
                type="button"
                disabled={savingId === order.id}
                onClick={() => changeStatus(order, 'cancelado')}
                style={{
                  padding: '11px 12px', borderRadius: 12, cursor: 'pointer', fontFamily: 'inherit',
                  fontSize: 14, fontWeight: 800, border: `1px solid ${T.border}`,
                  background: 'transparent', color: '#DC2626',
                  opacity: savingId === order.id ? 0.6 : 1,
                }}
              >
                {t('pedidos_cancelar', 'Cancelar')}
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderCustomer = (customer) => {
    const expanded = expandedCustomerKey === customer.key;
    return (
      <div key={customer.key} style={cardStyle}>
        <button
          type="button"
          onClick={() => setExpandedCustomerKey(expanded ? null : customer.key)}
          style={{
            width: '100%', background: 'transparent', border: 'none', padding: 0,
            cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 16, fontWeight: 900, color: T.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {customer.name || t('pedidos_cliente', 'Cliente')}
              </div>
              <div style={{ fontSize: 13, color: T.sub, marginTop: 2 }}>{customer.phone}</div>
              <div style={{ fontSize: 13, color: T.sub, marginTop: 2 }}>
                {customer.orderCount} {customer.orderCount === 1 ? t('pedidos_pedido', 'pedido') : t('pedidos_pedidos', 'pedidos')}
                {' · '}{t('pedidos_ultimo', 'Último')}: {formatOrderDateTime(customer.lastOrderAt, { lang, timeZone })}
              </div>
            </div>
            <div style={{ fontSize: 16, fontWeight: 900, color: T.text, flexShrink: 0 }}>
              {formatOrderMoney(customer.totalSpent, customer.currency || currency)}
            </div>
          </div>
        </button>
        {expanded && (
          <div>
            {renderContactButtons(customer.phone)}
            <div style={{ marginTop: 14, fontSize: 13, fontWeight: 900, color: T.sub, textTransform: 'uppercase', letterSpacing: 0.5 }}>
              {t('pedidos_historial_cliente', 'Historial de compras')}
            </div>
            {customer.orders.map((order) => (
              <div key={order.id} style={{ padding: '10px 0', borderTop: `1px solid ${T.border}` }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                  <span style={{ fontSize: 14, color: T.text }}>
                    {formatOrderDateTime(order.created_at, { lang, timeZone })}
                    {' · '}{statusLabel(order.status)}
                  </span>
                  <strong style={{ fontSize: 14, color: T.text, flexShrink: 0 }}>
                    {formatOrderMoney(order.total, order.currency || currency)}
                  </strong>
                </div>
                <div style={{ fontSize: 13, color: T.sub, marginTop: 2 }}>
                  {(Array.isArray(order.items) ? order.items : [])
                    .map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                </div>
              </div>
            ))}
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
              {/* El título sigue la pestaña: entrar por «Clientes» se
                  ve como Clientes desde arriba, no como Pedidos. */}
              {tab === 'clientes'
                ? t('pedidos_clientes', 'Clientes')
                : t('pedidos_titulo', 'Pedidos')}
            </div>
            <div style={{ fontSize: 14, color: T.sub, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {biz?.name}
            </div>
          </div>
          {counts.nuevo > 0 && (
            <span style={{
              minWidth: 24, height: 24, padding: '0 8px', borderRadius: 999,
              background: '#FF3B30', color: '#fff', fontSize: 13, fontWeight: 900,
              display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
            }}
            >
              {counts.nuevo}
            </span>
          )}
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
          {/* Resumen del día */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10, marginBottom: 16 }}>
            {[
              { label: t('pedidos_hoy', 'Pedidos hoy'), value: String(summary.orders) },
              { label: t('pedidos_ventas_hoy', 'Ventas hoy'), value: formatOrderMoney(summary.sales, currency) },
              { label: t('pedidos_ticket_promedio', 'Ticket promedio'), value: formatOrderMoney(summary.averageTicket, currency) },
            ].map((stat) => (
              <div key={stat.label} style={{ ...cardStyle, marginBottom: 0, padding: 14, textAlign: 'center' }}>
                <div style={{ fontSize: 18, fontWeight: 900, color: T.text }}>{stat.value}</div>
                <div style={{ fontSize: 12, fontWeight: 700, color: T.sub, marginTop: 4 }}>{stat.label}</div>
              </div>
            ))}
          </div>

          {/* Pedidos / Clientes */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 16 }}>
            <button type="button" onClick={() => setTab('pedidos')} style={chipStyle(tab === 'pedidos')}>
              {t('pedidos_titulo', 'Pedidos')}{counts.nuevo > 0 ? ` (${counts.nuevo})` : ''}
            </button>
            <button type="button" onClick={() => setTab('clientes')} style={chipStyle(tab === 'clientes')}>
              {t('pedidos_clientes', 'Clientes')}{customers.length ? ` (${customers.length})` : ''}
            </button>
          </div>

          {missingTable && (
            <div style={{
              ...cardStyle, background: '#FFFBEB', border: '1px solid #FDE68A', color: '#92400E',
              fontSize: 14, lineHeight: 1.5, fontWeight: 600,
            }}
            >
              {t('pedidos_falta_activar', 'Los pedidos al panel aún no están activados en la base de datos. Tus pedidos por WhatsApp siguen llegando como siempre; cuando se active, aquí verás tus pedidos y clientes.')}
            </div>
          )}

          {loadError && !missingTable && (
            <div style={{ ...cardStyle, fontSize: 14, lineHeight: 1.5, color: T.text }}>
              {t('pedidos_error_cargar', 'No se pudieron cargar los pedidos. Revisa tu conexión e inténtalo de nuevo.')}
              <button type="button" onClick={() => load()} style={{ ...actionBtn(true), width: '100%', marginTop: 12 }}>
                {t('pedidos_reintentar', 'Reintentar')}
              </button>
            </div>
          )}

          {loading && orders.length === 0 && !missingTable && (
            <div style={{ textAlign: 'center', padding: 32, color: T.sub, fontSize: 15, fontWeight: 600 }}>
              {t('pedidos_cargando', 'Cargando pedidos…')}
            </div>
          )}

          {!loading && !missingTable && !loadError && tab === 'pedidos' && (
            <>
              <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 12 }}>
                {[
                  ['todos', t('pedidos_todos', 'Todos')],
                  ['nuevo', `${statusLabel('nuevo')} (${counts.nuevo})`],
                  ['en_preparacion', `${statusLabel('en_preparacion')} (${counts.en_preparacion})`],
                  ['entregado', `${statusLabel('entregado')} (${counts.entregado})`],
                  ['cancelado', `${statusLabel('cancelado')} (${counts.cancelado})`],
                ].map(([value, label]) => (
                  <button key={value} type="button" onClick={() => setFilter(value)} style={chipStyle(filter === value)}>
                    {label}
                  </button>
                ))}
              </div>
              {visibleOrders.length === 0 ? (
                <div style={{ ...cardStyle, textAlign: 'center', padding: 32 }}>
                  <Icon name="shopping-bag" size={40} color={T.border} />
                  <div style={{ marginTop: 12, fontSize: 15, fontWeight: 700, color: T.sub }}>
                    {orders.length === 0
                      ? t('pedidos_vacio', 'Todavía no tienes pedidos. Cuando un cliente pida desde tu menú, aparecerá aquí.')
                      : t('pedidos_vacio_filtro', 'No hay pedidos con este estado.')}
                  </div>
                </div>
              ) : visibleOrders.map(renderOrder)}
            </>
          )}

          {!loading && !missingTable && !loadError && tab === 'clientes' && (
            customers.length === 0 ? (
              <div style={{ ...cardStyle, textAlign: 'center', padding: 32 }}>
                <Icon name="user" size={40} color={T.border} />
                <div style={{ marginTop: 12, fontSize: 15, fontWeight: 700, color: T.sub }}>
                  {t('pedidos_clientes_vacio', 'Todavía no tienes clientes. Se guardan solos cuando te hacen un pedido.')}
                </div>
              </div>
            ) : customers.map(renderCustomer)
          )}

          {currency === 'USD' && (
            <div style={{ fontSize: 12, color: T.sub, textAlign: 'center', marginTop: 8 }}>
              {t('pedidos_leyenda_usd', 'Los precios están en dólares (USD) y pueden variar por el tipo de cambio.')}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
