import { useEffect, useMemo, useRef, useState } from 'react';
import Icon from './ui/Icon.jsx';
import { useTranslation } from '../hooks/useTranslation.js';
import { safeAreaTop } from '../lib/safeArea.js';
import {
  MONEDAS,
  monedaPorCodigo,
  tipoCambioReferencia,
  convertirDivisa,
  parseMonto,
  formatearMonto,
  calcularPropina,
  dividirCuenta,
  idiomaDeCiudad,
  monedaDeCiudad,
  FRASES_UTILES,
  fraseEnIdioma,
  vozDeIdiomaFrases,
} from '../lib/herramientas.js';
import {
  speechSupported,
  speakText,
  stopSpeech,
  primeSpeechVoices,
  voiceMissingForLang,
} from '../lib/navVoice.js';

// Herramientas en Mi Perfil (15 dic 2026, Jonathan eligió Mi Perfil, no
// el inicio): convertir divisas, dividir la cuenta entre amigos,
// calculadora de propina y frases útiles según la ciudad activa.
// Panel lazy de pantalla completa, igual que «Mis pedidos»: el chunk
// solo baja cuando se abre, no pesa en el arranque. Todo cliente: sin
// base de datos, sin funciones serverless nuevas.
//
// DIVISAS: no hay fuente de tipos de cambio en el repo, así que el tipo
// de cambio es editable y se etiqueta como referencia (nunca como el de
// hoy ni en vivo). Lo que el usuario ajuste se guarda en su teléfono.
const TC_STORAGE_KEY = 'cg_herramientas_tc';

