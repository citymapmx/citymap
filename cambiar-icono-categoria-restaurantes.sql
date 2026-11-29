/* Icono de la categoría Restaurantes: de 🍔 a 🍽️ (28 nov 2026).
   La 🍔 venía del icono guardado en `categories` y tenía prioridad en el
   código sobre CAT_EMOJI (que ya dice 🍽️): por eso TODOS los restaurantes
   mostraban hamburguesa en el mapa aunque casi ninguno la venda.
   Con el helper `bizEmoji` (PR iconos-por-lo-que-venden) la hamburguesa
   solo sale para los que sí venden (Carl's Jr, Burger King, Wendy's...).
   Ejecutar por Editor SQL DESPUÉS de fusionar la PR. */
UPDATE categories SET icon = '🍽️' WHERE id = '639a900b-5a85-46f4-a079-a74c7c6dcc21';
