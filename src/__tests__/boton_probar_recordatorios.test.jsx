import fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// AdminPanel importa useGMaps (window.google) y useUIStore (localStorage);
// en Node no existen: se ponen con vi.hoisted para que corran ANTES de los
// imports (que vitest eleva por encima del cuerpo del archivo).
vi.hoisted(() => {
  if (typeof globalThis.window === "undefined") {
    globalThis.window = { location: { hostname: "citymap.mx", pathname: "/" }, confirm: () => true };
  }
  if (typeof globalThis.localStorage === "undefined") {
    globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  }
});

import { callRecordatorios, groupReminderPlan, reminderTimeFromBody, summarizeChangeAlerts } from '../components/AdminPanel.jsx';
import { sb } from '../lib/supabase.js';

const SRC = fs.readFileSync(new URL('../components/AdminPanel.jsx', import.meta.url), 'utf8');

const PLAN = [
  { eventId: 'ev-calamaro', userId: 'u1', title: 'Andrés Calamaro', body: 'Hoy a las 9:00 p. m. en el Teatro Diana. ¡Nos vemos ahí!', deepLink: '/evento/guadalajara/andres-calamaro' },
  { eventId: 'ev-calamaro', userId: 'u2', title: 'Andrés Calamaro', body: 'Hoy a las 9:00 p. m. en el Teatro Diana. ¡Nos vemos ahí!', deepLink: '/evento/guadalajara/andres-calamaro' },
  { eventId: 'ev-otro', userId: 'u1', title: 'Show Sin Hora', body: 'Hoy en el Teatro Diana. ¡Hoy es el día!', deepLink: '/evento/x/show' },
];

describe('botón Probar recordatorios: hora en 12 h desde el mensaje', () => {
  it('saca "9:00 p. m." del cuerpo nuevo (con recinto)', () => {
    expect(reminderTimeFromBody('Hoy a las 9:00 p. m. en el Teatro Diana. ¡Nos vemos ahí!')).toBe('9:00 p. m.');
  });
  it('también lee el formato viejo (por compatibilidad con avisos ya guardados)', () => {
    expect(reminderTimeFromBody('Hoy es el concierto de Andrés Calamaro a las 9:00 p. m., no te lo pierdas')).toBe('9:00 p. m.');
  });
  it('sin "a las" devuelve null', () => {
    expect(reminderTimeFromBody('Hoy en el Teatro Diana. ¡Hoy es el día!')).toBeNull();
    expect(reminderTimeFromBody('Hoy. ¡Ya casi!')).toBeNull();
    expect(reminderTimeFromBody('')).toBeNull();
    expect(reminderTimeFromBody(null)).toBeNull();
  });
});

describe('botón Probar recordatorios: agrupar el plan por evento', () => {
  it('agrupa por evento con título, hora y número de usuarios', () => {
    const groups = groupReminderPlan(PLAN);
    expect(groups).toHaveLength(2);
    const calamaro = groups.find((g) => g.eventId === 'ev-calamaro');
    expect(calamaro.title).toBe('Andrés Calamaro');
    expect(calamaro.time).toBe('9:00 p. m.');
    expect(calamaro.users).toBe(2);
    const otro = groups.find((g) => g.eventId === 'ev-otro');
    expect(otro.users).toBe(1);
    expect(otro.time).toBeNull();
  });
  it('plan vacío o nulo no rompe', () => {
    expect(groupReminderPlan([])).toEqual([]);
    expect(groupReminderPlan(null)).toEqual([]);
  });
});

describe('escaneo de cambios en favoritos: resumen del endpoint', () => {
  it('resume el dry: revisados, eventos con cambio y usuarios, sin enviados', () => {
    const summary = summarizeChangeAlerts({
      scanned: 3,
      snapshotsSaved: 0,
      changed: [
        { eventId: 'ev1', changed: ['precio'], users: 2, title: 'Actualización: Show', body: 'Cambió el precio.' },
        { eventId: 'ev2', changed: ['fecha', 'lugar'], users: 1, title: 'Actualización: Otro', body: 'Cambió la fecha y el lugar.' },
      ],
      sent: [],
      failed: [],
      skipped: 0,
      error: null,
    });
    expect(summary.scanned).toBe(3);
    expect(summary.changedEvents).toBe(2);
    expect(summary.users).toBe(3);
    expect(summary.sent).toBe(0);
    expect(summary.error).toBeNull();
  });

  it('resume el envío real: enviados, fallidos, omitidos, fotos y error', () => {
    const summary = summarizeChangeAlerts({
      scanned: 1,
      snapshotsSaved: 1,
      changed: [{ eventId: 'ev1', changed: ['precio'], users: 2 }],
      sent: [{ eventId: 'ev1', userId: 'u1' }],
      failed: [{ eventId: 'ev1', userId: 'u2', error: 'push caído' }],
      skipped: 1,
      error: null,
    });
    expect(summary.sent).toBe(1);
    expect(summary.failed).toHaveLength(1);
    expect(summary.skipped).toBe(1);
    expect(summary.snapshotsSaved).toBe(1);
    expect(summarizeChangeAlerts({ error: 'falta tabla' }).error).toBe('falta tabla');
    expect(summarizeChangeAlerts(null)).toBeNull();
    expect(summarizeChangeAlerts(undefined)).toBeNull();
  });
});

