// Menú del día — formulario del panel de admin (8 dic 2026, idea 4):
// Jonathan pone el especial de hoy de un negocio con plan de pago. Guarda
// en daily_specials con sb.post y comprueba el retorno (un INSERT bloqueado
// por RLS devuelve 200 con [] sin lanzar). Lista los especiales de hoy con
// opción de borrar. Si la tabla aún no existe (migración sin aplicar),
// muestra el aviso en vez de fallar en silencio.
import { useEffect, useMemo, useState } from 'react';
import { sb } from '../../lib/supabase.js';
import { isPaidPlan, todayInTimezone } from '../../lib/delDia.js';

export default function DailySpecialForm({ data, onToast }) {
  const today = useMemo(
    () => todayInTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone),
    [],
  );
  const [businessId, setBusinessId] = useState('');
  const [bizFilter, setBizFilter] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [saving, setSaving] = useState(false);
  const [todays, setTodays] = useState(null); // null = tabla sin comprobar
  const [tableMissing, setTableMissing] = useState(false);

  // Solo negocios con plan de pago y aprobados, por nombre.
  const paidBiz = useMemo(() => {
    const list = (data?.biz || []).filter(
      (b) => b && isPaidPlan(b.plan) && b.status === 'approved',
    );
    return [...list].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }, [data]);
  const filteredBiz = useMemo(() => {
    const q = bizFilter.trim().toLowerCase();
    if (!q) return paidBiz;
    return paidBiz.filter((b) => (b.name || '').toLowerCase().includes(q));
  }, [paidBiz, bizFilter]);

  const loadTodays = async () => {
    try {
      const rows = await sb.get(
        'daily_specials',
        `?date=eq.${today}&select=*,businesses(id,name)&order=created_at.desc`,
      );
      setTodays(Array.isArray(rows) ? rows : []);
      setTableMissing(false);
    } catch {
      setTodays([]);
      setTableMissing(true);
    }
  };

  useEffect(() => {
    loadTodays();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [today]);

  const save = async () => {
    if (!businessId) {
      if (onToast) onToast('Elige un negocio');
      return;
    }
    if (!title.trim()) {
      if (onToast) onToast('Escribe el platillo');
      return;
    }
    setSaving(true);
    try {
      const res = await sb.post('daily_specials', {
        business_id: businessId,
        date: today,
        title: title.trim(),
        description: description.trim() || null,
        price: price.trim() || null,
      });
      if (!res || !res[0]) {
        throw new Error('no se guardó (revisa la migración y el RLS de daily_specials)');
      }
      setTitle('');
      setDescription('');
      setPrice('');
      if (onToast) onToast('Guardado');
      loadTodays();
    } catch (e) {
      if (onToast) onToast('Error: ' + e.message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id) => {
    if (!window.confirm('¿Quitar este especial de hoy?')) return;
    try {
      await sb.del('daily_specials', id);
      if (onToast) onToast('Eliminado');
      loadTodays();
    } catch (e) {
      if (onToast) onToast('Error: ' + e.message);
    }
  };

  const inputStyle = {
    width: '100%',
    padding: '11px 12px',
    border: '1.5px solid #E4E8E4',
    borderRadius: 10,
    fontSize: 13,
    color: '#0F1A14',
    background: '#fff',
    fontFamily: 'inherit',
  };

  return (
    <div
      style={{
        background: '#fff',
        borderRadius: 14,
        padding: 16,
        marginBottom: 16,
        boxShadow: '0 2px 8px rgba(0,0,0,.05)',
      }}
    >
      <div className="text-base" style={{ fontWeight: 800, color: '#0F1A14', marginBottom: 4 }}>
        Menú del día — hoy {today}
      </div>
      <p className="text-sm" style={{ color: '#5A6872', margin: '0 0 12px 0' }}>
        El especial aparece en el inicio de la ciudad del negocio. Solo negocios con plan de
        pago.
      </p>
      {tableMissing && (
        <div
          className="text-sm"
          style={{
            background: '#FEF3C7',
            borderRadius: 10,
            padding: '10px 14px',
            marginBottom: 12,
            color: '#92400E',
            fontWeight: 600,
          }}
        >
          La tabla daily_specials aún no existe: aplica primero la migración
          sql/01_daily_specials.sql en el Editor SQL de Supabase.
        </div>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div>
          <label
            className="text-xs"
            style={{
              fontWeight: 700,
              color: '#5A6872',
              textTransform: 'uppercase',
              letterSpacing: 0.8,
              display: 'block',
              marginBottom: 4,
            }}
          >
            Negocio
          </label>
          <input
            value={bizFilter}
            onChange={(e) => setBizFilter(e.target.value)}
            placeholder="Filtrar por nombre..."
            style={{ ...inputStyle, marginBottom: 6 }}
          />
          <select
            value={businessId}
            onChange={(e) => setBusinessId(e.target.value)}
            style={{ ...inputStyle, cursor: 'pointer' }}
          >
            <option value="">Elige un negocio ({paidBiz.length} con plan de pago)</option>
            {filteredBiz.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label
            className="text-xs"
            style={{
              fontWeight: 700,
              color: '#5A6872',
              textTransform: 'uppercase',
              letterSpacing: 0.8,
              display: 'block',
              marginBottom: 4,
            }}
          >
            Platillo
          </label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ej. Tacos de birria 2x1"
            style={inputStyle}
          />
        </div>
        <div>
          <label
            className="text-xs"
            style={{
              fontWeight: 700,
              color: '#5A6872',
              textTransform: 'uppercase',
              letterSpacing: 0.8,
              display: 'block',
              marginBottom: 4,
            }}
          >
            Descripción (opcional)
          </label>
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Ej. Con consomé y queso gratinado"
            style={inputStyle}
          />
        </div>
        <div>
          <label
            className="text-xs"
            style={{
              fontWeight: 700,
              color: '#5A6872',
              textTransform: 'uppercase',
              letterSpacing: 0.8,
              display: 'block',
              marginBottom: 4,
            }}
          >
            Precio (opcional)
          </label>
          <input
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder="Ej. $99"
            style={inputStyle}
          />
        </div>
        <div>
          <button
            onClick={save}
            disabled={saving}
            style={{
              padding: '10px 20px',
              background: '#1A7A5E',
              color: '#fff',
              border: 'none',
              borderRadius: 10,
              fontWeight: 700,
              fontSize: 13,
              cursor: saving ? 'wait' : 'pointer',
              fontFamily: 'inherit',
              opacity: saving ? 0.6 : 1,
            }}
          >
            {saving ? 'Guardando...' : 'Guardar especial de hoy'}
          </button>
        </div>
      </div>
      {todays && todays.length > 0 && (
        <div style={{ marginTop: 14 }}>
          <div className="text-sm" style={{ fontWeight: 800, color: '#0F1A14', marginBottom: 6 }}>
            Especiales de hoy ({todays.length})
          </div>
          {todays.map((s) => (
            <div
              key={s.id}
              className="text-sm"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '8px 0',
                borderTop: '1px solid #F3F4F6',
                color: '#0F1A14',
              }}
            >
              <span style={{ flex: 1, minWidth: 0 }}>
                <strong>{s.businesses?.name || s.business_id}</strong> — {s.title}
                {s.price ? ` (${s.price})` : ''}
              </span>
              <button
                onClick={() => remove(s.id)}
                style={{
                  background: '#FFF5F5',
                  border: 'none',
                  borderRadius: 8,
                  padding: '6px 10px',
                  cursor: 'pointer',
                  color: '#D94F3D',
                  fontWeight: 700,
                  fontSize: 12,
                  fontFamily: 'inherit',
                  flexShrink: 0,
                }}
              >
                Quitar
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
