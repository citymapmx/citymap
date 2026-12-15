import { validateCivitatisWidgetCode, MAX_WIDGET_CODE_LENGTH } from '../../lib/civitatisWidget.js';
import {useDataStore} from '../../store/useDataStore.js';
import { useState } from 'react';
import Icon from '../ui/Icon';
import FI from './FI';
import Uploader from '../Uploader';
import OptimizedImage from '../ui/OptimizedImage';
import { cloudDelete } from '../../lib/supabase.js';
import { syncCityPhotoInLocalCaches } from '../../lib/cityHeroImages.js';
import { COUNTRY_NAMES, COUNTRY_FLAGS } from '../../lib/domain.js';

export default function AdminCitiesTab({
  data,
  sb,
  load,
  onToast
}) {
  // Foto de ciudad al instante en el inicio (14 dic 2026, Jonathan
  // borró la foto de Tepic y seguía saliendo): subir/quitar solo
  // recargaba la lista del Admin (load("cities")); el store que lee
  // el inicio quedaba con la foto vieja hasta vencer la frescura de
  // 5 min de refreshCities (y el snapshot del héroe la resucitaba).
  // Ahora: actualización optimista del store (el inicio cambia en el
  // mismo toque) + refreshCities(true) forzado para confirmar contra
  // base, como ya hacía el formulario de editar ciudad.
  const syncCityPhoto = async (city, bgImage) => {
    const store = useDataStore.getState();
    store.setCities((prev) => prev.map((c) => (c.id === city.id ? { ...c, bg_image: bgImage } : c)));
    // Y la caché local cg_data_* (`ci`): al reabrir la app el inicio
    // pinta desde ahí antes de revalidar, así que sin esto la foto
    // borrada reaparecía al reabrir (14 dic 2026, Tepic).
    try { syncCityPhotoInLocalCaches(localStorage, city.id, bgImage); } catch { /* sin storage, revalida la red */ }
    await store.refreshCities(true);
  };
  const [cityForm, setCityForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [cityEditId, setCityEditId] = useState(null);
  
  return (
    <>
      {!cityForm && <div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
          <p className="text-lg" style={{ fontFamily: "var(--heading)", color: "#18181B", margin: 0 }}>Ciudades activas</p>
          <button onClick={() => setCityForm({ _new: true, name: "", slug: "", state: "", active: true, metro_zone: "", country_code: "mx" })} style={{ background: "#18181B", color: "#fff", border: "none", borderRadius: 10, padding: "9px 14px", fontWeight: 700, fontSize: 13, cursor: "pointer", fontFamily: "inherit", display: "flex", alignItems: "center", gap: 5 }}><Icon name="plus" size={14} color="#fff" /> Nueva</button>
        </div>
        {data.cities.map(c => <div key={c.id} style={{ background: "#fff", borderRadius: 12, marginBottom: 10, boxShadow: "0 2px 8px rgba(0,0,0,.05)", overflow: "hidden" }}>
          <div style={{ padding: "12px 14px", display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ width: 40, height: 40, borderRadius: 10, background: "#E4E4E7", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
              {c.bg_image ? <img src={c.bg_image} style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <Icon name="map_svg" size={20} color="#71717A" />}
            </div>
            <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>
              <span style={{ fontSize: 15, fontWeight: 700, color: "#18181B" }}>{c.name}</span>
              <span style={{ fontSize: 13, color: "#71717A" }}>/{c.slug} {c.state?.includes(";") ? `(Agrupado con: ${c.state.split(";")[1]})` : ""}</span>
            </div>
            <div style={{ display: "flex", gap: 5 }}>
              <button onClick={() => setCityForm({ ...c, state: c.state?.split(";")[0], metro_zone: c.state?.split(";")[1] || "", country_code: c.country_code || "mx" })} style={{ background: "#E4E4E7", border: "none", borderRadius: 8, padding: "7px 9px", cursor: "pointer" }}><Icon name="edit" size={13} color="#18181B" /></button>
              <button onClick={() => setCityEditId(cityEditId === c.id ? null : c.id)} style={{ background: cityEditId === c.id ? "#18181B" : "#E4E4E7", border: "none", borderRadius: 8, padding: "7px 10px", cursor: "pointer", fontSize: 11, fontWeight: 700, color: cityEditId === c.id ? "#fff" : "#18181B", fontFamily: "inherit" }}>Imagen</button>
              <button onClick={async () => { await sb.patch("cities", c.id, { active: !c.active }); onToast(c.active ? "Ciudad desactivada" : "Ciudad activada"); await load("cities"); }} style={{ background: c.active ? "#E4E4E7" : "#FEE2E2", border: "none", borderRadius: 8, padding: "7px 10px", cursor: "pointer", fontSize: 11, fontWeight: 700, color: c.active ? "#18181B" : "#D94F3D", fontFamily: "inherit" }}>{c.active ? "Activa" : "Inactiva"}</button>
            </div>
          </div>
          {cityEditId === c.id && <div style={{ borderTop: "1px solid #E4E4E7", padding: "12px 14px", background: "#F8FFFE" }}>
            <Uploader label="Subir imagen de fondo" onDone={async url => { await sb.patch("cities", c.id, { bg_image: url }); onToast("Imagen guardada"); await syncCityPhoto(c, url); await load("cities"); setCityEditId(null); }} />
            {c.bg_image && <div style={{ marginTop: 8, borderRadius: 8, overflow: "hidden", height: 64, position: "relative" }}>
              <OptimizedImage src={c.bg_image} widthRequest={800} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              <button onClick={async () => { if (!window.confirm("¿Quitar la foto de esta ciudad?")) return; if (c.bg_image) await cloudDelete(c.bg_image); await sb.patch("cities", c.id, { bg_image: null }); onToast("Imagen eliminada"); await syncCityPhoto(c, null); await load("cities"); setCityEditId(null); }} style={{ position: "absolute", top: 6, right: 6, background: "#D94F3D", border: "none", borderRadius: 6, padding: "4px 8px", fontSize: 11, fontWeight: 700, color: "#fff", cursor: "pointer", fontFamily: "inherit" }}>Quitar</button>
            </div>}
          </div>}
        </div>)}
        <div className="text-sm" style={{ padding: "16px", background: "#E4E4E7", borderRadius: 12, color: "#18181B" }}><strong>SEO automático:</strong> cada ciudad genera <code>/{'{slug}'}</code> y <code>/{'{slug}'}/{'{categoria}'}</code> con metadata OpenGraph.</div>
      </div>}

      {cityForm && <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ background: "#fff", borderRadius: 14, padding: 16, boxShadow: "0 2px 8px rgba(0,0,0,.05)", display: "flex", flexDirection: "column", gap: 11 }}>
          <div className="text-base" style={{ fontWeight: 800, color: "#18181B" }}>{cityForm._new ? "Nueva ciudad" : "Editar ciudad"}</div>
          <FI label="Nombre (Ej. Tepic)" field="name" src={cityForm} set={setCityForm} />
          <FI label="Slug (Ej. tepic)" field="slug" src={cityForm} set={setCityForm} />
          <FI label="Agrupar con ciudad (escribe el slug de la ciudad vecina, ej. tepic)" field="metro_zone" src={cityForm} set={setCityForm} />
          <FI label="Estado (Ej. Nayarit)" field="state" src={cityForm} set={setCityForm} />
          <div>
            <label className="text-xs" style={{ fontWeight: 700, color: "#71717A", textTransform: "uppercase", letterSpacing: .8, display: "block", marginBottom: 4 }}>País</label>
            <select
              value={cityForm.country_code || "mx"}
              onChange={e => setCityForm(f => ({ ...f, country_code: e.target.value }))}
              style={{ width: "100%", padding: "10px 12px", border: "1.5px solid #E4E4E7", borderRadius: 10, fontSize: 13, color: "#18181B", background: "#fff", fontFamily: "inherit" }}
            >
              {Object.entries(COUNTRY_NAMES).map(([code, name]) => (
                <option key={code} value={code}>{COUNTRY_FLAGS[code]} {name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="city-civitatis-widget" style={{ display:'block', fontSize:12, fontWeight:700, color:'#18181B', marginBottom:6 }}>Código del Widget Civitatis</label>
            <textarea id="city-civitatis-widget" value={cityForm.civitatis_widget_code || ''} onChange={e => setCityForm(form => ({ ...form, civitatis_widget_code:e.target.value }))} rows={7} maxLength={MAX_WIDGET_CODE_LENGTH} spellCheck={false} placeholder="Pega el código completo generado por Civitatis para esta ciudad" style={{ width:'100%', minHeight:150, resize:'vertical', border:'1px solid #E4E4E7', borderRadius:10, padding:12, fontSize:13, lineHeight:1.5, fontFamily:'ui-monospace, monospace', color:'#18181B', background:'#fff', boxSizing:'border-box' }} />
            <p style={{ margin:'6px 0 0', fontSize:12, lineHeight:1.5, color:'#71717A' }}>Se mostrará en Revista → Tours de esta ciudad. Déjalo vacío para retirarlo.</p>
          </div>
          <div style={{ display: "flex", gap: 10, marginTop: 10 }}>
            <button onClick={() => setCityForm(null)} style={{ flex: 1, padding: 14, background: "#fff", border: "1.5px solid #E4E4E7", borderRadius: 12, fontWeight: 700, fontSize: 15, color: "#71717A", cursor: "pointer", fontFamily: "inherit" }}>Cancelar</button>
            <button onClick={async () => {
              setSaving(true);
              try {
                const encodedState = cityForm.metro_zone ? `${cityForm.state};${cityForm.metro_zone}` : cityForm.state;
                const widgetCode = validateCivitatisWidgetCode(cityForm.civitatis_widget_code);
                const payload = { civitatis_widget_code: widgetCode, name: cityForm.name, slug: cityForm.slug, state: encodedState, active: cityForm.active, country_code: cityForm.country_code || "mx" };
                if (cityForm._new) await sb.post("cities", payload);
                else await sb.patch("cities", cityForm.id, payload);
                onToast(cityForm._new ? "Ciudad creada" : "Ciudad actualizada");
                setCityForm(null);
                await useDataStore.getState().refreshCities(true); // forzado: se acaba de editar una ciudad
                await load("cities");
              } catch (e) { onToast("Error: " + e.message); } finally { setSaving(false); }
            }} disabled={saving || !cityForm.name || !cityForm.slug} style={{ flex: 2, padding: 14, background: (saving || !cityForm.name || !cityForm.slug) ? "#9CA3AF" : "#18181B", border: "none", borderRadius: 12, fontWeight: 700, fontSize: 15, color: "#fff", cursor: "pointer", fontFamily: "inherit" }}>{saving ? "Guardando…" : "Guardar"}</button>
          </div>
        </div>
      </div>}
    </>
  );
}
