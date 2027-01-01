import fs from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  if (typeof globalThis.window === 'undefined') {
    globalThis.window = { location: { hostname: 'citymap.mx', pathname: '/' } };
  }
  if (typeof globalThis.localStorage === 'undefined') {
    globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  }
});

import { reminderScanConfirmationSummary } from '../components/AdminPanel.jsx';

const SRC = fs.readFileSync(new URL('../components/AdminPanel.jsx', import.meta.url), 'utf8');
const PUSH = SRC.slice(SRC.indexOf('function PushTab'));
const REMINDERS = PUSH.slice(PUSH.indexOf('const handleTestReminders'), PUSH.indexOf('const renderChangeSummary'));

describe('Admin Push: confirmación propia del escaneo de recordatorios', () => {
  it('resume el simulacro: recordatorios, cambios y usuarios', () => {
    const summary = reminderScanConfirmationSummary({
      today: '2027-01-01',
      events: 2,
      reminders: 3,
      skipped: 1,
      changes: {
        scanned: 5,
        changed: [
          { eventId: 'ev1', changed: ['precio'], users: 2, title: 'Actualización: Show', body: 'Ahora cuesta $150.' },
        ],
        error: null,
      },
    });
    expect(summary).toMatchObject({
      today: '2027-01-01',
      events: 2,
      reminders: 3,
      skipped: 1,
      changeText: '1 evento(s) favorito(s) con cambio para 2 usuario(s)',
      scanned: 5,
      error: null,
    });
    expect(summary.changed).toHaveLength(1);
  });

  it('sin resumen de cambios y con error del simulacro no rompe', () => {
    expect(reminderScanConfirmationSummary({ reminders: 0 }).changeText)
      .toBe('el escaneo de cambios en favoritos');
    expect(reminderScanConfirmationSummary({ changes: { error: 'falta tabla' } }).error)
      .toBe('falta tabla');
    expect(reminderScanConfirmationSummary(null).reminders).toBe(0);
  });

  it('handleSendReminders abre el modal y ya no usa window.confirm', () => {
    expect(REMINDERS).toContain('setPendingReminders(reminderScanConfirmationSummary(remPlan))');
    expect(REMINDERS).not.toContain('window.confirm(');
    expect(PUSH).toContain('admin-reminders-confirm-title');
    expect(PUSH).toContain('¿Enviar el escaneo ahora?');
    expect(PUSH).toContain('Resumen del simulacro');
    expect(PUSH).toContain('Recordatorios de hoy:');
    expect(PUSH).toContain('Alertas de cambio en favoritos:');
    expect(PUSH).toContain('fotos iniciales de favoritos sin foto previa');
    expect(PUSH).toContain('Cancelar');
    expect(PUSH).toContain('"Sí, enviar"');
  });

  it('el modal se adapta a claro y oscuro y queda sobre el Admin', () => {
    const modal = PUSH.slice(PUSH.indexOf('pendingReminders &&'));
    expect(modal).toContain('zIndex: 100010');
    expect(modal).toContain('background: T.dark ? "#18181B" : "#FFFFFF"');
    expect(modal).toContain('color: T.dark ? "#FAFAFA" : "#18181B"');
    expect(modal).toContain('background: T.dark ? "#FAFAFA" : "#18181B"');
    expect(modal).toContain('role="dialog"');
    expect(modal).toContain('aria-modal="true"');
  });

  it('anti doble envío: guarda síncrona y botones deshabilitados con el modal abierto', () => {
    expect(PUSH).toContain('const remInFlightRef = useRef(false)');
    expect(REMINDERS).toContain('if (!pendingReminders || remLoading || remInFlightRef.current) return;');
    expect(REMINDERS).toContain('remInFlightRef.current = true;');
    expect(REMINDERS).toContain('remInFlightRef.current = false;');
    expect(PUSH).toContain('disabled={remLoading || !!pendingReminders}');
  });

  it('no cambia el endpoint: el envío real sigue siendo callRecordatorios(false)', () => {
    expect(REMINDERS).toContain('const data = await callRecordatorios(false);');
    expect(SRC).toContain('body: JSON.stringify(dry ? { recordatorios: true, dry: true } : { recordatorios: true })');
  });
});
