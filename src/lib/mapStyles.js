// Estilos del mapa por tema (claro/oscuro), compartidos por el mapa
// principal (GMap) y el selector de ubicación (MapPicker).
//
// Estilos de respaldo en raster (N-M1, 3 dic 2026): sin mapId los
// `styles` mandan; con mapId se ignoran y manda el estilo en la nube
// del Map ID (la variante la elige `colorScheme` al crear el mapa).
// Vivían en GMap.jsx; salieron a lib el 14 dic 2026 para que el
// selector de ubicación (MapPicker, chunk propio) nazca también
// claro en modo claro y oscuro en oscuro, sin importar GMap entero.
//
// Opción B neutra (15 dic 2026): el respaldo raster usa la misma
// escala grafito/gris suave de la preview (fondo #18181B/#F4F4F5,
// superficie #27272A/#FFFFFF, borde #3F3F46/#E4E4E7, muted
// #A1A1AA/#71717A). El agua se distingue por tono dentro de la
// misma escala, sin azul. Con Map ID el aspecto real de las teselas
// lo sigue decidiendo el estilo en la nube de Google.
export function buildMapStyles(dark) {
  return [
  ...(dark ? [
    { elementType: 'geometry', stylers: [{color:'#18181B'}] },
    { elementType: 'labels.text.fill', stylers: [{color:'#A1A1AA'}] },
    { elementType: 'labels.text.stroke', stylers: [{color:'#18181B'}] },
  ] : []),
  { featureType: "poi", stylers: [{ visibility: "off" }] },
  { featureType: "poi.business", stylers: [{ visibility: "off" }] },
  { featureType: "poi.park", elementType: "labels", stylers: [{ visibility: "off" }] },
  { featureType: "transit", stylers: [{ visibility: "off" }] },
  { featureType: "road", elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  { featureType: "administrative.neighborhood", elementType: "labels.text.fill", stylers: [{ color: dark ? "#A1A1AA" : "#71717A" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: dark ? "#3F3F46" : "#FFFFFF" }] },
  { featureType: "road.arterial", elementType: "geometry", stylers: [{ color: dark ? "#3F3F46" : "#FFFFFF" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: dark ? "#52525B" : "#E4E4E7" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: dark ? "#27272A" : "#E4E4E7" }] },
  { featureType: "landscape", elementType: "geometry", stylers: [{ color: dark ? "#18181B" : "#F4F4F5" }] },
  { featureType: "landscape.man_made", elementType: "geometry", stylers: [{ color: dark ? "#27272A" : "#E4E4E7" }] },
];
}
