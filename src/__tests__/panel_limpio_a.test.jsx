import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { orderCardAlert } from '../lib/ownerOrdersOps.js';

// Panel limpio A (21 dic 2026, Jonathan): encabezado negocio +
// sección, imprimir y menú, una línea turno+hoy, sin «Ver corte»
// duplicado, sin recargar ni badge, filtros sin ceros, tarjeta con
// una sola alerta humana y FAB admin oculto dentro del panel.
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const TZ = 'America/Mexico_City';
// 21 dic 2026, 21:40 hora de la ciudad (UTC-6): la captura de
// Jonathan en Barbarella, pedido de ayer sin atender y por cobrar.
const NOW = new Date('2026-12-22T03:40:00Z');

const order = (over) => ({
  id: 'o1', status: 'nuevo', total: 1660, order_type: 'pickup',
  payment_method: 'efectivo', paid: false,
  created_at: '2026-12-20T23:49:00Z', ...over,
});

describe('alerta única de la tarjeta', () => {
  it('de ayer, sin atender y por cobrar: una sola línea, severidad alta', () => {
    const alert = orderCardAlert(order({}), { now: NOW, timeZone: TZ });
    expect(alert.parts.map((p) => p.kind)).toEqual(['carried', 'unattended', 'unpaid']);
    expect(alert.parts[0].days).toBe(1);
    expect(alert.severity).toBe('alta');
  });

  it('fresco y pagado no lleva alerta; fresco por cobrar solo avisa cobro', () => {
    const fresh = { created_at: '2026-12-22T03:38:00Z' };
    expect(orderCardAlert(order({ ...fresh, paid: true }), { now: NOW, timeZone: TZ }))
      .toEqual({ parts: [], severity: 'ninguna' });
    const unpaid = orderCardAlert(order(fresh), { now: NOW, timeZone: TZ });
    expect(unpaid.parts.map((p) => p.kind)).toEqual(['unpaid']);
    expect(unpaid.severity).toBe('media');
  });

  it('preparando con espera ámbar dice esperando; +20 min sube a alta', () => {
    const amber = orderCardAlert(
      order({ status: 'en_preparacion', paid: true, created_at: '2026-12-22T03:25:00Z' }),
      { now: NOW, timeZone: TZ },
    );
    expect(amber.parts).toEqual([{ kind: 'waiting', minutes: 15 }]);
    expect(amber.severity).toBe('media');
    const red = orderCardAlert(
      order({ status: 'listo', paid: true, created_at: '2026-12-22T03:10:00Z' }),
      { now: NOW, timeZone: TZ },
    );
    expect(red.parts[0].kind).toBe('waiting');
    expect(red.severity).toBe('alta');
  });

  it('cancelado no avisa cobro; entregado por cobrar sí', () => {
    expect(orderCardAlert(order({ status: 'cancelado' }), { now: NOW, timeZone: TZ }).parts)
      .toEqual([]);
    const delivered = orderCardAlert(
      order({ status: 'entregado', created_at: '2026-12-22T02:00:00Z' }),
      { now: NOW, timeZone: TZ },
    );
    expect(delivered.parts.map((p) => p.kind)).toEqual(['unpaid']);
  });
});

describe('cableado A limpio en el panel', () => {
  const panel = read('../components/owner/OwnerOrdersPanel.jsx');

  it('encabezado negocio+sección, imprimir y menú; sin compartir/recargar/badge', () => {
    expect(panel).toContain('{biz?.name}');
    expect(panel).toContain('headerMenuOpen');
    expect(panel).toContain("t('pedidos_panel_opciones', 'Opciones del panel')");
    expect(panel).toContain("t('pedidos_panel_enlace_copiar', 'Copiar enlace directo a mi panel')");
    expect(panel).toContain("aria-label={t('pedidos_imprimir_auto', 'Imprimir automáticamente')}");
    expect(panel).not.toContain("t('pedidos_actualizar'");
    expect(panel).not.toContain("name=\"share\"");
    expect(panel).not.toContain('counts.nuevo > 0');
  });

  it('una línea turno+hoy con activo de ayer; sin Ver corte ni hora de apertura', () => {
    expect(panel).toContain("t('pedidos_turno_abierto_ok', 'Turno abierto')");
    expect(panel).toContain("orders: t('pedidos_pedidos_de_hoy', 'pedidos de hoy')");
    expect(panel).toContain('carriedActiveCount');
    expect(panel).not.toContain("t('pedidos_ver_corte'");
    expect(panel).not.toContain("t('pedidos_turno_abierto_desde'");
    // Cerrar/abrir turno: menú del encabezado y pestaña Corte.
    expect(panel).toContain('handleCloseShift');
    expect(panel).toContain('handleOpenShift');
  });

  it('filtros sin ceros y tarjeta con una alerta, sin tiempos repetidos', () => {
    expect(panel).toContain("{label}{count > 0 ? ` ${count}` : ''}");
    expect(panel).toContain('orderCardAlert(order');
    expect(panel).toContain('alertLabel(alert)');
    expect(panel).not.toContain("t('pedidos_sin_atender',");
    expect(panel).toContain('borderLeft: `4px solid ${alertAccent}`');
    // Flujo de cocina y cobrar separado intactos.
    expect(panel).toContain('pedidos_aceptar_preparar');
    expect(panel).toContain("t('pedidos_cobrar', 'Cobrar')");
    expect(panel).toContain('pedidos_cancelar_pedido');
  });

  it('FAB admin oculto con el panel abierto y de vuelta al cerrar', () => {
    const app = read('../App.jsx');
    const store = read('../store/useUIStore.js');
    expect(panel).toContain('setOwnerPanelOpen(1)');
    expect(panel).toContain('setOwnerPanelOpen(-1)');
    expect(store).toContain('ownerPanelOpen: 0');
    expect(app).toContain('!ownerPanelOpen');
  });

  it('claves nuevas en ES y EN', () => {
    const es = read('../lib/i18n.js');
    const en = read('../lib/i18n-en.js');
    [
      'pedidos_sin_atender_corto', 'pedidos_esperando_min', 'pedidos_esperando_horas',
      'pedidos_por_cobrar', 'pedidos_pedido_de_hoy', 'pedidos_pedidos_de_hoy',
      'pedidos_activo_ayer', 'pedidos_activos_ayer', 'pedidos_panel_opciones',
    ].forEach((key) => {
      expect(es).toContain(`"${key}"`);
      expect(en).toContain(`"${key}"`);
    });
  });
});
