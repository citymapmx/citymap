import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import MaintenanceScreen from '../components/MaintenanceScreen.jsx';
import { MAINTENANCE_BYPASS_KEY, resolveMaintenanceBypass, setMaintenanceBypass } from '../lib/maintenanceBypass.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Acceso de administrador para saltar la pantalla de mantenimiento
// (29 nov 2026): 5 toques en el logo revelan «Ver el sitio», que guarda
// una marca local y muestra el sitio normal en ese dispositivo, mientras
// los visitantes siguen viendo el mantenimiento. Sin Supabase ni red.
describe('acceso de administrador al mantenimiento', () => {
  const app = read('../App.jsx');
  const screen = read('../components/MaintenanceScreen.jsx');
  const helper = read('../lib/maintenanceBypass.js');

  it('el helper es seguro sin ventana (SSR) y no depende de Supabase ni de la red', () => {
    expect(MAINTENANCE_BYPASS_KEY).toBe('maintenanceBypass');
    expect(() => resolveMaintenanceBypass()).not.toThrow();
    expect(resolveMaintenanceBypass()).toBe(false);
    expect(() => setMaintenanceBypass(true)).not.toThrow();
    expect(helper).toContain('localStorage');
    expect(helper).toContain('sin-mantenimiento');
    expect(helper).toContain('mantenimiento');
    expect(helper).not.toContain('supabase');
    expect(helper).not.toContain('fetch(');
    expect(helper).not.toContain('http');
  });

  it('la pantalla no muestra el acceso hasta tocar el logo 5 veces', () => {
    const html = renderToStaticMarkup(<MaintenanceScreen dark={false} />);
    // El texto de mantenimiento sigue igual.
    expect(html).toContain('Estamos en mantenimiento');
    expect(html).toContain('Espera la próxima actualización. Volvemos pronto.');
    // Discreto: sin toques no hay botón de acceso.
    expect(html).not.toContain('Ver el sitio');
    // El disparador existe en el código: 5 toques en el logo.
    expect(screen).toContain('BYPASS_TAPS = 5');
    expect(screen).toContain('onClick={handleLogoTap}');
    expect(screen).toContain("setMaintenanceBypass(true)");
    expect(screen).toContain('window.location.reload()');
  });

  it('App.jsx muestra el sitio normal con el bypass y el mantenimiento sin él', () => {
    expect(app).toContain('resolveMaintenanceBypass');
    expect(app).toContain('if (MAINTENANCE_MODE && !maintenanceBypass)');
    // El bypass se resuelve antes del early return de mantenimiento.
    const bypassAt = app.indexOf('const maintenanceBypass = resolveMaintenanceBypass()');
    const maintenanceAt = app.indexOf('if (MAINTENANCE_MODE && !maintenanceBypass)');
    expect(bypassAt).toBeGreaterThan(-1);
    expect(maintenanceAt).toBeGreaterThan(-1);
    expect(bypassAt).toBeLessThan(maintenanceAt);
  });

  it('con el bypass activo hay forma discreta de volver al mantenimiento', () => {
    expect(app).toContain('Volver a mantenimiento');
    expect(app).toContain('setMaintenanceBypass(false)');
    // Y por parámetro en la URL (?mantenimiento=1 lo quita).
    expect(helper).toContain("params.get('mantenimiento') === '1'");
  });
});
