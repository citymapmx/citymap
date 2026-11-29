import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { useUIStore } from '../store/useUIStore.js';
import { TRANSLATIONS, ensureEnglishTranslations } from '../lib/i18n.js';

// Banner «Nueva versión disponible» (M16, fluidez 3ª pasada).
// onNeedRefresh (main.jsx) solo avisa al store cuando el sw.js servido es
// distinto al instalado (despliegue nuevo de verdad). La recarga solo
// ocurre si el usuario toca «Actualizar» en el banner; la X lo descarta
// en esta sesión sin recargar. Nada es automático: el bucle de la #229
// lo causaba selfDestroying (ya no existe) y aquí no hay ningún reload
// que no nazca de un toque.

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');

describe('banner «Nueva versión disponible» (M16)', () => {
  it('el store arranca con el banner apagado y el setter lo enciende/apaga', () => {
    expect(useUIStore.getState().swUpdateAvailable).toBe(false);
    useUIStore.getState().setSwUpdateAvailable(true);
    expect(useUIStore.getState().swUpdateAvailable).toBe(true);
    useUIStore.getState().setSwUpdateAvailable(false);
    expect(useUIStore.getState().swUpdateAvailable).toBe(false);
  });

  it('main.jsx: onNeedRefresh solo avisa al store, nunca recarga', () => {
    const src = read('../main.jsx');
    expect(src).toContain('onNeedRefresh()');
    expect(src).toContain('setSwUpdateAvailable(true)');
    expect(src).not.toContain('location.reload()');
    expect(src).not.toContain('Silently accept');
    // La comprobación periódica sigue intacta: al arrancar y cada 60 min.
    expect(src).toContain('r.update()');
    expect(src).toContain('60 * 60 * 1000');
  });

  it('SwUpdateBanner: texto, Actualizar recarga y la X descarta sin recargar', () => {
    const src = read('../components/SwUpdateBanner.jsx');
    expect(src).toContain("t('sw_update_available')");
    expect(src).toContain("t('sw_update_action')");
    // Un solo reload en todo el archivo, en el onClick de Actualizar.
    expect(src.match(/location\.reload\(\)/g)).toHaveLength(1);
    expect(src).toContain('onClick={() => window.location.reload()}');
    expect(src).toContain('onClick={() => setSwUpdateAvailable(false)}');
    // Nada automático: sin temporizadores en el componente.
    expect(src).not.toContain('setTimeout');
    expect(src).not.toContain('setInterval');
    // Píldora discreta abajo, mismo hueco que el toast (.tb).
    expect(src).toContain("position: 'fixed'");
    expect(src).toContain('bottom: 72');
    expect(src).toContain('role="status"');
  });

  it('App.jsx: monta el banner cuando el flag está activo y sube el toast para no taparlo', () => {
    const src = read('../App.jsx');
    expect(src).toContain("import SwUpdateBanner from './components/SwUpdateBanner.jsx'");
    expect(src).toContain('swUpdateAvailable: s.swUpdateAvailable');
    expect(src).toContain('{swUpdateAvailable && <SwUpdateBanner />}');
    expect(src).toContain('bottom: 124');
  });

  it('las 3 claves existen en español e inglés', async () => {
    await ensureEnglishTranslations();
    for (const k of ['sw_update_available', 'sw_update_action', 'sw_update_dismiss']) {
      expect(TRANSLATIONS.es[k]).toBeTruthy();
      expect(TRANSLATIONS.en[k]).toBeTruthy();
    }
    expect(TRANSLATIONS.es.sw_update_available).toBe('Nueva versión disponible');
    expect(TRANSLATIONS.en.sw_update_available).toBe('New version available');
    expect(TRANSLATIONS.es.sw_update_action).toBe('Actualizar');
    expect(TRANSLATIONS.en.sw_update_action).toBe('Update');
  });
});
