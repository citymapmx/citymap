/* global process, Buffer */
// Seguridad Wallet (auditoría 15 dic 2026, P1-1): los endpoints
// api/loyalty-wallet.js y api/wallet-update.js aceptaban member_id +
// sellos del body sin autenticación; quien viera un QR podía inflarse
// los sellos del pase. Ahora:
//   1. El cliente manda su JWT de sesión de Supabase (Authorization:
//      Bearer) y el servidor lo verifica contra Supabase Auth.
//   2. Los sellos, la meta, el premio y los colores se leen de la
//      base (loyalty_members + loyalty_cards + businesses), nunca del
//      body/query: lo que mande el cliente se ignora.
//   3. Solo puede pedir/actualizar el pase el propio miembro, el
//      dueño/equipo del negocio o un admin.
// El pase de Apple se abre por URL GET (la hoja de Wallet de iOS no
// puede mandar el header Authorization), así que el cliente pide
// antes un token corto firmado (5 min, HMAC) con su JWT y la URL del
// pase lleva solo ese token, nunca el JWT de sesión.
//
// Este módulo SOLO lo importan las funciones de api/ (servidor): no
// debe importarse desde el cliente (usa node:crypto y lee variables
// de entorno del servidor). Vive en src/lib porque api/ ya importa
// helpers de ahí (applePass.js, loyaltyColorStyles.js) y no puede
// haber archivos nuevos en api/ (límite 12/12 de Vercel).
import { createHmac, timingSafeEqual } from 'node:crypto';
import { isAdminUser } from './adminAccess.js';

const SUPABASE_URL_FALLBACK = 'https://dpkjxhjkzdlkvyotoeai.supabase.co';
const FETCH_TIMEOUT_MS = 8000;
export const APPLE_PASS_TOKEN_TTL_MS = 5 * 60 * 1000;

function supabaseConfig(env = process.env) {
  const url = (env.VITE_SUPABASE_URL || SUPABASE_URL_FALLBACK).replace(/\/$/, '');
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY || null;
  const anonKey = env.VITE_SUPABASE_ANON_KEY || env.SUPABASE_ANON_KEY || null;
  return { url, serviceRoleKey, anonKey, apikey: serviceRoleKey || anonKey };
}

export function parseBearerToken(req) {
  const auth = req?.headers?.authorization || req?.headers?.Authorization || '';
  return typeof auth === 'string' && auth.startsWith('Bearer ') ? auth.slice(7).trim() || null : null;
}

// member_id llega del body/query: solo ids con forma sana (UUID en
// producción). Cualquier otra cosa se rechaza antes de tocar la base.
export function isValidMemberId(memberId) {
  return typeof memberId === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(memberId);
}