function leerTiposGuardados() {
  try {
    const raw = localStorage.getItem(TC_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

const PORCENTAJES = [0, 10, 15, 20];

export default function HerramientasPanel({ T, dark = false, onClose, toast$, activeCity = '', cities = [], initialTool = 'divisas' }) {
  const { t, lang } = useTranslation();
  const [tool, setTool] = useState(initialTool);

  const ciudad = (cities || []).find((c) => c?.slug === activeCity);
  const nombreCiudad = ciudad?.name || '';
  const monedaCiudad = monedaDeCiudad(activeCity, cities);

  // ── Divisas ──
  // De la moneda de la ciudad activa a pesos (en México: de dólares a
  // pesos, que es el precio que uno ve fuera). Intercambio con un toque.
  const [desde, setDesde] = useState(monedaCiudad === 'MXN' ? 'USD' : monedaCiudad);
  const [hacia, setHacia] = useState('MXN');
  const [montoDivisa, setMontoDivisa] = useState('');
  const [tiposGuardados, setTiposGuardados] = useState(leerTiposGuardados);
  const [tcEditado, setTcEditado] = useState(null); // texto mientras edita

  const tcClave = `${desde}>${hacia}`;
  const tcReferencia = tipoCambioReferencia(desde, hacia);
  const tcGuardado = Number(tiposGuardados[tcClave]);
  const tcVigente = tcGuardado > 0 ? tcGuardado : tcReferencia;
  const tcTexto = tcEditado !== null && tcEditado.clave === tcClave
    ? tcEditado.texto
    : String(Math.round(tcVigente * 10000) / 10000);
  const tcUsado = parseMonto(tcTexto) || tcVigente;
  const resultadoDivisa = convertirDivisa(parseMonto(montoDivisa), tcUsado);

  const guardarTipoCambio = (texto) => {
    setTcEditado({ clave: tcClave, texto });
    const valor = parseMonto(texto);
    if (!(valor > 0)) return;
    const next = { ...tiposGuardados, [tcClave]: valor };
    setTiposGuardados(next);
    try { localStorage.setItem(TC_STORAGE_KEY, JSON.stringify(next)); } catch { /* sin storage, vale para esta visita */ }
  };

  const intercambiar = () => {
    setDesde(hacia);
    setHacia(desde);
    setTcEditado(null);
  };

  // ── Dividir cuenta + propina (comparten moneda y %) ──
  const [monedaCuenta, setMonedaCuenta] = useState(monedaCiudad);
  const [totalCuenta, setTotalCuenta] = useState('');
  const [personas, setPersonas] = useState(2);
  const [porcentaje, setPorcentaje] = useState(15);
  const [porcentajeCustom, setPorcentajeCustom] = useState('');
  const [redondear, setRedondear] = useState(false);
  const pctVigente = porcentajeCustom !== '' ? parseMonto(porcentajeCustom) : porcentaje;
  const division = useMemo(() => dividirCuenta({
    total: parseMonto(totalCuenta),
    personas,
    porcentajePropina: pctVigente,
    redondearPorPersona: redondear,
  }), [totalCuenta, personas, pctVigente, redondear]);

  const [montoPropina, setMontoPropina] = useState('');
  const propinaCalc = calcularPropina(parseMonto(montoPropina), pctVigente);

  // ── Frases útiles ──
  const [idiomaFrases, setIdiomaFrases] = useState(() => idiomaDeCiudad(activeCity, cities));

  // Audio de cada frase con la voz del dispositivo en su idioma
  // (15 dic 2026, Jonathan): Web Speech en iOS/web y plugin nativo en
  // Android, vía navVoice. Sin síntesis en el dispositivo el botón
  // sale deshabilitado con su aviso; tocar la tarjeta sigue copiando.
  const audioSoportado = useMemo(() => speechSupported(), []);
  const [hablandoId, setHablandoId] = useState(null);
  const turnoAudioRef = useRef(0);

  const detenerAudio = () => {
    turnoAudioRef.current += 1;
    stopSpeech();
    setHablandoId(null);
  };

  // Al abrir Frases se calienta la lista de voces (carga tarde en
  // iOS/Android) y al cerrar el panel la voz se calla.
  useEffect(() => {
    if (tool === 'frases') primeSpeechVoices();
  }, [tool]);
  useEffect(() => () => stopSpeech(), []);

  const escuchar = (frase, texto) => {
    if (hablandoId === frase.id) {
      detenerAudio();
      return;
    }
    const voz = vozDeIdiomaFrases(idiomaFrases);
    // Sin voz de ese idioma instalada se avisa y aun así se intenta:
    // el sistema puede caer a otra voz, pero nadie se lleva sorpresa.
    if (voiceMissingForLang(voz)) {
      toast$?.(t('herramientas_sin_voz', 'Tu teléfono no tiene voz en este idioma; puede sonar con otra voz.'));
    }
    turnoAudioRef.current += 1;
    const turno = turnoAudioRef.current;
    const alTerminar = () => {
      if (turnoAudioRef.current === turno) setHablandoId(null);
    };
    const ok = speakText(texto, voz, undefined, undefined, {
      onEnd: alTerminar,
      onError: () => {
        alTerminar();
        if (turnoAudioRef.current === turno) {
          toast$?.(t('herramientas_sin_voz', 'Tu teléfono no tiene voz en este idioma; puede sonar con otra voz.'));
        }
      },
    });
    if (ok) setHablandoId(frase.id);
    else toast$?.(t('herramientas_sin_audio', 'Este dispositivo no puede reproducir audio aquí; la frase se puede copiar tocándola.'));
  };

  const cambiarHerramienta = (id) => {
    detenerAudio();
    setTool(id);
  };
  const cambiarIdiomaFrases = (id) => {
    detenerAudio();
    setIdiomaFrases(id);
  };

  const copiar = async (texto) => {
    try {
      await navigator.clipboard.writeText(texto);
      toast$?.(t('herramientas_copiado', 'Copiado'));
    } catch {
      toast$?.(t('herramientas_no_copiado', 'No se pudo copiar'));
    }
  };

  // ── Estilos compartidos (tarjetas como las de Mi Perfil) ──
  const card = {
    background: T.white, border: `1px solid ${T.border}`, borderRadius: 16,
    padding: 16, marginBottom: 12,
  };
  const label = {
    fontSize: 11, fontWeight: 700, color: T.sub, textTransform: 'uppercase',
    letterSpacing: 0.6, marginBottom: 6, display: 'block',
  };
  const input = {
    width: '100%', padding: '14px', border: `1.5px solid ${T.border}`,
    background: 'transparent', borderRadius: 12, fontSize: 20, fontWeight: 700,
    color: T.text, fontFamily: 'inherit', boxSizing: 'border-box',
  };
  const select = { ...input, fontSize: 16, appearance: 'none', WebkitAppearance: 'none' };
  const chip = (activo) => ({
    flex: 1, padding: '12px 4px', borderRadius: 12, cursor: 'pointer',
    fontFamily: 'inherit', fontSize: 15, fontWeight: 800,
    border: `1.5px solid ${activo ? T.text : T.border}`,
    background: activo ? T.text : 'transparent',
    color: activo ? T.bg : T.text,
  });
  const resultadoGrande = {
    fontSize: 34, fontWeight: 900, color: T.text, letterSpacing: '-0.5px',
    lineHeight: 1.15, wordBreak: 'break-word',
  };
  const filaResultado = {
    display: 'flex', justifyContent: 'space-between', alignItems: 'baseline',
    gap: 12, padding: '8px 0', fontSize: 15, color: T.sub,
  };

  const herramientas = [
    { id: 'divisas', icon: 'refresh', label: t('herramientas_divisas', 'Divisas') },
    { id: 'dividir', icon: 'user', label: t('herramientas_dividir', 'Dividir cuenta') },
    { id: 'propina', icon: 'wallet', label: t('herramientas_propina', 'Propina') },
    { id: 'frases', icon: 'book-open', label: t('herramientas_frases', 'Frases útiles') },
  ];

  const selectorPorcentaje = (
    <>
      <span style={label}>{t('herramientas_propina_pct', 'Propina')}</span>
      <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
        {PORCENTAJES.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => { setPorcentaje(p); setPorcentajeCustom(''); }}
            style={chip(porcentajeCustom === '' && porcentaje === p)}
          >
            {p}%
          </button>
        ))}
      </div>
      <input
        value={porcentajeCustom}
        onChange={(e) => setPorcentajeCustom(e.target.value)}
        inputMode="decimal"
        placeholder={t('herramientas_pct_custom', 'Otro % (ej. 12)')}
        aria-label={t('herramientas_pct_custom', 'Otro % (ej. 12)')}
        style={{ ...input, fontSize: 16, padding: '12px 14px' }}
      />
    </>
  );

  const selectorMonedaCuenta = (
    <div style={{ marginBottom: 14 }}>
      <span style={label}>{t('herramientas_moneda', 'Moneda')}</span>
      <select
        value={monedaCuenta}
        onChange={(e) => setMonedaCuenta(e.target.value)}
        aria-label={t('herramientas_moneda', 'Moneda')}
        style={select}
      >
        {MONEDAS.map((m) => (
          <option key={m.codigo} value={m.codigo}>
            {m.codigo} · {lang === 'en' ? m.nombreEn : m.nombreEs}
          </option>
        ))}
      </select>
    </div>
  );

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 9500, overflowY: 'auto',
      background: dark ? '#18181B' : '#F4F4F5',
    }}
    >
      <div style={{ maxWidth: 640, margin: '0 auto', paddingBottom: 40 }}>
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8,
          padding: `${safeAreaTop(16)} 16px 12px`,
        }}
        >
          <button
            type="button"
            aria-label={t('volver', 'Volver')}
            onClick={onClose}
            style={{
              background: 'transparent', border: 'none', color: T.text, cursor: 'pointer',
              padding: '8px 8px 8px 0', display: 'flex', alignItems: 'center', fontFamily: 'inherit',
            }}
          >
            <Icon name="arrow_left" size={24} color={T.text} />
          </button>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 22, fontWeight: 900, color: T.text, letterSpacing: '-0.5px' }}>
              {t('herramientas_titulo', 'Herramientas')}
            </div>
            {nombreCiudad ? (
              <div style={{ fontSize: 13, color: T.sub }}>{nombreCiudad}</div>
            ) : null}
          </div>
        </div>

        <div style={{ padding: '0 16px' }}>
          {/* Selector de herramienta: 4 botones grandes, una mano */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 16 }}>
            {herramientas.map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => cambiarHerramienta(h.id)}
                aria-pressed={tool === h.id}
                style={{
                  display: 'flex', alignItems: 'center', gap: 10, padding: '14px 12px',
                  borderRadius: 14, cursor: 'pointer', fontFamily: 'inherit',
                  fontSize: 15, fontWeight: 800, textAlign: 'left',
                  border: `1.5px solid ${tool === h.id ? T.text : T.border}`,
                  background: tool === h.id ? T.text : T.white,
                  color: tool === h.id ? T.bg : T.text,
                }}
              >
                <Icon name={h.icon} size={20} color={tool === h.id ? T.bg : T.sub} />
                {h.label}
              </button>
            ))}
          </div>

          {tool === 'divisas' && (
            <div style={card}>
              <span style={label}>{t('herramientas_monto', 'Monto')}</span>
              <input
                value={montoDivisa}
                onChange={(e) => setMontoDivisa(e.target.value)}
                inputMode="decimal"
                placeholder="0"
                aria-label={t('herramientas_monto', 'Monto')}
                style={{ ...input, marginBottom: 14 }}
              />
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, marginBottom: 14 }}>
                <div style={{ flex: 1 }}>
                  <span style={label}>{t('herramientas_de', 'De')}</span>
                  <select value={desde} onChange={(e) => { setDesde(e.target.value); setTcEditado(null); }} aria-label={t('herramientas_de', 'De')} style={select}>
                    {MONEDAS.map((m) => <option key={m.codigo} value={m.codigo}>{m.codigo}</option>)}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={intercambiar}
                  aria-label={t('herramientas_intercambiar', 'Intercambiar monedas')}
                  style={{
                    width: 48, height: 52, borderRadius: 12, cursor: 'pointer', flexShrink: 0,
                    border: `1.5px solid ${T.border}`, background: 'transparent',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'inherit',
                  }}
                >
                  <Icon name="refresh" size={20} color={T.text} />
                </button>
                <div style={{ flex: 1 }}>
                  <span style={label}>{t('herramientas_a', 'A')}</span>
                  <select value={hacia} onChange={(e) => { setHacia(e.target.value); setTcEditado(null); }} aria-label={t('herramientas_a', 'A')} style={select}>
                    {MONEDAS.map((m) => <option key={m.codigo} value={m.codigo}>{m.codigo}</option>)}
                  </select>
                </div>
              </div>

              <button
                type="button"
                onClick={() => copiar(formatearMonto(resultadoDivisa, hacia, lang))}
                aria-label={t('herramientas_copiar_resultado', 'Copiar resultado')}
                style={{
                  width: '100%', textAlign: 'left', background: 'transparent', border: 'none',
                  padding: '4px 0 10px', cursor: 'pointer', fontFamily: 'inherit',
                }}
              >
                <div style={resultadoGrande}>{formatearMonto(resultadoDivisa, hacia, lang)}</div>
                <div style={{ fontSize: 12, color: T.sub, marginTop: 2 }}>
                  {t('herramientas_toca_copiar', 'Toca para copiar')}
                </div>
              </button>

              <span style={label}>
                {t('herramientas_tc', 'Tipo de cambio editable')}
                {` · 1 ${desde} = ? ${hacia}`}
              </span>
              <input
                value={tcTexto}
                onChange={(e) => guardarTipoCambio(e.target.value)}
                inputMode="decimal"
                aria-label={t('herramientas_tc', 'Tipo de cambio editable')}
                style={{ ...input, fontSize: 17, padding: '12px 14px' }}
              />
              <p style={{ fontSize: 13, color: T.sub, lineHeight: 1.45, margin: '10px 0 0' }}>
                {t('herramientas_tc_nota', 'Es una referencia editable, no el tipo de cambio en vivo: ajústalo al de hoy y se queda guardado en tu teléfono.')}
              </p>
            </div>
          )}

          {tool === 'dividir' && (
            <div style={card}>
              {selectorMonedaCuenta}
              <span style={label}>{t('herramientas_total_cuenta', 'Total de la cuenta')}</span>
              <input
                value={totalCuenta}
                onChange={(e) => setTotalCuenta(e.target.value)}
                inputMode="decimal"
                placeholder="0"
                aria-label={t('herramientas_total_cuenta', 'Total de la cuenta')}
                style={{ ...input, marginBottom: 14 }}
              />
              <span style={label}>{t('herramientas_personas', 'Personas')}</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
                <button type="button" aria-label="-" onClick={() => setPersonas(Math.max(1, personas - 1))} style={{ ...chip(false), flex: '0 0 56px', padding: '12px 0', fontSize: 20 }}>−</button>
                <div style={{ flex: 1, textAlign: 'center', fontSize: 26, fontWeight: 900, color: T.text }}>{personas}</div>
                <button type="button" aria-label="+" onClick={() => setPersonas(Math.min(50, personas + 1))} style={{ ...chip(false), flex: '0 0 56px', padding: '12px 0', fontSize: 20 }}>+</button>
              </div>
              {selectorPorcentaje}
              <button
                type="button"
                onClick={() => setRedondear(!redondear)}
                aria-pressed={redondear}
                style={{
                  width: '100%', marginTop: 12, padding: '12px', borderRadius: 12, cursor: 'pointer',
                  fontFamily: 'inherit', fontSize: 14, fontWeight: 700,
                  border: `1.5px solid ${redondear ? T.text : T.border}`,
                  background: redondear ? T.text : 'transparent',
                  color: redondear ? T.bg : T.text,
                }}
              >
                {t('herramientas_redondear', 'Redondear por persona (sin centavos)')}
              </button>

              <div style={{ marginTop: 16 }}>
                <div style={{ fontSize: 13, color: T.sub, fontWeight: 700 }}>
                  {t('herramientas_cada_quien', 'Cada quien paga')}
                </div>
                <button
                  type="button"
                  onClick={() => copiar(formatearMonto(division.porPersona, monedaCuenta, lang))}
                  aria-label={t('herramientas_copiar_resultado', 'Copiar resultado')}
                  style={{ background: 'transparent', border: 'none', padding: '2px 0 6px', cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left' }}
                >
                  <div style={resultadoGrande}>{formatearMonto(division.porPersona, monedaCuenta, lang)}</div>
                </button>
                <div style={filaResultado}>
                  <span>{t('herramientas_propina_monto', 'Propina')}</span>
                  <strong style={{ color: T.text }}>{formatearMonto(division.propina, monedaCuenta, lang)}</strong>
                </div>
                <div style={filaResultado}>
                  <span>{t('herramientas_total_propina', 'Total con propina')}</span>
                  <strong style={{ color: T.text }}>{formatearMonto(division.totalConPropina, monedaCuenta, lang)}</strong>
                </div>
                {redondear && division.sobra > 0 && (
                  <div style={filaResultado}>
                    <span>{t('herramientas_sobra', 'Sobra al redondear')}</span>
                    <strong style={{ color: T.text }}>{formatearMonto(division.sobra, monedaCuenta, lang)}</strong>
                  </div>
                )}
              </div>
            </div>
          )}

          {tool === 'propina' && (
            <div style={card}>
              {selectorMonedaCuenta}
              <span style={label}>{t('herramientas_monto', 'Monto')}</span>
              <input
                value={montoPropina}
                onChange={(e) => setMontoPropina(e.target.value)}
                inputMode="decimal"
                placeholder="0"
                aria-label={t('herramientas_monto', 'Monto')}
                style={{ ...input, marginBottom: 14 }}
              />
              {selectorPorcentaje}
              <div style={{ marginTop: 16 }}>
                <div style={{ fontSize: 13, color: T.sub, fontWeight: 700 }}>
                  {t('herramientas_propina_monto', 'Propina')}
                  {` (${pctVigente}%)`}
                </div>
                <button
                  type="button"
                  onClick={() => copiar(formatearMonto(propinaCalc.propina, monedaCuenta, lang))}
                  aria-label={t('herramientas_copiar_resultado', 'Copiar resultado')}
                  style={{ background: 'transparent', border: 'none', padding: '2px 0 6px', cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left' }}
                >
                  <div style={resultadoGrande}>{formatearMonto(propinaCalc.propina, monedaCuenta, lang)}</div>
                </button>
                <div style={filaResultado}>
                  <span>{t('herramientas_total_propina', 'Total con propina')}</span>
                  <strong style={{ color: T.text, fontSize: 18 }}>{formatearMonto(propinaCalc.total, monedaCuenta, lang)}</strong>
                </div>
              </div>
            </div>
          )}

          {tool === 'frases' && (
            <>
              <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                {[
                  { id: 'es', label: 'Español' },
                  { id: 'en', label: 'English' },
                  { id: 'fr', label: 'Français' },
                  { id: 'ja', label: '日本語' },
                ].map((l) => (
                  <button key={l.id} type="button" onClick={() => cambiarIdiomaFrases(l.id)} aria-pressed={idiomaFrases === l.id} style={chip(idiomaFrases === l.id)}>
                    {l.label}
                  </button>
                ))}
              </div>
              <p style={{ fontSize: 13, color: T.sub, lineHeight: 1.45, margin: '0 0 12px' }}>
                {nombreCiudad
                  ? t('herramientas_frases_ciudad', 'Frases para ${ciudad}. Toca una para copiarla o el altavoz para escucharla.', { ciudad: nombreCiudad })
                  : t('herramientas_frases_toca', 'Toca una frase para copiarla o el altavoz para escucharla.')}
              </p>
              {(idiomaFrases === 'en' || idiomaFrases === 'fr') && (
                <p style={{ fontSize: 13, color: T.sub, lineHeight: 1.45, margin: '-6px 0 12px' }}>
                  {idiomaFrases === 'en'
                    ? t('herramientas_th_nota', '«th»: la punta de la lengua entre los dientes.')
                    : t('herramientas_zh_nota', '«zh»: como una «y» suave.')}
                </p>
              )}
              {!audioSoportado && (
                <p style={{ fontSize: 13, color: T.sub, lineHeight: 1.45, margin: '0 0 12px' }}>
                  {t('herramientas_sin_audio', 'Este dispositivo no puede reproducir audio aquí; la frase se puede copiar tocándola.')}
                </p>
              )}
              {FRASES_UTILES.map((frase) => {
                const { texto, lectura } = fraseEnIdioma(frase, idiomaFrases);
                const significado = lang === 'en' ? frase.en : frase.es;
                const hablando = hablandoId === frase.id;
                return (
                  <div
                    key={frase.id}
                    style={{ ...card, display: 'flex', alignItems: 'center', gap: 12 }}
                  >
                    <button
                      type="button"
                      onClick={() => copiar(texto)}
                      aria-label={`${significado} — ${t('herramientas_toca_copiar', 'Toca para copiar')}`}
                      style={{
                        flex: 1, minWidth: 0, textAlign: 'left', cursor: 'pointer',
                        fontFamily: 'inherit', background: 'transparent', border: 'none',
                        padding: 0, display: 'block',
                      }}
                    >
                      <div style={{ fontSize: 19, fontWeight: 800, color: T.text, lineHeight: 1.3 }}>{texto}</div>
                      <div style={{ fontSize: 14, color: T.sub, marginTop: 3 }}>
                        {t('herramientas_se_lee', 'Se lee')}: {lectura}
                      </div>
                      <div style={{ fontSize: 13, color: T.sub, marginTop: 3 }}>{significado}</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => escuchar(frase, texto)}
                      disabled={!audioSoportado}
                      aria-pressed={hablando}
                      aria-label={`${hablando
                        ? t('herramientas_detener', 'Detener')
                        : t('herramientas_escuchar', 'Escuchar')}: ${significado}`}
                      style={{
                        width: 52, height: 52, borderRadius: 999, flexShrink: 0,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        cursor: audioSoportado ? 'pointer' : 'default',
                        fontFamily: 'inherit', opacity: audioSoportado ? 1 : 0.4,
                        border: `1.5px solid ${hablando ? T.text : T.border}`,
                        background: hablando ? T.text : 'transparent',
                      }}
                    >
                      <Icon name="volume" size={24} color={hablando ? T.bg : T.text} />
                    </button>
                  </div>
                );
              })}
            </>
          )}

          <p style={{ fontSize: 12, color: T.sub, textAlign: 'center', margin: '4px 0 0' }}>
            {monedaPorCodigo(monedaCiudad).codigo} · {nombreCiudad || t('herramientas_titulo', 'Herramientas')}
          </p>
        </div>
      </div>
    </div>
  );
}
