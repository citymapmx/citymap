// Hoja del kit «Compartir mi menú» (opción A, Jonathan, 11 dic 2026):
// WhatsApp con mensaje ya escrito, Instagram (compartir nativo; si no
// hay, copiar enlace con aviso), copiar enlace y QR del menú
// mostrable y descargable. Vive junto a «Compartir mi negocio»
// (BizShareHub) en Mi Perfil; no lo duplica: aquel es tarjetas para
// redes/imprimir, este es el enlace directo del menú para pedir.
//
// Solo con menú activo que puede recibir pedidos (canShareMenuKit):
// sin platillos con precio la hoja lo dice y no ofrece nada. Sin
// WhatsApp también se ofrece: el pedido llega al panel del negocio.
// Sin blur de pantalla completa (el fondo lo pone AccountView).
import React, { useEffect, useMemo, useState } from 'react';
import Icon from './ui/Icon.jsx';
import { useTranslation } from '../hooks/useTranslation.js';
import { useUIStore } from '../store/useUIStore.js';
import { useDataStore } from '../store/useDataStore.js';
import { generateMenuQrDataUrl, loadMenuItems } from '../lib/shareCard.js';
import {
  buildMenuKitUrl,
  buildMenuKitWhatsAppMessage,
  buildMenuKitWhatsAppUrl,
  canShareMenuKit,
} from '../lib/menuShareKit.js';

