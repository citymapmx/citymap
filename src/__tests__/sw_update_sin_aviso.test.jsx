import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { useUIStore } from '../store/useUIStore.js';

// Actualización sin aviso (10 dic 2026, pedido de Jonathan): se quitó el
// banner «Nueva versión disponible» (M16). Cuando hay un despliegue
// nuevo, el SW nuevo toma el control en segundo plano (skipWaiting +
// clientsClaim en vite.config.js) y la versión nueva llega sola al
// refrescar o reabrir la app, sin aviso y sin recargar mientras se usa.
// Los callbacks onNeedReload/onNeedRefresh DEBEN seguir existiendo
// aunque no hagan nada visible: en la rama auto del cliente de
// vite-plugin-pwa (1.3.0), `activated` hace
// `if (onNeedReload) onNeedReload(); else window.location.reload()` —
// sin el callback, el cliente recargaría la página solo en cada
// despliegue, y una recarga a mitad de uso puede matar una navegación
// (lección #617/#622). El bucle de la #229 lo causaba selfDestroying
// (ya no existe) y aquí no hay ningún reload.

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
const exists = (rel) => fs.existsSync(new URL(rel, import.meta.url));

describe('actualización sin aviso (10 dic 2026)', () => {
  it('el store ya no tiene el flag del banner', () => {
    expect(useUIStore.getState().swUpdateAvailable).toBeUndefined();
    expect(useUIStore.getState().setSwUpdateAvailable).toBeUndefined();
  });

  it('SwUpdateBanner.jsx ya no existe', () => {
    expect(exists('../components/SwUpdateBanner.jsx')).toBe(false);
  });

  it('swUpdate.js: en .mx onNeedReload y onNeedRefresh solo anotan, nunca recargan ni avisan', async () => {
    const src = read('../lib/swUpdate.js');
    expect(src).toContain('onNeedReload()');
    expect(src).toContain('onNeedRefresh()');
    expect(src).not.toContain('setSwUpdateAvailable');
    // La recarga segura existe pero solo para citymap.world (la app
    // nunca arranca en ese origen y se quedaba con el diseño viejo,
    // 11 dic 2026); en .mx sigue aplicando al refrescar o reabrir.
    expect(src).toContain("endsWith('citymap.world')");
    expect(src).not.toContain('updateSW');
    // La comprobación sigue intacta: al arrancar y cada 60 min, y
    // además al volver a primer plano.
    expect(src).toContain('registration.update()');
    expect(src).toContain('60 * 60 * 1000');
    expect(src).toContain('visibilitychange');

    const { createSwUpdateHandlers } = await import('../lib/swUpdate.js');
    let reloads = 0;
    const h = createSwUpdateHandlers({ hostname: 'citymap.mx', reload: () => { reloads += 1; } });
    // Captura directa (sin vi.spyOn: el runner intercepta console.log).
    const calls = [];
    const origLog = console.log;
    console.log = (...args) => { calls.push(args); };
    try {
      h.onNeedReload();
      h.onNeedRefresh();
    } finally {
      console.log = origLog;
    }
    expect(calls.length).toBe(2);
    // En .mx no hubo recarga: aplica al refrescar o reabrir.
    expect(reloads).toBe(0);
    // Y no tocaron el store: no existe ningún flag de aviso.
    expect(useUIStore.getState().swUpdateAvailable).toBeUndefined();
  });

  it('contrato del plugin: en modo auto, con onNeedReload el cliente NO recarga solo', () => {
    const template = fs.readFileSync(
      new URL('../../node_modules/vite-plugin-pwa/dist/client/build/register.js', import.meta.url),
      'utf8',
    );
    const auto = template.replaceAll('__SW_AUTO_UPDATE__', 'true');
    expect(auto).toContain('autoUpdateMode = "true"');
    const at = auto.indexOf('addEventListener("activated"');
    expect(at).toBeGreaterThan(0);
    const body = auto.slice(at, auto.indexOf('});', at) + 3);
    expect(body).toContain('event.isUpdate');
    // La recarga del cliente solo ocurre si NO hay onNeedReload.
    expect(body).toContain('if (onNeedReload)');
    expect(body).toContain('onNeedReload()');
    expect(body).toContain('window.location.reload()');
    expect(body.indexOf('onNeedReload()')).toBeLessThan(body.indexOf('window.location.reload()'));
    expect(body).not.toContain('onNeedRefresh');
  });

  it('vite.config.js: el SW nuevo toma el control en segundo plano', () => {
    const src = read('../../vite.config.js');
    expect(src).toContain("registerType: 'autoUpdate'");
    expect(src).toContain('skipWaiting: true');
    expect(src).toContain('clientsClaim: true');
  });

  it('main.jsx: pasa createSwUpdateHandlers() a registerSW y no recarga', () => {
    const src = read('../main.jsx');
    expect(src).toContain('virtual:pwa-register');
    expect(src).toContain("import { createSwUpdateHandlers } from './lib/swUpdate.js'");
    expect(src).toContain('registerSW(createSwUpdateHandlers({');
    expect(src).not.toContain('location.reload()');
  });

  it('App.jsx: sin banner, sin flag y el toast vuelve a su sitio', () => {
    const src = read('../App.jsx');
    expect(src).not.toContain('SwUpdateBanner');
    expect(src).not.toContain('swUpdateAvailable');
    expect(src).not.toContain('bottom: 124');
    expect(src).toContain('{toast && <div className="tb">{toast}</div>}');
  });

  it('las claves del banner ya no existen en español ni en inglés', async () => {
    const { TRANSLATIONS, ensureEnglishTranslations } = await import('../lib/i18n.js');
    await ensureEnglishTranslations();
    for (const k of ['sw_update_available', 'sw_update_action', 'sw_update_dismiss']) {
      expect(TRANSLATIONS.es[k]).toBeUndefined();
      expect(TRANSLATIONS.en[k]).toBeUndefined();
    }
    expect(read('../lib/i18n.js')).not.toContain('sw_update_');
    expect(read('../lib/i18n-en.js')).not.toContain('sw_update_');
  });
});
