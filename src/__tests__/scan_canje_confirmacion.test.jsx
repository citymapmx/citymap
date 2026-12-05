import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Escaneo de lealtad (PERFIL-R12): dos dispositivos estampando a la
// vez leían el mismo N y ambos escribían N+1 (se perdía un sello), y
// «Canjear Premio» reiniciaba los sellos a 0 en un solo toque. El
// arreglo: relectura del valor fresco justo antes de escribir (no hay
// incremento atómico en el cliente: no existe RPC de sellos) y canje
// en dos toques con confirmación en el propio botón. No es
// window.confirm: el diálogo nativo puede no aparecer en el WebView.
describe('escaneo: sin sellos perdidos por carrera y canje con confirmación', () => {
  const src = read('../views/ScanView.jsx');

  it('relee los sellos frescos justo antes de escribir', () => {
    expect(src).toContain('sb.get("loyalty_members", `?id=eq.${member.id}&select=stamps&limit=1`)');
    // El cálculo parte del valor fresco, no del cargado al abrir.
    expect(src).toContain('let baseStamps = member.stamps || 0;');
    expect(src).toContain('const isRedeeming = baseStamps >= stampsRequired;');
    expect(src).toContain('const newStamps = isRedeeming ? 0 : baseStamps + 1;');
  });

  it('el canje pide confirmación en dos toques, sin window.confirm', () => {
    expect(src).toContain('redeemArmed');
    expect(src).toContain('Toca de nuevo para confirmar el canje');
    // Sin llamada a window.confirm (el comentario que explica por
    // qué no se usa menciona el nombre, pero no hay ninguna llamada).
    expect(src).not.toContain('window.confirm(');
    // El primer toque con la tarjeta completa solo arma; el segundo
    // ejecuta. Al cambiar de miembro se desarma.
    expect(src).toContain('if (isRedeeming && !redeemArmed)');
    expect(src).toContain('setRedeemArmed(false)');
  });

  it('el sello se verifica por relectura tras el PATCH antes de anunciar éxito (PERFIL-R1)', () => {
    // El PATCH no lanza si RLS lo bloquea (200 con []): se relee y
    // solo si el valor quedó se anuncia el éxito y el confeti.
    expect(src).toContain('savedStamps !== newStamps');
    expect(src).toContain('No se pudo guardar el sello. Revisa tu conexión e inténtalo de nuevo.');
    expect(src.indexOf('savedStamps !== newStamps')).toBeLessThan(src.indexOf('Sello agregado exitosamente'));
    expect(src.indexOf('savedStamps !== newStamps')).toBeLessThan(src.indexOf('setShowConfetti(true)'));
  });
});
