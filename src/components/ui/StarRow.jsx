import Icon from './Icon.jsx';
import { useUIStore } from '../../store/useUIStore.js';
import { getT } from '../../lib/constants.js';

// color/emptyColor: la ficha de negocio con diseño de color propio
// (detail_theme) pasa sus tokens dText/dSub para que las estrellas
// sigan al diseño de la ficha y no al modo claro/oscuro global de la
// app (16 dic 2026, Jonathan: en el verde oscuro las estrellas de las
// reseñas se veían negras porque salían del tema global en claro).
// Sin props, como siempre: texto/muted del tema global.
export default function StarRow({ n, size = 13, color, emptyColor }) {
  const T = getT(useUIStore(state => state.dark));
  const rating = Math.max(0, Math.min(5, Number(n) || 0));
  return <span role="img" aria-label={`${rating} de 5 estrellas`} style={{ display: 'inline-flex', gap: 2 }}>
    {[1, 2, 3, 4, 5].map(i => <Icon key={i} name={i <= Math.round(rating) ? 'star_f' : 'star'} size={size} color={i <= Math.round(rating) ? (color || T.text) : (emptyColor || T.sub)} />)}
  </span>;
}
