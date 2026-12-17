// Reseñas de la ficha que se veían y se ocultaban (16 dic 2026,
// Mantela Restaurante): la lista del store es global y sobrevive al
// cerrar la ficha; al reabrir se pintaba lo guardado y el efecto de
// useAppSEO lo borraba después de pintar, hasta que la consulta
// directa lo volvía a traer. Arreglo: la ficha acota por biz_id
// (reviewScope.js) y useAppSEO ya no borra nada.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { reviewsForBusiness, reviewsForExperience } from '../lib/reviewScope.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

const mantela = { id: 'r1', biz_id: 'mantela', experience_id: null, user_name: 'citymap.mx', stars: 5 };
const otro = { id: 'r2', biz_id: 'otro-negocio', experience_id: null, user_name: 'Ana', stars: 4 };
const experiencia = { id: 'r3', biz_id: null, experience_id: 'exp-1', user_name: 'Luis', stars: 5 };

describe('reviewScope: la lista pintada es solo del dueño abierto', () => {
  it('al reabrir Mantela, su reseña guardada sigue visible (no desaparece)', () => {
    // Store tal como queda tras cerrar la ficha: la lista sobrevive.
    const store = [mantela];
    expect(reviewsForBusiness(store, 'mantela')).toEqual([mantela]);
    // Y tras cargar la segunda fuente (consulta directa) es la misma.
    expect(reviewsForBusiness([mantela], 'mantela')).toEqual([mantela]);
  });

  it('las reseñas del negocio anterior nunca se pintan en el nuevo', () => {
    expect(reviewsForBusiness([otro], 'mantela')).toEqual([]);
    expect(reviewsForBusiness([otro, mantela], 'mantela')).toEqual([mantela]);
  });

  it('negocio y experiencia no se mezclan en la lista global', () => {
    const store = [mantela, experiencia];
    expect(reviewsForBusiness(store, 'mantela')).toEqual([mantela]);
    expect(reviewsForExperience(store, 'exp-1')).toEqual([experiencia]);
    expect(reviewsForExperience(store, 'otra-exp')).toEqual([]);
  });

  it('sin dueño o sin lista, vacío (nunca lo de otro)', () => {
    expect(reviewsForBusiness([mantela], null)).toEqual([]);
    expect(reviewsForBusiness(null, 'mantela')).toEqual([]);
    expect(reviewsForExperience(undefined, 'exp-1')).toEqual([]);
  });
});

describe('cableado: nadie borra la lista tras pintar', () => {
  it('useAppSEO no vacía las reseñas', () => {
    const seo = read('../hooks/useAppSEO.js');
    expect(seo).not.toContain('setReviews([])');
    expect(seo).not.toContain('prevSelectedIdRef');
  });

  it('DetailView pinta bizReviews acotadas, no la lista global', () => {
    const detail = read('../views/DetailView.jsx');
    expect(detail).toContain('const bizReviews = reviewsForBusiness(reviews, selected?.id);');
    expect(detail).toContain('bizReviews.slice(0, showAllReviews ? bizReviews.length : 3)');
    expect(detail).not.toContain('reviews.slice(0, showAllReviews');
  });

  it('ExperienceViewer pinta expReviews acotadas', () => {
    const viewer = read('../components/ExperienceViewer.jsx');
    expect(viewer).toContain('const expReviews = reviewsForExperience(reviews, exp?.id);');
    expect(viewer).toContain('expReviews.slice(0, showAllReviews ? expReviews.length : 3)');
  });
});
