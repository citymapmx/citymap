import React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import CountryPickerDropdown from '../components/CountryPickerDropdown.jsx';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Paneles fluidos en gama baja (11 dic 2026, Jonathan en su moto g54:
// «se siente lento al abrir esos paneles», el lateral del hamburguesa y
// el de ciudades del botón del mundo).
//
// Causa: el fondo oscurecido de pantalla completa llevaba
// backdrop-filter: blur y se animaba su opacidad mientras el panel se
// deslizaba; eso obliga a re-difuminar toda la pantalla en cada frame
// (lo mismo que se quitó sobre el lienzo del mapa en la #608). Además,
// la máquina de escribir del buscador de ciudad corría siempre —el
// selector vive montado en App— re-renderizando cada 15–40 ms aunque
// estuviera cerrado. El arreglo quita el blur de los fondos de
// pantalla completa de paneles/hojas/modales animados (el oscurecido
// se queda), promueve los drawers a su capa (will-change: transform)
// y la máquina de escribir solo corre con el panel abierto. Diseño y
// contenido intactos.
describe('paneles fluidos en gama baja', () => {
  const sideMenu = read('../components/SideMenu.jsx');
  const picker = read('../components/CountryPickerDropdown.jsx');
  const hook = read('../lib/useTypewriter.js');

  it('el panel lateral ya no difumina la pantalla y su drawer va en su capa', () => {
    expect(sideMenu).not.toContain('backdropFilter');
    expect(sideMenu).toContain("background: 'rgba(0,0,0,0.6)'");
    expect(sideMenu).toContain("willChange: 'transform'");
    // La animación sigue siendo solo transform (x), sin left/width.
    expect(sideMenu).toContain("initial={{ x: '-100%' }}");
    expect(sideMenu).toContain('animate={{ x: 0 }}');
  });

  it('el panel lateral conserva sus acciones: navegar, modo oscuro, idioma y cerrar', () => {
    expect(sideMenu).toContain("navigate('home')");
    expect(sideMenu).toContain("routerNavigate('/mapa')");
    expect(sideMenu).toContain('<ThemeToggle showLabel />');
    expect(sideMenu).toContain("setLang('es')");
    expect(sideMenu).toContain("setLang('en')");
    // Cerrar con la X y tocando el fondo.
    expect(sideMenu).toContain('aria-label={t("menu_cerrar_menu", "Cerrar menú")} onClick={onClose}');
    expect(sideMenu).toContain('onClick={onClose}');
  });

  it('el selector de ciudades ya no difumina la pantalla y su drawer va en su capa', () => {
    expect(picker).not.toContain('backdropFilter');
    expect(picker).not.toContain('WebkitBackdropFilter');
    expect(picker).toContain('rgba(0,0,0,0.6)');
    expect(picker).toContain("willChange: 'transform'");
    expect(picker).toContain("initial={isWelcome ? { opacity: 0, scale: 0.95 } : { x: '100%' }}");
  });

  it('la máquina de escribir solo corre con el selector abierto', () => {
    expect(picker).toContain('enabled: show');
    expect(hook).toContain('enabled = true');
    expect(hook).toContain("if (!enabled) { setText(''); return; }");
  });

  it('el mismo arreglo en los fondos de hojas y modales animados', () => {
    const overlays = [
      '../components/ShareCardSheet.jsx',
      '../components/EventShareCardSheet.jsx',
      '../components/ExperienceShareCardSheet.jsx',
      '../components/ClaimModal.jsx',
      '../components/FavoriteCollectionModal.jsx',
      '../components/modals/CreateEventModal.jsx',
      '../components/modals/ScheduleModal.jsx',
      '../components/PlanPaymentModal.jsx',
      '../components/EventReminderPrompt.jsx',
      '../views/FavsView.jsx',
    ];
    for (const file of overlays) {
      expect(read(file), file).not.toContain('backdropFilter');
    }
    // EventsView conserva el cristal de su encabezado fijo; solo salió
    // el blur del fondo del modal. Igual la ruleta: fuera el blur del
    // fondo, se queda el de su chip chico «Cerrado».
    const events = read('../views/EventsView.jsx');
    expect(events).not.toContain('background: "rgba(0,0,0,0.6)", backdropFilter');
    const surprise = read('../components/SurpriseModal.jsx');
    expect(surprise).not.toContain("background: 'rgba(0,0,0,0.55)', backdropFilter");
  });

  it('el selector abierto sigue pintando ciudades y su botón de cerrar', () => {
    const html = renderToStaticMarkup(
      <CountryPickerDropdown
        show
        cities={[
          { slug: 'guadalajara', name: 'Guadalajara', country_code: 'mx' },
          { slug: 'tepic', name: 'Tepic', country_code: 'mx' },
        ]}
        activeCity="guadalajara"
        onSelectCity={() => {}}
        onDetectCity={() => {}}
        locating={false}
        onClose={() => {}}
        dark={false}
        isWelcome={false}
      />,
    );
    expect(html).toContain('Guadalajara');
    expect(html).toContain('Populares');
    expect(html).not.toContain('backdrop-filter');
  });
});
