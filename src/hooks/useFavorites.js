import { useState, useCallback, useEffect, useRef } from 'react';

// Guardar/quitar un favorito verificando por relectura que el cambio
// quedó en la base (mismo patrón que cancelMyReservation): con RLS, un
// INSERT o DELETE bloqueado devuelve 200 con `[]` sin lanzar error, así
// que el retorno vacío no basta — hay que releer la fila. Sin esta
// verificación el corazón mentía: «Guardado en favoritos» aunque al
// recargar el favorito no estuviera (Top 10 #1, 4 dic 2026).
export async function saveFavorite(sbClient, userId, bizId) {
  try {
    const inserted = await sbClient.post("favorites", { user_id: userId, biz_id: bizId });
    if (Array.isArray(inserted) && inserted.length > 0) return { ok: true };
    // La representación vino vacía: la fila pudo quedar igual; la
    // relectura decide (un INSERT bloqueado por RLS no deja fila).
    const rows = await sbClient.get("favorites", `?user_id=eq.${userId}&biz_id=eq.${bizId}&select=biz_id`);
    if (Array.isArray(rows) && rows.length > 0) return { ok: true };
    return { ok: false, reason: "sin-cambios" };
  } catch (err) {
    return { ok: false, reason: "error", error: err };
  }
}

export async function removeFavorite(sbClient, userId, bizId) {
  try {
    await sbClient.delWhere2("favorites", "user_id", userId, "biz_id", bizId);
    const rows = await sbClient.get("favorites", `?user_id=eq.${userId}&biz_id=eq.${bizId}&select=biz_id`);
    if (Array.isArray(rows) && rows.length > 0) return { ok: false, reason: "sin-cambios" };
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: "error", error: err };
  }
}

