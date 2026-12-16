/* ==============================================================
   MIGRACIÓN: Color y fuente de la ficha del negocio (solo admin)
   ==============================================================
   Ejecuta este script UNA vez en el SQL Editor de Supabase
   (proyecto CityGuia) para habilitar el selector de color y
   fuente en Admin → Negocios → editar negocio.

   Se guarda solo el id del color/fuente (ej. 'verde-mate',
   'playfair'); null = la ficha se ve como hoy. Sin esto, la
   página funciona igual y el guardado en Admin avisa que
   falta correr este SQL.
   ============================================================== */

ALTER TABLE public.businesses ADD COLUMN IF NOT EXISTS detail_theme TEXT;
ALTER TABLE public.businesses ADD COLUMN IF NOT EXISTS detail_font TEXT;
