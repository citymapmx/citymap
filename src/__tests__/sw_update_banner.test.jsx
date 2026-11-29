import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { useUIStore } from '../store/useUIStore.js';
import { TRANSLATIONS, ensureEnglishTranslations } from '../lib/i18n.js';

// Banner «Nueva versión disponible» (M16, fluidez 3ª pasada, corregido
// en la 4ª). Con registerType 'autoUpdate' el cliente de vite-plugin-pwa
// corre la rama auto: onNeedRefresh NO existe ahí, solo onNeedReload —
// por eso la #497 nunca encendía el banner Y la app se auto-recargaba
// en cada despliegue. Los handlers (src/lib/swUpdate.js) cubren los dos
// callbacks con el mismo aviso. La recarga solo ocurre si el usuario
// toca «Actualizar» en el banner; la X lo descarta en esta sesión sin
// recargar. Nada es automático: el bucle de la #229 lo causaba
// selfDestroying (ya no existe) y aquí no hay ningún reload que no
// nazca de un toque.

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');

describe('banner «Nueva versión disponible» (M16)', () => {
  it('el store arranca con el banner apagado y el setter lo enciende/apaga', () => {
    expect(useUIStore.getState().swUpdateAvailable).toBe(false);
    useUIStore.getState().setSwUpdateAvailable(true);
    expect(useUIStore.getState().swUpdateAvailable).toBe(true);
    useUIStore.getState().setSwUpdateAvailable(false);
    expect(useUIStore.getState().swUpdateAvailable).toBe(false);
  });

  it('swUpdate.js: onNeedReload y onNeedRefresh solo avisan al store, nunca recargan', () => {
    const src = read('../lib/swUpdate.js');
    expect(src).toContain('onNeedReload()');
    expect(src).toContain('onNeedRefresh()');
    expect(src).toContain('setSwUpdateAvailable(true)');
    expect(src).not.toContain('location.reload(');
    expect(src).not.toContain('updateSW');
    // La comprobación periódica sigue intacta: al arrancar y cada 60 min.
    expect(src).toContain('r.update()');
    expect(src).toContain('60 * 60 * 1000');
  });

  it('createSwUpdateHandlers: onNeedReload y onNeedRefresh encienden el banner', async () => {
    const { createSwUpdateHandlers } = await import('../lib/swUpdate.js');
    const h = createSwUpdateHandlers();
    useUIStore.getState().setSwUpdateAvailable(false);
    h.onNeedReload();
    expect(useUIStore.getState().swUpdateAvailable).toBe(true);
    useUIStore.getState().setSwUpdateAvailable(false);
    h.onNeedRefresh();
    expect(useUIStore.getState().swUpdateAvailable).toBe(true);
    useUIStore.getState().setSwUpdateAvailable(false);
  });

  it('contrato del plugin: en modo auto la rama `activated` llama a onNeedReload antes de recargar, y onNeedRefresh no existe ahí', () => {
    const template = fs.readFileSync(
      new URL('../../node_modules/vite-plugin-pwa/dist/client/build/register.js', import.meta.url),
      'utf8',
    );
    // El plugin sustituye __SW_AUTO_UPDATE__ por `true` (dist/index.js:169).
    const auto = template.replaceAll('__SW_AUTO_UPDATE__', 'true');
    expect(auto).toContain('autoUpdateMode = "true"');
    const at = auto.indexOf('addEventListener("activated"');
    expect(at).toBeGreaterThan(0);
    const body = auto.slice(at, auto.indexOf('});', at) + 3);
    expect(body).toContain('event.isUpdate');
    expect(body).toContain('onNeedReload()');
    expect(body).toContain('window.location.reload()');
    expect(body.indexOf('onNeedReload()')).toBeLessThan(body.indexOf('window.location.reload()'));
    expect(body).not.toContain('onNeedRefresh');
  });

  it('main.jsx: pasa createSwUpdateHandlers() a registerSW y no recarga', () => {
    const src = read('../main.jsx');
    expect(src).toContain('virtual:pwa-register');
    expect(src).toContain("import { createSwUpdateHandlers } from './lib/swUpdate.js'");
    expect(src).toContain('registerSW(createSwUpdateHandlers())');
    expect(src).not.toContain('location.reload()');
    expect(src).not.toContain('Silently accept');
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
