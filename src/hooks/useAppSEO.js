import { seoSite, citySlugFromPath, cityPageTitle, cityPageDescription, homePageTitle, homePageDescription, hreflangAlternates } from '../lib/seoRoutes.js';
import { isMenuPath } from '../lib/menuRoute.js';
import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useUIStore } from '../store/useUIStore.js';
import { useDataStore } from '../store/useDataStore.js';
import { IS_WORLD, buildCityPath, getCountryCode } from '../lib/domain.js';
import { eventUrl } from '../lib/eventUrls.js';
import { CITY_TZ } from '../lib/constants.js';
import { scheduleToOpeningHours, eventStartDate, eventEndDate, eventOffer, softwareApplicationSchema } from '../lib/structuredData.js';
import { googleAggregateRating } from '../lib/googleRatings.js';

export function useAppSEO({ city }) {
  const location = useLocation();
  const selected = useUIStore(s => s.selected);
  const selectedEvent = useUIStore(s => s.selectedEvent);
  const activeCat = useUIStore(s => s.activeCat);
  const activeCity = useUIStore(s => s.activeCity);
  const mapPins = useDataStore(s => s.mapPins);
  const reviews = useDataStore(s => s.reviews);
  const googleRatings = useDataStore(s => s.googleRatings);
  const setReviews = useDataStore(s => s.setReviews);
  const cities = useDataStore(s => s.cities);
  // Negocio cuya ficha está abierta: solo para limpiar las reseñas al
  // cambiar de negocio (ver el wipe dentro del efecto).
  const prevSelectedIdRef = useRef(null);

  useEffect(() => {
    const CAT_SEO = {
      restaurantes: { title: "Los Mejores Restaurantes en {city} — Horarios y Reseñas", desc: "Encuentra los mejores restaurantes en {city}. Consulta menús, horarios, ubicaciones y reseñas de clientes. ¡Descubre dónde comer hoy!", label: "Restaurantes" },
      cafe:         { title: "Las Mejores Cafeterías en {city} — Menús y Horarios", desc: "Descubre las mejores cafeterías en {city}. Coffee shops, postres, ambiente y horarios actualizados. Tu próximo café favorito te espera.", label: "Cafeterías" },
      salud:        { title: "Salud y Bienestar en {city} — Clínicas, Doctores y Más", desc: "Encuentra clínicas, consultorios médicos, farmacias y centros de bienestar en {city}. Horarios, direcciones y reseñas.", label: "Salud y Bienestar" },
      belleza:      { title: "Las Mejores Estéticas y Spas en {city} — Belleza y Cuidado Personal", desc: "Salones de belleza, barberías, spas y estéticas en {city}. Reserva tu cita, consulta precios y encuentra el lugar perfecto para ti.", label: "Belleza y Estética" },
      fitness:      { title: "Los Mejores Gimnasios en {city} — Fitness y Entrenamiento", desc: "Gimnasios, crossfit, yoga y centros deportivos en {city}. Horarios, precios y promociones para ponerte en forma.", label: "Gimnasios y Fitness" },
      compras:      { title: "Las Mejores Tiendas en {city} — Compras y Comercios", desc: "Tiendas, boutiques y comercios en {city}. Encuentra las mejores opciones para tus compras con horarios y ubicaciones exactas.", label: "Tiendas y Compras" },
      tech:         { title: "Tecnología y Servicios Digitales en {city} — Tiendas y Reparación", desc: "Tiendas de tecnología, reparación de celulares, cómputo y servicios digitales en {city}. Encuentra lo que necesitas.", label: "Tecnología" },
      ocio:         { title: "Entretenimiento y Ocio en {city} — Bares, Antros y Diversión", desc: "Los mejores bares, antros, centros de entretenimiento y diversión en {city}. Horarios, eventos especiales y reseñas.", label: "Entretenimiento y Ocio" },
      hoteles:      { title: "Los Mejores Hoteles en {city} — Hospedaje y Alojamiento", desc: "Hoteles, posadas, Airbnb y hospedaje en {city}. Compara opciones, consulta precios y reserva tu estancia ideal.", label: "Hoteles y Hospedaje" },
      educacion:    { title: "Escuelas y Educación en {city} — Colegios, Cursos y Más", desc: "Escuelas, universidades, academias y cursos en {city}. Encuentra opciones educativas con horarios e información de contacto.", label: "Educación" },
    };
    const cityName = city || activeCity || "tu ciudad";
    const cityCapitalized = cityName.charAt(0).toUpperCase() + cityName.slice(1);
    
    const domain = IS_WORLD ? "citymap.world" : "citymap.mx";
    const origin = typeof window !== 'undefined' ? window.location.origin : `https://${domain}`;
    const BASE_URL = seoSite(new URL(origin).hostname).origin;
    
    // Detect if we're on the generic homepage (no city in the URL path)
    // e.g. citymap.mx or citymap.world — not citymap.mx/tepic or citymap.mx/cancun
    const pathSegments = location.pathname.split('/').filter(Boolean);
    const urlHasCity = pathSegments.length > 0 && cities.some(c => c.slug === pathSegments[0] || (pathSegments[1] && c.slug === pathSegments[1]));
    // Ciudad de la URL (fuente de verdad): activeCity tarda en llegar y
    // en la primera pintura puede ser la ciudad guardada o venir vacío;
    // con él solo, el canonical de /tepic caía a la raíz.
    const pathCity = citySlugFromPath(location.pathname, IS_WORLD);
    const seoCity = pathCity || activeCity;
    const isGenericRoot = location.pathname === '/' || (!pathCity && !urlHasCity && !selected?.id && !selectedEvent?.id);

    let title, desc;
    if (isGenericRoot) {
      // Portada global — representa todas las ciudades, no solo la actual.
      // Título y descripción del módulo único (seoRoutes.js): los mismos
      // que sirve og.js a los bots.
      title = homePageTitle();
      desc = homePageDescription(IS_WORLD);
    } else {
      title = cityPageTitle(cityCapitalized);
      desc = cityPageDescription(cityCapitalized);
    }
    const activeCityData = cities.find(c => c.slug === activeCity);
    let image = activeCityData?.bg_image || `${BASE_URL}/og-image.png`;
    let schemaJson = "";
    // eslint-disable-next-line no-useless-assignment
    let canonical = isGenericRoot ? BASE_URL + "/" : BASE_URL + buildCityPath(seoCity, cities);


    // Sin negocio abierto, olvidar el último visto: al volver a entrar
    // a una ficha (aunque sea el mismo negocio) las reseñas viejas se
    // limpian una vez.
    if (!selected?.id && prevSelectedIdRef.current !== null) {
      prevSelectedIdRef.current = null;
    }

    if (selected?.id) {
      // Limpiar las reseñas SOLO al cambiar de negocio: antes se
      // borraban en cada ejecución del efecto mientras !_fullFetched
      // (el efecto depende de selected, mapPins, cities...), y podían
      // borrar reseñas recién cargadas o dejar la sección en
      // «Sé el primero» si la consulta fullBusiness fallaba y nada
      // volvía a cargarlas (nov 2026, Melissa Arana).
      if (prevSelectedIdRef.current !== selected.id) {
        prevSelectedIdRef.current = selected.id;
        setReviews([]);
      }
      
      const bizCity = selected.city_slug || activeCity || "";
      const bizCityName = bizCity.charAt(0).toUpperCase() + bizCity.slice(1).replace(/-/g, " ");
      const catName = (CAT_SEO[selected.category] || {}).label || selected.type || "Negocio";
      
      const isFood = selected.category === "restaurantes" || selected.category === "cafe";
      
      const isMenuPage = isMenuPath(location.pathname);
      if (isMenuPage) {
        title = `Menú de ${selected.name} en ${bizCityName} | Precios y Pedidos`;
        desc = `Consulta el menú completo de ${selected.name} en ${bizCityName}. Precios actualizados, opciones y pedidos.`;
      } else if (isFood && (selected.plan === 'menu' || selected.menu_pdf_url)) {
        title = `Menú de ${selected.name} en ${bizCityName} | Horarios y Reseñas`;
        desc = `Consulta el menú completo de ${selected.name} en ${bizCityName}. Precios, opciones, horarios y reseñas en CityMap.`;
      } else {
        title = `${selected.name} en ${bizCityName} | Horarios y Reseñas`;
        desc = selected.description 
          ? selected.description.slice(0, 155) + (selected.description.length > 155 ? "…" : "")
          : `Visita ${selected.name} en ${bizCityName}. Consulta horarios, ubicación exacta, reseñas y promociones exclusivas en CityMap.`;
      }
      if (selected.photos?.[0]?.url) image = selected.photos[0].url;
      
      const slug = selected.slug || "";
      const cleanedSlug = slug.startsWith(bizCity + "-") ? slug.slice(bizCity.length + 1) : slug;

      // El menú es página propia (precios y pedidos): su canónica es
      // /menu, no la ficha (12 dic 2026; og.js y el sitemap dicen lo
      // mismo). /reservar sigue canonicalizando a la ficha limpia.
      const bizCanonical = BASE_URL + buildCityPath(bizCity, cities) + "/" + cleanedSlug;
      canonical = isMenuPage ? bizCanonical + "/menu" : bizCanonical;
      
      const countryCode = getCountryCode(bizCity, cities).toUpperCase();
      const regionMap = {
        "puerto-vallarta": "Jalisco",
        "guadalajara": "Jalisco",
        "tepic": "Nayarit",
        "cancun": "Quintana Roo",
        "monterrey": "Nuevo León",
        "madrid": "Comunidad de Madrid"
      };
      const bizRegion = regionMap[bizCity] || (countryCode === "ES" ? "España" : "México");

      const businessImages = selected.photos?.map(p => p.url);
      const schemaImages = (businessImages && businessImages.length > 0) ? businessImages : [`${BASE_URL}/og-image.png`];

      const businessSchema = {
        "@context": "https://schema.org",
        "@type": "LocalBusiness",
        "name": selected.name,
        "image": schemaImages,
        "description": selected.description || `${selected.name} en ${bizCityName}`,
        "telephone": selected.phone || selected.whatsapp || "",
        "url": bizCanonical,
        ...(isMenuPage ? { "hasMenu": canonical } : {}),
        "address": { 
          "@type": "PostalAddress", 
          "streetAddress": selected.address || "", 
          "addressLocality": bizCityName, 
          "addressRegion": bizRegion,
          "addressCountry": countryCode 
        },
        "geo": selected.lat ? { "@type": "GeoCoordinates", "latitude": parseFloat(selected.lat), "longitude": parseFloat(selected.lng) } : undefined,
        "priceRange": "$$"
      };
      // JSON-LD: solo la calificación real de Google vigente y en plan
      // de pago. Sin ese dato se omite aggregateRating; nunca se declara
      // el rating/review_count interno de CityMap.
      const googleRating = googleAggregateRating(selected, googleRatings?.[selected.id]);
      if (googleRating) {
        businessSchema.aggregateRating = {
          "@type": "AggregateRating",
          "ratingValue": String(googleRating.rating.toFixed(1)),
          "reviewCount": String(googleRating.count),
          "bestRating": "5",
          "worstRating": "1"
        };
      }
      if (selected.schedule && typeof selected.schedule === "object") {
        // Horario en formato válido de schema.org ("Mo 08:45-23:00"), igual
        // que en api/og.js; el formato anterior con el día en inglés y la
        // hora en 12 h no es válido.
        const hours = scheduleToOpeningHours(selected.schedule);
        if (hours.length > 0) businessSchema.openingHours = hours;
      }
      try {
        // Solo reseñas reales con texto y estrellas: una Review vacía
        // o con 5 inventado es dato falso para Google.
        const realReviews = (reviews || []).filter(r => r?.biz_id === selected.id
          && String(r.text || r.comment || "").trim()
          && Number(r.stars ?? r.rating) > 0);
        if (realReviews.length > 0) {
          businessSchema.review = realReviews.slice(0, 3).map(r => ({
            "@type": "Review",
            "reviewRating": {
              "@type": "Rating",
              "ratingValue": String(r.stars ?? r.rating),
              "bestRating": "5"
            },
            "author": { "@type": "Person", "name": r.user_name || "Usuario CityMap" },
            "reviewBody": r.text || r.comment || "",
            "datePublished": r.created_at ? r.created_at.split("T")[0] : undefined
          }));
        }
      } catch (_) { console.error(_); }
      schemaJson = JSON.stringify(businessSchema);
      
    } else if (selectedEvent?.id) {
      title = `${selectedEvent.title} — Evento en ${cityCapitalized} | CityMap`;
      desc = selectedEvent.description 
        ? selectedEvent.description.slice(0, 155) + (selectedEvent.description.length > 155 ? "…" : "")
        : `No te pierdas ${selectedEvent.title} en ${cityCapitalized}. Fecha, ubicación, precios y todos los detalles en CityMap.`;
      if (selectedEvent.image) image = selectedEvent.image;
       
      canonical = eventUrl(selectedEvent, BASE_URL);
      
      const countryCode = getCountryCode(selectedEvent.city_slug || activeCity, cities).toUpperCase();
      // Igual que en api/og.js: fecha CON hora y oferta con el precio real.
      // Antes se leían date_start/date_end, que no existen en el evento:
      // el JSON-LD del cliente no llevaba startDate ni endDate.
      const evTz = CITY_TZ[String(selectedEvent.city_slug || "").split(",")[0]]
        || CITY_TZ[activeCity] || "America/Mexico_City";
      const evStart = eventStartDate(selectedEvent, evTz);
      const evEnd = eventEndDate(selectedEvent, evTz);
      const evOffer = eventOffer(selectedEvent);
      const eventSchema = {
        "@context": "https://schema.org",
        "@type": "Event",
        "name": selectedEvent.title,
        "startDate": evStart,
        "endDate": evEnd,
        "location": { "@type": "Place", "name": selectedEvent.venue_name || selectedEvent.location || cityCapitalized, "address": { "@type": "PostalAddress", "addressLocality": cityCapitalized, "addressCountry": countryCode } },
        "image": selectedEvent.image ? [selectedEvent.image] : [],
        "description": selectedEvent.description || "",
        "eventStatus": "https://schema.org/EventScheduled",
        "eventAttendanceMode": "https://schema.org/OfflineEventAttendanceMode"
      };
      if (evOffer) eventSchema.offers = evOffer;
      schemaJson = JSON.stringify(eventSchema);
    } else {
      // Rutas de nivel superior con título propio: una categoría activa de
      // otra vista (p. ej. restaurantes) no debe taparles el título.
      const isTopLevelRoute = ["/eventos", "/explorar", "/mapa", "/tours", "/precios", "/negocios", "/revista", "/mis-planes", "/experiencias", "/cuenta", "/about", "/privacy", "/terms"].some(p => location.pathname.startsWith(p));
      if (activeCat && activeCat !== "explorar" && !isTopLevelRoute) {
        // eslint-disable-next-line no-useless-assignment
        let catLabel = activeCat;
        if (CAT_SEO[activeCat]) {
          const catInfo = CAT_SEO[activeCat];
           
          catLabel = catInfo.label;
          title = catInfo.title.replace(/\{city\}/g, cityCapitalized) + " | CityMap";
          desc = catInfo.desc.replace(/\{city\}/g, cityCapitalized);
        } else {
           
          catLabel = activeCat.charAt(0).toUpperCase() + activeCat.slice(1).replace(/-/g, " ");
          title = `Los Mejores ${catLabel} en ${cityCapitalized} — Horarios y Reseñas | CityMap`;
          desc = `Descubre las mejores opciones de ${catLabel.toLowerCase()} en ${cityCapitalized}. Consulta ubicaciones, horarios, detalles y reseñas de la comunidad en CityMap.`;
        }
         
        // La canónica de la categoría lleva su /c/ (INICIO-E6, 4 dic
        // 2026): la URL real es /<ciudad>/c/<categoría> y sin el /c/ la
        // canónica apuntaba a /<ciudad>/<categoría>, que no es una ruta.
        canonical = BASE_URL + buildCityPath(activeCity, cities) + "/c/" + activeCat;
        
        const catBiz = (mapPins || []).filter(b => b.category === activeCat).slice(0, 10);
        const breadcrumbCat = {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          "itemListElement": [
            { "@type": "ListItem", "position": 1, "name": "Inicio", "item": `${BASE_URL}` },
            { "@type": "ListItem", "position": 2, "name": cityCapitalized, "item": `${BASE_URL}${buildCityPath(activeCity, cities)}` },
            { "@type": "ListItem", "position": 3, "name": catLabel, "item": canonical }
          ]
        };
        if (catBiz.length > 0) {
          schemaJson = JSON.stringify({
            "@context": "https://schema.org",
            "@graph": [
              {
                "@type": "ItemList",
                "name": `${catLabel} en ${cityCapitalized}`,
                "numberOfItems": catBiz.length,
                "itemListElement": catBiz.map((b, i) => {
                  const bSlug = b.slug || b.id;
                  const bCity = b.city_slug || activeCity;
                  const bCleaned = bSlug.startsWith(bCity + "-") ? bSlug.slice(bCity.length + 1) : bSlug;
                  return {
                    "@type": "ListItem",
                    "position": i + 1,
                    "name": b.name,
                    "url": `${BASE_URL}${buildCityPath(bCity, cities)}/${bCleaned}`
                  };
                })
              },
              {
                "@type": "BreadcrumbList",
                "itemListElement": [
                  { "@type": "ListItem", "position": 1, "name": "Inicio", "item": `${BASE_URL}` },
                  { "@type": "ListItem", "position": 2, "name": cityCapitalized, "item": `${BASE_URL}${buildCityPath(activeCity, cities)}` },
                  { "@type": "ListItem", "position": 3, "name": catLabel, "item": canonical }
                ]
              }
            ]
          });
        } else {
          schemaJson = JSON.stringify(breadcrumbCat);
        }
      } else if (location.pathname.startsWith("/eventos") || location.pathname.startsWith("/explorar")) {
        title = `Eventos y Conciertos en ${cityCapitalized} — Cartelera Actualizada | CityMap`;
        desc = `Descubre los próximos eventos, conciertos, festivales y actividades en ${cityCapitalized}. Fechas, precios y ubicaciones en CityMap.`;
         
        canonical = activeCity ? `${BASE_URL}/eventos/${activeCity}` : `${BASE_URL}/eventos`;
      } else if (location.pathname.startsWith("/mapa")) {
        title = `Descubre el Mapa de ${cityCapitalized} — Restaurantes, Eventos y Lugares | CityMap`;
        desc = `Explora el mapa interactivo de ${cityCapitalized}. Encuentra los mejores restaurantes, cafés, eventos y negocios locales cerca de ti con horarios y reseñas.`;
         
        canonical = `${BASE_URL}/mapa`;
      } else if (location.pathname.startsWith("/tours")) {
        title = `Tours y actividades por ciudad — Reserva tu experiencia | CityMap`;
        desc = `Descubre tours y experiencias en todas las ciudades: recorridos, gastronomía, naturaleza y cultura con reserva en línea en CityMap.`;

        canonical = `${BASE_URL}/tours`;
      } else if (location.pathname.startsWith("/precios")) {
        title = `Precios y planes para tu negocio | CityMap`;
        desc = `Planes Presencia, Ventas y Fideliza para que tu negocio destaque en CityMap: más visibilidad, más llamadas y más clientes.`;

        canonical = `${BASE_URL}/precios`;
      } else if (location.pathname.startsWith("/negocios")) {
        title = `CityMap para negocios — Publica tu negocio gratis | CityMap`;
        desc = `Pon tu negocio en el mapa y en Google, donde la gente ya busca. Sin anuncios y sin comisiones.`;

        canonical = `${BASE_URL}/negocios`;
      } else if (location.pathname.startsWith("/mis-planes") || location.pathname.startsWith("/experiencias") || location.pathname.startsWith("/revista")) {
        const hasCity = Boolean(activeCity && !location.pathname.endsWith("/todas"));
        title = hasCity 
          ? `Revista CityMap ${cityCapitalized} — Historias, Recomendaciones y Notas Locales` 
          : `Revista CityMap — Historias, Guías y Recomendaciones Locales`;
        desc = hasCity
          ? `Historias, recomendaciones y notas locales de ${cityCapitalized}. Descubre guías exclusivas, eventos, lugares imperdibles y artículos en la Revista CityMap.`
          : `Historias, recomendaciones y notas locales de tu ciudad. Guías exclusivas, reportajes y artículos en la Revista CityMap.`;
         
        // Artículo de la Revista (/revista/:ciudad/:slug): su canónica es
        // el artículo, no la sección (og.js y el sitemap usan la misma
        // URL con el slug de base). El JSON-LD del artículo lo pone
        // ExperienceViewer; aquí no se emite el de CollectionPage.
        const revistaParts = location.pathname.split('/').filter(Boolean);
        const isArticle = location.pathname.startsWith("/revista") && revistaParts.length >= 3;
        canonical = isArticle
          ? `${BASE_URL}/${revistaParts.join('/')}`
          : `${BASE_URL}/revista/${activeCity || ""}`;
        if (!isArticle) {
        schemaJson = JSON.stringify({
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "CollectionPage",
              "name": title,
              "description": desc,
              "url": canonical,
              "publisher": {
                "@type": "Organization",
                "name": "CityMap",
                "url": BASE_URL,
                "logo": { "@type": "ImageObject", "url": `${BASE_URL}/citymap.mx.png` }
              }
            },
            {
              "@type": "BreadcrumbList",
              "itemListElement": [
                { "@type": "ListItem", "position": 1, "name": "Inicio", "item": `${BASE_URL}` },
                { "@type": "ListItem", "position": 2, "name": "Revista", "item": `${BASE_URL}/revista` },
                ...(hasCity ? [{ "@type": "ListItem", "position": 3, "name": cityCapitalized, "item": canonical }] : [])
              ]
            }
          ]
        });
        }
      } else if (location.pathname.startsWith("/cuenta")) {
        title = `Mi Cuenta — CityMap`;
        desc = `Gestiona tu perfil, favoritos y reseñas en CityMap.`;
         
        canonical = `${BASE_URL}/cuenta`;
      } else if (location.pathname.startsWith("/about")) {
        title = `Acerca de Nosotros — CityMap`;
        desc = `Conoce más sobre CityMap, la plataforma digital para descubrir restaurantes, cafés, eventos y los mejores negocios locales en tu ciudad.`;
         
        canonical = `${BASE_URL}/about`;
      } else if (location.pathname.startsWith("/privacy")) {
        title = `Política de Privacidad — CityMap`;
        desc = `Consulta los términos de nuestra política de privacidad, la protección de tus datos personales y el uso de cookies en CityMap.`;
         
        canonical = `${BASE_URL}/privacy`;
      } else if (location.pathname.startsWith("/terms")) {
        title = `Términos y Condiciones — CityMap`;
        desc = `Lee los términos y condiciones generales de uso que regulan la navegación y servicios de la plataforma CityMap.`;
         
        canonical = `${BASE_URL}/terms`;
      } else {
         
        canonical = isGenericRoot ? BASE_URL + "/" : BASE_URL + buildCityPath(seoCity, cities);

        if (isGenericRoot) {
          // Homepage root — describe the platform, not just the current city
          schemaJson = JSON.stringify({
            "@context": "https://schema.org",
            "@graph": [
              {
                "@type": "WebSite",
                "name": "CityMap",
                "url": `${BASE_URL}/`,
                "description": desc
              },
              {
                "@type": "Organization",
                "name": "CityMap",
                "url": `${BASE_URL}/`,
                "logo": `${BASE_URL}/citymap.mx.png`,
                "sameAs": ["https://citymap.mx", "https://citymap.world"],
                "description": "Descubre dónde comer, qué hacer y qué está pasando en múltiples ciudades. Explora experiencias locales y organiza tu próximo plan con CityMap."
              },
              // La app en los datos estructurados: mismo nodo que en
              // index.html y api/og.js (una sola fuente de verdad).
              softwareApplicationSchema(BASE_URL)
            ]
          });
        } else {
          schemaJson = JSON.stringify({
            "@context": "https://schema.org",
            "@graph": [
              {
                "@type": "WebSite",
                "name": "CityMap",
                "url": `${BASE_URL}/`,
                "description": desc
              },
              {
                "@type": "BreadcrumbList",
                "itemListElement": [
                  { "@type": "ListItem", "position": 1, "name": "Inicio", "item": `${BASE_URL}` },
                  ...(activeCity ? [{ "@type": "ListItem", "position": 2, "name": cityCapitalized, "item": `${BASE_URL}${buildCityPath(activeCity, cities)}` }] : [])
                ]
              }
            ]
          });
        }
      }
    }

    document.title = title;
    const setMeta = (selector, content) => {
      let el = document.querySelector(selector);
      if (el) el.setAttribute("content", content);
    };
    
    setMeta('meta[name="description"]', desc);
    setMeta('meta[property="og:title"]', title);
    setMeta('meta[property="og:description"]', desc);
    setMeta('meta[property="og:image"]', image);
    setMeta('meta[property="og:url"]', canonical);
    setMeta('meta[name="twitter:title"]', title);
    setMeta('meta[name="twitter:description"]', desc);
    setMeta('meta[name="twitter:image"]', image);
    
    let canonicalEl = document.querySelector('link[rel="canonical"]');
    if (!canonicalEl) {
      canonicalEl = document.createElement("link");
      canonicalEl.setAttribute("rel", "canonical");
      document.head.appendChild(canonicalEl);
    }
    canonicalEl.setAttribute("href", canonical);

    // hreflang recíproco con el que sirve og.js a los bots (misma
    // fuente: hreflangAlternates en seoRoutes.js). Se reemplaza el
    // conjunto entero en cada ruta para que no queden alternas de la
    // página anterior (p. ej. el cluster de la portada de index.html
    // al entrar a una ciudad).
    document.querySelectorAll('link[rel="alternate"][hreflang]').forEach(el => el.remove());
    for (const { hreflang, href } of hreflangAlternates(canonical)) {
      const altEl = document.createElement("link");
      altEl.setAttribute("rel", "alternate");
      altEl.setAttribute("hreflang", hreflang);
      altEl.setAttribute("href", href);
      document.head.appendChild(altEl);
    }

    let script = document.getElementById("json-ld-schema");
    if (schemaJson) {
      if (!script) { 
        script = document.createElement("script"); 
        script.id = "json-ld-schema"; 
        script.type = "application/ld+json"; 
        document.head.appendChild(script); 
      }
      script.innerText = schemaJson;
    } else {
      if (script) {
        script.remove();
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, selectedEvent, city, location.pathname, activeCat, activeCity, mapPins, cities, googleRatings]);
}
