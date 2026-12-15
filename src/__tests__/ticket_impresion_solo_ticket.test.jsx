import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  buildOrderTicketText, ORDER_TICKET_PRINT_CSS, TICKET_PRINT_BODY_CLASS,
} from '../lib/orderTicket.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Impresión del ticket (14 dic 2026, Jonathan, Android): la vista
// previa salía en 3 páginas con toda la página (Mi Perfil, Mi
// Negocio, pie CITYMAP, navegación) y el ticket al final, pálido.
// Causa: el CSS de #765 solo ocultaba el interior del panel
// (.cg-owner-panel-main); #root, hermano del panel en el body,
// seguía imprimiéndose. Estos tests fijan el arreglo: ticket por
// portal a document.body + clase en el body que en @media print
// oculta todo hijo del body que no sea el ticket.
describe('ticket: al imprimir solo sale el ticket', () => {
  it('el CSS oculta toda la app (hijos del body), no solo el panel', () => {
    expect(TICKET_PRINT_BODY_CLASS).toBe('cg-printing-ticket');
    expect(ORDER_TICKET_PRINT_CSS).toContain('@media print');
    expect(ORDER_TICKET_PRINT_CSS).toContain(
      'body.cg-printing-ticket > *:not(.cg-ticket-print)',
    );
    expect(ORDER_TICKET_PRINT_CSS).toMatch(
      /> \*:not\(\.cg-ticket-print\) \{\s*display: none !important;/,
    );
    // Sin alto residual del body: nada de páginas extra en blanco.
    expect(ORDER_TICKET_PRINT_CSS).toContain('min-height: 0 !important');
    expect(ORDER_TICKET_PRINT_CSS).toContain('margin: 0 !important');
    // La regla vieja que solo ocultaba el panel ya no es el mecanismo.
    expect(ORDER_TICKET_PRINT_CSS).not.toContain('cg-owner-panel-main');
  });

  it('ticket negro sólido y fluido: ancho completo del papel, letra que escala', () => {
    expect(ORDER_TICKET_PRINT_CSS).toContain('@page { size: 80mm auto; margin: 4mm; }');
    // Sin ancho fijo: en 58/80mm usa el ancho útil y en Carta/A4 se
    // estira a toda la hoja en vez de salir chico centrado.
    expect(ORDER_TICKET_PRINT_CSS).toContain('width: 100%');
    expect(ORDER_TICKET_PRINT_CSS).not.toContain('width: 72mm');
    expect(ORDER_TICKET_PRINT_CSS).toContain('max-width: 100%');
    expect(ORDER_TICKET_PRINT_CSS).toContain('margin: 0; padding: 0 2mm;');
    expect(ORDER_TICKET_PRINT_CSS).toContain('font-size: clamp(11px, 4.6vw, 28px)');
    expect(ORDER_TICKET_PRINT_CSS).toContain('color: #000 !important');
    expect(ORDER_TICKET_PRINT_CSS).toContain('background: #fff !important');
    expect(ORDER_TICKET_PRINT_CSS).toContain('opacity: 1 !important');
    expect(ORDER_TICKET_PRINT_CSS).toContain('print-color-adjust: exact');
    // En pantalla el ticket sigue oculto: el panel no cambia.
    expect(ORDER_TICKET_PRINT_CSS).toMatch(/\.cg-ticket-print \{ display: none; \}/);
  });

  it('el panel monta el ticket por portal en document.body', () => {
    const panel = read('../components/owner/OwnerOrdersPanel.jsx');
    expect(panel).toContain("import { createPortal } from 'react-dom'");
    expect(panel).toContain('ORDER_TICKET_PRINT_CSS');
    expect(panel).toContain('<style>{ORDER_TICKET_PRINT_CSS}</style>');
    // El ticket es hijo directo del body (hermano de #root).
    expect(panel).toMatch(/ticketOrder && createPortal\(\s*<div className="cg-ticket-print"/);
    expect(panel).toContain('document.body,\n      )}');
    // Ya no se confía en ocultar solo el interior del panel.
    expect(panel).not.toContain('.cg-owner-panel-main { display: none');
  });

  it('la clase de impresión se pone antes de print y se quita en afterprint', () => {
    const panel = read('../components/owner/OwnerOrdersPanel.jsx');
    const add = panel.indexOf('document.body.classList.add(TICKET_PRINT_BODY_CLASS)');
    const print = panel.indexOf('window.print()', add);
    expect(add).toBeGreaterThan(-1);
    expect(print).toBeGreaterThan(add);
    // Limpieza en afterprint (en Android la vista previa es
    // asíncrona: quitar la clase justo tras print() puede
    // regenerarla con toda la página) y al desmontar el panel.
    expect(panel).toContain("window.addEventListener('afterprint', onAfterPrint)");
    expect(panel).toContain('document.body.classList.remove(TICKET_PRINT_BODY_CLASS)');
  });

  it('el contenido del ticket no cambia: datos completos, sin marcador', () => {
    const text = buildOrderTicketText({
      id: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
      customer_name: 'Daniel', customer_phone: '3112047441',
      order_type: 'delivery', address: 'Calle 1 #2', total: 260,
      created_at: '2026-12-14T18:30:00Z',
      notes: '[citymap pago=transferencia tipo=delivery moneda=MXN token=secreto]\nSin cebolla',
      items: [{ quantity: 2, name: 'Taco', line_total: 260, options: [] }],
    }, {
      bizName: 'Barbarella', currency: 'MXN', lang: 'es',
      timeZone: 'America/Mexico_City',
      labels: {
        ticket: 'Ticket de pedido', folio: 'Folio',
        folioPending: 'sin asignar', folioRef: 'Ref.', customer: 'Cliente',
        phone: 'Teléfono', type: 'Tipo', orderType: 'Domicilio',
        address: 'Dirección de envío', statusLabel: 'Estado',
        status: 'Nuevo', subtotal: 'Subtotal', total: 'Total',
        paymentLabel: 'Pago', payment: 'Transferencia',
        notes: 'Notas para el negocio',
      },
    });
    expect(text).toContain('Barbarella');
    // Sin folio guardado no se inventa: referencia etiquetada.
    expect(text).toContain('Folio: sin asignar (Ref. #567890)');
    expect(text).not.toContain('Folio: #567890');
    expect(text).toContain('12:30');
    expect(text).toContain('Cliente: Daniel');
    expect(text).toContain('Teléfono: 3112047441');
    expect(text).toContain('Dirección de envío: Calle 1 #2');
    expect(text).toContain('2× Taco');
    expect(text).toContain('Total  $260 MXN');
    expect(text).toContain('Pago: Transferencia');
    expect(text).not.toContain('[citymap');
    expect(text).not.toContain('secreto');
  });
});
