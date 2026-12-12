// Regla compartida del contenido HTML de artículos/tours/guías
// (experiences.description) y de la vista previa del editor.
//
// Causa del desborde (12 dic 2026, captura de Jonathan en Safari):
// el artículo de las rutas nocturnas trae <img> sueltas de 1170 px
// dentro de la descripción y solo las imágenes dentro de <figure>
// tenían ancho limitado. La imagen suelta se pintaba a su tamaño
// natural, ensanchaba todo el visor y el texto quedaba cortado a
// la izquierda en el celular.
//
// Aquí se limita TODO el contenido: el contenedor nunca desborda
// en horizontal y cualquier medio (img/video/iframe) se ajusta al
// ancho disponible conservando su proporción.
export const BLOG_CONTENT_LAYOUT_CSS = `
  .blog-public-content { max-width: 100%; min-width: 0; overflow-x: hidden; overflow-wrap: break-word; box-sizing: border-box; }
  .blog-public-content *, .blog-public-content *::before, .blog-public-content *::after { box-sizing: border-box; max-width: 100%; }
  .blog-public-content img, .blog-public-content video, .blog-public-content iframe { max-width: 100%; height: auto; display: block; }
  .blog-public-content > img, .blog-public-content p > img { width: 100%; margin: 20px 0; border-radius: 16px; }
  .blog-public-content figure { max-width: 100%; }
  .blog-public-content table { display: block; overflow-x: auto; }
  .blog-public-content pre { overflow-x: auto; white-space: pre-wrap; overflow-wrap: break-word; }
`;
