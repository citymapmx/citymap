import {isCartPromotionValid} from '../../lib/menuPromotions.js';
import { useState, useRef, useEffect, useMemo } from 'react';
import Icon from '../ui/Icon.jsx';
import OptimizedImage from '../ui/OptimizedImage.jsx';
import { useCart } from '../../hooks/useCart.js';
import { buildWhatsAppMessage, normalizePaymentMethod, paymentOptionsForOrderType, whatsappNumberForCountry } from '../../lib/storeUtils.js';
import { currencyForCity, getCountryCode } from '../../lib/domain.js';
import { useDataStore } from '../../store/useDataStore.js';
import { safeAreaTop } from '../../lib/safeArea.js';
import { sb } from '../../lib/supabase.js';
import { useTranslation } from '../../hooks/useTranslation.js';
import { useAuthStore } from '../../store/useAuthStore.js';
import { businessHasWhatsApp } from '../../lib/menuIntent.js';
import {
  buildMenuOrderPayload, isValidCustomerPhone, newClientOrderToken, submitMenuOrder,
} from '../../lib/menuOrders.js';
import { orderingStatus } from '../../lib/orderSchedule.js';
import { notifyOrder } from '../../lib/orderNotifications.js';
import { CITY_TZ } from '../../lib/constants.js';

