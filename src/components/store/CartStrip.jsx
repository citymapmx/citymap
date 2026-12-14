import { lazy, Suspense, useEffect, useState } from 'react';
import Icon from '../ui/Icon.jsx';
import { useCart } from '../../hooks/useCart.js';

// El carrito solo se monta tras abrirlo una vez (hallazgo #6): con el
// lazy() solo no bastaba, porque CartDrawer se renderizaba siempre
// (oculto) y su chunk igual se descargaba en el primer pintado. Una
// vez abierto queda montado: conserva el nombre, la dirección y las
// notas escritos y no se vuelve a cargar al reabrir.
const CartDrawer = lazy(() => import('./CartDrawer.jsx'));

// Franja del carrito en la ficha del negocio (S7, ficha lenta, 2 dic
// 2026): lo único visible que dejaba BusinessStore incrustado en
// DetailView era esta franja — el menú incrustado nunca se veía
// (showMenuModal nacía en false y nada lo ponía en true) — y para
// pintarla BusinessStore pedía el menú COMPLETO al montar
// (~272 KB en Barbarella: 38 categorías, 893 productos). Esta franja
// mínima lee useCart (persistido en localStorage) sin pedir
// categorías: si el carrito tiene productos de ESTE negocio, muestra
// la franja con su drawer; si no, no renderiza nada (sin espacio
// muerto, como antes con el carrito vacío). El flujo «VER MENÚ» no
// pasa por aquí: navega a /:ciudad/:slug/menu (MenuView).
export default function CartStrip({ business, T }) {
  const { items, businessId, isOpen: cartIsOpen, setIsOpen, clearCart } = useCart();
  // El carrito es de un solo negocio: si es de otro, en esta ficha no
  // hay franja (antes BusinessStore contaba cualquier carrito, aunque
  // fuera de otro negocio).
  const cartCount = businessId === business?.id
    ? items.reduce((acc, item) => acc + item.quantity, 0)
    : 0;
  const [cartMounted, setCartMounted] = useState(false);
  useEffect(() => { if (cartIsOpen) setCartMounted(true); }, [cartIsOpen]);

  // Presencia (pro) es menú visor: ni un carrito viejo guardado debe
  // mostrar la franja ni abrir el flujo de pedido en la ficha. Sin
  // WhatsApp sí hay pedido: llega al panel del negocio (14 dic 2026).
  if (business?.plan === 'pro') return null;
  if (cartCount === 0) return null;

  return (
    <div style={{ marginTop: 24 }}>
      <div style={{ margin: '0 16px', marginBottom: 24 }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: 16, gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', maxWidth: 400, marginTop: 4, padding: '0 4px' }}>
            <div
              onClick={() => setIsOpen(true)}
              className="press"
              style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', color: T?.green || '#16A34A' }}
            >
              <Icon name="shopping-cart" size={18} color="currentColor" />
              <span style={{ fontSize: 15, fontWeight: 700 }}>Tienes productos en tu carrito</span>
            </div>
            <div
              onClick={clearCart}
              className="press"
              style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', color: '#EF4444' }}
            >
              <Icon name="trash" size={16} color="currentColor" />
              <span style={{ fontSize: 15, fontWeight: 700 }}>Vaciar</span>
            </div>
          </div>
        </div>
      </div>

      {cartMounted && (
        <Suspense fallback={null}>
          <CartDrawer business={business} T={T} />
        </Suspense>
      )}
    </div>
  );
}
