import { useState, useEffect, Suspense } from 'react';
import Icon from '../ui/Icon';
import Uploader from '../Uploader';
import OptimizedImage from '../ui/OptimizedImage';
import MenuManager from '../MenuManager';
import BookingManager from '../BookingManager';
import FI from './FI';
import { PLAN_META } from '../../lib/constants';
import { sb, cloudDeleteBatch, cloudUpload } from '../../lib/supabase';
import { instagramReelCode } from '../../lib/galleryVideo.js';
import { createSlug } from "../../lib/utils";
import { normalizeSchedule } from '../../lib/scheduleFormat.js';
import { useGMaps } from "../GMap.jsx";
import CheckConfirmacion from '../CheckConfirmacion.jsx';
import { canReceivePanelOrders } from '../../lib/menuOrders.js';
import { DETAIL_THEMES, DETAIL_FONTS, detailThemeBackground } from '../../lib/detailThemes.js';
import { lazyWithTimeout } from '../../lib/lazyWithTimeout.js';
import ErrorBoundary from '../ErrorBoundary.jsx';

// Pedidos/clientes del negocio para admin (14 dic 2026): el mismo
// panel del dueño, lazy. Sirve para negocios aún sin dueño reclamado:
// sus pedidos al panel solo los ve admin hasta que se reclamen.
// lazyWithTimeout como en AccountView: React.lazy pelado guardaba
// para siempre el fallo si el chunk viejo ya no existía tras un
// despliegue y el panel no abría nunca (14 dic 2026 noche).
const OwnerOrdersPanel = lazyWithTimeout(() => import('../owner/OwnerOrdersPanel.jsx'));

