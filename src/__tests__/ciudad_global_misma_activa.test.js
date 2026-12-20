// Inicio global → tocar una ciudad (19 dic 2026, reporte de Jonathan:
// «al seleccionar una ciudad abre pero no carga nada»).
//
// Causa: en "/" sin ciudad guardada la ciudad activa en memoria es la
// de por defecto (guadalajara en .mx, parís en .world) y su carga se
// salta a propósito (A9, shouldSkipCityLoadOnRoot). Las tarjetas del
// muro navegan con navigate('/<ciudad>') y ese camino solo llamaba a
// loadData si la ciudad era DISTINTA de la activa: tocar justo la de
// por defecto cambiaba la URL sin pedir datos, homeCoreCity nunca se
// fijaba y el splash «Preparando {ciudad}» no salía nunca.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { shouldLoadCityOnNavigate } from '../lib/arranque.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('shouldLoadCityOnNavigate: tocar una ciudad del muro global', () => {
  it('la ciudad por defecto nunca cargada SÍ carga (el bug)', () => {
    expect(shouldLoadCityOnNavigate({
      citySlug: 'guadalajara', activeCity: 'guadalajara',
      homeCoreCity: null, homeCoreError: false,
    })).toBe(true);
  });

  it('otra ciudad distinta de la activa carga, como siempre', () => {
    expect(shouldLoadCityOnNavigate({
      citySlug: 'tepic', activeCity: 'guadalajara',
      homeCoreCity: 'guadalajara', homeCoreError: false,
    })).toBe(true);
    expect(shouldLoadCityOnNavigate({
      citySlug: 'tepic', activeCity: '',
      homeCoreCity: null, homeCoreError: false,
    })).toBe(true);
  });

  it('la misma ciudad ya lista y sin error no se recarga', () => {
    expect(shouldLoadCityOnNavigate({
      citySlug: 'tepic', activeCity: 'tepic',
      homeCoreCity: 'tepic', homeCoreError: false,
    })).toBe(false);
  });

  it('la misma ciudad con error de carga reintenta al tocarla', () => {
    expect(shouldLoadCityOnNavigate({
      citySlug: 'tepic', activeCity: 'tepic',
      homeCoreCity: 'tepic', homeCoreError: true,
    })).toBe(true);
  });

  it('sin ciudad en la ruta no carga nada', () => {
    expect(shouldLoadCityOnNavigate({
      citySlug: null, activeCity: 'guadalajara',
      homeCoreCity: null, homeCoreError: false,
    })).toBe(false);
  });
});

describe('cableado en navigate() de App.jsx', () => {
  const app = read('../App.jsx');

  it('navigate usa el predicado con el estado vivo del store', () => {
    expect(app).toContain("import { shouldSkipCityLoadOnRoot, shouldLoadCityOnNavigate } from './lib/arranque.js';");
    expect(app).toContain('const { homeCoreCity, homeCoreError } = useDataStore.getState();');
    expect(app).toContain('if (shouldLoadCityOnNavigate({ citySlug, activeCity, homeCoreCity, homeCoreError })) {');
  });

  it('ya no queda el guard que excluía a la ciudad activa', () => {
    expect(app).not.toContain('if (citySlug && citySlug !== activeCity)');
  });

  it('al cargar también se fija/persiste la ciudad elegida', () => {
    const at = app.indexOf('if (shouldLoadCityOnNavigate(');
    const block = app.slice(at, at + 220);
    expect(block).toContain('setActiveCity(citySlug);');
    expect(block).toContain('loadData(citySlug);');
  });
});
