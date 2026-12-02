// El pin de la preview es el mismo pin del mapa (2 dic 2026, Jonathan,
// sobre la captura de Wendy's: el emoji SIN el círculo blanco, y si el
// negocio tiene logotipo, que aparezca así como en el mapa).
//
// El mapa (`GMap.jsx`) pinta: plan de pago + `logo_url` → insignia
// circular blanca con el logo dentro (borde, sombra); sin logo → el
// emoji directo, sin círculo ni fondo, con `textShadow` (o `<img>` con
// `drop-shadow` si `bizEmoji` devuelve una ruta `.svg`/`.png`). La
// preview espeja eso: antes pintaba siempre el emoji dentro de un
// círculo blanco de 48 px.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('el pin de la preview es el pin del mapa', () => {
  const preview = read('../components/detail/BusinessMapPreview.jsx');
  const gmap = read('../components/GMap.jsx');

  it('misma regla de logo que el mapa: plan de pago + logo_url', () => {
    expect(preview).toContain("['premium', 'elite', 'fideliza', 'destacado', 'pro']");
    expect(preview).toContain('business.logo_url');
    // La lista es la misma que usa el mapa: si cambia en un lado, debe
    // cambiar en el otro.
    expect(gmap).toContain('["premium", "elite", "fideliza", "destacado", "pro"]');
  });

  it('con logo: insignia circular blanca con el logo dentro, como el mapa', () => {
    const badge = preview.split('Insignia circular blanca')[1];
    expect(badge).toContain("background: '#FFFFFF'");
    expect(badge).toContain("border: '1px solid #e5e7eb'");
    expect(badge).toContain("boxShadow: '0 3px 6px rgba(0,0,0,0.4)'");
    expect(badge).toContain('width: 48');
    expect(badge).toContain('height: 48');
    expect(badge).toContain("borderRadius: '50%'");
    expect(badge).toContain('getThumbUrl(business.logo_url, 100, 100)');
    expect(badge).toContain("objectFit: 'cover'");
  });

  it('la insignia nunca se ve vacía: solo aparece cuando el logo cargó', () => {
    const badge = preview.split('Insignia circular blanca')[1];
    expect(badge).toContain('opacity: logoLoaded ? 1 : 0');
    expect(badge).toContain('onLoad={() => setLogoLoaded(true)}');
  });

  it('si el logo falla, se cae al emoji sin círculo (nunca un círculo vacío)', () => {
    expect(preview).toContain('onError={() => setLogoFailed(true)}');
    expect(preview).toContain('!logoFailed');
  });

  it('sin logo: el emoji directo, SIN círculo ni fondo blanco, con la sombra del mapa', () => {
    const emojiBranch = preview.split('Emoji directo sobre el mapa')[1];
    expect(emojiBranch).toContain("textShadow: '0 3px 6px rgba(0,0,0,0.4)'");
    expect(emojiBranch).toContain('fontSize: 28');
    expect(emojiBranch).not.toContain('background');
    expect(emojiBranch).not.toContain('borderRadius');
    expect(emojiBranch).not.toContain('boxShadow');
    // El envoltorio del marcador tampoco tiene fondo ni círculo.
    const marker = preview.split('Pin con el emoji del negocio')[1].split('hasLogoBadge')[0];
    expect(marker).not.toContain('background');
    expect(marker).not.toContain('borderRadius');
  });

  it('si el «emoji» es una ruta .svg/.png, se pinta el <img> con drop-shadow como el mapa', () => {
    expect(preview).toContain("endsWith('.svg')");
    expect(preview).toContain("endsWith('.png')");
    expect(preview).toContain("filter: 'drop-shadow(0 3px 6px rgba(0,0,0,0.4))'");
    expect(preview).toContain('`/${cleanEmoji}`');
  });

  it('nada más cambió: mismo 16/9, mismo fundido, mismo tap, sin hueco si no hay imagen', () => {
    expect(preview).toContain("aspectRatio: '16 / 9'");
    expect(preview).toContain('opacity: loaded ? 1 : 0');
    expect(preview).toContain('onClick={(e) => onOpenMap?.(e)}');
    expect(preview).toContain('if (!business || !url || failed) return null');
    expect(preview).toContain("display: 'block'");
    expect(preview).not.toContain("display: loaded ? 'block' : 'none'");
  });
});
