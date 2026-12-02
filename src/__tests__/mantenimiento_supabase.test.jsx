import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import MaintenanceScreen from '../components/MaintenanceScreen.jsx';
import { MAINTENANCE_MODE } from '../lib/constants.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Pantalla de mantenimiento (29 nov 2026, Supabase restringido por
// exceed_egress_quota): a pantalla completa, sin depender de Supabase ni de
// la red, hasta el 2 dic (reseteo de cuota) o hasta que se pague Pro.
describe('pantalla de mantenimiento', () => {
  const app = read('../App.jsx');
  const screen = read('../components/MaintenanceScreen.jsx');
  const constants = read('../lib/constants.js');

  it('la bandera de mantenimiento está apagada (Supabase volvió el 1 dic 2026 23:23)', () => {
    expect(MAINTENANCE_MODE).toBe(false);
    expect(constants).toContain('export const MAINTENANCE_MODE = false');
  });

  it('App.jsx pinta la pantalla de mantenimiento antes del onboarding y del inicio', () => {
    expect(app).toContain("import MaintenanceScreen from \"./components/MaintenanceScreen.jsx\"");
    expect(app).toContain('MAINTENANCE_MODE');
    expect(app).toContain('<MaintenanceScreen dark={dark} />');
    // El early return va antes del onboarding (el comentario del
    // onboarding marca el inicio de ese bloque). Con bypass de
    // administrador (29 nov 2026): la condición exige no tener la marca.
    const maintenanceAt = app.indexOf('if (MAINTENANCE_MODE && !maintenanceBypass)');
    const onboardingAt = app.indexOf('Prevent background HomeView rendering before onboarding');
    expect(maintenanceAt).toBeGreaterThan(-1);
    expect(onboardingAt).toBeGreaterThan(-1);
    expect(maintenanceAt).toBeLessThan(onboardingAt);
  });

  it('la pantalla muestra logo local, título y mensaje en modo claro y oscuro', () => {
    for (const dark of [false, true]) {
      const html = renderToStaticMarkup(<MaintenanceScreen dark={dark} />);
      // Logo local del repo (servido por Vercel), no de Supabase.
      expect(html).toContain('/logo-brand.png');
      expect(html).not.toContain('supabase');
      expect(html).toContain('Estamos en mantenimiento');
      expect(html).toContain('Espera la próxima actualización. Volvemos pronto.');
      // A pantalla completa.
      expect(html).toContain('100dvh');
    }
  });

  it('en modo oscuro el fondo es oscuro y en claro es blanco', () => {
    const darkHtml = renderToStaticMarkup(<MaintenanceScreen dark />);
    const lightHtml = renderToStaticMarkup(<MaintenanceScreen dark={false} />);
    expect(darkHtml).toContain('background:#18181B');
    expect(lightHtml).toContain('background:#FFFFFF');
  });

  it('la pantalla no depende de Supabase ni de la red', () => {
    expect(screen).not.toContain('supabase');
    expect(screen).not.toContain('fetch(');
    expect(screen).not.toContain('http');
  });
});