describe('botón Probar recordatorios: llamada al endpoint', () => {
  beforeEach(() => {
    sb._token = 'tok-test';
    vi.stubGlobal('fetch', vi.fn());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    sb._token = null;
  });

  it('el simulacro llama con {recordatorios:true, dry:true} y el JWT de sesión', async () => {
    fetch.mockResolvedValue({ ok: true, json: async () => ({ ok: true, dry: true, today: '2026-11-11', events: 1, reminders: 2, plan: PLAN, sent: [], failed: [], skipped: 0 }) });
    const data = await callRecordatorios(true);
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, opts] = fetch.mock.calls[0];
    expect(url).toBe('https://citymap.mx/api/send-notification');
    expect(opts.method).toBe('POST');
    expect(opts.headers.Authorization).toBe('Bearer tok-test');
    expect(JSON.parse(opts.body)).toEqual({ recordatorios: true, dry: true });
    expect(data.reminders).toBe(2);
  });

  it('el envío real llama sin dry', async () => {
    fetch.mockResolvedValue({ ok: true, json: async () => ({ ok: true, dry: false, today: '2026-11-11', events: 1, reminders: 2, sent: [{ eventId: 'ev-calamaro', userId: 'u1' }], failed: [], skipped: 0 }) });
    const data = await callRecordatorios(false);
    const body = JSON.parse(fetch.mock.calls[0][1].body);
    expect(body).toEqual({ recordatorios: true });
    expect('dry' in body).toBe(false);
    expect(data.sent).toHaveLength(1);
  });

  it('si el servidor responde error, se muestra el mensaje del servidor', async () => {
    fetch.mockResolvedValue({ ok: false, status: 401, json: async () => ({ error: 'Unauthorized' }) });
    await expect(callRecordatorios(true)).rejects.toThrow('Unauthorized');
  });

  it('si el fetch falla, rechaza', async () => {
    fetch.mockRejectedValue(new Error('Network error'));
    await expect(callRecordatorios(true)).rejects.toThrow('Network error');
  });
});

describe('botón Probar recordatorios: interfaz en AdminPanel', () => {
  it('hay botón "Probar recordatorios" y bloque "Recordatorios de eventos"', () => {
    expect(SRC).toContain('Recordatorios de eventos');
    expect(SRC).toContain('Probar recordatorios');
    expect(SRC).toContain('handleTestReminders');
  });
  it('"Enviar escaneo ahora" aparece tras el simulacro aunque haya 0 recordatorios', () => {
    expect(SRC).toContain('Enviar escaneo ahora');
    expect(SRC).not.toMatch(/remPlan\.reminders > 0 && !remSent/);
    expect(SRC).not.toContain('if (!remPlan || !remPlan.reminders) return;');
    // Sin simulacro previo no hay botón: el envío real solo vive dentro del bloque del plan.
    expect(SRC).toMatch(/\{remPlan && \(/);
    expect(SRC).toMatch(/\{!remSent && \(/);
  });
  it('la confirmación explica recordatorios de hoy y alertas de cambio en favoritos', () => {
    expect(SRC).toContain('Enviar el escaneo ahora?');
    expect(SRC).toContain('Recordatorios de hoy:');
    expect(SRC).toContain('Alertas de cambio en favoritos:');
    expect(SRC).toContain('fotos iniciales de favoritos sin foto previa');
  });
  it('muestra el plan (fecha, eventos, recordatorios, omitidos, lista por evento) y el resultado del envío', () => {
    expect(SRC).toContain('remPlan.today');
    expect(SRC).toContain('remPlan.events');
    expect(SRC).toContain('remPlan.reminders');
    expect(SRC).toContain('remPlan.skipped');
    expect(SRC).toContain('groupReminderPlan(remPlan.plan)');
    expect(SRC).toContain('remSent.sent');
    expect(SRC).toContain('remSent.failed');
    // Resumen de cambios en dry y en envío real, con error visible si viene.
    expect(SRC).toContain('renderChangeSummary(remPlan, false)');
    expect(SRC).toContain('renderChangeSummary(remSent, true)');
    expect(SRC).toContain('Cambios en favoritos:');
    expect(SRC).toContain('Alertas de cambio enviadas:');
    expect(SRC).toContain('Error en cambios:');
  });
  it('hay estado de carga y mensaje de error visible', () => {
    expect(SRC).toContain('Calculando...');
    expect(SRC).toContain('remError');
    expect(SRC).toContain('setRemError');
  });
  it('el enviador manual de pushes existente no se toca', () => {
    expect(SRC).toContain('Enviar Notificación Masiva');
    expect(SRC).toContain('Enviar prueba a mi cuenta');
    expect(SRC).toContain('handleSend');
  });
});
