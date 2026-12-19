import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('Notificaciones iOS: registro completo y prompt al iniciar sesión', () => {
  it('App.entitlements declara aps-environment', () => {
    const ent = read('../../ios/App/App/App.entitlements');
    expect(ent).toContain('<key>aps-environment</key>');
  });

  it('AppDelegate reenvía token y error a Capacitor', () => {
    const swift = read('../../ios/App/App/AppDelegate.swift');
    expect(swift).toContain('didRegisterForRemoteNotificationsWithDeviceToken');
    expect(swift).toContain('.capacitorDidRegisterForRemoteNotifications');
    expect(swift).toContain('didFailToRegisterForRemoteNotificationsWithError');
    expect(swift).toContain('.capacitorDidFailToRegisterForRemoteNotifications');
  });

  it('Package.swift incluye push-notifications con ruta del repo', () => {
    const pkg = read('../../ios/App/CapApp-SPM/Package.swift');
    expect(pkg).toContain('CapacitorPushNotifications');
    expect(pkg).toContain('../../../node_modules/@capacitor/push-notifications');
    expect(pkg).not.toContain('citymap-seo');
    expect(pkg).not.toContain('citymap-ios-plan');
  });

  it('el prompt se pide una sola vez por usuario y solo en prompt', () => {
    const hook = read('../hooks/usePushNotifications.js');
    expect(hook).toContain('cg_push_prompt_asked_${user.id}');
    expect(hook).toContain("result.receive !== 'prompt'");
    expect(hook).toContain('requestPermissions()');
    // Denegado: sin reintento automático (el retorno cubre denied).
    expect(hook).not.toContain("result.receive === 'denied'");
    // Solo nativo y token guardado solo con sesión, como antes.
    expect(hook).toContain('Capacitor.isNativePlatform()');
    expect(hook).toContain('if (!u?.id || !sb._token) return;');
  });
});
