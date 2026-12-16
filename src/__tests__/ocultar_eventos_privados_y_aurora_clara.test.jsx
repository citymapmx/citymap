import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { PRIVATE_EVENTS_UI_ENABLED, isPrivateEvent } from '../lib/privateEvents.js';
import { isListedEvent } from '../lib/eventListing.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// 15 dic 2026, Jonathan: «Oculta lo de los eventos privados» y «quita la
// aurora del modo claro». Ocultar es solo UI y reversible: ni se borran
// datos ni se exponen los privados ya creados, y la aurora oscura queda
// intacta («Está bien así»).
describe('eventos privados: UI oculta, datos y privacidad intactos', () => {
  const create = read('../components/modals/CreateEventModal.jsx');
  const account = read('../components/AccountView.jsx');

  it('la bandera está apagada y es el único interruptor de la UI', () => {
    expect(PRIVATE_EVENTS_UI_ENABLED).toBe(false);
  });

  it('Crear evento: el interruptor «Evento privado» no se pinta', () => {
    expect(create).toContain('{PRIVATE_EVENTS_UI_ENABLED && (');
    expect(create).toContain("t('modal_evento_privado', '🔒 Evento privado')");
    // Aunque quedara una elección vieja, el evento nace público.
    expect(create).toContain('const isPrivate = PRIVATE_EVENTS_UI_ENABLED && isPrivateChoice;');
    expect(create).toContain('visibility: isPrivate ? "private" : "public"');
  });

  it('Mi Perfil: «Mis eventos privados» no se pinta ni se lee la lista', () => {
    expect(account).toContain('{PRIVATE_EVENTS_UI_ENABLED && myPrivateEvents.length > 0 && (');
    expect(account).toContain('if (!user || !PRIVATE_EVENTS_UI_ENABLED) return;');
  });

  it('los privados existentes siguen privados: fuera de listas y con su detalle', () => {
    expect(isPrivateEvent({ visibility: 'private' })).toBe(true);
    expect(isListedEvent({ active: true, status: 'approved', visibility: 'private', date: '2026-12-20' }, '2026-12-15')).toBe(false);
    // Filtros de privacidad que NO se tocan (store, inicio, buscador).
    expect(read('../store/useDataStore.js')).toContain("if (ev.visibility === 'private') return false;");
    expect(read('../views/GlobalHomeView.jsx')).toContain("ev.visibility !== 'private'");
    expect(read('../App.jsx')).toContain("ev.visibility !== 'private'");
    // El detalle con enlace secreto (chat/RSVP) sigue montado.
    const detail = read('../components/modals/EventDetailModal.jsx');
    expect(detail).toContain('<PrivateEventChat');
    expect(detail).toContain('<PrivateEventRsvp');
  });
});

describe('sin aurora en modo claro; la oscura intacta', () => {
  const app = read('../App.jsx');
  const cosmic = read('../components/ui/CosmicBackground.jsx');

  it('App no monta la variante clara en ningún punto (inicio ni onboarding)', () => {
    expect(app).not.toContain('<CosmicBackground light');
    const darkMounts = [...app.matchAll(/\{dark && <CosmicBackground( paused=\{auroraCovered\})? \/>\}/g)];
    expect(darkMounts.length).toBe(2);
  });

  it('el fondo claro es el neutro B #F4F4F5 limpio', () => {
    expect(read('../index.css')).toContain('--bg: #F4F4F5;');
    expect(read('../lib/constants.js')).toContain('bg:       "#F4F4F5"');
  });

  it('la aurora oscura conserva sus 5 colores exactos', () => {
    for (const c of ['rgba(52,211,153,0.30)', 'rgba(56,189,248,0.26)', 'rgba(45,212,191,0.20)', 'rgba(56,189,248,0.22)', 'rgba(52,211,153,0.20)']) {
      expect(cosmic).toContain(c);
    }
    expect([...cosmic.matchAll(/className="aurora-blob"/g)]).toHaveLength(5);
  });

  it('la aurora de tarjetas de negocio ya era solo oscura (ficha/preview sin aurora en claro)', () => {
    expect(read('../components/cards/BusinessCard.jsx')).toContain('backgroundImage: dark ? CARD_AURORA_B : undefined');
  });
});
