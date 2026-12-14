// Estilos del mapa por tema (claro/oscuro), compartidos por el mapa
// principal (GMap) y el selector de ubicación (MapPicker).
//
// Estilos de respaldo en raster (N-M1, 3 dic 2026): sin mapId los
// `styles` mandan; con mapId se ignoran y manda el estilo en la nube
// del Map ID (la variante la elige `colorScheme` al crear el mapa).
// Vivían en GMap.jsx; salieron a lib el 14 dic 2026 para que el
// selector de ubicación (MapPicker, chunk propio) nazca también
// claro en modo claro y oscuro en oscuro, sin importar GMap entero.
export function buildMapStyles(dark) {
  return [
  ...(dark ? [
    { elementType: 'geometry', stylers: [{color:'#1D2C3D'}] },
    { elementType: 'labels.text.fill', stylers: [{color:'#A8B6C7'}] },
    { elementType: 'labels.text.stroke', stylers: [{color:'#1D2C3D'}] },
  ] : []),
  { featureType: "poi", stylers: [{ visibility: "off" }] },
  { featureType: "poi.business", stylers: [{ visibility: "off" }] },
  { featureType: "poi.park", elementType: "labels", stylers: [{ visibility: "off" }] },
  { featureType: "transit", stylers: [{ visibility: "off" }] },
  { featureType: "road", elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  { featureType: "administrative.neighborhood", elementType: "labels.text.fill", stylers: [{ color: dark ? "#9AA9BB" : "#9ca3af" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: dark ? "#354A60" : "#ffffff" }] },
  { featureType: "road.arterial", elementType: "geometry", stylers: [{ color: dark ? "#40566D" : "#f3f4f6" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: dark ? "#576D82" : "#e5e7eb" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: dark ? "#102936" : "#bfdbfe" }] },
  { featureType: "landscape", elementType: "geometry", stylers: [{ color: dark ? "#1D2C3D" : "#f9fafb" }] },
  { featureType: "landscape.man_made", elementType: "geometry", stylers: [{ color: dark ? "#223448" : "#f3f4f6" }] },
];
}