async function fetchJson(fetchImpl, url, options = {}) {
  const res = await fetchImpl(url, { ...options, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  const data = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, data };
}

// Verifica el JWT de sesión contra Supabase Auth (mismo patrón que
// api/ai-menu.js). Devuelve el usuario o null; nunca lanza.
export async function verifySupabaseUser(token, { env = process.env, fetchImpl = fetch } = {}) {
  if (!token) return null;
  const { url, apikey } = supabaseConfig(env);
  if (!apikey) return null;
  try {
    const { ok, data } = await fetchJson(fetchImpl, `${url}/auth/v1/user`, {
      headers: { apikey, Authorization: `Bearer ${token}` },
    });
    return ok && data?.id ? data : null;
  } catch {
    return null;
  }
}

// Lee la membresía + tarjeta + negocio de la base. Con service role
// se salta RLS (la autorización ya se comprobó aparte); sin él se lee
// con el JWT del propio usuario, que es como el cliente ya leía estas
// filas (miembro en su tarjeta, dueño en el escaneo/diseñador).
// Columnas explícitas: nada de whatsapp/email de más en el pase
// (el email solo como respaldo del nombre, como antes).
export async function fetchLoyaltyContext(memberId, { token = null, env = process.env, fetchImpl = fetch } = {}) {
  if (!isValidMemberId(memberId)) return null;
  const { url, serviceRoleKey, apikey } = supabaseConfig(env);
  const bearer = serviceRoleKey || token;
  if (!apikey || !bearer) return null;
  const headers = { apikey, Authorization: `Bearer ${bearer}` };
  const get = async (path) => {
    const { ok, data } = await fetchJson(fetchImpl, `${url}/rest/v1/${path}`, { headers });
    return ok && Array.isArray(data) ? data : [];
  };
  try {
    const members = await get(
      `loyalty_members?id=eq.${encodeURIComponent(memberId)}&select=id,card_id,biz_id,user_id,name,email,stamps&limit=1`,
    );
    const member = members[0] || null;
    if (!member) return null;
    const [cards, bizRows] = await Promise.all([
      member.card_id
        ? get(`loyalty_cards?id=eq.${encodeURIComponent(member.card_id)}&select=id,biz_id,stamps_required,reward_text,bg_color,text_color,primary_color,logo_url,active&limit=1`)
        : get(`loyalty_cards?biz_id=eq.${encodeURIComponent(member.biz_id)}&active=eq.true&select=id,biz_id,stamps_required,reward_text,bg_color,text_color,primary_color,logo_url,active&limit=1`),
      member.biz_id
        ? get(`businesses?id=eq.${encodeURIComponent(member.biz_id)}&select=id,name,slug,owner_id,team_members,logo_url&limit=1`)
        : Promise.resolve([]),
    ]);
    return { member, card: cards[0] || null, biz: bizRows[0] || null };
  } catch {
    return null;
  }
}

async function isAdmin(token, user, { env, fetchImpl }) {
  if (user?.app_metadata?.isAdmin === true) return true;
  // Correos admin de adminAccess.js solo con correo confirmado
  // (user_metadata nunca autoriza: lo edita el propio usuario).
  if (user?.email_confirmed_at && isAdminUser(user, null)) return true;
  const { url, serviceRoleKey, apikey } = supabaseConfig(env);
  const bearer = serviceRoleKey || token;
  if (!apikey || !bearer || !user?.id) return false;
  try {
    const { ok, data } = await fetchJson(
      fetchImpl,
      `${url}/rest/v1/profiles?select=id,role&id=eq.${encodeURIComponent(user.id)}&limit=1`,
      { headers: { apikey, Authorization: `Bearer ${bearer}` } },
    );
    const profile = ok && Array.isArray(data) ? data[0] : null;
    return profile?.id === user.id && profile?.role === 'admin';
  } catch {
    return false;
  }
}

// ¿Puede este usuario pedir/actualizar el pase de esta membresía?
// El propio miembro, el dueño/equipo del negocio o un admin.
export async function canAccessMember(user, context, { token = null, env = process.env, fetchImpl = fetch } = {}) {
  const { member, biz } = context || {};
  if (!user?.id || !member) return false;
  if (member.user_id && member.user_id === user.id) return true;
  if (biz?.owner_id && biz.owner_id === user.id) return true;
  if (Array.isArray(biz?.team_members) && biz.team_members.includes(user.id)) return true;
  return isAdmin(token, user, { env, fetchImpl });
}

// Autorización completa de una petición Wallet con JWT:
// { user, context } o { status, error } listo para responder.
export async function authorizeWalletRequest(req, memberId, { env = process.env, fetchImpl = fetch } = {}) {
  const token = parseBearerToken(req);
  if (!token) return { status: 401, error: 'No autorizado: inicia sesión' };
  if (!isValidMemberId(memberId)) return { status: 400, error: 'Falta member_id' };
  const user = await verifySupabaseUser(token, { env, fetchImpl });
  if (!user) return { status: 401, error: 'No autorizado: sesión no válida' };
  const context = await fetchLoyaltyContext(memberId, { token, env, fetchImpl });
  if (!context) return { status: 404, error: 'Membresía no encontrada' };
  if (!(await canAccessMember(user, context, { token, env, fetchImpl }))) {
    return { status: 403, error: 'No tienes permiso sobre esta tarjeta' };
  }
  return { user, context };
}

// Datos del pase SIEMPRE desde la base (nunca del body/query).
export function loyaltyPassData(context) {
  const { member, card, biz } = context || {};
  const stamps = Number(member?.stamps);
  const stampsRequired = Number(card?.stamps_required);
  return {
    memberId: member?.id || null,
    bizId: biz?.id || member?.biz_id || null,
    bizSlug: biz?.slug || biz?.id || '',
    bizName: biz?.name || 'Programa de Lealtad',
    logoUrl: card?.logo_url || biz?.logo_url || null,
    bgColor: card?.bg_color || null,
    textColor: card?.text_color || null,
    primaryColor: card?.primary_color || null,
    rewardText: card?.reward_text || null,
    stamps: Number.isFinite(stamps) && stamps > 0 ? Math.floor(stamps) : 0,
    stampsRequired: Number.isFinite(stampsRequired) && stampsRequired > 0 ? Math.floor(stampsRequired) : 5,
    memberName: member?.name || member?.email || 'Cliente',
  };
}

// ── Token corto para la URL GET del pase de Apple ──────────────────
// HMAC-SHA256 con secreto del servidor. Sin secreto configurado no se
// emite token (el endpoint responde 500 claro, no un pase sin auth).
function applePassSecret(env = process.env) {
  return env.WALLET_PASS_TOKEN_SECRET || env.SUPABASE_SERVICE_ROLE_KEY || null;
}

const b64url = (buf) => Buffer.from(buf).toString('base64url');

export function createApplePassToken(memberId, { env = process.env, now = Date.now() } = {}) {
  const secret = applePassSecret(env);
  if (!secret || !isValidMemberId(memberId)) return null;
  const payload = b64url(JSON.stringify({ m: memberId, exp: now + APPLE_PASS_TOKEN_TTL_MS }));
  const sig = b64url(createHmac('sha256', secret).update(payload).digest());
  return `${payload}.${sig}`;
}

// Devuelve el member_id si el token es válido y no venció; si no, null.
export function verifyApplePassToken(token, { env = process.env, now = Date.now() } = {}) {
  const secret = applePassSecret(env);
  if (!secret || typeof token !== 'string') return null;
  const [payload, sig, extra] = token.split('.');
  if (!payload || !sig || extra !== undefined) return null;
  const expected = b64url(createHmac('sha256', secret).update(payload).digest());
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!isValidMemberId(data?.m) || !(Number(data?.exp) > now)) return null;
    return data.m;
  } catch {
    return null;
  }
}