export function useFavorites({ sb, user, setShowAuth, toast$ }) {
  const [favIds, setFavIds] = useState([]);
  const [globalFavCounts, setGlobalFavCounts] = useState({});
  const [movingBiz, setMovingBiz] = useState(null);
  const [activeCollection, setActiveCollection] = useState(null);
  const [newColModal, setNewColModal] = useState(false);
  const [newColForm, setNewColForm] = useState({ name: "", emoji: "🌟" });

  const [collections, setCollections] = useState(() => {
    try {
      const saved = localStorage.getItem("citymap_collections");
      return saved ? JSON.parse(saved) : [
        { id: "col_visitar", name: "Por visitar", emoji: "📌", items: [] },
        { id: "col_cita", name: "Para cita", emoji: "👩‍❤️‍👨", items: [] },
        { id: "col_cafe", name: "Cafés Top", emoji: "☕", items: [] }
      ];
    } catch {
      return [
        { id: "col_visitar", name: "Por visitar", emoji: "📌", items: [] },
        { id: "col_cita", name: "Para cita", emoji: "👩‍❤️‍👨", items: [] },
        { id: "col_cafe", name: "Cafés Top", emoji: "☕", items: [] }
      ];
    }
  });

  const didMigrate = useRef(false);

  useEffect(() => {
    localStorage.setItem("citymap_collections", JSON.stringify(collections));
  }, [collections]);

  const loadFavs = useCallback(async (uid) => { 
    if (!uid) {
      setFavIds([]);
      return; 
    }
    try { 
      // Favoritos y colecciones en paralelo: solo dependen del uid.
      const [r, c] = await Promise.all([
        sb.get("favorites", `?user_id=eq.${uid}&select=biz_id`),
        sb.get("collections", `?user_id=eq.${uid}&order=created_at.desc`),
      ]);
      setFavIds(r.map(f => f.biz_id));
      if (c && c.length > 0) {
        setCollections(c);
        didMigrate.current = true;
      } else if (!didMigrate.current) {
        // If DB is empty and we haven't migrated, push local collections to DB
        didMigrate.current = true;
        try {
          const localCols = JSON.parse(localStorage.getItem("citymap_collections") || "[]");
          if (localCols.length > 0) {
            // Don't send local string IDs (like "col_visitar") — let Supabase generate proper UUIDs
            const toInsert = localCols.map(lc => ({ user_id: uid, name: lc.name, emoji: lc.emoji, items: lc.items || [] }));
            const inserted = await sb.post("collections", toInsert);
            if (Array.isArray(inserted) && inserted.length > 0) {
              setCollections(inserted);
            }
          }
        } catch (e) { console.error(e); }
      }
    } catch { 
      setFavIds([]); 
    } 
  }, [sb]);

  // El toast y el corazón solo se confirman cuando la fila quedó en la
  // base (ver saveFavorite/removeFavorite). Antes el toast salía antes
  // del POST y los efectos vivían dentro del actualizador de setFavIds
  // (que React puede ejecutar dos veces): el favorito se anunciaba
  // aunque el INSERT hubiera fallado en silencio por RLS.
  const toggleFav = useCallback(async (id, e) => {
    if (e) e.stopPropagation();
    if (!user) { setShowAuth(true); return; }

    const isFav = favIds.includes(id);
    if (isFav) {
      setFavIds(prev => prev.filter(x => x !== id));
      setGlobalFavCounts(prev => ({ ...prev, [id]: Math.max(0, (prev[id] || 0) - 1) }));
      const res = await removeFavorite(sb, user.id, id);
      if (res.ok) {
        if (toast$) toast$("Eliminado de favoritos");
      } else {
        setFavIds(prev => (prev.includes(id) ? prev : [...prev, id]));
        setGlobalFavCounts(prev => ({ ...prev, [id]: (prev[id] || 0) + 1 }));
        if (toast$) toast$("No se pudo eliminar de favoritos");
      }
    } else {
      setFavIds(prev => (prev.includes(id) ? prev : [...prev, id]));
      setGlobalFavCounts(prev => ({ ...prev, [id]: (prev[id] || 0) + 1 }));
      const res = await saveFavorite(sb, user.id, id);
      if (res.ok) {
        if (toast$) toast$("Guardado en favoritos");
      } else {
        setFavIds(prev => prev.filter(x => x !== id));
        setGlobalFavCounts(prev => ({ ...prev, [id]: Math.max(0, (prev[id] || 0) - 1) }));
        if (toast$) toast$("No se pudo guardar en favoritos");
      }
    }
  }, [user, sb, setShowAuth, toast$, favIds]);

  // Funciones planas = identidad nueva en cada render: App las mete en
  // appContextValue (memoizado), así que sin useCallback invalidarían el
  // memo en vano. Dependen de user/toast$ en vivo (si faltaran, crear o
  // borrar una colección con otro usuario o sin sesión usaría datos viejos).
  const createCollection = useCallback(async (name, emoji) => {
    if (!user) { setShowAuth(true); return; }
    const newCol = { id: "col_" + Date.now(), user_id: user.id, name, emoji, items: [] };
    setCollections(prev => [newCol, ...prev]);
    try {
      await sb.post("collections", newCol);
    } catch (err) {
      if(toast$) toast$("Error al guardar colección en la nube.");
    }
  }, [user, sb, setShowAuth, toast$]);

  const updateCollection = useCallback(async (updatedCol) => {
    if (!user) { setShowAuth(true); return; }
    setCollections(prev => prev.map(c => c.id === updatedCol.id ? updatedCol : c));
    try {
      await sb.patch("collections", updatedCol.id, updatedCol);
    } catch (err) {
      if(toast$) toast$("Error al actualizar colección en la nube.");
    }
  }, [user, sb, setShowAuth, toast$]);

  const deleteCollection = useCallback(async (id) => {
    if (!user) { setShowAuth(true); return; }
    setCollections(prev => prev.filter(c => c.id !== id));
    try {
      await sb.del("collections", id);
    } catch (err) {
      if(toast$) toast$("Error al borrar colección en la nube.");
    }
  }, [user, sb, setShowAuth, toast$]);

  return {
    favIds, setFavIds,
    globalFavCounts, setGlobalFavCounts,
    collections, setCollections,
    movingBiz, setMovingBiz,
    activeCollection, setActiveCollection,
    newColModal, setNewColModal,
    newColForm, setNewColForm,
    loadFavs, toggleFav,
    createCollection, updateCollection, deleteCollection
  };
}

