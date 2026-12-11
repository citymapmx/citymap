import React from "react";
import Icon from "../ui/Icon.jsx";
import { useTranslation } from "../../hooks/useTranslation.js";
import { useTypewriter, TYPEWRITER_CARET_STYLE } from "../../lib/useTypewriter.js";
import { useInViewport } from "../../hooks/useInViewport.js";

// Frases del buscador, verificadas contra los datos reales: cada una devuelve
// resultados si se escribe tal cual (por eso van en singular: "pizza" da 6,
// "pizzas" solo 1; "taquerías" da 0). Se escriben con máquina de escribir:
// se escribe una, se espera unos segundos, se borra y sigue la siguiente.
// Los "..." del final son solo visuales: la frase animada nunca se convierte
// en la búsqueda, así que no afectan a los resultados.
const SEARCH_HINT_KEYS = [
  ['home_hint_tacos', 'Buscar tacos...'],
  ['home_hint_pizza', 'Buscar pizza...'],
  ['home_hint_cafe', 'Buscar café...'],
  ['home_hint_restaurantes', 'Buscar restaurantes...'],
  ['home_hint_lugares', 'Buscar lugares...'],
  ['home_hint_hotel', 'Buscar hotel...'],
  ['home_hint_bares', 'Buscar bares...'],
  ['home_hint_museo', 'Buscar museo...'],
];

export default function DebouncedSearchBar({ initialValue, onSearch, dark }) {
  const { t } = useTranslation();
  const [localSearch, setLocalSearch] = React.useState(initialValue || "");
  const [focusedPlaceholder, setFocusedPlaceholder] = React.useState(null);
  const lastSubmitted = React.useRef(initialValue || "");
  const pendingSearch = React.useRef(null);
  // La frase animada vive aquí, así el muro y las ciudades comparten el
  // mismo diseño y la animación solo vuelve a dibujar este buscador.
  // Sin frase fija: cuando la máquina de escribir borra una frase, el
  // buscador queda vacío en vez de mostrar un texto genérico.
  const SEARCH_HINTS = React.useMemo(
    () => SEARCH_HINT_KEYS.map(([key, fallback]) => t(key, fallback)),
    [t],
  );
  // La máquina de escribir solo teclea si se ve y la pista se
  // muestra (11 dic 2026, auditoría de desperdicio): antes tecleaba
  // cada 75/30 ms para siempre, con el hero fuera de pantalla, con
  // texto ya buscado y con el input enfocado (la pista ni se ve).
  // Con prefers-reduced-motion la frase queda fija, sin tecleo.
  const [viewportRef, inView] = useInViewport();
  const [reducedMotion] = React.useState(() => typeof window !== "undefined"
    && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches));
  const typedHint = useTypewriter(SEARCH_HINTS, {
    enabled: inView && !localSearch && focusedPlaceholder === null && !reducedMotion,
  });
  const animatedHint = reducedMotion ? (SEARCH_HINTS[0] || "") : typedHint;

  React.useEffect(() => {
    const value = initialValue || "";
    if (value !== lastSubmitted.current) {
      lastSubmitted.current = value;
      setLocalSearch(value);
    }
  }, [initialValue]);

  React.useEffect(() => {
    if (localSearch === lastSubmitted.current) return;
    pendingSearch.current = setTimeout(() => {
      lastSubmitted.current = localSearch;
      onSearch(localSearch);
    }, 300);
    return () => clearTimeout(pendingSearch.current);
  }, [localSearch, onSearch]);

  const submit = value => {
    clearTimeout(pendingSearch.current);
    lastSubmitted.current = value;
    setLocalSearch(value);
    onSearch(value);
  };
  const handleClear = () => submit("");

  return (
    <div ref={viewportRef} style={{display:"grid",position:"relative",zIndex:3}}>
      <style>{TYPEWRITER_CARET_STYLE}</style>
      <input role="searchbox" aria-label={t("home_buscar_lugares_eventos", "Buscar lugares y eventos")} autoComplete="off" enterKeyHint="search"
        className="inp hero-search-input"
        style={{ width: "100%", minHeight: 40, boxSizing: "border-box", padding: "8px 48px 8px 44px", border: "none", borderRadius: 100, color: dark ? "#FFFFFF" : "#111827", fontSize: 16, fontWeight: 500, gridArea:"1 / 1",height:"100%", textAlign: "left" }}
        placeholder="" value={localSearch}
        onFocus={() => setFocusedPlaceholder(animatedHint)} onBlur={() => setFocusedPlaceholder(null)}
        onChange={event => setLocalSearch(event.target.value)}
        onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); submit(event.currentTarget.value.trim()); } }}
      />
      {/* Pista partida como el buscador del selector de ciudad
          (CountryPickerDropdown.jsx, 2 dic 2026, Jonathan: letras
          blancas con azul, como el selector): «Buscar » en gris y
          la palabra en azul. 4 dic 2026, Jonathan eligió C+A de
          propuestas-buscador-modo-claro para el modo CLARO: pista
          #374151, palabra azul #1D4ED8 (sigue azul, azul rey),
          tecleado #111827, lupa #1F2937, sobre la píldora blanca
          sólida. En OSCURO quedan los valores D (pista #CCD6E4,
          palabra #60A5FA, tecleado #FFFFFF, lupa #DBEAFE).
          Este componente se comparte con el muro, así que el cambio
          lo alcanza también ahí: en el muro el vidrio sigue siendo
          el de antes (oscuro rgba(45,45,49,0.55), claro
          rgba(255,255,255,0.55)) y estos grises más oscuros por modo
          se leen mejor sobre los dos. */}
      {!localSearch && (() => { const hint = focusedPlaceholder ?? animatedHint; return (
        <span aria-hidden="true" style={{gridArea:'1 / 1',alignSelf:'center',minWidth:0,maxWidth:'100%',padding:'8px 16px 8px 44px',zIndex:4,pointerEvents:'none',fontSize:'clamp(14px, 3.8vw, 16px)',fontWeight:500,lineHeight:'20px',whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis',textAlign:'left',color: dark ? '#CCD6E4' : '#374151'}}>{hint.slice(0, 7)}<span style={{ color: dark ? '#60A5FA' : '#1D4ED8' }}>{hint.slice(7)}</span><span className="typewriter-caret" aria-hidden="true">▏</span></span>
      ); })()}
      <span style={{ position: "absolute", left: 18, top: "50%", transform: "translateY(-50%)", zIndex: 5, pointerEvents: "none", display: "flex" }}>
        <Icon name="search" size={19} color={dark ? '#DBEAFE' : '#1F2937'} />
      </span>
      {localSearch && <button type="button" aria-label={t("home_borrar_busqueda", "Borrar búsqueda")} onClick={handleClear}
        style={{ position: "absolute", right: 4, top: "50%", transform: "translateY(-50%)", zIndex: 5, display: "flex", alignItems: "center", justifyContent: "center", width: 32, height: 32, border: 0, borderRadius: "50%", background: "transparent", color: dark ? "#F4F4F5" : "#20242C", cursor: "pointer" }}>
        <Icon name="x" size={18} color="currentColor" />
      </button>}
    </div>
  );
}
