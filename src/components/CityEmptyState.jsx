import Icon from './ui/Icon.jsx';
import { useTranslation } from '../hooks/useTranslation.js';
import { useUIStore } from '../store/useUIStore.js';
import { useAuthStore } from '../store/useAuthStore.js';
import { useShallow } from 'zustand/react/shallow';
import { getKm } from '../lib/utils.js';

// Aviso de ciudad vacía (E1, auditoría de secciones, 1 dic 2026): el botón
// «Explorar {cercana}» pasaba por el setter crudo + `pushState`: el nombre
// de ciudad cambiaba pero el contenido nunca llegaba (sin `loadData`, sin
// router, sin reseteo de vista). Ahora recibe `onSelectCity` — el mismo
// `handleCitySelect` del selector de ciudad — y pasa por ese camino
// completo (reseteo de vista + `loadData` + aviso al router). HomeView y
// TripsView se lo pasan desde el contexto.
export default function CityEmptyState({ activeCity, userCoords, cities, T, dark, category = null, onSelectCity }) {
  const { t } = useTranslation();
  const { setShowCountryPicker, setShowAddBiz, toast$ } = useUIStore(useShallow(s => ({
    setShowCountryPicker: s.setShowCountryPicker,
    setShowAddBiz: s.setShowAddBiz,
    toast$: s.toast$
  })));
  const { user, setShowAuth } = useAuthStore(useShallow(s => ({
    user: s.user,
    setShowAuth: s.setShowAuth
  })));

  let nearest = null;
  if (userCoords && userCoords.lat && userCoords.lng && cities && cities.length > 0) {
    let minD = Infinity;
    cities.forEach(c => {
      if (c.slug !== activeCity && c.lat && c.lng) {
        const d = getKm(userCoords.lat, userCoords.lng, c.lat, c.lng);
        if (d < minD) { minD = d; nearest = c; }
      }
    });
  }

  const cityName = (activeCity || "").replace(/-/g, " ");

  return (
    <div style={{ margin: "24px 20px 10px", padding: 30, paddingLeft: 24, paddingRight: 24, borderRadius: 24, textAlign: "center", position: "relative", background: dark ? '#111' : '#fff', boxShadow: dark ? '0 12px 32px rgba(0,0,0,0.5)' : '0 8px 32px rgba(0,0,0,0.06)', border: `1px solid ${T.border}` }}>
      
      <div style={{ display: "inline-flex", padding: "6px 12px", borderRadius: 100, fontSize: 11, fontWeight: 800, textTransform: "uppercase", letterSpacing: 1, marginBottom: 16, border: `1px solid ${T.border}`, background: T.bg, color: T.text }}>
        {t('comun_aun_no_llegamos', 'Aún no llegamos aquí')}
      </div>
      
      <h2 style={{ fontFamily: "var(--heading)", letterSpacing: 0.5, fontSize: 26, margin: "0 0 14px", lineHeight: 1.15, textTransform: "capitalize", color: T.text, fontWeight: 800 }}>
        {category
          ? t('comun_ciudad_sin_categoria', '¡Ups! {ciudad} no tiene {categoria}').replace('{ciudad}', cityName).replace('{categoria}', category)
          : t('comun_ciudad_vacia', '¡Ups! {ciudad} está vacía').replace('{ciudad}', cityName)}
      </h2>
      
      <p style={{ fontSize: 15, margin: "0 0 24px", lineHeight: 1.5, color: T.sub }}>
        {category
          ? t('comun_sin_lugares_categoria', 'Aún no hay {categoria} en {ciudad} por ahora. Explora una ciudad cercana y encuentra tu próxima gran experiencia.').replace('{categoria}', category).replace('{ciudad}', cityName)
          : t('comun_sin_lugares_ciudad', 'Aún no hay lugares registrados aquí para hacer Match contigo. Explora una ciudad cercana y encuentra tu próxima gran experiencia.')}
      </p>
      
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {nearest && (
          <button 
            className="press"
            style={{ width: "100%", padding: 16, borderRadius: 16, fontSize: 15, fontWeight: 800, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, background: dark ? '#fff' : '#000', color: dark ? '#000' : '#fff', border: "none" }}
            onClick={() => onSelectCity?.(nearest)}
          >
            <Icon name="pin" size={16} color={dark ? "#000" : "#fff"} /> {t('comun_explorar', 'Explorar {nombre}').replace('{nombre}', nearest.name)}
          </button>
        )}
        <button 
          className="press"
          style={{ width: "100%", padding: 16, borderRadius: 16, fontSize: 15, fontWeight: 800, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, background: nearest ? T.bg : (dark ? '#fff' : '#000'), color: nearest ? T.text : (dark ? '#000' : '#fff'), border: nearest ? `1px solid ${T.border}` : "none" }}
          onClick={() => setShowCountryPicker(true)}
        >
          <Icon name="search" size={16} color={nearest ? T.text : (dark ? "#000" : "#fff")} /> {t('comun_cambiar_ciudad', 'Cambiar de ciudad')}
        </button>
      </div>
      
      <div style={{ marginTop: 24, paddingTop: 20, borderTop: `1px solid ${T.border}` }}>
        <button
          className="press"
          style={{ width: "100%", padding: 16, borderRadius: 16, fontSize: 15, fontWeight: 800, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, background: dark ? '#fff' : '#000', color: dark ? '#000' : '#fff', border: "none" }}
          onClick={() => { if (!user) { setShowAuth(true); toast$(t('comun_inicia_sesion_registrar', 'Inicia sesión para registrar un negocio')); } else { setShowAddBiz(true); } }}
        >
          <Icon name="store" size={16} color={dark ? "#000" : "#fff"} /> {t('comun_registrar_negocio_aqui', '¿Quieres registrar un negocio aquí?')}
        </button>
      </div>
    </div>
  );
}
