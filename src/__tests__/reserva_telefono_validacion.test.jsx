import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

// Reserva (PERFIL-R8): el teléfono del cliente se guardaba sin
// validar y el chequeo de error del RPC no cubría el caso array
// (`result.success` es undefined con arreglo, así que el error nunca
// disparaba). El arreglo: validar 10 dígitos con la misma regla del
// WhatsApp obligatorio y normalizar el resultado del RPC antes de
// mirar `success`.
describe('reserva: teléfono validado y error del RPC cubierto con arreglo', () => {
  const src = read('../components/BookingModal.jsx');

  it('valida el teléfono con la regla de 10 dígitos antes de reservar', () => {
    expect(src).toContain('isValidWhatsapp');
    expect(src).toContain("from \"../lib/utils.js\"");
    expect(src).toContain('reserva_telefono_invalido');
    // La validación va antes de llamar al RPC.
    expect(src.indexOf('isValidWhatsapp(phone)')).toBeLessThan(src.indexOf('sb.rpc("secure_reserve"'));
  });

  it('normaliza el resultado del RPC antes de mirar success', () => {
    expect(src).toContain('const rpcRow = Array.isArray(result) ? result[0] : result;');
    // El chequeo usa la fila normalizada, nunca result.success directo
    // (el comentario que explica el arreglo menciona el nombre viejo,
    // pero no hay ninguna lectura de result.success en código).
    expect(src).toContain('rpcRow.success === false');
    expect(src).not.toContain('result && result.success');
    expect(src).not.toContain('result.error');
    // Y la normalización aparece una sola vez (antes era dos).
    expect(src.split('const rpcRow = Array.isArray(result)').length - 1).toBe(1);
  });
});
