/* global process */
import { isAdminUser } from '../src/lib/adminAccess.js';

const SUPABASE_URL_FALLBACK = 'https://dpkjxhjkzdlkvyotoeai.supabase.co';

// Autorización admin (mismo patrón que api/send-notification.js): el
// cliente manda su JWT de sesión y el servidor lo verifica contra
// Supabase Auth; es admin si profiles.role='admin', si
// app_metadata.isAdmin, o si su correo confirmado está en ADMIN_EMAILS
// o entre los correos admin de src/lib/adminAccess.js (isAdminUser).
// user_metadata nunca autoriza (lo edita el propio usuario).
// ADMIN_SECRET server-side queda solo como respaldo temporal; ya no
// viaja en el bundle del cliente.
async function isAuthorizedAdmin(token) {
  if (!token) return false;
  if (process.env.ADMIN_SECRET && token === process.env.ADMIN_SECRET) return true;
  const supabaseUrl = (process.env.VITE_SUPABASE_URL || SUPABASE_URL_FALLBACK).replace(/\/$/, '');
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const apikey = serviceRoleKey || process.env.VITE_SUPABASE_ANON_KEY;
  if (!apikey) return false;
  try {
    const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: { apikey, Authorization: `Bearer ${token}` },
    });
    if (!userRes.ok) return false;
    const user = await userRes.json().catch(() => null);
    if (!user?.id) return false;
    const adminEmails = (process.env.ADMIN_EMAILS || '').split(',').map(e => e.trim().toLowerCase()).filter(Boolean);
    const email = String(user.email || '').trim().toLowerCase();
    if (user.app_metadata?.isAdmin === true) return true;
    if (user.email_confirmed_at && email && adminEmails.includes(email)) return true;
    // Perfil para el role: con service role se salta RLS; sin él, la
    // lectura con el propio JWT solo puede traer su fila.
    let profile = null;
    try {
      const profRes = await fetch(
        `${supabaseUrl}/rest/v1/profiles?select=id,role&id=eq.${encodeURIComponent(user.id)}`,
        { headers: { apikey, Authorization: `Bearer ${serviceRoleKey || token}` } },
      );
      if (profRes.ok) profile = (await profRes.json().catch(() => []))?.[0] || null;
    } catch { /* sin perfil se decide por correo/app_metadata */ }
    if (profile?.role === 'admin' && profile.id === user.id) return true;
    // Correos admin de adminAccess.js, solo con correo confirmado.
    return Boolean(user.email_confirmed_at && isAdminUser(user, profile));
  } catch {
    return false;
  }
}

export default async function handler(req, res) {
  // CORS Headers
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,POST');
  res.setHeader('Access-Control-Allow-Headers', 'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  // Admin Auth: JWT de sesión de admin verificado (o ADMIN_SECRET
  // server-side como respaldo temporal).
  const authHeader = req.headers['authorization'] || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (!(await isAuthorizedAdmin(token))) {
    return res.status(401).json({ error: 'No autorizado' });
  }

  if (!process.env.GEMINI_API_KEY) {
    return res.status(500).json({ error: 'Falta configurar GEMINI_API_KEY en las variables de entorno' });
  }

  const { imageBase64, mimeType, businessType } = req.body || {};

  if (!imageBase64) {
    return res.status(400).json({ error: 'Se requiere una imagen en base64' });
  }

  const prompt = `Analiza la imagen y extrae todos los productos visibles.

Responde SOLO con JSON válido:

{
  "categories": [
    {
      "name": "",
      "items": [
        {
          "name": "",
          "description": "",
          "price": null
        }
      ]
    }
  ]
}

Reglas:
- Sin texto adicional.
- price = número sin símbolo de moneda.
- Si no se ve el precio, usa null.
- Si no hay categorías, usa "General".
- Mantén nombres exactamente como aparecen.
- description vacía si no existe.`;

  try {
    const apiKey = process.env.GEMINI_API_KEY.replace(/['"]/g, '').trim();
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.6-flash:generateContent`;
    
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inline_data: {
                  mime_type: mimeType || 'image/jpeg',
                  data: imageBase64
                }
              }
            ]
          }
        ],
        generationConfig: {
          temperature: 0.1,
          response_mime_type: "application/json"
        }
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error?.message || 'Error en la API de Gemini');
    }

    const textResult = data.candidates?.[0]?.content?.parts?.[0]?.text;
    
    if (!textResult) {
      throw new Error('Respuesta vacía de la IA');
    }

    let parsedJson;
    try {
      parsedJson = JSON.parse(textResult);
    } catch (e) {
      // Limpiar posibles etiquetas markdown residuales
      let clean = textResult.replace(/```json/g, '').replace(/```/g, '').trim();
      parsedJson = JSON.parse(clean);
    }

    return res.status(200).json({ success: true, result: parsedJson });
  } catch (error) {
    console.error('AI Processing Error:', error);
    return res.status(500).json({ error: error.message || 'Error procesando la imagen' });
  }
}
