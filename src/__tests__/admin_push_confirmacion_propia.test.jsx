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

import { pushConfirmationSummary } from '../components/AdminPanel.jsx';

const SRC = fs.readFileSync(new URL('../components/AdminPanel.jsx', import.meta.url), 'utf8');
const PUSH = SRC.slice(SRC.indexOf('function PushTab'));

describe('Admin Push: confirmación propia en vez de confirm nativo', () => {
  it('resume audiencia global con el texto exacto a enviar', () => {
    expect(pushConfirmationSummary({
      title: '¡Feliz 2027!',
      body: 'Brindemos por un año lleno de sueños cumplidos.',
    })).toEqual({
      audience: 'Todos los dispositivos suscritos, en todas las ciudades',
      title: '¡Feliz 2027!',
      body: 'Brindemos por un año lleno de sueños cumplidos.',
      destination: 'Solo la app',
    });
  });

  it('resume ciudad por nombre y destino seleccionado', () => {
    expect(pushConfirmationSummary({
      title: 'Hola',
      body: 'Mensaje',
      targetCity: 'guadalajara',
      cities: [{ slug: 'guadalajara', name: 'Guadalajara' }],
      deepLinkType: 'event',
      selectedItem: { title: 'Concierto' },
    })).toMatchObject({
      audience: 'Dispositivos suscritos en Guadalajara',
      destination: 'Concierto',
    });
  });

  it('la prueba conserva audiencia propia y textos por defecto', () => {
    expect(pushConfirmationSummary({ testSelf: true })).toEqual({
      audience: 'Solo los dispositivos vinculados a tu cuenta de administrador',
      title: 'Prueba de CityMap',
      body: 'Si recibiste este aviso, tu dispositivo está recibiendo notificaciones.',
      destination: 'Solo la app',
    });
  });

  it('handleSend abre el modal y ya no usa window.confirm para el push manual', () => {
    const manual = PUSH.slice(PUSH.indexOf('const handleSend'), PUSH.indexOf('const handleTestReminders'));
    expect(manual).toContain('setPendingSend({');
    expect(manual).not.toContain('window.confirm');
    expect(PUSH).toContain('role="dialog"');
    expect(PUSH).toContain('aria-modal="true"');
    expect(PUSH).toContain('Audiencia:');
    expect(PUSH).toContain('pendingSend.title');
    expect(PUSH).toContain('pendingSend.body');
    expect(PUSH).toContain('Cancelar');
    expect(PUSH).toContain('pendingSend.testSelf ? "Enviar prueba" : "Enviar"');
  });

  it('el modal se adapta a claro y oscuro y queda sobre el Admin', () => {
    expect(PUSH).toContain('zIndex: 100010');
    expect(PUSH).toContain('background: T.dark ? "#18181B" : "#FFFFFF"');
    expect(PUSH).toContain('color: T.dark ? "#FAFAFA" : "#18181B"');
    expect(PUSH).toContain('background: T.dark ? "#FAFAFA" : "#18181B"');
  });

  it('anti doble clic: guarda síncrona, botones deshabilitados y snapshot confirmado', () => {
    expect(PUSH).toContain('const sendInFlightRef = useRef(false)');
    expect(PUSH).toContain('if (!pendingSend || loading || sendInFlightRef.current) return;');
    expect(PUSH).toContain('sendInFlightRef.current = true;');
    expect(PUSH).toContain('sendInFlightRef.current = false;');
    expect(PUSH).toContain('disabled={loading || !!pendingSend}');
    expect(PUSH).toContain('title: pending.title');
    expect(PUSH).toContain('body: pending.body');
    expect(PUSH).toContain('target_city: pending.targetCity || null');
    expect(PUSH).toContain('test_self: pending.testSelf');
  });

  it('no cambia endpoint ni audiencia enviada', () => {
    expect(PUSH).toContain('fetch("https://citymap.mx/api/send-notification"');
    expect(PUSH).toContain('imageUrl: pending.imgUrl || destImage');
    expect(PUSH).toContain('deepLink,');
  });
});
