// Índice del carrito por producto (11 dic 2026, auditoría de
// desperdicio, tanda 3, hallazgo 5): cada fila del menú hacía
// `items.filter(i => i.product.id === product.id)` en cada render
// — en menús de 645–893 productos eso es recorrer el carrito 893
// veces por toque, además de repintar todas las filas. El índice se
// construye una vez por cambio del carrito y cada fila lee su
// entrada en O(1). Solo primitivos (total, primer y último ítem)
// para que la fila memoizada no se repinte si lo suyo no cambió:
// el stepper usa el primer ítem sin opciones y el último con
// opciones, igual que antes.
export function buildCartByProduct(items) {
  const byProduct = new Map();
  for (const item of items || []) {
    const productId = item?.product?.id;
    if (productId == null) continue;
    const entry = byProduct.get(productId);
    if (entry) {
      entry.total += item.quantity;
      entry.lastId = item.id;
      entry.lastQty = item.quantity;
    } else {
      byProduct.set(productId, {
        total: item.quantity,
        firstId: item.id,
        firstQty: item.quantity,
        lastId: item.id,
        lastQty: item.quantity,
      });
    }
  }
  return byProduct;
}