export default function AdminBizTab({
  data,
  setAnalyticsTarget,
  setTab,
  setMediaTarget,
  onOpenStoreAdmin,
  onToast,
  T
}) {
  const [bizForm, setBizForm] = useState(null);
  const [ordersBiz, setOrdersBiz] = useState(null);
  const [bizSearch, setBizSearch] = useState("");
  const [bizTypeFilter, setBizTypeFilter] = useState("all");
  const [bizCityFilter, setBizCityFilter] = useState("all");
  const [saving, setSaving] = useState(false);
  // Check de confirmación: al guardar el negocio se reproduce una sola
  // vez en el formulario y al terminar se cierra (onDone).
  const [showCheck, setShowCheck] = useState(false);
  const gok = useGMaps();

  // Reseñas de Google ACOTADAS a la lista filtrada (15 dic 2026): los
  // botones globales se quitaron el 10 dic porque Google cobró. Este
  // botón solo se habilita con 1–20 negocios filtrados (la lista se
  // pagina de 5 en 5, así que el conteo sale de una consulta ligera
  // con los mismos filtros, limit 21 para saber si pasa de 20) y manda
  // esos ids como business_ids: el endpoint solo consulta Google por
  // ellos. Ej.: buscar «Qin» deja 16 y quedan todos de una vez.
  const [googleTargets, setGoogleTargets] = useState(null); // null = contando
  const [googleRunning, setGoogleRunning] = useState(false);
  const [googleProgress, setGoogleProgress] = useState("");
  const [googleSummary, setGoogleSummary] = useState(null);

  const bizFilterParams = () => {
    let params = "status=not.in.(pending,needs_changes)";
    if (bizCityFilter !== "all") params += `&city_slug=eq.${bizCityFilter}`;
    if (bizTypeFilter === "biz") params += `&is_place=eq.false`;
    if (bizTypeFilter === "place") params += `&is_place=eq.true`;
    if (bizSearch) params += `&name=ilike.*${encodeURIComponent(bizSearch)}*`;
    return params;
  };

  const resenasGoogleFiltrados = async () => {
    if (googleRunning || !googleTargets || googleTargets.length < 1 || googleTargets.length > 20) return;
    const ids = googleTargets.map((b) => b.id);
    if (!window.confirm(`Se consultará Google solo por los ${ids.length} negocios filtrados (nadie más): primero se busca el Place ID de los que no lo tienen y luego su calificación y número de reseñas. Solo entran los aprobados con plan de pago. ¿Continuar?`)) return;
    setGoogleRunning(true);
    setGoogleSummary(null);
    const postGoogle = async (url) => {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${sb._token || ""}` },
        body: JSON.stringify({ business_ids: ids }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      return data;
    };
    try {
      setGoogleProgress("Buscando Place IDs en Google…");
      const placeIds = await postGoogle("/api/actualizar-calificaciones-google?action=completar-place-ids");
      setGoogleProgress("Actualizando calificaciones de Google…");
      const refresh = await postGoogle("/api/actualizar-calificaciones-google");
      const ambiguous = placeIds.ambiguous || [];
      const failed = [...(placeIds.failed || []), ...(refresh.failed || [])];
      const updated = refresh.updatedItems || [];
      // Saltados de ambos pasos sin repetir y sin pisar a los que ya
      // salen como ambiguos, fallidos o actualizados (un ambiguo sin
      // Place ID también vendría como «sin-place-id» del refresco).
      const yaReportados = new Set([...ambiguous, ...failed, ...updated].map((x) => x.business_id));
      const skipped = [];
      [...(placeIds.skipped || []), ...(refresh.skipped || [])].forEach((s) => {
        if (yaReportados.has(s.business_id)) return;
        yaReportados.add(s.business_id);
        skipped.push(s);
      });
      const summary = {
        updated,
        placeIdsFilled: placeIds.updated || [],
        ambiguous,
        sinCalificacion: refresh.sinCalificacionItems || [],
        failed,
        skipped,
      };
      setGoogleSummary(summary);
      if (onToast) onToast(`Reseñas de Google: ${summary.updated.length} actualizadas, ${summary.ambiguous.length} ambiguos/sin coincidencia, ${summary.failed.length} errores.`);
    } catch (e) {
      if (onToast) onToast("Error: " + e.message);
    } finally {
      setGoogleRunning(false);
      setGoogleProgress("");
    }
  };

  const geo = () => { if (!gok || !bizForm?.address) return; new window.google.maps.Geocoder().geocode({ address: bizForm.address }, (r, s) => { if (s === "OK") { const l = r[0].geometry.location; setBizForm(f => ({ ...f, lat: l.lat(), lng: l.lng() })); } }); };

  const saveBiz = async () => {
    setSaving(true);
    try {
      // El horario que se guarda es exactamente el que muestra el
      // formulario: los valores por defecto que se ven (cierre 10:00 p. m.)
      // se escriben si faltaban, y un día con texto ilegible bloquea el
      // guardado. Antes el cierre que se veía nunca entraba al estado y
      // se guardaba "09:00 a.m. - " sin cierre (Eduardo Barber, 13 nov).
      const { schedule: normalizedSchedule, problems: scheduleProblems } = normalizeSchedule(bizForm.schedule || {});
      if (scheduleProblems.length > 0) {
        if (onToast) onToast(`Revisa el horario en: ${scheduleProblems.map(p => p.label).join(', ')}`);
        return;
      }
      const tags = typeof bizForm.tags === "string" ? bizForm.tags.split(",").map(t => t.trim()).filter(Boolean) : bizForm.tags;
      const cty = (bizForm.city_slug || (data.cities && data.cities.length > 0 ? data.cities[0].slug : "")).toLowerCase();
      const cleanName = createSlug(bizForm.name);
      let baseSlug = `${cty}-${cleanName}`;
      let newSlug = baseSlug;
      
      let counter = 1;
      let exists = true;
      while(exists) {
        const check = await sb.get("businesses", `?slug=eq.${newSlug}`);
        if (check.length === 0 || check[0].id === bizForm.id) exists = false;
        else newSlug = `${baseSlug}-${counter++}`;
      }

      const parseCoord = (val) => {
        if (val === "" || val === null || val === undefined) return null;
        const num = Number(val);
        return isNaN(num) ? null : num;
      };

      // Portada real del reel de galería (18 dic 2026): si hay reel
      // y su portada guardada no es de ese código, se obtiene la
      // imagen real, se sube a Storage (la URL firmada de Instagram
      // caduca, no se guarda tal cual) y queda en
      // social_links.instagram_reel_thumbnail_url. Todo con red de
      // seguridad: si algo falla, se guarda igual y la miniatura
      // cae a la primera foto como antes. Sin reel, se limpia.
      const socialLinks = { ...(bizForm.social_links || {}) };
      const reelCode = instagramReelCode(socialLinks.instagram_reel_url);
      if (!reelCode) {
        socialLinks.instagram_reel_thumbnail_url = null;
        socialLinks.instagram_reel_thumbnail_code = null;
      } else if (socialLinks.instagram_reel_thumbnail_code !== reelCode || !socialLinks.instagram_reel_thumbnail_url) {
        try {
          const apiBase = window.location.hostname === 'citymap.mx' || window.location.hostname === 'www.citymap.mx' ? '' : 'https://citymap.mx';
          const thumbRes = await fetch(`${apiBase}/api/tiktok-resolve?action=instagram-thumb&code=${encodeURIComponent(reelCode)}`);
          const thumbData = thumbRes.ok ? await thumbRes.json() : null;
          if (thumbData?.thumbnailUrl) {
            const imgRes = await fetch(thumbData.thumbnailUrl);
            if (imgRes.ok) {
              const blob = await imgRes.blob();
              if (blob.size > 0 && blob.type.startsWith('image/')) {
                const ext = blob.type.includes('png') ? 'png' : 'jpg';
                const file = new File([blob], `reel-portada-${reelCode}.${ext}`, { type: blob.type });
                socialLinks.instagram_reel_thumbnail_url = await cloudUpload(file, () => {}, 'cityguide/reel-portadas');
                socialLinks.instagram_reel_thumbnail_code = reelCode;
              }
            }
          }
        } catch {
          // Sin portada: la galería usa la primera foto, como antes.
        }
      }

      const payload = {
        category: bizForm.category, name: bizForm.name, slug: newSlug, emoji: bizForm.emoji || null,
        type: bizForm.type, tagline: bizForm.tagline, schedule: normalizedSchedule, address: bizForm.address,
        city_slug: cty, lat: parseCoord(bizForm.lat), lng: parseCoord(bizForm.lng), phone: bizForm.phone,
        whatsapp: bizForm.whatsapp, website: bizForm.website, video_url: bizForm.video_url || null,
        logo_url: bizForm.logo_url || null, hours: bizForm.hours, tags, description: bizForm.description,
        open: bizForm.open, plan: bizForm.plan || "free",
        status: bizForm.status || "pending", photos: bizForm.photos || [], social_links: socialLinks,
        menu_pdf_url: bizForm.menu_pdf_url || null, hide_location: bizForm.hide_location || false,
        banner_url: bizForm.banner_url || null,
        mercado_libre_nickname: bizForm.mercado_libre_nickname || null,
        booking_config: bizForm.booking_config || null,
        subcategory: bizForm.subcategory ? String(bizForm.subcategory).trim() : null,
        // Color y fuente de la ficha: solo admin (este formulario).
        // El del dueño no los trae ni los pisa al guardar.
        detail_theme: bizForm.detail_theme || null,
        detail_font: bizForm.detail_font || null
      };

      try {
        if (bizForm._new) await sb.post("businesses", payload);
        else await sb.patch("businesses", bizForm.id, payload);
      } catch (postErr) {
        if (/subcategory|detail_theme|detail_font/.test(postErr?.message || "")) {
          const { subcategory: _s, detail_theme: _t, detail_font: _f, ...fallbackPayload } = payload;
          if (bizForm._new) await sb.post("businesses", fallbackPayload);
          else await sb.patch("businesses", bizForm.id, fallbackPayload);
          if (onToast) onToast("Guardado sin color/fuente de ficha (Ejecuta scripts/sql/add_detail_theme_font_columns.sql en Supabase)");
          setBizForm(null);
          fetchBiz(0, false);
          return;
        }
        throw postErr;
      }

      if (onToast) onToast(bizForm._new ? "Negocio creado ✓" : "Negocio actualizado ✓");
      // El formulario no se cierra de inmediato: primero se reproduce
      // el check de confirmación y al terminar se cierra (onDone).
      setShowCheck(true);
    } catch (e) {
      if (onToast) onToast("Error: " + e.message);
    } finally {
      setSaving(false);
    }
  };

  const delBiz = async (id) => { 
    if (!window.confirm("¿Eliminar?")) return; 
    const b = localBiz.find(x => x.id === id); 
    if (b) { 
      const paths = [b.banner_url, b.logo_url, b.menu_pdf_url, ...(b.photos || []).map(p => p.url)].filter(Boolean); 
      await cloudDeleteBatch(paths); 
    } 
    await sb.del("businesses", id); 
    if (onToast) onToast("Eliminado"); 
    setPage(0);
    fetchBiz(0, false); 
  };

  const [localBiz, setLocalBiz] = useState([]);
  const [loadingList, setLoadingList] = useState(false);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const PER_PAGE = 5;

  const fetchBiz = async (pageNum = 0, append = false) => {
    setLoadingList(true);
    try {
      const query = `?${bizFilterParams()}&order=created_at.desc&limit=${PER_PAGE}&offset=${pageNum * PER_PAGE}`;

      const results = await sb.get("businesses", query);
      
      const parsedResults = results.map(biz => ({
        ...biz,
        schedule: typeof biz.schedule === 'string' ? JSON.parse(biz.schedule) : (biz.schedule || {}),
        social_links: typeof biz.social_links === 'string' ? JSON.parse(biz.social_links) : (biz.social_links || {}),
        booking_config: typeof biz.booking_config === 'string' ? JSON.parse(biz.booking_config) : (biz.booking_config || null),
        blocked_slots: typeof biz.blocked_slots === 'string' ? JSON.parse(biz.blocked_slots) : (biz.blocked_slots || null),
        photos: typeof biz.photos === 'string' ? JSON.parse(biz.photos) : (biz.photos || [])
      }));

      if (append) {
        setLocalBiz(prev => [...prev, ...parsedResults]);
      } else {
        setLocalBiz(parsedResults);
      }
      
      setHasMore(results.length === PER_PAGE);
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    // Debounce search
    const t = setTimeout(() => {
      setPage(0);
      fetchBiz(0, false);
    }, 400);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bizSearch, bizCityFilter, bizTypeFilter]);

  // Conteo de filtrados para el botón de reseñas: mismos filtros que la
  // lista, solo id+nombre y limit 21 (con 21 ya se sabe que pasa de 20
  // y el botón se deshabilita). Mientras cuenta, googleTargets es null
  // y el botón queda deshabilitado: nunca se manda una lista vieja.
  useEffect(() => {
    let alive = true;
    setGoogleTargets(null);
    const t = setTimeout(() => {
      sb.get("businesses", `?select=id,name&${bizFilterParams()}&order=created_at.desc&limit=21`)
        .then((rows) => { if (alive) setGoogleTargets(Array.isArray(rows) ? rows : []); })
        .catch(() => { if (alive) setGoogleTargets([]); });
    }, 400);
    return () => { alive = false; clearTimeout(t); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bizSearch, bizCityFilter, bizTypeFilter]);

  const googleReasonLabel = {
    "sin-candidatos": "sin coincidencia en Google",
    "nombre-no-coincide": "el nombre no coincide",
    "distancia": "queda lejos de la dirección",
    "sin-datos-para-verificar": "sin datos para verificar",
    "direccion-no-coincide": "la dirección no coincide",
    "ya-tiene-place-id": "ya tenía Place ID",
    "no-aprobado": "no aprobado",
    "plan-gratuito": "plan gratuito",
    "sin-place-id": "sin Place ID",
    "no-encontrado": "no encontrado",
  };
  const googleEnabled = !googleRunning && !!googleTargets && googleTargets.length >= 1 && googleTargets.length <= 20;

  return (
    <>
      {!bizForm && <div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, flexWrap: "wrap", gap: 8 }}>
          <span className="text-sm" style={{ fontWeight: 600, color: "#71717A" }}>Listado de negocios</span>
          <button onClick={resenasGoogleFiltrados} disabled={!googleEnabled} title="Busca el Place ID y actualiza la calificación de Google solo de los negocios filtrados (1 a 20); ningún otro negocio se consulta" style={{ background: "#fff", color: googleEnabled ? "#1A7A5E" : "#9CA3AF", border: `1.5px solid ${googleEnabled ? "#1A7A5E" : "#E4E8E4"}`, borderRadius: 10, padding: "9px 14px", fontWeight: 700, fontSize: 13, cursor: googleRunning ? "wait" : googleEnabled ? "pointer" : "not-allowed", fontFamily: "inherit", display: "flex", alignItems: "center", gap: 5, opacity: googleEnabled || googleRunning ? 1 : 0.7 }}><Icon name="star" size={14} color={googleEnabled ? "#1A7A5E" : "#9CA3AF"} /> {googleRunning ? "Consultando a Google…" : `Reseñas Google (filtrados${googleTargets ? `: ${googleTargets.length > 20 ? "20+" : googleTargets.length}` : ""})`}</button>
        </div>

        <div style={{ display: "flex", gap: 10, marginBottom: 16, flexWrap: "wrap" }}>
          <div style={{ flex: "2 1 250px", position: "relative" }}>
            <div style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }}><Icon name="search" size={16} color="#9CA3AF" /></div>
            <input value={bizSearch} onChange={e => setBizSearch(e.target.value)} placeholder="Buscar negocio por nombre..." style={{ width: "100%", padding: "10px 10px 10px 36px", border: "1.5px solid #E4E4E7", borderRadius: 10, fontSize: 14, color: "#18181B", background: "#fff", fontFamily: "inherit" }} />
          </div>
          <select value={bizTypeFilter} onChange={e => setBizTypeFilter(e.target.value)} style={{ flex: "1 1 130px", padding: "10px 12px", border: "1.5px solid #E4E4E7", borderRadius: 10, fontSize: 13, color: "#18181B", background: "#fff", fontFamily: "inherit", cursor: "pointer" }}>
            <option value="all">Todos los tipos</option>
            <option value="biz">Negocios</option>
            <option value="place">Lugares públicos</option>
          </select>
          <select value={bizCityFilter} onChange={e => setBizCityFilter(e.target.value)} style={{ flex: "1 1 130px", padding: "10px 12px", border: "1.5px solid #E4E4E7", borderRadius: 10, fontSize: 13, color: "#18181B", background: "#fff", fontFamily: "inherit", cursor: "pointer" }}>
            <option value="all">Todas las ciudades</option>
            {data.cities.map(c => <option key={c.slug} value={c.slug}>{c.name}</option>)}
          </select>
        </div>

        {googleTargets && googleTargets.length > 20 && (
          <div className="text-sm" style={{ color: "#5A6872", marginBottom: 12 }}>Hay más de 20 negocios con estos filtros: afina la búsqueda hasta dejar 1–20 para consultar sus reseñas de Google.</div>
        )}
        {googleRunning && googleProgress && (
          <div className="text-sm" style={{ background: "#EAF4F0", borderRadius: 10, padding: "10px 14px", marginBottom: 12, color: "#1A7A5E", fontWeight: 600 }}>{googleProgress}</div>
        )}
        {googleSummary && (
          <div style={{ background: "#fff", borderRadius: 12, padding: "12px 14px", marginBottom: 12, boxShadow: "0 2px 8px rgba(0,0,0,.05)" }}>
            <div className="text-sm" style={{ fontWeight: 800, color: "#0F1A14", marginBottom: 4 }}>Reseñas de Google (filtrados): {googleSummary.updated.length} actualizadas · {googleSummary.placeIdsFilled.length} Place IDs llenados · {googleSummary.ambiguous.length} ambiguos/sin coincidencia · {googleSummary.failed.length} errores</div>
            {googleSummary.updated.length > 0 && (
              <div className="text-sm" style={{ color: "#5A6872", lineHeight: 1.5 }}>
                Actualizadas: {googleSummary.updated.map((u) => `${u.name} ${u.rating} (${u.review_count})`).join(", ")}.
              </div>
            )}
            {googleSummary.ambiguous.length > 0 && (
              <div className="text-sm" style={{ color: "#92400E", lineHeight: 1.5, marginTop: 6 }}>
                Ambiguos/sin coincidencia (no se escribió nada, revisar a mano): {googleSummary.ambiguous.map((a) => `${a.name} (${googleReasonLabel[a.reason] || a.reason})`).join("; ")}.
              </div>
            )}
            {googleSummary.sinCalificacion.length > 0 && (
              <div className="text-sm" style={{ color: "#5A6872", lineHeight: 1.5, marginTop: 6 }}>
                Sin calificación en Google (no se escribió nada): {googleSummary.sinCalificacion.map((s) => s.name).join(", ")}.
              </div>
            )}
            {googleSummary.skipped.length > 0 && (
              <div className="text-sm" style={{ color: "#5A6872", lineHeight: 1.5, marginTop: 6 }}>
                Saltados: {googleSummary.skipped.map((s) => `${s.name} (${googleReasonLabel[s.reason] || s.reason})`).join("; ")}.
              </div>
            )}
            {googleSummary.failed.length > 0 && (
              <div className="text-sm" style={{ color: "#D94F3D", lineHeight: 1.5, marginTop: 6 }}>
                Errores: {googleSummary.failed.map((f) => `${f.name} (${f.error})`).join("; ")}.
              </div>
            )}
          </div>
        )}

        {(() => {
          const filtered = localBiz;

          if (loadingList && page === 0) {
            return <div style={{ padding: "40px 0", textAlign: "center", color: "#71717A" }}>Cargando negocios...</div>;
          }

          if (filtered.length === 0) {
            return <div className="text-sm" style={{ textAlign: "center", padding: "40px 0", color: "#71717A" }}>No se encontraron negocios con esos filtros.</div>;
          }

          return filtered.map(b => {
            const pm = PLAN_META[b.plan] || PLAN_META.free;
            return <div key={b.id} style={{ background: "#fff", borderRadius: 14, padding: "12px 14px", marginBottom: 10, display: "flex", alignItems: "center", gap: 10, boxShadow: "0 2px 8px rgba(0,0,0,.05)" }}>
              <div style={{ width: 46, height: 46, borderRadius: 10, overflow: "hidden", flexShrink: 0, background: "#F7F8F6" }}>{b.photos?.[0]?.url ? <OptimizedImage src={b.photos[0].url} widthRequest={200} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}><Icon name="store" size={18} color="#71717A" /></div>}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="text-sm" style={{ fontWeight: 700, color: "#18181B", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{b.name}</div>
                <div style={{ display: "flex", gap: 5, marginTop: 4, flexWrap: "wrap" }}>
                  <span className="text-micro" style={{ padding: "2px 8px", borderRadius: 20, background: b.status === "approved" ? "#DCFCE7" : b.status === "pending" ? "#FEF3C7" : "#FEE2E2", color: b.status === "approved" ? "#16A34A" : b.status === "pending" ? "#92400E" : "#D94F3D", fontWeight: 700 }}>{b.status === "approved" ? "Aprobado" : b.status === "pending" ? "Pendiente" : "Rechazado"}</span>
                  <span className="text-micro" style={{ padding: "2px 8px", borderRadius: 20, background: pm.bg, color: pm.color, fontWeight: 700 }}>{pm.label}</span>
                </div>
              </div>
              <div style={{ display: "flex", gap: 5 }}>
                <button onClick={() => setBizForm({ ...b, schedule: normalizeSchedule(b.schedule || {}).schedule, tags: Array.isArray(b.tags) ? b.tags.join(", ") : b.tags, social_links: b.social_links || {} })} style={{ background: "#E4E4E7", border: "none", borderRadius: 8, padding: "7px 9px", cursor: "pointer" }}><Icon name="edit" size={13} color="#18181B" /></button>
                <button onClick={() => { setAnalyticsTarget(b.id); setTab("analytics"); }} style={{ background: "#FEF3C7", border: "none", borderRadius: 8, padding: "7px 9px", cursor: "pointer", display: "flex", alignItems: "center" }}><Icon name="eye" size={13} color="#D97706" /></button>
                <button onClick={() => { setMediaTarget(b.id); setTab("media"); }} style={{ background: "#EEF2FF", border: "none", borderRadius: 8, padding: "7px 9px", cursor: "pointer" }}><Icon name="image" size={13} color="#4F46E5" /></button>
                <button onClick={() => onOpenStoreAdmin?.(b)} style={{ background: "#DCFCE7", border: "none", borderRadius: 8, padding: "7px 9px", cursor: "pointer" }}><Icon name="store" size={13} color="#16A34A" /></button>
                {canReceivePanelOrders(b) && (
                  <button aria-label={`Pedidos de ${b.name}`} title="Pedidos y clientes" onClick={() => setOrdersBiz(b)} style={{ background: "#FEF3C7", border: "none", borderRadius: 8, padding: "7px 9px", cursor: "pointer" }}><Icon name="shopping-bag" size={13} color="#92400E" /></button>
                )}
                <button onClick={() => delBiz(b.id)} style={{ background: "#FFF5F5", border: "none", borderRadius: 8, padding: "7px 9px", cursor: "pointer" }}><Icon name="trash" size={13} color="#D94F3D" /></button>
              </div>
            </div>;
          });
        })()}

        {hasMore && localBiz.length > 0 && (
          <div style={{ display: "flex", justifyContent: "center", marginTop: 20 }}>
            <button 
              onClick={() => {
                const nextPage = page + 1;
                setPage(nextPage);
                fetchBiz(nextPage, true);
              }} 
              disabled={loadingList}
              style={{ padding: "10px 24px", background: "#E4E4E7", color: "#18181B", border: "none", borderRadius: 12, fontWeight: 700, fontSize: 13, cursor: loadingList ? "wait" : "pointer" }}
            >
              {loadingList ? "Cargando..." : "Cargar más negocios"}
            </button>
          </div>
        )}
      </div>}

      {/* ─ BIZ FORM ─ */}
      {bizForm && <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ background: "#fff", borderRadius: 14, padding: 16, boxShadow: "0 2px 8px rgba(0,0,0,.05)", display: "flex", flexDirection: "column", gap: 11 }}>
          <div className="text-base" style={{ fontWeight: 800, color: "#18181B" }}>{bizForm._new ? "Nuevo negocio" : "Editar: " + bizForm.name}</div>
          <div style={{ display: "flex", gap: 12 }}>
            <div style={{ flex: 1 }}><FI label="Nombre *" field="name" src={bizForm} set={setBizForm} /></div>
            <div style={{ width: 80 }}><FI label="Emoji" field="emoji" src={bizForm} set={setBizForm} ph="Ej: 🌮" /></div>
          </div>
          <FI label="Tipo" field="type" src={bizForm} set={setBizForm} ph="Ej: Cocina de Autor" />
          <FI label="Eslogan" field="tagline" src={bizForm} set={setBizForm} ph="Ej: El mejor sabor de la ciudad" />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div><label className="text-xs" style={{ fontWeight: 700, color: "#71717A", textTransform: "uppercase", letterSpacing: .8, display: "block", marginBottom: 4 }}>Categoría</label><select value={bizForm.category || (data.categories.length > 0 ? data.categories[0].slug : "restaurantes")} onChange={e => setBizForm(f => ({ ...f, category: e.target.value }))} style={{ width: "100%", padding: "11px 12px", border: "1.5px solid #E4E4E7", borderRadius: 10, fontSize: 13, color: "#18181B", background: "#fff", fontFamily: "inherit" }}>{(() => { const cityCatSlugs = (data.city_categories || []).map(cc => cc.category_slug); return data.categories.filter(c => !cityCatSlugs.includes(c.slug) || (data.city_categories || []).some(cc => cc.category_slug === c.slug && cc.city_slug === (bizForm.city_slug || ""))).map(c => <option key={c.slug} value={c.slug}>{c.name}</option>); })()}</select></div>
            <FI label="Subcategoría" field="subcategory" src={bizForm} set={setBizForm} ph="Ej: Pizzerías, Pádel..." />
            <div><label className="text-xs" style={{ fontWeight: 700, color: "#71717A", textTransform: "uppercase", letterSpacing: .8, display: "block", marginBottom: 4 }}>Plan</label><select value={bizForm.plan || "free"} onChange={e => setBizForm(f => ({ ...f, plan: e.target.value }))} style={{ width: "100%", padding: "11px 12px", border: "1.5px solid #E4E4E7", borderRadius: 10, fontSize: 13, color: "#18181B", background: "#fff", fontFamily: "inherit" }}>{Object.entries(PLAN_META).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}</select></div>
            <div><label className="text-xs" style={{ fontWeight: 700, color: "#71717A", textTransform: "uppercase", letterSpacing: .8, display: "block", marginBottom: 4 }}>Estado</label><select value={bizForm.status || "pending"} onChange={e => setBizForm(f => ({ ...f, status: e.target.value }))} style={{ width: "100%", padding: "11px 12px", border: "1.5px solid #E4E4E7", borderRadius: 10, fontSize: 13, color: "#18181B", background: "#fff", fontFamily: "inherit" }}>{["pending", "approved", "rejected"].map(s => <option key={s}>{s}</option>)}</select></div>
            <div><label className="text-xs" style={{ fontWeight: 700, color: "#71717A", textTransform: "uppercase", letterSpacing: .8, display: "block", marginBottom: 4 }}>Ciudad</label><select value={(bizForm.city_slug || "").toLowerCase() || (data.cities && data.cities.length > 0 ? data.cities[0].slug : "")} onChange={e => setBizForm(f => ({ ...f, city_slug: e.target.value.toLowerCase() }))} style={{ width: "100%", padding: "11px 12px", border: "1.5px solid #E4E4E7", borderRadius: 10, fontSize: 13, color: "#18181B", background: "#fff", fontFamily: "inherit" }}>{data.cities.map(c => <option key={c.slug} value={c.slug}>{c.name}</option>)}</select></div>
            <>
              <FI label="Teléfono" field="phone" src={bizForm} set={setBizForm} />
              <FI label="WhatsApp" field="whatsapp" src={bizForm} set={setBizForm} />
            </>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div>
              <label className="text-xs" style={{ fontWeight: 700, color: "#71717A", textTransform: "uppercase", letterSpacing: .8, display: "block", marginBottom: 6 }}>Tipo de Horario</label>
              <select value={(bizForm.schedule || {}).type || "regular"} onChange={e => setBizForm(f => ({ ...f, schedule: { ...(f.schedule || {}), type: e.target.value } }))} style={{ width: "100%", padding: "11px 12px", border: "1.5px solid #E4E4E7", borderRadius: 10, fontSize: 13, color: "#18181B", background: "#fff", fontFamily: "inherit" }}>
                <option value="regular">Regular (Un turno por día)</option>
                <option value="advanced">Avanzado (Múltiples turnos o clases)</option>
                <option value="always_open">Siempre Abierto (24/7)</option>
                <option value="appointment">Previa Cita / Servicio (Sin horario fijo)</option>
                <option value="delivery">Solo a Domicilio / Para Llevar (Dark Kitchen)</option>
                <option value="none">Sin Horario (Perfil Digital / Creador)</option>
              </select>
            </div>

            {(!bizForm.schedule?.type || bizForm.schedule?.type === "regular" || bizForm.schedule?.type === "advanced" || bizForm.schedule?.type === "delivery") && <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <label className="text-xs" style={{ fontWeight: 700, color: "#71717A", textTransform: "uppercase", letterSpacing: .8 }}>Horario por día</label>
                <button type="button" onClick={() => {
                  const lun = (bizForm.schedule || {}).lun || "";
                  if (!lun) return;
                  setBizForm(f => ({ ...f, schedule: { ...f.schedule, mar: lun, mie: lun, jue: lun, vie: lun, sab: lun, dom: lun } }));
                }} style={{ fontSize: 11, fontWeight: 700, color: "#18181B", background: "#E4E4E7", border: "none", padding: "4px 8px", borderRadius: 6, cursor: "pointer", display: "flex", alignItems: "center", gap: 4 }}><Icon name="nav" size={12} /> Copiar Lunes a todos</button>
              </div>
              {[["lun", "Lunes"], ["mar", "Martes"], ["mie", "Miércoles"], ["jue", "Jueves"], ["vie", "Viernes"], ["sab", "Sábado"], ["dom", "Domingo"]].map(([key, label]) => {
                const raw = (bizForm.schedule || {})[key] || "";
                const closed = !raw || /cerrado/i.test(raw);
                const isAdv = (bizForm.schedule || {}).type === "advanced";
                const toT24 = s => {
                  const m = (s || "").trim().match(/(\d{1,2})(?:\s*:\s*(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?/i);
                  if (!m) return "";
                  let h = parseInt(m[1]);
                  const mn = parseInt(m[2] || 0);
                  const p = (m[3] || "").replace(/\./g, "").toLowerCase();
                  if (p === "pm" && h !== 12) h += 12;
                  if (p === "am" && h === 12) h = 0;
                  return `${String(h).padStart(2,"0")}:${String(mn).padStart(2,"0")}`;
                };
                const to12h = s => { if(!s) return ""; let [h, m] = s.split(":"); h = parseInt(h); const p = h >= 12 ? "p.m." : "a.m."; h = h % 12 || 12; return `${String(h).padStart(2, "0")}:${m} ${p}`; };
                const linesArr = closed ? [] : raw.split('\n').map(x => x.trim()).filter(Boolean);
                
                const updateDayStr = (val) => {
                  setBizForm(f => ({ ...f, schedule: { ...(f.schedule || {}), [key]: val } }));
                };

                const updateRegular = (o, c) => updateDayStr(`${to12h(o)} - ${to12h(c)}`);

                return <div key={key} style={{ display: "flex", alignItems: isAdv && !closed ? "flex-start" : "center", gap: 6, marginBottom: isAdv && !closed ? 8 : 0 }}>
                  <span className="text-xs" style={{ fontWeight: 700, color: "#18181B", width: 76, flexShrink: 0, marginTop: isAdv && !closed ? 8 : 0 }}>{label}</span>
                  <button type="button" onClick={() => closed ? updateDayStr(isAdv ? "09:00 a.m. - 02:00 p.m.\n04:00 p.m. - 08:00 p.m." : "09:00 a.m. - 10:00 p.m.") : updateDayStr("Cerrado")} style={{ padding: "6px 10px", border: `1.5px solid ${closed ? "#E4E4E7" : "#18181B"}`, borderRadius: 8, fontSize: 11, fontWeight: 700, background: closed ? "#E4E4E7" : "#E4E4E7", color: closed ? "#9CA3AF" : "#18181B", cursor: "pointer", fontFamily: "inherit", flexShrink: 0, transition: "all .15s", marginTop: isAdv && !closed ? 3 : 0 }}>{closed ? "Cerrado" : "Abierto"}</button>
                  
                  {!closed && !isAdv && (() => {
                    const segs = (linesArr[0] || "09:00 a.m. - 10:00 p.m.").split(/\s*[–-]\s*|\s+a\s+/i);
                    return (
                      <div style={{ display: "flex", alignItems: "center", gap: 4, flex: 1 }}>
                        <input type="time" value={toT24(segs[0]) || "09:00"} onChange={e => updateRegular(e.target.value, toT24(segs[1]) || "22:00")} style={{ flex: 1, padding: "6px 4px", border: "1.5px solid #E4E4E7", borderRadius: 8, fontSize: 13, color: "#18181B", background: "#fff", fontFamily: "inherit" }} />
                        <span className="text-xs" style={{ color: "#71717A", flexShrink: 0 }}>a</span>
                        <input type="time" value={toT24(segs[1]) || "22:00"} onChange={e => updateRegular(toT24(segs[0]) || "09:00", e.target.value)} style={{ flex: 1, padding: "6px 4px", border: "1.5px solid #E4E4E7", borderRadius: 8, fontSize: 13, color: "#18181B", background: "#fff", fontFamily: "inherit" }} />
                      </div>
                    )
                  })()}
                  
                  {!closed && isAdv && <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 4 }}>
                    {linesArr.map((line, idx) => {
                      const segs = line.split(/\s*[–-]\s*|\s+a\s+/i);
                      const o = toT24(segs[0]) || "09:00";
                      const c = toT24(segs[1]) || "14:00";
                      return (
                        <div key={idx} style={{ display: "flex", alignItems: "center", gap: 4 }}>
                          <input type="time" value={o} onChange={e => { const nl = [...linesArr]; nl[idx] = `${to12h(e.target.value)} - ${to12h(c)}`; updateDayStr(nl.join('\n')); }} style={{ flex: 1, padding: "6px 4px", border: "1.5px solid #E4E4E7", borderRadius: 8, fontSize: 13, color: "#18181B", background: "#fff", fontFamily: "inherit" }} />
                          <span className="text-xs" style={{ color: "#71717A", flexShrink: 0 }}>a</span>
                          <input type="time" value={c} onChange={e => { const nl = [...linesArr]; nl[idx] = `${to12h(o)} - ${to12h(e.target.value)}`; updateDayStr(nl.join('\n')); }} style={{ flex: 1, padding: "6px 4px", border: "1.5px solid #E4E4E7", borderRadius: 8, fontSize: 13, color: "#18181B", background: "#fff", fontFamily: "inherit" }} />
                          <button type="button" onClick={() => { const nl = linesArr.filter((_, i) => i !== idx); if (!nl.length) updateDayStr("Cerrado"); else updateDayStr(nl.join('\n')); }} style={{ padding: "4px", background: "none", border: "none", color: "#EF4444", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}><Icon name="x" size={14} /></button>
                        </div>
                      );
                    })}
                    {linesArr.length < 3 && (
                      <button type="button" onClick={() => { updateDayStr([...linesArr, "04:00 p.m. - 08:00 p.m."].join('\n')); }} style={{ background: "none", border: "none", color: "#18181B", fontSize: 11, fontWeight: 700, cursor: "pointer", padding: "4px 0", textAlign: "left", width: "max-content" }}>+ Añadir turno</button>
                    )}
                  </div>}
                </div>;
              })}
            </div>}
          </div>
          <>
            <FI label="Sitio Web" field="website" src={bizForm} set={setBizForm} />
              {["destacado", "premium", "pro", "elite", "fideliza"].includes(bizForm.plan) ? (
                <>
                  <div style={{ marginBottom: 12 }}>
                    <label className="text-xs" style={{ fontWeight: 700, color: "#71717A", textTransform: "uppercase", letterSpacing: .8, display: "block", marginBottom: 4 }}>Logotipo en el Mapa</label>
                    <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                      <div style={{ position: "relative", width: 44, height: 44, flexShrink: 0 }}>
                        <div style={{ width: 44, height: 44, borderRadius: "50%", background: "#F7F8F6", border: "1.5px solid #E4E4E7", overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center" }}>
                          {bizForm.logo_url ? <OptimizedImage src={bizForm.logo_url} widthRequest={400} style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <Icon name="image" size={20} color="#71717A" />}
                        </div>
                        {bizForm.logo_url && (
                          <button onClick={() => setBizForm(f => ({ ...f, logo_url: "" }))} title="Eliminar logo" style={{ position: "absolute", top: -4, right: -4, width: 18, height: 18, borderRadius: "50%", background: "#EF4444", border: "none", color: "#fff", fontSize: 10, fontWeight: 900, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", lineHeight: 1 }}>✕</button>
                        )}
                      </div>
                      <div style={{ flex: 1 }}>
                        <Uploader aspect={1} label="Subir Logotipo" onDone={url => setBizForm(f => ({ ...f, logo_url: url }))} />
                      </div>
                    </div>
                  </div>
                  <FI label="Video Promocional (.mp4 va en el encabezado; YouTube/TikTok en Conoce el lugar)" field="video_url" src={bizForm} set={setBizForm} ph="https://.../clip.mp4" />
                  <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                    <label className="text-xs" style={{ fontWeight: 700, color: "#71717A", textTransform: "uppercase", letterSpacing: .8 }}>Reel de Instagram (galería)</label>
                    <input type="text" value={bizForm.social_links?.instagram_reel_url || ""} placeholder="https://www.instagram.com/reel/..." onChange={e => setBizForm(f => ({ ...f, social_links: { ...f.social_links, instagram_reel_url: e.target.value.trim() || null } }))} style={{ padding: "11px 14px", border: "1.5px solid #E4E4E7", borderRadius: 10, fontSize: 16, color: "#18181B", background: "#fff", fontFamily: "inherit", width: "100%", boxSizing: "border-box" }} />
                    <span className="text-xs" style={{ color: "#9CA3AF" }}>Se muestra dentro de la galería de fotos y convive con el clip del encabezado. Al guardar se obtiene la portada real del reel para la miniatura.</span>
                  </div>
                </>
              ) : (
                <div>
                  <label className="text-xs" style={{ fontWeight: 700, color: "#71717A", textTransform: "uppercase", letterSpacing: .8, display: "block", marginBottom: 4 }}>Video Promocional y Logotipo</label>
                  {bizForm.logo_url ? (
                    <div style={{ display: "flex", gap: 10, alignItems: "center", padding: "8px 10px", border: "1.5px solid #FECACA", borderRadius: 10, background: "#FEF2F2" }}>
                      <div style={{ position: "relative", width: 36, height: 36, flexShrink: 0 }}>
                        <div style={{ width: 36, height: 36, borderRadius: "50%", overflow: "hidden", border: "1.5px solid #E4E4E7" }}>
                          <OptimizedImage src={bizForm.logo_url} widthRequest={200} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                        </div>
                      </div>
                      <div style={{ flex: 1 }}>
                        <div className="text-xs" style={{ fontWeight: 700, color: "#B91C1C" }}>Logo activo (plan gratuito)</div>
                        <div className="text-xs" style={{ color: "#9CA3AF" }}>El logo no se mostrará hasta que el plan sea de pago</div>
                      </div>
                      <button onClick={() => setBizForm(f => ({ ...f, logo_url: "" }))} style={{ padding: "5px 10px", background: "#EF4444", color: "#fff", border: "none", borderRadius: 8, fontSize: 11, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap" }}>Eliminar logo</button>
                    </div>
                  ) : (
                    <div className="text-sm" style={{ padding: "11px 12px", border: "1.5px solid #E4E4E7", borderRadius: 10, color: "#9CA3AF", background: "#E4E4E7", fontFamily: "inherit" }}>Requiere un plan de pago</div>
                  )}
                </div>
              )}
            </>
          <FI label="Etiquetas (separar con coma)" field="tags" src={bizForm} set={setBizForm} ph="tacos, mariscos, comida mexicana" />
          <FI label="Descripción del negocio" field="description" src={bizForm} set={setBizForm} rows={3} />
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <label className="text-xs" style={{ fontWeight: 700, color: "#71717A", textTransform: "uppercase", letterSpacing: .8 }}>Redes sociales</label>
            {[
              { sn: "instagram", color: "#E1306C", icon: "M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.227-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" },
              { sn: "facebook", color: "#1877F2", icon: "M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" },
              { sn: "tiktok", color: "#000000", icon: "M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-2.88 2.5 2.89 2.89 0 01-2.89-2.89 2.89 2.89 0 012.89-2.89c.28 0 .54.04.79.1V9.01a6.33 6.33 0 00-.79-.05 6.34 6.34 0 00-6.34 6.34 6.34 6.34 0 006.34 6.34 6.34 6.34 0 006.33-6.34V8.69a8.18 8.18 0 004.79 1.54V6.78a4.85 4.85 0 01-1.02-.09z" },
              { sn: "youtube", color: "#FF0000", icon: "M21.582,6.186c-0.23-0.86-0.908-1.538-1.768-1.768C18.254,4,12,4,12,4S5.746,4,4.186,4.418c-0.86,0.23-1.538,0.908-1.768,1.768C2,7.746,2,12,2,12s0,4.254,0.418,5.814c0.23,0.86,0.908,1.538,1.768,1.768C5.746,20,12,20,12,20s6.254,0,7.814-0.418c0.861-0.23,1.538-0.908,1.768-1.768C22,16.254,22,12,22,12S22,7.746,21.582,6.186z M9.996,15.005l0-6.01L15.224,12L9.996,15.005z" }
            ].map(({ sn, color, icon }) => (
              <div key={sn} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 12px", border: "1.5px solid #E4E4E7", borderRadius: 10, background: "#fff" }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill={color}><path d={icon} /></svg>
              <span className="text-xs" style={{ color: "#71717A", fontWeight: 600 }}>@</span>
              <input
                value={bizForm.social_links?.[sn] || ""}
                onChange={e => setBizForm(f => ({ ...f, social_links: { ...f.social_links, [sn]: e.target.value.replace("@", "") } }))}
                placeholder={`usuario de ${sn}`}
                style={{ flex: 1, border: "none", outline: "none", fontSize: 13, color: "#18181B", background: "transparent", fontFamily: "inherit" }}
              />
              {bizForm.social_links?.[sn] && <a className="text-xs" href={`https://www.${sn}.com/${bizForm.social_links[sn]}`} target="_blank" rel="noreferrer" style={{ color: color, fontWeight: 700, textDecoration: "none" }}>Ver →</a>}
            </div>
          ))}
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 12px", border: "1.5px solid #E4E4E7", borderRadius: 10, background: "#fff", marginTop: 4 }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#DB4437" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zM12 11.5a2.5 2.5 0 110-5 2.5 2.5 0 010 5z" /></svg>
            <span className="text-xs" style={{ color: "#71717A", fontWeight: 600 }}>ID:</span>
            <input
              value={bizForm.social_links?.google_place_id || ""}
              onChange={e => setBizForm(f => ({ ...f, social_links: { ...f.social_links, google_place_id: e.target.value } }))}
              placeholder="Google Place ID (ej: ChIJ...)"
              style={{ flex: 1, border: "none", outline: "none", fontSize: 13, color: "#18181B", background: "transparent", fontFamily: "inherit" }}
            />
            {bizForm.social_links?.google_place_id && <a className="text-xs" href={`https://www.google.com/maps/place/?q=place_id:${bizForm.social_links.google_place_id}`} target="_blank" rel="noreferrer" style={{ color: "#DB4437", fontWeight: 700, textDecoration: "none" }}>Ver mapa →</a>}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 12px", border: "1.5px solid #E4E4E7", borderRadius: 10, background: "#fff", marginTop: 4 }}>
            <div style={{ width: 20, height: 20, background: "#FFE600", borderRadius: 4, display: "flex", alignItems: "center", justifyContent: "center" }}><Icon name="shopping-bag" size={12} color="#2D3277" /></div>
            <span className="text-xs" style={{ color: "#71717A", fontWeight: 600 }}>ML:</span>
            <input
              value={bizForm.mercado_libre_nickname || ""}
              onChange={e => setBizForm(f => ({ ...f, mercado_libre_nickname: e.target.value.trim() }))}
              placeholder="Enlace de Mercado Libre (https://...)"
              style={{ flex: 1, border: "none", outline: "none", fontSize: 13, color: "#18181B", background: "transparent", fontFamily: "inherit" }}
            />
            {bizForm.mercado_libre_nickname && <a className="text-xs" href={bizForm.mercado_libre_nickname.startsWith('http') ? bizForm.mercado_libre_nickname : `https://${bizForm.mercado_libre_nickname}`} target="_blank" rel="noreferrer" style={{ color: "#2D3277", fontWeight: 700, textDecoration: "none" }}>Probar link →</a>}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <label className="text-sm" style={{ fontWeight: 600, color: "#18181B" }}>Estado actual:</label>
          <button onClick={() => setBizForm(f => ({ ...f, open: !f.open }))} style={{ width: 46, height: 24, borderRadius: 12, border: "none", cursor: "pointer", background: bizForm.open ? "#18181B" : "#E4E4E7", position: "relative", transition: "background .2s" }}><div style={{ position: "absolute", top: 2, left: 2, transform: bizForm.open ? "translateX(22px)" : "translateX(0px)", width: 20, height: 20, borderRadius: "50%", background: "#fff", transition: "transform .2s ease", boxShadow: "0 1px 4px rgba(0,0,0,.2)" }} /></button>
          <span className="text-sm" style={{ color: bizForm.open ? "#16A34A" : "#D94F3D", fontWeight: 700 }}>{bizForm.open ? "Abierto" : "Cerrado"}</span>
        </div>
      </div>
      
      {/* Color y fuente de la ficha (16 dic 2026): SOLO admin.
          Los 16 colores numerados de la preview, con textura sutil,
          y las fuentes del nombre/títulos. Sin elegir = como hoy. */}
      <div style={{ background: "#fff", borderRadius: 14, padding: 16, boxShadow: "0 2px 8px rgba(0,0,0,.05)" }}>
        <div className="text-sm" style={{ fontWeight: 800, color: "#18181B", marginBottom: 4 }}>Color de la ficha (solo admin)</div>
        <div className="text-xs" style={{ color: "#71717A", marginBottom: 12 }}>Se aplica a toda la hoja de la ficha, en claro y oscuro. El negocio no lo puede cambiar.</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(150px,1fr))", gap: 8 }}>
          <button type="button" onClick={() => setBizForm(f => ({ ...f, detail_theme: null }))} style={{ display: "flex", alignItems: "center", gap: 9, padding: "9px 11px", borderRadius: 12, cursor: "pointer", fontFamily: "inherit", fontSize: 13, fontWeight: 700, textAlign: "left", background: !bizForm.detail_theme ? "#18181B" : "#fff", color: !bizForm.detail_theme ? "#FAFAFA" : "#18181B", border: `1.5px solid ${!bizForm.detail_theme ? "#18181B" : "#E4E4E7"}` }}>
            <span style={{ width: 26, height: 26, borderRadius: 8, flexShrink: 0, background: "linear-gradient(135deg,#F4F4F5 50%,#18181B 50%)", border: "1px solid rgba(0,0,0,.15)" }} />
            Sin color (actual)
          </button>
          {DETAIL_THEMES.map(th => {
            const activo = bizForm.detail_theme === th.id;
            return (
              <button key={th.id} type="button" onClick={() => setBizForm(f => ({ ...f, detail_theme: th.id }))} style={{ display: "flex", alignItems: "center", gap: 9, padding: "9px 11px", borderRadius: 12, cursor: "pointer", fontFamily: "inherit", fontSize: 13, fontWeight: 700, textAlign: "left", background: activo ? "#18181B" : "#fff", color: activo ? "#FAFAFA" : "#18181B", border: `1.5px solid ${activo ? "#18181B" : "#E4E4E7"}` }}>
                <span style={{ width: 26, height: 26, borderRadius: 8, flexShrink: 0, background: detailThemeBackground(th), backgroundBlendMode: "overlay", border: "1px solid rgba(0,0,0,.15)" }} />
                {th.n} · {th.nombre}
              </button>
            );
          })}
        </div>
        <div className="text-sm" style={{ fontWeight: 800, color: "#18181B", margin: "18px 0 4px" }}>Fuente del nombre y títulos (solo admin)</div>
        <div className="text-xs" style={{ color: "#71717A", marginBottom: 12 }}>La descripción y el resto se quedan en la fuente normal para que se lean bien.</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(150px,1fr))", gap: 8 }}>
          <button type="button" onClick={() => setBizForm(f => ({ ...f, detail_font: null }))} style={{ padding: "9px 11px", borderRadius: 12, cursor: "pointer", fontFamily: "inherit", fontSize: 13, fontWeight: 700, textAlign: "left", background: !bizForm.detail_font ? "#18181B" : "#fff", color: !bizForm.detail_font ? "#FAFAFA" : "#18181B", border: `1.5px solid ${!bizForm.detail_font ? "#18181B" : "#E4E4E7"}` }}>
            Sin fuente (actual)
          </button>
          {DETAIL_FONTS.map(fo => {
            const activo = bizForm.detail_font === fo.id;
            return (
              <button key={fo.id} type="button" onClick={() => setBizForm(f => ({ ...f, detail_font: fo.id }))} style={{ padding: "9px 11px", borderRadius: 12, cursor: "pointer", fontSize: 13, fontWeight: 700, textAlign: "left", background: activo ? "#18181B" : "#fff", color: activo ? "#FAFAFA" : "#18181B", border: `1.5px solid ${activo ? "#18181B" : "#E4E4E7"}` }}>
                <span style={{ fontFamily: fo.stack, fontSize: 17, display: "block", lineHeight: 1.25 }}>{bizForm.name || "Donatella"}</span>
                <span style={{ fontFamily: "inherit", fontSize: 11, opacity: .7 }}>{fo.n} · {fo.nombre}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Location */}
      <div style={{ background: "#fff", borderRadius: 14, padding: 16, boxShadow: "0 2px 8px rgba(0,0,0,.05)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <div className="text-sm" style={{ fontWeight: 800, color: "#18181B" }}>Ubicación</div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span className="text-xs" style={{ color: bizForm.hide_location ? "#D94F3D" : "#71717A", fontWeight: 600 }}>{bizForm.hide_location ? "Oculta" : "Visible"}</span>
            <button onClick={() => setBizForm(f => ({ ...f, hide_location: !f.hide_location }))} style={{ width: 46, height: 24, borderRadius: 12, border: "none", cursor: "pointer", background: bizForm.hide_location ? "#D94F3D" : "#18181B", position: "relative", transition: "background .2s" }}><div style={{ position: "absolute", top: 2, left: 2, transform: bizForm.hide_location ? "translateX(22px)" : "translateX(0px)", width: 20, height: 20, borderRadius: "50%", background: "#fff", transition: "transform .2s ease", boxShadow: "0 1px 4px rgba(0,0,0,.2)" }} /></button>
          </div>
        </div>
        {bizForm.hide_location && <div className="text-xs" style={{ color: "#D94F3D", background: "#FEF2F2", borderRadius: 8, padding: "8px 10px", marginBottom: 8, fontWeight: 500 }}>La ubicación y el mapa no se mostrarán en el perfil público del negocio. Ideal para dark kitchens o servicios a domicilio.</div>}
        <div style={{ display: "flex", gap: 8, marginBottom: 8 }}><input value={bizForm.address || ""} onChange={e => setBizForm(f => ({ ...f, address: e.target.value }))} placeholder="Dirección completa" style={{ flex: 1, padding: "11px 12px", border: "1.5px solid #E4E4E7", borderRadius: 10, fontSize: 14, color: "#18181B", background: "#fff", fontFamily: "inherit" }} /><button className="text-xs" onClick={geo} style={{ background: "#18181B", border: "none", borderRadius: 10, padding: "0 12px", color: "#fff", fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>Geo</button></div>
        <div style={{ display: "flex", gap: 8 }}>
          <input value={bizForm.lat ?? ""} onChange={e => setBizForm(f => ({ ...f, lat: e.target.value }))} placeholder="Latitud (ej. 21.50)" style={{ flex: 1, padding: "9px 12px", border: "1.5px solid #E4E4E7", borderRadius: 10, fontSize: 13, color: "#18181B", background: "#fff", fontFamily: "inherit" }} />
          <input value={bizForm.lng ?? ""} onChange={e => setBizForm(f => ({ ...f, lng: e.target.value }))} placeholder="Longitud (ej. -104.89)" style={{ flex: 1, padding: "9px 12px", border: "1.5px solid #E4E4E7", borderRadius: 10, fontSize: 13, color: "#18181B", background: "#fff", fontFamily: "inherit" }} />
          {(bizForm.lat !== "" && bizForm.lat !== null && bizForm.lat !== undefined) && (
            <button 
              type="button" 
              onClick={() => setBizForm(f => ({ ...f, lat: "", lng: "" }))} 
              title="Borrar coordenadas"
              style={{ background: "#FEE2E2", color: "#DC2626", border: "none", borderRadius: 10, padding: "0 12px", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" }}
            >
              Borrar
            </button>
          )}
        </div>
      </div>
      
      {/* Banner / Portada */}
      <div style={{ background: "#fff", borderRadius: 14, padding: 16, boxShadow: "0 2px 8px rgba(0,0,0,.05)" }}>
        <div className="text-sm" style={{ fontWeight: 800, color: "#18181B", marginBottom: 8 }}>Foto de Portada (Opcional)</div>
        <div className="text-xs" style={{ color: "#71717A", marginBottom: 12 }}>Formato panorámico (ideal 800x340px). Si no se agrega, se usará la foto 1 de la galería.</div>
        {bizForm.banner_url ? (
          <div style={{ position: "relative", marginBottom: 10 }}>
            <div style={{ width: "100%", height: 120, borderRadius: 10, overflow: "hidden", border: "1.5px solid #E4E4E7", background: "#F4F4F5" }}>
              <OptimizedImage src={bizForm.banner_url} widthRequest={800} alt="Portada" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            </div>
            <button onClick={() => setBizForm(f => ({ ...f, banner_url: null }))} style={{ position: "absolute", top: -8, right: -8, width: 24, height: 24, borderRadius: "50%", background: "#D94F3D", color: "#fff", border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 2px 4px rgba(0,0,0,0.2)" }}>
              <Icon name="x" size={12} color="#fff" />
            </button>
          </div>
        ) : (
          <Uploader multiple={false} onDone={url => setBizForm(f => ({ ...f, banner_url: url }))} />
        )}
      </div>

      {/* Photos in form */}
      <div style={{ background: "#fff", borderRadius: 14, padding: 16, boxShadow: "0 2px 8px rgba(0,0,0,.05)" }}>
        <div className="text-sm" style={{ fontWeight: 800, color: "#18181B", marginBottom: 8 }}>Fotos ({(bizForm.photos || []).length}/{PLAN_META[bizForm.plan || "free"].max_photos})</div>
        {(bizForm.photos || []).length > 0 && <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>{(bizForm.photos || []).map((ph, idx) => <div key={idx} style={{ position: "relative" }}><div style={{ width: 64, height: 64, borderRadius: 10, overflow: "hidden", border: "1.5px solid #E4E4E7" }}>{ph.url && <OptimizedImage src={ph.url} widthRequest={200} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />}</div><button onClick={() => setBizForm(f => ({ ...f, photos: f.photos.filter((_, i) => i !== idx) }))} style={{ position: "absolute", top: -6, right: -6, width: 18, height: 18, borderRadius: "50%", background: "#D94F3D", color: "#fff", border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}><Icon name="x" size={9} color="#fff" /></button></div>)}</div>}
        {(bizForm.photos || []).length < PLAN_META[bizForm.plan || "free"].max_photos && <Uploader multiple={true} onDone={url => setBizForm(f => ({ ...f, photos: [...(f.photos || []), { url, label: "Foto" }] }))} />}
      </div>
      
      {/* PDF Menu */}
      {["destacado", "premium", "pro", "elite", "fideliza", "menu"].includes(bizForm.plan) && <div style={{ background: "#fff", borderRadius: 14, padding: 16, boxShadow: "0 2px 8px rgba(0,0,0,.05)" }}>
        <div className="text-sm" style={{ fontWeight: 700, color: "#71717A", marginBottom: 6 }}>Menú Digital (Imágenes o PDF)</div>
        <MenuManager 
          menuPdfUrl={bizForm.menu_pdf_url} 
          onChange={(val) => setBizForm(f => ({ ...f, menu_pdf_url: val }))} 
        />
      </div>}

      {/* Booking config */}
      <BookingManager 
        bookingConfig={bizForm.booking_config} 
        onChange={cfg => setBizForm(f => ({ ...f, booking_config: cfg }))} 
        T={T}
      />
      
      {bizForm.owner_id && (
        <div style={{ background: "#FEF2F2", borderRadius: 12, padding: 14, marginBottom: 16, border: "1px solid #FCA5A5", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <div className="text-sm" style={{ fontWeight: 800, color: "#991B1B" }}>Acceso de Dueño Activo</div>
            <div className="text-xs" style={{ color: "#991B1B", opacity: 0.8 }}>Este negocio está administrado por un usuario externo.</div>
          </div>
          <button onClick={async () => { if(window.confirm("¿Seguro que quieres quitarle el acceso al dueño actual?")){ await sb.patch("businesses", bizForm.id, { owner_id: null }); setBizForm(f => ({ ...f, owner_id: null })); onToast("Acceso revocado"); } }} style={{ padding: "8px 14px", background: "#EF4444", border: "none", borderRadius: 10, fontSize: 12, fontWeight: 700, color: "#fff", cursor: "pointer", fontFamily: "inherit" }}>Revocar acceso</button>
        </div>
      )}
      
      <div style={{ display: "flex", gap: 10 }}>
        {showCheck ? (
          <div style={{ flex: 1 }}>
            <CheckConfirmacion show size={72} onDone={() => { setShowCheck(false); setBizForm(null); fetchBiz(0, false); }} />
          </div>
        ) : (<>
          <button onClick={() => setBizForm(null)} style={{ flex: 1, padding: 14, background: "#fff", border: "1.5px solid #E4E4E7", borderRadius: 12, fontWeight: 700, fontSize: 15, color: "#71717A", cursor: "pointer", fontFamily: "inherit" }}>Cancelar</button>
          <button className="text-base" onClick={saveBiz} disabled={saving} style={{ flex: 2, padding: 14, background: saving ? "#71717A" : "#18181B", border: "none", borderRadius: 12, fontWeight: 700, color: "#fff", cursor: "pointer", fontFamily: "inherit" }}>{saving ? "Guardando…" : bizForm._new ? "Crear negocio" : "Guardar cambios"}</button>
        </>)}
      </div>
    </div>}
    {ordersBiz && (
      <ErrorBoundary autoRetry={false}>
        <Suspense fallback={null}>
          <OwnerOrdersPanel biz={ordersBiz} T={T} toast$={onToast} onClose={() => setOrdersBiz(null)} />
        </Suspense>
      </ErrorBoundary>
    )}
    </>
  );
}