export default function CartDrawer({ business }) {
  const { t } = useTranslation();
  const cities = useDataStore((s) => s.cities);
  const { items, isOpen, setIsOpen, removeItem, updateQuantity, updateNotes, getCartTotal, clearCart } = useCart();
  // «Tu pedido» siempre va en claro, aunque la app esté en oscuro
  // (decisión de Jonathan, 12 dic 2026). No leer el tema global aquí.
  // Nombre/dirección recordados en el dispositivo para no reescribirlos
  // en cada pedido.
  const savedCheckout = (() => { try { return JSON.parse(localStorage.getItem('cg_checkout_datos') || '{}'); } catch { return {}; } })();
  const [customerName, setCustomerName] = useState(savedCheckout.name || '');
  // Teléfono del cliente: con él el negocio lo reconoce en su lista
  // de clientes y puede llamarle por su pedido. Se recuerda igual
  // que el nombre y la dirección.
  const [customerPhone, setCustomerPhone] = useState(savedCheckout.phone || '');
  const customerUserId = useAuthStore((s) => s.user?.id || null);
  const [orderType, setOrderType] = useState('pickup'); // 'pickup' | 'delivery' | 'dinein'
  const [paymentMethod, setPaymentMethod] = useState('efectivo'); // 'efectivo' | 'transferencia' | 'tarjeta'
  const [showSentConfirm, setShowSentConfirm] = useState(false); // ¿Ya se envió por WhatsApp?
  const [showPanelSent, setShowPanelSent] = useState(false); // Pedido guardado en el panel (sin WhatsApp)
  const [panelSaveFailed, setPanelSaveFailed] = useState(false); // WhatsApp salió pero el panel no guardó
  const [submitting, setSubmitting] = useState(false);
  const [address, setAddress] = useState(savedCheckout.address || '');
  const [references, setReferences] = useState(savedCheckout.references || '');
  const [generalNotes, setGeneralNotes] = useState('');
  const [errors, setErrors] = useState({});
  const nameRef = useRef(null);
  const orderCountedRef = useRef(false);
  // Token por intento: reintentar el mismo pedido no crea dos filas
  // en el panel del negocio (índice único en la base).
  const clientTokenRef = useRef(null);
  if (!clientTokenRef.current) clientTokenRef.current = newClientOrderToken();
  useEffect(() => {
    try { localStorage.setItem('cg_checkout_datos', JSON.stringify({ name: customerName, phone: customerPhone, address, references })); } catch { /* sin almacenamiento */ }
  }, [customerName, customerPhone, address, references]);

  // Horario de pedidos (14 dic 2026, Jonathan): con horario
  // publicado y cerrado ahora no se confirma el pedido (ni panel ni
  // WhatsApp); el carrito se conserva para cuando abra. Sin horario
  // publicado no bloquea. Se re-evalúa cada 30 s con el carrito
  // abierto y otra vez, con hora fresca, al confirmar.
  const [nowTick, setNowTick] = useState(() => new Date());
  useEffect(() => {
    if (!isOpen) return undefined;
    setNowTick(new Date());
    const id = setInterval(() => setNowTick(new Date()), 30000);
    return () => clearInterval(id);
  }, [isOpen]);
  const orderTimeZone = business?.timezone
    || CITY_TZ[business?.city_slug]
    || (cities || []).find((c) => c.slug === business?.city_slug)?.timezone
    || 'America/Mexico_City';
  const orderStatus = useMemo(
    () => orderingStatus(business, { timeZone: orderTimeZone, now: nowTick }),
    [business, orderTimeZone, nowTick],
  );
  const orderingBlocked = orderStatus.blocked;
  const closedMessage = () => {
    const status = orderingStatus(business, { timeZone: orderTimeZone, now: new Date() });
    if (!status.blocked) return null;
    const detail = status.statusText ? t(status.statusText) : '';
    const today = status.todayLabel && status.todayLabel !== 'Abierto 24/7'
      ? ` ${t('pedido_horario_hoy', 'Horario de hoy')}: ${status.todayLabel}.`
      : '';
    return `${t('pedido_cerrado_titulo', 'Cerrado ahora, no se pueden hacer pedidos')}.${detail ? ` ${detail}.` : ''}${today} ${t('pedido_cerrado_carrito', 'Tu carrito se conserva para cuando abra.')}`;
  };

  const handleOrderTypeChange = (nextOrderType) => {
    setOrderType(nextOrderType);
    // Domicilio no acepta tarjeta: si estaba elegida, vuelve a efectivo
    // para no dejar seleccionado un pago que ya no se ofrece.
    setPaymentMethod((current) => normalizePaymentMethod(nextOrderType, current));
  };

  if (!isOpen) return null;

  const total = getCartTotal();
  const itemCount = items.reduce((acc, item) => acc + item.quantity, 0);

  const handleCheckout = async () => {
    if (submitting) return;
    const closed = closedMessage();
    if (closed) {
      setErrors({ closed });
      return;
    }
    const newErrors = {};
    if(items.some(item=>!isCartPromotionValid(item.product))) {
      setErrors({promotion:'Una promoción de tu pedido ya terminó. Elimínala y revisa las ofertas actuales antes de continuar.'});
      return;
    }
    if (!customerName.trim()) {
      newErrors.name = t('pedido_nombre_error', 'Por favor ingresa tu nombre para continuar');
    }
    if (!isValidCustomerPhone(customerPhone)) {
      newErrors.phone = t('pedido_telefono_error', 'Ingresa tu teléfono a 10 dígitos para que el negocio te contacte');
    }
    if (orderType === 'delivery' && !address.trim()) {
      newErrors.address = t('pedido_direccion_error', 'Por favor ingresa la dirección de envío');
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      if (newErrors.name && nameRef.current) {
        nameRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => nameRef.current?.focus(), 400);
      }
      return;
    }
    setErrors({});

    // Pedido al panel del negocio (14 dic 2026, Jonathan): se guarda
    // SIEMPRE y WhatsApp es adicional si hay número. Sin WhatsApp el
    // pedido ya no se pierde: llega al panel del dueño. Si la tabla
    // aún no existe, con WhatsApp todo sigue como hoy (degradado) y
    // sin WhatsApp se avisa sin vaciar el carrito.
    const hasWhatsApp = businessHasWhatsApp(business);
    const currency = currencyForCity(business?.city_slug, cities || []);
    const payload = buildMenuOrderPayload({
      business,
      items,
      customerName,
      customerPhone,
      customerUserId,
      orderType,
      address,
      references,
      notes: generalNotes,
      paymentMethod,
      currency,
      clientToken: clientTokenRef.current,
    });

    if (!hasWhatsApp) {
      setSubmitting(true);
      const result = await submitMenuOrder(sb, payload);
      setSubmitting(false);
      if (!result.ok) {
        setErrors({ submit: t('pedido_no_enviado', 'No se pudo enviar tu pedido. Revisa tu conexión e inténtalo de nuevo; tu carrito sigue aquí.') });
        return;
      }
      if (!orderCountedRef.current) {
        orderCountedRef.current = true;
        sb.post("analytics", { biz_id: business.id, event_type: "menu_order", city_slug: business.city_slug || 'all' }).catch(() => {});
      }
      // Push al dueño (20 dic 2026): el pedido ya se guardó; el aviso
      // nace en el servidor y nunca bloquea la confirmación.
      await notifyOrder({
        bizId: business.id,
        clientToken: clientTokenRef.current,
        clientPhone: customerPhone,
        token: sb._token || null,
      });
      setShowPanelSent(true);
      return;
    }

    // Con WhatsApp el pedido se guarda ANTES de abrirlo (14 dic 2026,
    // Barbarella: guardando en paralelo, Pedidos quedó en 0 y el modal
    // «¿Ya enviaste tu pedido?» salió sin aviso). En iOS, al abrir
    // WhatsApp la app pasa a segundo plano y el WebView se suspende:
    // el fetch en paralelo puede no salir nunca, o rechazar ya que el
    // cliente volvió y confirmó, cuando el aviso ya no se ve. Por eso
    // se espera el guardado con un tope corto (4 s, dentro de la
    // activación transitoria del toque, ~5 s, para que el navegador
    // no bloquee window.open; en la app no hay bloqueo de ventanas) y
    // el aviso de fallo queda fijado ANTES de salir: al volver, la
    // confirmación ya lo trae si el panel no guardó. menu_order se
    // cuenta cuando el cliente confirma que envió, no al abrir
    // WhatsApp, como hoy.
    setPanelSaveFailed(false);
    setSubmitting(true);
    const panelResult = await submitMenuOrder(sb, payload, { timeoutMs: 4000 })
      .catch(() => ({ ok: false }));
    setSubmitting(false);
    if (!panelResult.ok) setPanelSaveFailed(true);
    // Push al dueño ANTES de abrir WhatsApp, con keepalive: en iOS al
    // salir a WhatsApp la app se suspende y un aviso posterior puede
    // no salir nunca. No se espera la respuesta para no gastar la
    // activación transitoria del toque; si falla queda en consola y
    // el pedido ya está guardado.
    if (panelResult.ok) {
      notifyOrder({
        bizId: business.id,
        clientToken: clientTokenRef.current,
        clientPhone: customerPhone,
        token: sb._token || null,
        keepalive: true,
      });
    }
    const finalAddress = references.trim() ? `${address.trim()} (Ref: ${references.trim()})` : address.trim();
    const message = buildWhatsAppMessage(items, business, customerName, orderType, finalAddress, generalNotes, paymentMethod, currency);
    const encoded = encodeURIComponent(message);
    const waNumber = whatsappNumberForCountry(business.whatsapp, getCountryCode(business?.city_slug, cities || []));
    const url = `https://wa.me/${waNumber}?text=${encoded}`;
    window.open(url, '_blank');

    // No se vacía el carrito todavía: al volver de WhatsApp se pregunta
    // si ya se envió el pedido; solo entonces se vacía.
    setShowSentConfirm(true);
  };

  // Shared input style
  const inputStyle = {
    width: '100%', padding: '14px 16px', borderRadius: 14,
    border: `1px solid #E4E4E7`,
    background: '#FAFAFA',
    color: '#18181B',
    fontSize: 16, fontWeight: 500, fontFamily: 'inherit', boxSizing: 'border-box', outline: 'none', transition: 'border-color 0.2s'
  };

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 99999, display: 'flex', justifyContent: 'center', background: 'rgba(0,0,0,0.5)', animation: 'fadeIn .2s ease-out' }}>
      <div style={{ width: '100%', maxWidth: 600, height: '100%', display: 'flex', flexDirection: 'column', background: '#FFFFFF', position: 'relative', boxShadow: '0 0 40px rgba(0,0,0,0.2)', animation: 'slideUp .3s cubic-bezier(0.16, 1, 0.3, 1)' }}>
        {/* Header: con safe-area arriba, igual que el detalle de producto (en la app el título chocaba con la hora y la barra de estado del iPhone); en web env(...) = 0 y queda igual que antes. */}
        <div style={{ height: safeAreaTop(72), display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 'env(safe-area-inset-top, 0px) 20px 0', background: '#FFFFFF', flexShrink: 0 }}>
          <div style={{ textAlign: 'left' }}>
            <div style={{ fontSize: 24, fontWeight: 900, color: '#18181B', letterSpacing: '-0.5px' }}>{t('pedido_titulo', 'Tu pedido')}</div>
            {business?.name && <div style={{ fontSize: 15, color: '#71717A', fontWeight: 500 }}>{business.name}</div>}
          </div>
          <button onClick={() => setIsOpen(false)} style={{ width: 36, height: 36, borderRadius: '50%', background: '#F4F4F5', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}><Icon name="x" size={18} color="#3F3F46" /></button>
        </div>

        {items.length === 0 ? (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 32 }}>
            <Icon name="shopping-bag" size={48} color="#E4E4E7" />
            <p style={{ marginTop: 16, fontSize: 16, color: '#71717A', textAlign: 'center', fontWeight: 600 }}>{t('pedido_vacio', 'Tu carrito está vacío')}</p>
          </div>
        ) : (
          <div style={{ flex: 1, overflowY: 'auto', paddingBottom: 20 }}>
          {orderingBlocked && (
            <div role="alert" style={{ margin: '4px 20px 16px', background: '#FFFBEB', border: '1.5px solid #FDE68A', borderRadius: 16, padding: '14px 16px', display: 'flex', gap: 12, alignItems: 'flex-start' }}>
              <Icon name="clock" size={22} color="#92400E" />
              <div style={{ fontSize: 14, fontWeight: 700, color: '#92400E', lineHeight: 1.5 }}>
                {t('pedido_cerrado_titulo', 'Cerrado ahora, no se pueden hacer pedidos')}.
                {orderStatus.statusText ? ` ${t(orderStatus.statusText)}.` : ''}
                {orderStatus.todayLabel && orderStatus.todayLabel !== 'Abierto 24/7'
                  ? ` ${t('pedido_horario_hoy', 'Horario de hoy')}: ${orderStatus.todayLabel}.`
                  : ''}
                {' '}{t('pedido_cerrado_carrito', 'Tu carrito se conserva para cuando abra.')}
              </div>
            </div>
          )}
          {/* Item Count Badge */}
          <div style={{ padding: '4px 20px 16px', display: 'flex', alignItems: 'center' }}>
            <div style={{ background: '#F4F4F5', borderRadius: 20, padding: '8px 16px', fontSize: 14, fontWeight: 800, color: '#18181B', display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: '#FFFFFF', borderRadius: 6, padding: 2 }}><img src="/pedido.png" alt="Artículos" style={{ width: 18, height: 18, objectFit: 'contain' }} /></span>
              {itemCount} {itemCount === 1 ? 'artículo' : 'artículos'}
            </div>
          </div>

          {/* Item List */}
          <div style={{ padding: '0 20px' }}>
            {items.map(item => (
              <div key={item.id} style={{ padding: '20px 0', borderBottom: `1px solid #F4F4F5`, display: 'flex', gap: 16 }}>
                
                {/* Product Thumbnail */}
                {item.product.image_url && (
                  <div style={{ width: 72, height: 72, borderRadius: 16, overflow: 'hidden', flexShrink: 0, background: '#E4E4E7' }}>
                    <OptimizedImage src={item.product.image_url} widthRequest={200} heightRequest={200} style={{ width: '100%', height: '100%', objectFit: 'cover' }} alt="" />
                  </div>
                )}

                {/* Item Details & Controls */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  {item.product.cat_name && (
                    <div style={{ fontSize: 11, fontWeight: 800, color: '#71717A', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 2 }}>{item.product.cat_name}</div>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 4 }}>
                    <div style={{ fontSize: 16, fontWeight: 800, color: '#18181B', paddingRight: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textTransform: 'uppercase' }}>{item.product.name}</div>
                    <div style={{ fontSize: 15, fontWeight: 800, color: '#18181B', flexShrink: 0 }}>${(Number(item.unitTotal ?? item.product.price) * item.quantity).toFixed(2)}</div>
                  </div>
                  
                  {/* Options */}
                  {item.selectedOptions && item.selectedOptions.length > 0 && (
                    <div style={{ marginBottom: 6 }}>
                      {item.selectedOptions.map((opt, i) => {
                        const values = Array.isArray(opt.value) ? opt.value : [opt.value];
                        const labels = values.map(v => v.label).join(', ');
                        
                        let displayText = labels;
                        // eslint-disable-next-line no-useless-assignment
                        let extraPriceSum = 0;
                        if (labels.toLowerCase() === 'sí') {
                          const v = values[0];
                          const extraPriceNum = Number(v.extra_price || 0);
                          const isOmit = !v.extra_price || extraPriceNum === 0;
                          displayText = isOmit ? `Sin ${opt.name.toLowerCase()}` : opt.name;
                          extraPriceSum = extraPriceNum;
                        } else if (opt.name) {
                          displayText = `${opt.name}: ${labels}`;
                          extraPriceSum = values.reduce((sum, v) => sum + Number(v.extra_price || 0), 0);
                        } else {
                          extraPriceSum = values.reduce((sum, v) => sum + Number(v.extra_price || 0), 0);
                        }

                        return (
                          <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', fontSize: 13, color: '#71717A', lineHeight: 1.4, textAlign: 'left', fontWeight: 500 }}>
                            <span>• {displayText}</span>
                            {extraPriceSum > 0 && (
                              <span style={{ flexShrink: 0, paddingLeft: 8 }}>+${(extraPriceSum * item.quantity).toFixed(2)}</span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Editable Notes */}
                  <input
                    type="text"
                    value={item.specialInstructions || ''}
                    onChange={e => updateNotes(item.id, e.target.value)}
                    placeholder="Agregar indicaciones..."
                    style={{ width: '100%', padding: '10px 14px', borderRadius: 10, border: `1px solid #E4E4E7`, background: '#FAFAFA', color: '#3F3F46', fontSize: 16, fontFamily: 'inherit', boxSizing: 'border-box', outline: 'none', marginTop: 4 }}
                  />
                  
                  <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', marginTop: 12 }}>
                    <button onClick={() => removeItem(item.id)} style={{ width: 32, height: 32, borderRadius: '50%', background: 'transparent', border: `1px solid #E4E4E7`, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', marginRight: 10 }}>
                      <Icon name="trash-2" size={16} color="#71717A" />
                    </button>
                    {/* Inline Quantity Controls */}
                    <div style={{ display: 'flex', alignItems: 'center', background: 'transparent', border: `1px solid #E4E4E7`, borderRadius: 24, padding: 2 }}>
                      <button aria-label={item.quantity > 1 ? 'Quitar uno' : 'Quitar artículo'} onClick={() => { if (item.quantity > 1) updateQuantity(item.id, item.quantity - 1); else removeItem(item.id); }} style={{ width: 28, height: 28, borderRadius: '50%', background: 'transparent', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}><Icon name="minus" size={16} color="#18181B" /></button>
                      <div style={{ fontSize: 14, fontWeight: 800, color: '#18181B', minWidth: 28, textAlign: 'center' }}>{item.quantity}</div>
                      <button onClick={() => updateQuantity(item.id, item.quantity + 1)} style={{ width: 28, height: 28, borderRadius: '50%', background: 'transparent', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}><Icon name="plus" size={16} color="#18181B" /></button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Order Summary */}
          <div style={{ margin: '16px 20px', padding: 16, background: '#FFFFFF', borderRadius: 16, border: `1px solid #E4E4E7`, boxShadow: '0 4px 16px rgba(0,0,0,0.02)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12, alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                 <Icon name="tag" size={16} color="#18181B" />
                 <span style={{ fontSize: 14, color: '#3F3F46', fontWeight: 500 }}>Subtotal</span>
              </div>
              <span style={{ fontSize: 14, color: '#18181B', fontWeight: 600 }}>${total.toFixed(2)}</span>
            </div>
            {orderType === 'delivery' && (
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16, alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Icon name="truck" size={16} color="#71717A" />
                  <span style={{ fontSize: 14, color: '#3F3F46', fontWeight: 500 }}>{t('pedido_envio', 'Envío')}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center' }}>
                  <span style={{ fontSize: 13, color: '#71717A', fontWeight: 500 }}>{t('pedido_consultar', 'Consultar con el negocio')}</span>
                </div>
              </div>
            )}
            <div style={{ borderTop: `1px solid #E4E4E7`, paddingTop: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 18, color: '#18181B', fontWeight: 800 }}>Total</span>
              <span style={{ fontSize: 18, color: '#18181B', fontWeight: 800 }}>${total.toFixed(2)}</span>
            </div>
          </div>

          {/* Divider */}
          <div style={{ height: 8, background: '#F4F4F5' }} />

          {/* Order Details */}
          <div style={{ padding: '24px 20px', background: '#FFFFFF' }}>
            <div style={{ fontSize: 18, fontWeight: 800, color: '#18181B', marginBottom: 24, letterSpacing: '-0.3px' }}>{t('pedido_datos', 'Datos del pedido')}</div>
            
            <div style={{ marginBottom: 24 }}>
              <div style={{ fontSize: 13, fontWeight: 800, color: '#232326', marginBottom: 10, textTransform: 'uppercase', letterSpacing: 0.5 }}>{t('pedido_metodo', 'Método de entrega')} *</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
                <button onClick={() => handleOrderTypeChange('pickup')} style={{ background: orderType === 'pickup' ? '#FFFFFF' : 'transparent', border: `2px solid ${orderType === 'pickup' ? '#18181B' : '#E4E4E7'}`, padding: '16px 8px', borderRadius: 16, color: orderType === 'pickup' ? '#18181B' : '#71717A', fontWeight: 800, cursor: 'pointer', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', gap: 6, transition: 'all 0.2s', fontSize: 15, boxShadow: orderType === 'pickup' ? '0 4px 12px rgba(0, 0, 0, 0.05)' : 'none' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: '#FFFFFF', borderRadius: 12, padding: 4 }}><img src="/pedido.png" alt="Recoger" style={{ width: 44, height: 44, objectFit: 'contain', filter: orderType === 'pickup' ? 'none' : 'grayscale(100%)', transition: 'all 0.2s' }} /></span>
                  {t('pedido_recoger', 'Recoger')}
                </button>
                <button onClick={() => handleOrderTypeChange('delivery')} style={{ background: orderType === 'delivery' ? '#FFFFFF' : 'transparent', border: `2px solid ${orderType === 'delivery' ? '#18181B' : '#E4E4E7'}`, padding: '16px 8px', borderRadius: 16, color: orderType === 'delivery' ? '#18181B' : '#71717A', fontWeight: 800, cursor: 'pointer', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', gap: 6, transition: 'all 0.2s', fontSize: 15, boxShadow: orderType === 'delivery' ? '0 4px 12px rgba(0, 0, 0, 0.05)' : 'none' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: '#FFFFFF', borderRadius: 12, padding: 4 }}><img src="/scooter-reparto.png" alt="Domicilio" style={{ width: 44, height: 44, objectFit: 'contain', filter: orderType === 'delivery' ? 'none' : 'grayscale(100%)', transition: 'all 0.2s' }} /></span>
                  {t('pedido_domicilio', 'Domicilio')}
                </button>
                <button onClick={() => handleOrderTypeChange('dinein')} style={{ background: orderType === 'dinein' ? '#FFFFFF' : 'transparent', border: `2px solid ${orderType === 'dinein' ? '#18181B' : '#E4E4E7'}`, padding: '16px 8px', borderRadius: 16, color: orderType === 'dinein' ? '#18181B' : '#71717A', fontWeight: 800, cursor: 'pointer', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', gap: 6, transition: 'all 0.2s', fontSize: 15, boxShadow: orderType === 'dinein' ? '0 4px 12px rgba(0, 0, 0, 0.05)' : 'none' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: '#FFFFFF', borderRadius: 12, padding: 4, width: 52, height: 52 }}><Icon name="utensils" size={30} color={orderType === 'dinein' ? '#18181B' : '#71717A'} /></span>
                  {t('pedido_comer_lugar', 'Comer en el lugar')}
                </button>
              </div>
            </div>

            <div style={{ marginBottom: 24 }}>
              <div style={{ fontSize: 13, fontWeight: 800, color: '#232326', marginBottom: 10, textTransform: 'uppercase', letterSpacing: 0.5 }}>{t('pedido_pago', 'Forma de pago')} *</div>
              <div style={{ display: 'grid', gridTemplateColumns: orderType === 'delivery' ? '1fr 1fr' : '1fr 1fr 1fr', gap: 12 }}>
                {paymentOptionsForOrderType(orderType).map(opt => (
                  <button key={opt.id} onClick={() => setPaymentMethod(opt.id)} style={{ background: paymentMethod === opt.id ? '#FFFFFF' : 'transparent', border: `2px solid ${paymentMethod === opt.id ? '#18181B' : '#E4E4E7'}`, padding: '14px 8px', borderRadius: 16, color: paymentMethod === opt.id ? '#18181B' : '#71717A', fontWeight: 800, cursor: 'pointer', fontSize: 14, boxShadow: paymentMethod === opt.id ? '0 4px 12px rgba(0, 0, 0, 0.05)' : 'none' }}>
                    {t(`pedido_pago_${opt.id}`, opt.label)}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ marginBottom: 24 }}>
              <div style={{ fontSize: 13, fontWeight: 800, color: '#232326', marginBottom: 10, textTransform: 'uppercase', letterSpacing: 0.5 }}>{t('pedido_nombre', 'Tu nombre')} *</div>
              <input 
                ref={nameRef}
                type="text"
                value={customerName}
                onChange={e => { setCustomerName(e.target.value); if (errors.name) setErrors({...errors, name: null}); }}
                placeholder={t('pedido_nombre_ej', 'Ej. Daniel García')}
                style={{ ...inputStyle, border: errors.name ? '1.5px solid #EF4444' : inputStyle.border }}
              />
              {errors.name && <div style={{ color: '#EF4444', fontSize: 12, marginTop: 6, fontWeight: 700 }}>{errors.name}</div>}
            </div>

            <div style={{ marginBottom: 24 }}>
              <div style={{ fontSize: 13, fontWeight: 800, color: '#232326', marginBottom: 10, textTransform: 'uppercase', letterSpacing: 0.5 }}>{t('pedido_telefono', 'Tu teléfono')} *</div>
              <input
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={customerPhone}
                onChange={e => { setCustomerPhone(e.target.value); if (errors.phone) setErrors({...errors, phone: null}); }}
                placeholder={t('pedido_telefono_ej', 'Ej. 3312345678')}
                style={{ ...inputStyle, border: errors.phone ? '1.5px solid #EF4444' : inputStyle.border }}
              />
              {errors.phone && <div style={{ color: '#EF4444', fontSize: 12, marginTop: 6, fontWeight: 700 }}>{errors.phone}</div>}
              <div style={{ fontSize: 12, color: '#71717A', marginTop: 6, fontWeight: 500 }}>{t('pedido_telefono_nota', 'Solo lo ve el negocio, para contactarte por tu pedido.')}</div>
            </div>

            {orderType === 'delivery' && (
              <div style={{ marginBottom: 24, animation: 'slideUp 0.3s cubic-bezier(0.16, 1, 0.3, 1)' }}>
                <div style={{ padding: 16, background: '#FFFFFF', borderRadius: 16, border: `1px solid #E4E4E7`, boxShadow: '0 2px 4px rgba(0,0,0,0.02)' }}>
                  <div style={{ fontSize: 13, fontWeight: 800, color: '#232326', marginBottom: 10, textTransform: 'uppercase', letterSpacing: 0.5 }}>{t('pedido_direccion', 'Dirección de envío')} *</div>
                  <textarea 
                    value={address}
                    onChange={e => { setAddress(e.target.value); if (errors.address) setErrors({...errors, address: null}); }}
                    placeholder={t('pedido_direccion_ej', 'Calle, número exterior/interior, colonia...')}
                    style={{ ...inputStyle, resize: 'vertical', minHeight: 60, border: errors.address ? '1.5px solid #EF4444' : inputStyle.border }}
                  />
                  {errors.address && <div style={{ color: '#EF4444', fontSize: 12, marginTop: 6, fontWeight: 700 }}>{errors.address}</div>}
                  
                  <div style={{ fontSize: 13, fontWeight: 800, color: '#232326', marginTop: 16, marginBottom: 10, textTransform: 'uppercase', letterSpacing: 0.5 }}>{t('pedido_referencias', 'Referencias de tu dirección (Opcional)')}</div>
                  <textarea 
                    value={references}
                    onChange={e => setReferences(e.target.value)}
                    placeholder={t('pedido_referencias_ej', 'Ej. Casa blanca con portón negro, frente al parque...')}
                    style={{ ...inputStyle, resize: 'vertical', minHeight: 50 }}
                  />

                  <div style={{ marginTop: 16, padding: '10px 12px', background: '#FEF2F2', borderRadius: 8, border: `1px solid #FECACA`, display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 12, fontWeight: 800, color: '#DC2626', marginBottom: 2, letterSpacing: 0.5, textTransform: 'uppercase' }}>{t('pedido_importante', 'Importante')}</div>
                      <div style={{ fontSize: 12, color: '#B91C1C', lineHeight: 1.4, fontWeight: 500 }}>
                        {t('pedido_envio_nota', 'El costo de envío puede variar según el negocio y la distancia. Consulta directamente al hacer tu pedido.')}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* General Notes */}
            <div style={{ marginBottom: 8 }}>
              <div style={{ fontSize: 13, fontWeight: 800, color: '#232326', marginBottom: 10, textTransform: 'uppercase', letterSpacing: 0.5 }}>{t('pedido_notas', 'Notas para el negocio')}</div>
              <textarea 
                value={generalNotes}
                onChange={e => setGeneralNotes(e.target.value)}
                placeholder={orderType === 'delivery' ? "Ej. Tocar el timbre, llegar por la puerta trasera..." : orderType === 'dinein' ? "Ej. Mesa para 4, llego en 20 minutos..." : "Ej. Paso a nombre de Juan, en 20 minutos, auto rojo..."}
                style={{ ...inputStyle, resize: 'vertical', minHeight: 60 }}
              />
            </div>

          </div>

          <div style={{ padding: '16px 16px' }}>
            <button onClick={() => { if (window.confirm(t('pedido_vaciar_confirmar', '¿Vaciar el carrito? Se quitarán todos los artículos.'))) clearCart(); }} style={{ margin: '0 auto', display: 'block', background: 'none', border: 'none', color: '#B91C1C', fontSize: 14, fontWeight: 700, cursor: 'pointer', padding: '8px 16px' }}>{t('pedido_vaciar', 'Vaciar carrito')}</button>
          </div>
        </div>
      )}

      {/* Footer Checkout */}
      {items.length > 0 && (
        <div style={{ flexShrink: 0, padding: '12px 20px', background: '#FFFFFF', borderTop: `1px solid #F4F4F5`, paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}>
          {errors.promotion&&<p role="alert" style={{fontSize:13,lineHeight:1.5,color:'#B91C1C',margin:'0 0 10px'}}>{errors.promotion}</p>}
          {errors.submit&&<p role="alert" style={{fontSize:13,lineHeight:1.5,color:'#B91C1C',margin:'0 0 10px'}}>{errors.submit}</p>}
          {errors.closed&&<p role="alert" style={{fontSize:13,lineHeight:1.5,color:'#92400E',margin:'0 0 10px',fontWeight:700}}>{errors.closed}</p>}
          <button onClick={handleCheckout} disabled={submitting || orderingBlocked} aria-disabled={orderingBlocked || undefined} style={{ width: '100%', background: orderingBlocked ? '#A1A1AA' : '#18181B', color: '#FFFFFF', border: 'none', borderRadius: 16, padding: '14px 20px', fontSize: 16, fontWeight: 800, cursor: submitting ? 'wait' : orderingBlocked ? 'not-allowed' : 'pointer', opacity: submitting ? 0.7 : 1, display: 'flex', justifyContent: 'space-between', alignItems: 'center', boxShadow: '0 8px 32px rgba(24, 24, 27, 0.4)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ width: 44, height: 44, borderRadius: '50%', background: '#25D366', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Icon name={businessHasWhatsApp(business) ? "whatsapp" : "send"} size={24} color="#FFFFFF" />
              </div>
              <div style={{ textAlign: 'left' }}>
                <div style={{ fontSize: 18, fontWeight: 800, color: '#fff', marginBottom: 2 }}>{orderingBlocked ? t('pedido_cerrado_corto', 'Cerrado ahora') : submitting ? t('pedido_enviando', 'Enviando pedido…') : t('pedido_hacer', 'Hacer pedido')}</div>
                <div style={{ fontSize: 12, color: '#A1A1AA', fontWeight: 500 }}>{orderingBlocked ? t('pedido_fuera_horario', 'Fuera de horario de pedidos') : businessHasWhatsApp(business) ? t('pedido_enviar_whatsapp', 'Enviar por WhatsApp') : t('pedido_enviar_negocio', 'Enviar al negocio')}</div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ fontSize: 16 }}>${total.toFixed(2)}</span>
              <div style={{ width: 28, height: 28, borderRadius: '50%', background: '#25D366', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="chevron" size={16} color="#FFFFFF" />
              </div>
            </div>
          </button>
        </div>
      )}

      {/* Confirmación tras abrir WhatsApp: solo se vacía el carrito si el
          cliente confirma que ya envió el pedido. */}
      {showSentConfirm && (
        <div style={{ position: 'absolute', inset: 0, zIndex: 20, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ width: '100%', maxWidth: 380, background: '#FFFFFF', borderRadius: 20, padding: 24, textAlign: 'center', boxShadow: '0 16px 48px rgba(0,0,0,0.3)' }}>
            <div style={{ fontSize: 18, fontWeight: 800, color: '#18181B', marginBottom: 8 }}>{t('pedido_ya_enviaste', '¿Ya enviaste tu pedido?')}</div>
            <div style={{ fontSize: 14, color: '#71717A', lineHeight: 1.5, marginBottom: 20 }}>{t('pedido_ya_enviaste_desc', 'Se abrió WhatsApp con tu pedido. Si ya lo enviaste, puedes vaciar el carrito.')}</div>
            {panelSaveFailed && (
              <p role="alert" style={{ fontSize: 13, lineHeight: 1.5, color: '#B91C1C', background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 12, padding: '10px 12px', margin: '0 0 16px', textAlign: 'left' }}>
                {t('pedido_panel_no_guardado', 'Ojo: tu pedido va por WhatsApp, pero no se pudo guardar en el panel del negocio. Si el negocio no te confirma, vuelve a intentarlo.')}
              </p>
            )}
            <button onClick={() => { if (!orderCountedRef.current) { orderCountedRef.current = true; sb.post("analytics", { biz_id: business.id, event_type: "menu_order", city_slug: business.city_slug || 'all' }).catch(() => {}); } clearCart(); clientTokenRef.current = newClientOrderToken(); orderCountedRef.current = false; setShowSentConfirm(false); setIsOpen(false); }} style={{ width: '100%', background: '#18181B', color: '#FFFFFF', border: 'none', borderRadius: 14, padding: '14px 20px', fontSize: 16, fontWeight: 800, cursor: 'pointer', marginBottom: 10 }}>{t('pedido_si_enviado', 'Sí, ya lo envié')}</button>
            <button onClick={() => setShowSentConfirm(false)} style={{ width: '100%', background: 'transparent', border: `1px solid #E4E4E7`, color: '#18181B', borderRadius: 14, padding: '14px 20px', fontSize: 16, fontWeight: 800, cursor: 'pointer' }}>{t('pedido_no_volver', 'No, volver al carrito')}</button>
          </div>
        </div>
      )}

      {/* Pedido guardado en el panel (negocio sin WhatsApp): ya llegó
          al dueño; se vacía el carrito al cerrar. */}
      {showPanelSent && (
        <div style={{ position: 'absolute', inset: 0, zIndex: 20, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ width: '100%', maxWidth: 380, background: '#FFFFFF', borderRadius: 20, padding: 24, textAlign: 'center', boxShadow: '0 16px 48px rgba(0,0,0,0.3)' }}>
            <div style={{ width: 56, height: 56, borderRadius: '50%', background: '#DCFCE7', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px' }}>
              <Icon name="check" size={30} color="#16A34A" />
            </div>
            <div style={{ fontSize: 18, fontWeight: 800, color: '#18181B', marginBottom: 8 }}>{t('pedido_enviado_titulo', '¡Pedido enviado!')}</div>
            <div style={{ fontSize: 14, color: '#71717A', lineHeight: 1.5, marginBottom: 20 }}>{t('pedido_enviado_desc', 'El negocio ya recibió tu pedido. Si necesita algo, te contactará a tu teléfono.')}</div>
            <button onClick={() => { clearCart(); clientTokenRef.current = newClientOrderToken(); orderCountedRef.current = false; setShowPanelSent(false); setIsOpen(false); }} style={{ width: '100%', background: '#18181B', color: '#FFFFFF', border: 'none', borderRadius: 14, padding: '14px 20px', fontSize: 16, fontWeight: 800, cursor: 'pointer' }}>{t('pedido_listo', 'Listo')}</button>
          </div>
        </div>
      )}

      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes slideUp {
          from { transform: translateY(100%); }
          to { transform: translateY(0); }
        }
        input::placeholder, textarea::placeholder {
          color: #A1A1AA !important;
          opacity: 1;
        }
      `}</style>
      </div>
    </div>
  );
}