export default function MenuShareKitSheet({
  biz,
  T,
  toast$: toastProp,
  onClose,
  isAdmin = false,
  menuItems: menuItemsProp = null,
}) {
  const { t } = useTranslation();
  const storeToast = useUIStore((s) => s.toast$);
  const toast$ = toastProp || storeToast;
  const cities = useDataStore((s) => s.cities);

  const [menuItems, setMenuItems] = useState(() =>
    Array.isArray(menuItemsProp) ? menuItemsProp : null,
  );
  useEffect(() => {
    let alive = true;
    if (Array.isArray(menuItemsProp)) {
      setMenuItems(menuItemsProp);
      return undefined;
    }
    if (!biz?.id) {
      setMenuItems(null);
      return undefined;
    }
    setMenuItems(null);
    loadMenuItems(biz.id).then((items) => {
      if (alive) setMenuItems(items);
    });
    return () => {
      alive = false;
    };
  }, [menuItemsProp, biz?.id]);

  const hasMenuItems = Array.isArray(menuItems) ? menuItems.length > 0 : null;
  const eligible = canShareMenuKit(biz, { isOwner: true, isAdmin, hasMenuItems });
  const url = useMemo(() => buildMenuKitUrl(biz, cities), [biz, cities]);
  const qrDataUrl = useMemo(
    () => (eligible && url ? generateMenuQrDataUrl(url) : null),
    [eligible, url],
  );

  const copyLink = async (notice) => {
    if (!url) return;
    try {
      await navigator.clipboard?.writeText(url);
      toast$(notice || t('compartir_enlace_copiado', 'Enlace copiado'));
    } catch {
      toast$(url);
    }
  };

  // Instagram no acepta enlaces por URL: se usa el compartir nativo
  // (ahí el dueño elige Instagram) y, si no existe, se copia el
  // enlace con aviso para pegarlo en su historia o bio.
  const shareInstagram = async () => {
    if (!url) return;
    try {
      if (navigator.share) {
        await navigator.share({
          title: biz?.name || '',
          text: buildMenuKitWhatsAppMessage(biz, url),
          url,
        });
        return;
      }
      throw new Error('no-share');
    } catch (e) {
      if (e?.name === 'AbortError') return;
      await copyLink(
        t('kit_menu_instagram_copiado', 'Enlace copiado: pégalo en tu historia o bio de Instagram'),
      );
    }
  };

  const row = (key, icon, title, subtitle, onOpen, href) => {
    const style = {
      width: '100%',
      display: 'flex',
      alignItems: 'center',
      gap: 12,
      padding: '14px',
      background: T.bg,
      border: `1px solid ${T.border}`,
      borderRadius: 16,
      color: T.text,
      cursor: 'pointer',
      textAlign: 'left',
      fontFamily: 'inherit',
      textDecoration: 'none',
      boxSizing: 'border-box',
    };
    const inner = (
      <>
        <div
          style={{
            background: T.white,
            padding: 10,
            borderRadius: 12,
            boxShadow: '0 4px 12px rgba(0,0,0,0.05)',
            flexShrink: 0,
          }}
        >
          <Icon name={icon} size={24} color={T.text} />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 800, fontSize: 14 }}>{title}</div>
          <div style={{ fontSize: 12, color: T.sub, marginTop: 2 }}>{subtitle}</div>
        </div>
        <span style={{ fontWeight: 800, fontSize: 13, flexShrink: 0 }}>
          {`${t('compartir_abrir', 'Abrir')} ›`}
        </span>
      </>
    );
    return href ? (
      <a key={key} href={href} target="_blank" rel="noreferrer" className="press" style={style}>
        {inner}
      </a>
    ) : (
      <button key={key} onClick={onOpen} className="press" style={style}>
        {inner}
      </button>
    );
  };

  return (
    <div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          marginBottom: 12,
          position: 'relative',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            fontWeight: 800,
            fontSize: 20,
            color: T.text,
          }}
        >
          <Icon name="share" size={22} /> {t('kit_menu_titulo', 'Compartir mi menú')}
        </div>
        {onClose && (
          <button
            onClick={onClose}
            aria-label={t('cerrar', 'Cerrar')}
            style={{
              position: 'absolute',
              right: 0,
              background: T.bg,
              color: T.text,
              border: 'none',
              width: 32,
              height: 32,
              borderRadius: '50%',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="x" size={14} />
          </button>
        )}
      </div>

      <p style={{ fontSize: 14, color: T.sub, margin: '0 0 20px 0', lineHeight: 1.5, textAlign: 'center' }}>
        {t('kit_menu_desc', 'Comparte el enlace directo a tu menú para que te pidan por WhatsApp.')}
      </p>

      {!eligible ? (
        <p style={{ fontSize: 14, color: T.sub, margin: 0, lineHeight: 1.5, textAlign: 'center' }}>
          {hasMenuItems === null
            ? t('kit_menu_cargando', 'Cargando tu menú…')
            : t(
                'kit_menu_sin_menu',
                'Tu menú aún no está activo o falta tu WhatsApp. Actívalo y vuelve para compartirlo.',
              )}
        </p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {row(
            'kit-whatsapp',
            'whatsapp',
            'WhatsApp',
            t('kit_menu_whatsapp_desc', 'Mensaje ya escrito con el enlace de tu menú'),
            null,
            buildMenuKitWhatsAppUrl(biz, url),
          )}
          {row(
            'kit-instagram',
            'instagram',
            'Instagram',
            t('kit_menu_instagram_desc', 'Compártelo en tu historia o bio'),
            shareInstagram,
          )}
          {row(
            'kit-copiar',
            'share',
            t('kit_menu_copiar', 'Copiar enlace'),
            url,
            () => copyLink(),
          )}
          {qrDataUrl && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 10,
                padding: '16px 14px',
                background: T.bg,
                border: `1px solid ${T.border}`,
                borderRadius: 16,
              }}
            >
              <img
                src={qrDataUrl}
                alt={t('kit_menu_qr_alt', 'Código QR de tu menú')}
                width={180}
                height={180}
                style={{ borderRadius: 12, background: '#fff' }}
              />
              <div style={{ fontWeight: 800, fontSize: 14, color: T.text }}>
                {t('kit_menu_qr', 'QR de tu menú')}
              </div>
              <div style={{ fontSize: 12, color: T.sub, textAlign: 'center' }}>
                {t('kit_menu_qr_desc', 'Escanea y pide: ponlo en tu mesa o mostrador')}
              </div>
              <a
                href={qrDataUrl}
                download={`qr-menu-${biz?.slug || biz?.id || 'negocio'}.png`}
                className="press"
                style={{
                  padding: '12px 16px',
                  background: T.text,
                  color: T.white,
                  borderRadius: 12,
                  fontSize: 14,
                  fontWeight: 800,
                  textDecoration: 'none',
                  fontFamily: 'inherit',
                }}
              >
                {t('compartir_descargar', 'Descargar')}
              </a>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
