import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { sb } from '../lib/supabase.js';
import Icon from '../components/ui/Icon.jsx';
import { logStampEvent } from '../lib/loyaltyStampHistory.js';
import { walletAuthHeaders } from '../lib/walletClient.js';
import ConfettiLogro from '../components/ConfettiLogro.jsx';
import TrofeoLogro from '../components/TrofeoLogro.jsx';

export default function ScanView({ user, T, dark, setShowAuth }) {
  const { memberId } = useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [member, setMember] = useState(null);
  const [card, setCard] = useState(null);
  const [biz, setBiz] = useState(null);
  const [error, setError] = useState(null);
  const [stamping, setStamping] = useState(false);
  // Confeti de logro: se dispara una vez al completar la tarjeta o
  // al canjear el premio (después del aviso, porque el alert nativo
  // tapa la pantalla mientras está abierto). El trofeo va junto al
  // confeti, en los mismos dos momentos.
  const [showConfetti, setShowConfetti] = useState(false);
  const [showTrofeo, setShowTrofeo] = useState(false);
  // Canje armado (PERFIL-R12): el canje reinicia los sellos a 0 y
  // es irreversible, así que el primer toque solo arma la
  // confirmación y el segundo ejecuta. No es window.confirm: el
  // diálogo nativo puede no aparecer en el WebView.
  const [redeemArmed, setRedeemArmed] = useState(false);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }

    async function load() {
      setLoading(true);
      setRedeemArmed(false);
      try {
        // 1. Fetch Member
        const mRes = await sb.get("loyalty_members", `?id=eq.${memberId}&limit=1`);
        if (!mRes || mRes.length === 0) {
          setError("Cliente no encontrado o tarjeta inválida.");
          setLoading(false);
          return;
        }
        const m = mRes[0];

        // 2. Fetch Biz & Check Permissions
        // A business owner must be the owner of the biz the member belongs to.
        const bizRes = await sb.get("businesses", `?id=eq.${m.biz_id}&limit=1`);
        if (!bizRes || bizRes.length === 0) {
          setError("Negocio no encontrado.");
          setLoading(false);
          return;
        }
        const b = bizRes[0];

        if (b.owner_id !== user.id && (!b.team_members || !b.team_members.includes(user.id))) {
          setError("No tienes permiso para escanear tarjetas de este negocio.");
          setLoading(false);
          return;
        }

        // 3. Fetch Card Config
        const cRes = await sb.get("loyalty_cards", `?biz_id=eq.${m.biz_id}&limit=1`);
        
        setMember(m);
        setBiz(b);
        if (cRes && cRes.length > 0) setCard(cRes[0]);

      } catch (e) {
        setError("Error al cargar datos.");
        console.error(e);
      }
      setLoading(false);
    }
    load();
  }, [memberId, user]);

  const handleGiveStamp = async () => {
    if (!member || !card || !biz) return;
    setStamping(true);

    const stampsRequired = card.stamps_required || 5;

    // Relectura justo antes de escribir (PERFIL-R12): dos
    // dispositivos escaneando a la vez leían el mismo N y ambos
    // escribían N+1, así se perdía un sello. No hay incremento
    // atómico en el cliente (no existe RPC de sellos), así que se
    // lee el valor fresco y se escribe a partir de él: la ventana
    // de carrera queda en milisegundos en vez de en toda la sesión
    // de escaneo. Si la relectura falla, se usa el valor cargado.
    let baseStamps = member.stamps || 0;
    try {
      const fresh = await sb.get("loyalty_members", `?id=eq.${member.id}&select=stamps&limit=1`);
      if (Array.isArray(fresh) && fresh.length > 0 && Number.isFinite(fresh[0].stamps)) baseStamps = fresh[0].stamps;
    } catch (e) { /* se usa el valor cargado al abrir */ }

    // Si ya completó la tarjeta, la acción es canjear (redeem)
    const isRedeeming = baseStamps >= stampsRequired;
    // El canje reinicia a 0 y es irreversible: el primer toque solo
    // arma la confirmación; el segundo ejecuta el canje.
    if (isRedeeming && !redeemArmed) {
      setRedeemArmed(true);
      setStamping(false);
      return;
    }
    const newStamps = isRedeeming ? 0 : baseStamps + 1;

    try {
      await sb.patch("loyalty_members", member.id, {
        stamps: newStamps,
        last_stamp_at: new Date().toISOString()
      });
      // Verificación por relectura (PERFIL-R1): el PATCH no lanza si
      // RLS lo bloquea (devuelve 200 con []), así que se confirma que
      // el valor quedó en la base antes de anunciar éxito y confeti.
      // Es el segundo paso de la verificación del escaneo (PERFIL-R12
      // relee ANTES de escribir para no perder sellos por carrera).
      let savedStamps = null;
      try {
        const check = await sb.get("loyalty_members", `?id=eq.${member.id}&select=stamps&limit=1`);
        if (Array.isArray(check) && check.length > 0) savedStamps = check[0].stamps;
      } catch (e) { /* sin verificación: se anuncia el fallo */ }
      if (savedStamps !== newStamps) {
        setRedeemArmed(false);
        setStamping(false);
        alert("No se pudo guardar el sello. Revisa tu conexión e inténtalo de nuevo.");
        return;
      }
      // Historial/auditoría en loyalty_stamp_events. El INSERT viejo a
      // loyalty_stamps_log estaba bloqueado por RLS (tabla vacía) y el
      // fallo mostraba un «Error» fantasma tras dar el sello. Este
      // registro nunca bloquea el sello (logStampEvent no lanza).
      await logStampEvent({
        memberId: member.id,
        bizId: biz.id,
        cardId: card.id,
        eventType: isRedeeming ? 'reward_delivered' : 'stamp_added',
        stampNumber: isRedeeming ? null : newStamps,
        stampsBefore: baseStamps,
        stampsAfter: newStamps,
        note: isRedeeming ? card.reward_text : null,
        createdBy: user?.id || null,
      });
      
      // Actualizar Google Wallet (JWT + solo member_id: el servidor
      // lee los sellos de la base, seguridad 15 dic 2026)
      walletAuthHeaders().then((authHeaders) => fetch("/api/wallet-update", {
        method: "POST", headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({ member_id: member.id })
      })).catch(e => console.error(e));

      setMember(prev => ({ ...prev, stamps: newStamps, last_stamp_at: new Date().toISOString() }));
      
      if (isRedeeming) {
        alert("🎉 ¡Premio entregado! La tarjeta se reinició a 0 sellos.");
        setShowConfetti(true);
        setShowTrofeo(true);
      } else if (newStamps >= stampsRequired) {
        alert("🎉 ¡Felicidades! El cliente ha completado todos los sellos y ya puede canjear su premio.");
        setShowConfetti(true);
        setShowTrofeo(true);
      } else {
        alert("✅ Sello agregado exitosamente.");
      }
    } catch(e) {
      alert("Error: " + e.message);
    }
    setRedeemArmed(false);
    setStamping(false);
  };

  const bg = dark ? '#18181B' : '#f4f7f9';
  const text = T?.text || '#111';

  if (!user) {
    return (
      <div style={{ minHeight: "100dvh", background: bg, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 24 }}>
        <div style={{ width: 64, height: 64, background: "#000", borderRadius: 20, display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 24 }}>
          <Icon name="lock" size={32} color="#fff" />
        </div>
        <h2 style={{ margin: "0 0 12px", color: text, fontSize: 24, fontWeight: 900 }}>Inicia sesión</h2>
        <p style={{ margin: "0 0 24px", color: T?.sub, textAlign: "center", lineHeight: 1.5 }}>
          Necesitas iniciar sesión con tu cuenta de negocio para poder escanear las tarjetas de lealtad.
        </p>
        <button onClick={() => setShowAuth(true)} style={{ padding: "16px 32px", background: "#000", color: "#fff", borderRadius: 16, border: "none", fontWeight: 800, fontSize: 16, cursor: "pointer" }}>
          Iniciar Sesión
        </button>
      </div>
    );
  }

  if (loading) {
    return (
      <div style={{ minHeight: "100dvh", background: bg, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ width: 32, height: 32, border: "3px solid rgba(0,0,0,0.1)", borderTop: `3px solid ${text}`, borderRadius: "50%", animation: "spin .8s linear infinite" }} />
      </div>
    );
  }

  if (error || !member) {
    return (
      <div style={{ minHeight: "100dvh", background: bg, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 24 }}>
        <div style={{ width: 64, height: 64, background: "#EF4444", borderRadius: 20, display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 24 }}>
          <Icon name="lock" size={32} color="#fff" />
        </div>
        <h2 style={{ margin: "0 0 12px", color: text, fontSize: 24, fontWeight: 900 }}>Acceso denegado</h2>
        <p style={{ margin: "0 0 24px", color: T?.sub, textAlign: "center", lineHeight: 1.5 }}>{error}</p>
        <button onClick={() => navigate("/")} style={{ padding: "16px 32px", background: "#000", color: "#fff", borderRadius: 16, border: "none", fontWeight: 800, fontSize: 16, cursor: "pointer" }}>
          Ir al Inicio
        </button>
      </div>
    );
  }

  const stampsRequired = card?.stamps_required || 5;
  const isCompleted = member.stamps >= stampsRequired;

  return (
    <div style={{ minHeight: "100dvh", background: bg, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 20 }}>
      
      <div style={{ width: "100%", maxWidth: 400, background: T?.bg || "#fff", borderRadius: 24, padding: 32, boxShadow: "0 20px 40px rgba(0,0,0,0.08)", textAlign: "center" }}>
        
        <div style={{ width: 80, height: 80, borderRadius: "50%", background: "#F4F7F9", margin: "0 auto 16px", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <Icon name="user" size={32} color="#111" />
        </div>

        <h2 style={{ margin: "0 0 4px", color: text, fontSize: 22, fontWeight: 900 }}>{member.name || member.email}</h2>
        <p style={{ margin: 0, color: T?.sub, fontSize: 14 }}>Cliente frecuente de {biz.name}</p>

        {/* Caja de progreso (14 Nov 2026, lote lealtad): en oscuro era una
            isla clara fija; el ámbar #D97706 de «Premio Alcanzado» (12 px)
            quedaba a 2.86:1. En oscuro la caja usa el tema y el ámbar
            pasa a #FBBF24 (9.39:1 sobre #232326); en claro igual que antes. */}
        <div style={{ margin: "32px 0", padding: "20px", background: dark ? (T?.surface || T?.card) : (isCompleted ? "#FEF3C7" : "#F4F4F5"), borderRadius: 16, border: dark ? `1px solid ${T?.border}` : `1px solid ${isCompleted ? "#FDE68A" : "#E4E4E7"}` }}>
          <div style={{ fontSize: 12, color: isCompleted ? (dark ? "#FBBF24" : "#D97706") : (dark ? T?.sub : "#71717A"), fontWeight: 800, textTransform: "uppercase", letterSpacing: 1 }}>
            {isCompleted ? "Premio Alcanzado" : "Progreso actual"}
          </div>
          <div style={{ fontSize: 40, fontWeight: 900, color: isCompleted ? (dark ? "#FBBF24" : "#D97706") : (dark ? T?.text : "#18181B"), margin: "8px 0" }}>
            {member.stamps} / {stampsRequired}
          </div>
          <div style={{ fontSize: 14, color: isCompleted ? (dark ? "#FBBF24" : "#D97706") : (dark ? T?.sub : "#71717A"), fontWeight: 600 }}>
            {isCompleted ? "El cliente tiene derecho a canjear su premio." : "Faltan " + (stampsRequired - member.stamps) + " sellos para el premio."}
          </div>
        </div>

        <button 
          onClick={handleGiveStamp}
          disabled={stamping}
          style={{ 
            width: "100%", padding: 20, borderRadius: 16, border: "none", 
            background: isCompleted ? "#F59E0B" : "#000", 
            color: "#fff", fontWeight: 900, fontSize: 18, cursor: "pointer", 
            opacity: stamping ? 0.7 : 1,
            boxShadow: isCompleted ? "0 8px 24px rgba(245, 158, 11, 0.3)" : "0 8px 24px rgba(0,0,0,0.2)",
            display: "flex", alignItems: "center", justifyContent: "center", gap: 12
          }}
        >
          {stamping ? "Procesando..." : (isCompleted ? (redeemArmed ? "⚠️ Toca de nuevo para confirmar el canje" : "🏆 Canjear Premio") : "+ Dar 1 Sello")}
        </button>

      </div>
      
      <button onClick={() => navigate("/")} style={{ margin: "24px 0", background: "none", border: "none", color: T?.sub, fontSize: 15, fontWeight: 600, cursor: "pointer" }}>
        Volver al Inicio
      </button>

      <ConfettiLogro show={showConfetti} onDone={() => setShowConfetti(false)} />
      <TrofeoLogro show={showTrofeo} onDone={() => setShowTrofeo(false)} />
    </div>
  );
}
