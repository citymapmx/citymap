import { useState, useEffect, useRef } from "react";
import { Helmet } from "react-helmet-async";
import Icon from "./ui/Icon.jsx";
import { useUIStore } from "../store/useUIStore.js";
import { useDataStore } from "../store/useDataStore.js";
import { getCountryCode } from "../lib/domain.js";
import CompactCard from "./cards/CompactCard.jsx";
import DestacadoCard from "./cards/DestacadoCard.jsx";
import FeaturedCard from "./cards/FeaturedCard.jsx";
import LoyaltyCard from "./loyalty/LoyaltyCard.jsx";
import { getBusinessPricing, buildBusinessPlans } from "../lib/businessPlans.js";
import { comparePlanFeatures, effectivePlanFeatures } from "../lib/crearNegocio.js";
import { NEGOCIOS_STATS_FALLBACK, fetchNegociosStats } from "../lib/negociosStats.js";
import { EJEMPLO_POR_PLAN, YA_ESTAN_EN_CITYMAP } from "../lib/negociosEjemplos.js";
import { useCountUp } from "../hooks/useCountUp.js";
import { useInViewport } from "../hooks/useInViewport.js";
import { useTranslation } from "../hooks/useTranslation.js";
import { Reveal } from "./ui/Reveal.jsx";
import { safeAreaTop } from "../lib/safeArea.js";
import { sb } from "../lib/supabase.js";

// Cifra con conteo animado: sube de 0 a su valor cuando la sección entra en
// pantalla (una sola vez). Antes de eso muestra el valor tal cual.
function StatNumber({ value, active }) {
  const display = useCountUp(value, active);
  return <>{display.toLocaleString("es-MX")}</>;
}



// Visitas desde Google: cifras REALES de Search Console (captura de
// Jonathan del 15 nov 2026, últimos 28 días) del sitio COMPLETO, no por
// negocio y no inventadas. Para actualizarlas, cambiar solo los valores
// de aquí: el texto, las cifras grandes y los ejemplos se arman solos.
// impressionsThousands es el número en miles: 121 = "121 mil" (es) /
// "121K" (en). Ejemplos: clics por página en esos 28 días.
const GOOGLE_SEARCH_CONSOLE = {
  clicks: 533,
  impressionsThousands: 121,
  examples: { formentera: 27, campomar: 15, akami: 14 },
};

// Tarjeta de lealtad REAL de SSAM (verificada por PostgREST 15 nov 2026,
// loyalty_cards id 3ad296db-7216-4b45-a058-046c92daf413, activa): 5 sellos,
// «1 ramén y bebida gratis», degradado azul. Es la que se muestra como
// ejemplo en la vista previa de Fideliza, con el MISMO componente que
// ven los clientes (LoyaltyCard), solo la tarjeta y sin fondo/modal/QR/
// botones de wallet.
const SSAM_LOYALTY_CARD = {
  type: 'stamps|star',
  bg_color: 'linear-gradient(135deg, #1E3A8A, #0891B2)',
  text_color: '#FFFFFF',
  primary_color: '#ffffff',
  stamps_required: 5,
  reward_text: '1 ramén y bebida gratis',
  logo_url: 'https://dpkjxhjkzdlkvyotoeai.supabase.co/storage/v1/object/public/media/cityguide/1791990555541_jdbn9u.jpg',
};

// Mezcla una lista en orden aleatorio (Fisher-Yates); no muta la original.
function shuffleList(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Página /negocios: CityMap para negocios. Mismo lenguaje visual que la
// antigua página de planes (encabezado sticky con blur, maxWidth 1140,
// tarjetas con borde y radio grande, claro/oscuro) y los mismos datos de
// planes del módulo compartido src/lib/businessPlans.js.
export default function BusinessLanding({ T, dark, navigate, user, myBizList, onBusinessTap, onAddBiz, onStartPaidPlan, setShowAuth }) {
  const { t, lang } = useTranslation();
  const activeCity = useUIStore(s => s.activeCity);
  const cities = useDataStore(s => s.cities);
  const countryCode = getCountryCode(activeCity, cities);
  const pricing = getBusinessPricing(countryCode);
  const plans = buildBusinessPlans(t, pricing, dark);
  const [billing, setBilling] = useState("monthly"); // "monthly" | "annual"
  useEffect(() => { window.scrollTo(0, 0); }, []);

  // Carrusel «Ya están» (16 nov 2026, Jonathan, opción B): 2 negocios a la
  // vez en el celular y 4 en escritorio, con deslizamiento suave y orden
  // aleatorio. Al terminar la vuelta se revuelve el orden y empieza de
  // nuevo. El avance automático se pausa con el cursor encima, con la
  // pestaña oculta o si el usuario prefiere menos movimiento.
  const [yaEstanPerView, setYaEstanPerView] = useState(2);
  const [yaEstanOrder, setYaEstanOrder] = useState(() => shuffleList(YA_ESTAN_EN_CITYMAP));
  const [yaEstanPage, setYaEstanPage] = useState(0);
  const [yaEstanInstant, setYaEstanInstant] = useState(false);
  const [yaEstanPaused, setYaEstanPaused] = useState(false);
  const yaEstanTouchX = useRef(0);
  const yaEstanResumeTimer = useRef(null);
  // Pausa el avance automático en cuanto el usuario toca el carrusel
  // (16 nov 2026): sin esto la tarjeta se mueve bajo el dedo y el toque
  // cae en otro negocio. Se reanuda 6 s después de la última interacción.
  const yaEstanPause = () => {
    if (yaEstanResumeTimer.current) { clearTimeout(yaEstanResumeTimer.current); yaEstanResumeTimer.current = null; }
    setYaEstanPaused(true);
  };
  const yaEstanScheduleResume = () => {
    if (yaEstanResumeTimer.current) clearTimeout(yaEstanResumeTimer.current);
    yaEstanResumeTimer.current = setTimeout(() => setYaEstanPaused(false), 6000);
  };
  useEffect(() => () => { if (yaEstanResumeTimer.current) clearTimeout(yaEstanResumeTimer.current); }, []);
  const yaEstanPages = Math.max(1, Math.ceil(yaEstanOrder.length / yaEstanPerView));
  const yaEstanChunks = [];
  for (let i = 0; i < yaEstanOrder.length; i += yaEstanPerView) yaEstanChunks.push(yaEstanOrder.slice(i, i + yaEstanPerView));
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(min-width: 900px)');
    const apply = () => setYaEstanPerView(mq.matches ? 4 : 2);
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, []);
  useEffect(() => {
    setYaEstanPage((p) => Math.min(p, yaEstanPages - 1));
  }, [yaEstanPages]);
  useEffect(() => {
    if (!yaEstanInstant) return undefined;
    const id = setTimeout(() => setYaEstanInstant(false), 60);
    return () => clearTimeout(id);
  }, [yaEstanInstant]);
  // Pausa fuera de pantalla (13 dic 2026, auditoría de animaciones):
  // el carrusel avanzaba cada 4 s aunque la sección no se viera.
  const [yaEstanRef, yaEstanInView] = useInViewport();
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    if (yaEstanPaused || !yaEstanInView) return undefined;
    const id = setInterval(() => {
      if (document.hidden) return;
      if (yaEstanPage + 1 >= yaEstanPages) {
        setYaEstanOrder(shuffleList(YA_ESTAN_EN_CITYMAP));
        setYaEstanInstant(true);
        setYaEstanPage(0);
      } else {
        setYaEstanPage(yaEstanPage + 1);
      }
    }, 4000);
    return () => clearInterval(id);
  }, [yaEstanPaused, yaEstanPages, yaEstanPage, yaEstanInView]);
  const yaEstanGoTo = (pi) => {
    // Cambio manual (puntos o deslizamiento): pausar el avance automático
    // y reanudarlo 6 s después, para que no se mueva justo tras el toque.
    yaEstanPause();
    yaEstanScheduleResume();
    if (pi >= yaEstanPages) {
      setYaEstanOrder(shuffleList(YA_ESTAN_EN_CITYMAP));
      setYaEstanInstant(true);
      setYaEstanPage(0);
    } else {
      setYaEstanPage(((pi % yaEstanPages) + yaEstanPages) % yaEstanPages);
    }
  };

  // Cifras en vivo: se calculan de la base en cada visita (sin caché) y
  // mientras cargan se muestran los valores fijos de antes como reserva.
  const [liveStats, setLiveStats] = useState(NEGOCIOS_STATS_FALLBACK);
  useEffect(() => {
    let cancelled = false;
    fetchNegociosStats().then((s) => { if (!cancelled) setLiveStats(s); });
    return () => { cancelled = true; };
  }, []);

  // La animación de conteo arranca cuando las cifras entran en pantalla.
  const statsRef = useRef(null);
  const [statsInView, setStatsInView] = useState(false);
  useEffect(() => {
    const el = statsRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") { setStatsInView(true); return; }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setStatsInView(true);
        io.disconnect();
      }
    }, { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Map the 'plan' DB field to the plan key used here (igual que la antigua página de planes)
  // DB values: free, pro, elite, fideliza, premium (premium = elite),
  // destacado (destacado = pro). 'fideliza' es clave propia desde
  // 15 nov 2026: sin este caso caería a 'free'.
  const rawPlan = myBizList?.[0]?.plan || "free";
  const biz = myBizList?.[0];
  // Cancelar la suscripción (PLAN-E2, 9 dic 2026): el botón vive bajo
  // «Tu plan actual», solo cuando el negocio tiene suscripción en Stripe
  // (los planes puestos a mano en el admin no tienen nada que cancelar).
  const [cancelState, setCancelState] = useState({ status: "idle" }); // idle | busy | done | error
  const cancelSubscription = async () => {
    if (!biz?.stripe_subscription_id || cancelState.status === "busy") return;
    if (!window.confirm(t("cuenta_cancelar_confirm", "¿Cancelar tu suscripción? Tu plan sigue activo hasta el final del periodo pagado y después tu negocio baja al plan Gratuito."))) return;
    setCancelState({ status: "busy" });
    try {
      const apiUrl = window.location.origin.includes('localhost') || window.location.origin.includes('capacitor')
        ? 'https://citymap.mx/api/stripe-checkout'
        : '/api/stripe-checkout';
      const res = await fetch(apiUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${sb._token || localStorage.getItem("cg_t") || ""}`,
        },
        // La cancelación vive en el endpoint del checkout (mismo
        // endpoint, acción distinta) para no superar el límite de 12
        // funciones serverless del plan Hobby de Vercel.
        body: JSON.stringify({ action: "cancel", biz_id: biz.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error al cancelar");
      const end = data.current_period_end ? new Date(data.current_period_end * 1000) : null;
      setCancelState({ status: "done", end });
      // Recargar para que plan_status ('canceling') se vea al instante.
      await useDataStore.getState().loadMyBiz(user?.id);
    } catch (e) {
      console.error(e);
      setCancelState({ status: "error", message: e.message });
    }
  };
  const currentPlanKey = rawPlan === "premium" ? "elite" : ["pro", "destacado"].includes(rawPlan) ? "pro" : rawPlan === "elite" ? "elite" : rawPlan === "fideliza" ? "fideliza" : "free";
  const isCurrent = p => Boolean(myBizList?.length) && p.key === currentPlanKey;

  const scrollToPlans = () => { document.getElementById("planes")?.scrollIntoView({ behavior: "smooth" }); };

  const accent = dark ? '#70ADFF' : '#0066CC';
  const surface = dark ? '#202023' : '#FFFFFF';
  const pageBg = dark ? '#161617' : '#F5F5F7';
  const ink = dark ? '#F5F5F7' : '#1D1D1F';
  const muted = dark ? '#ABABB1' : '#6E6E73';
  const line = dark ? '#353538' : '#E5E5E8';

  const stats = [
    { value: liveStats.businesses, label: t("negocios_stat_negocios", "negocios publicados") },
    { value: liveStats.cities, label: t("negocios_stat_ciudades", "ciudades") },
    { value: liveStats.events, label: t("negocios_stat_eventos", "eventos vigentes") },
    { value: liveStats.tours, label: t("negocios_stat_tours", "tours y guías") },
  ];
  // "121 mil" en español, "121K" en inglés (ver GOOGLE_SEARCH_CONSOLE).
  const impressionsDisplay = lang === "en"
    ? `${GOOGLE_SEARCH_CONSOLE.impressionsThousands}K`
    : `${GOOGLE_SEARCH_CONSOLE.impressionsThousands} mil`;
  const benefits = [
    { icon: "pin", title: t("negocios_ben_mapa_titulo", "Te encuentran en el mapa"), text: t("negocios_ben_mapa_texto", "Tu negocio aparece con su pin en el mapa de tu ciudad, junto a los lugares, restaurantes y eventos que la gente ya busca. Los planes de pago muestran tu logotipo directo en el mapa.") },
    { icon: "globe", title: t("negocios_ben_google_titulo", "Te encuentran en Google"), text: t("negocios_ben_google_texto", "Tu página queda indexada y aparece en las búsquedas de Google. Con el plan Presencia, tu posicionamiento mejora; con el plan Ventas, hasta tu menú interactivo aparece en Google.") },
    { icon: "whatsapp", title: t("negocios_ben_whatsapp_titulo", "Pedidos por WhatsApp, sin comisiones"), text: t("negocios_ben_whatsapp_texto", "Tus clientes ven tu menú, arman su pedido y te lo mandan por WhatsApp. CityMap no cobra comisión por tus ventas: el pago es directo entre tu cliente y tú.") },
    { icon: "menu", title: t("negocios_ben_menu_titulo", "Un menú digital que vende solo"), text: t("negocios_ben_menu_texto", "Con el plan Ventas, tu menú es interactivo: fotos, precios, opciones y carrito. Tus clientes piden desde el celular sin llamarte. Con el plan Presencia, tienes tu menú en QR para ponerlo en las mesas del local.") },
    { icon: "calendar", title: t("negocios_ben_eventos_titulo", "Tus eventos y promociones llegan a la gente"), text: t("negocios_ben_eventos_texto", "Con el plan Fideliza, publicas tus eventos y reservas, lanzas cupones y creas tarjetas de lealtad para que tus clientes regresen.") },
    { icon: "bar_chart", title: t("negocios_ben_datos_titulo", "Sabes qué está funcionando"), text: t("negocios_ben_datos_texto", "Desde tu panel ves tus visitas y tus pedidos, y con el plan Fideliza tienes estadísticas avanzadas y soporte prioritario.") },
  ];
  const steps = [
    { n: "1", title: t("negocios_paso1_titulo", "Crea tu perfil gratis"), text: t("negocios_paso1_texto", "Te registras y publicas tu negocio en minutos: nombre, fotos, horarios y contacto.") },
    { n: "2", title: t("negocios_paso2_titulo", "Completa tu información"), text: t("negocios_paso2_texto", "Sube tu portada, tu galería y tu menú. Entre más completo, más te encuentran.") },
    { n: "3", title: t("negocios_paso3_titulo", "Te encuentran y te escriben"), text: t("negocios_paso3_texto", "Tu negocio aparece en el mapa, en el buscador, en la guía de tu ciudad y en Google. Los clientes te escriben directo por WhatsApp.") },
  ];
  const faqs = [
    [t("negocios_faq1_q", "¿Cuánto cuesta empezar?"), t("negocios_faq1_a", "Nada. Crear tu perfil y publicar tu negocio es gratis. Solo pagas si quieres uno de los planes: Presencia, Ventas o Fideliza.")],
    [t("negocios_faq2_q", "¿Necesito pagar para aparecer en CityMap?"), t("negocios_faq2_a", "No. Con el plan gratuito tu negocio ya tiene su página pública, con teléfono, dirección, horarios y portada.")],
    [t("negocios_faq3_q", "¿CityMap cobra comisión por mis ventas?"), t("negocios_faq3_a", "No. Los pedidos te llegan por WhatsApp y el pago es directo entre tu cliente y tú.")],
    [t("negocios_faq4_q", "¿Puedo probar los planes de pago gratis?"), t("negocios_faq4_a", "Sí. Los tres planes de pago tienen 7 días de prueba gratis, en pago mensual y anual, sin compromiso.")],
    [t("negocios_faq5_q", "¿En qué ciudades está CityMap?"), t("negocios_faq5_a", "En ${count} ciudades, entre ellas Guadalajara, Zapopan, Tlaquepaque, Tepic, Puerto Vallarta, Ciudad de México, Mérida, Monterrey, Cancún y Playa del Carmen.", { count: liveStats.cities })],
    [t("negocios_faq6_q", "¿Qué necesito para registrar mi negocio?"), t("negocios_faq6_a", "Solo tu información básica: nombre, fotos, horarios y un teléfono o WhatsApp para que te contacten.")],
  ];

  const priceNote = p => {
    if (p.key === "free") return t("cuenta_sin_costo", "Sin costo de suscripción.");
    // La prueba de 7 días existe en mensual Y en anual (15 nov 2026):
    // en anual, después de la prueba se cobra el año completo.
    if (billing === "annual") return t("negocios_prueba_gratis_anual", "Pruébalo 7 días gratis. Después se cobra el importe completo del año.");
    return t("negocios_prueba_gratis", "Pruébalo 7 días gratis.");
  };
  const planButton = p => {
    if (p.key === "free") {
      return { disabled: Boolean(myBizList?.length), label: myBizList?.length ? t("cuenta_incluido_sin_costo", "Incluido sin costo") : t("cuenta_crear_perfil_gratis", "Crear perfil gratis"), onClick: () => onAddBiz?.() };
    }
    if (isCurrent(p)) {
      return { disabled: true, label: t("cuenta_tu_plan_actual", "Tu plan actual"), onClick: undefined };
    }
    // Los tres planes de pago tienen 7 días de prueba gratis en mensual
    // Y en anual (15 nov 2026): el botón es el mismo en las dos
    // modalidades y el servidor aplica la prueba en el checkout.
    return { disabled: false, label: t("negocios_cta_probar", "Probar 7 días gratis"), onClick: () => onStartPaidPlan?.({ key: p.key }, billing) };
  };

  return (
    <div className="business-landing" style={{ minHeight: '100vh', background: pageBg, color: ink, fontFamily: 'inherit', letterSpacing: 0, '--plans-accent': accent, '--plans-line': line, '--plans-surface': surface, '--plans-shadow': dark ? '0 10px 28px rgba(0,0,0,0.40)' : '0 10px 28px rgba(15,26,20,0.08)', '--plans-shadow-pro': dark ? '0 16px 40px rgba(112,173,255,0.25)' : '0 16px 40px rgba(0,102,204,0.18)', '--plans-accent-fideliza': dark ? '#A78BFA' : '#6D28D9', '--plans-shadow-fideliza': dark ? '0 16px 40px rgba(167,139,250,0.25)' : '0 16px 40px rgba(109,40,217,0.18)' }}>
      <Helmet>
        <title>{`${t("negocios_h1", "Haz que más personas encuentren tu negocio.")} | CityMap`}</title>
        <meta name="description" content={t("negocios_sub", "Pon tu negocio en el mapa y en Google, donde la gente ya busca. Sin anuncios y sin comisiones.")} />
        <link rel="canonical" href="https://citymap.mx/negocios" />
      </Helmet>
      <style>{`
        .business-landing * {box-sizing:border-box}
        .business-landing button {font-family:inherit}
        .business-landing button:focus-visible,.business-landing summary:focus-visible {outline:3px solid var(--plans-accent);outline-offset:4px}
        /* Ancho bloqueado (16 nov 2026, Jonathan): los planes van en UNA
        sola columna y con el ancho fijo, como en el celular. En escritorio
        la cuadrícula de 4 columnas dejaba cada tarjeta tan angosta que los
        nombres se cortaban («Four Seaso…», «SSAM Comi…») y todo se veía
        deforme. Con una columna las tarjetas quedan a lo ancho del
        teléfono y los nombres caben enteros; de paso, al no estirarse
        todas a la altura de Fideliza, ya no quedan los huecos vacíos de
        Gratuito y Presencia. */
        .business-landing .plans-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;max-width:560px;margin-left:auto;margin-right:auto}
        .business-landing .plans-card{display:flex;flex-direction:column;padding:28px 24px 24px;border:1px solid var(--plans-line);border-radius:28px;background:var(--plans-surface);min-width:0;box-shadow:var(--plans-shadow)}
        .business-landing .plans-card[data-plan="pro"]{order:1;border-color:var(--plans-accent);box-shadow:var(--plans-shadow-pro)}
        .business-landing .plans-card[data-plan="free"]{order:0}
        .business-landing .plans-card[data-plan="elite"]{order:2}
        .business-landing .plans-card[data-plan="fideliza"]{order:3;border-color:var(--plans-accent-fideliza);box-shadow:var(--plans-shadow-fideliza)}
        .business-landing .plans-action{width:100%;min-height:48px;border-radius:999px;font-size:15px;font-weight:600;cursor:pointer;margin-top:20px}
        .business-landing .plans-action:disabled{cursor:default;opacity:.65}
        .business-landing .plans-feature{display:flex;gap:10px;align-items:flex-start;font-size:14px;line-height:1.5}
        .business-landing .plans-features{flex:1;display:flex;flex-direction:column;gap:12px;padding-top:22px;margin-top:22px;border-top:1px solid var(--plans-line)}
        .business-landing .stat-card{box-shadow:var(--plans-shadow)}
        .business-landing .ya-estan-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
        .business-landing .ya-estan-viewport{overflow:hidden}
        .business-landing .ya-estan-track{display:flex;transition:transform .5s ease}
        .business-landing .ya-estan-card{display:block;background:var(--plans-surface);border:1px solid var(--plans-line);border-radius:24px;overflow:hidden;text-decoration:none;color:inherit;box-shadow:var(--plans-shadow)}
        .business-landing .ya-estan-name{font-size:15px;font-weight:700;line-height:1.3;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
        .business-landing .reveal{opacity:0;transform:translateY(14px);transition:opacity .55s cubic-bezier(.390,.575,.565,1),transform .55s cubic-bezier(.390,.575,.565,1)}
        .business-landing .reveal.is-visible{opacity:1;transform:translateY(0)}
        @media(prefers-reduced-motion:reduce){.business-landing .reveal{opacity:1;transform:none}}
        @media(prefers-reduced-motion:reduce){.business-landing .ya-estan-track{transition:none}}
        .plans-faq summary{cursor:pointer;list-style:none;display:flex;justify-content:space-between;gap:16px;font-size:15px;font-weight:600;line-height:1.5}
        .plans-faq summary::after{content:'+';font-size:20px;font-weight:400}
        .plans-faq[open] summary::after{content:'−'}
        @media(min-width:900px){.business-landing .plans-card[data-plan="free"]{order:0}.business-landing .plans-card[data-plan="pro"]{order:1}.business-landing .plans-card[data-plan="elite"]{order:2}.business-landing .plans-card[data-plan="fideliza"]{order:3}.business-landing .ya-estan-grid{grid-template-columns:repeat(4,minmax(0,1fr));gap:16px}}
        @media(prefers-reduced-motion:reduce){.business-landing *{scroll-behavior:auto!important;transition:none!important}}
      `}</style>
      <header style={{ position: 'sticky', top: 0, zIndex: 10, background: dark ? 'rgba(22,22,23,.92)' : 'rgba(245,245,247,.92)', /* sin backdropFilter: con alfa 0.92 el blur ni se percibe y re-desenfocaba al hacer scroll (auditoría de desperdicio, 11 dic 2026) */ borderBottom: `1px solid ${line}` }}>
        <div style={{ maxWidth: 1140, margin: 'auto', padding: `${safeAreaTop(12)} 20px 12px`, display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 62 }}>
          <img src="/logo-brand.png" alt="CityMap" width={87} height={26} style={{ height: 26, width: 'auto', objectFit: 'contain', filter: dark ? undefined : 'brightness(0)' }} />
        </div>
      </header>
      <main style={{ maxWidth: 1140, margin: '0 auto', padding: '0 20px 64px' }}>
        <section style={{ textAlign: 'center', padding: '48px 0 24px', maxWidth: 680, margin: 'auto' }}>
          <Reveal><p style={{ fontSize: 12, fontWeight: 600, letterSpacing: '.06em', color: muted, margin: '0 0 12px', textTransform: 'uppercase' }}>{t("negocios_eyebrow", "CityMap para negocios")}</p></Reveal>
          <Reveal delay={90}><h1 style={{ fontFamily: 'var(--heading)', fontSize: 'clamp(30px,5vw,44px)', fontWeight: 700, lineHeight: 1.08, letterSpacing: '-.045em', margin: '0 auto 16px', maxWidth: 620 }}>{t("negocios_h1", "Haz que más personas encuentren tu negocio.")}</h1></Reveal>
          <Reveal delay={180}><p style={{ fontSize: 16, lineHeight: 1.55, color: muted, margin: '0 auto 24px', maxWidth: 560 }}>{t("negocios_sub", "Pon tu negocio en el mapa y en Google, donde la gente ya busca. Sin anuncios y sin comisiones.")}</p></Reveal>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 12 }}>
            <button onClick={() => onAddBiz?.()} style={{ minHeight: 48, padding: '12px 24px', border: 0, borderRadius: 999, background: accent, color: dark ? '#101827' : '#FFFFFF', fontSize: 15, fontWeight: 600, cursor: 'pointer' }}>{t("cuenta_crear_perfil_gratis", "Crear perfil gratis")}</button>
            <button onClick={scrollToPlans} style={{ minHeight: 48, padding: '12px 24px', border: `1px solid ${line}`, borderRadius: 999, background: 'transparent', color: ink, fontSize: 15, fontWeight: 600, cursor: 'pointer' }}>{t("ver_planes", "Ver planes")}</button>
          </div>
        </section>
        <section ref={statsRef} aria-label={t("negocios_eyebrow", "CityMap para negocios")} style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 12, maxWidth: 720, margin: '24px auto 0' }}>
          {stats.map(s => (
            <div className="stat-card" key={s.label} style={{ textAlign: 'center', padding: '22px 12px', background: surface, border: `1px solid ${line}`, borderRadius: 24 }}>
              <div style={{ fontSize: 34, fontWeight: 800, lineHeight: 1.1, letterSpacing: '-.04em', fontVariantNumeric: 'tabular-nums', color: accent }}><StatNumber value={s.value} active={statsInView} /></div>
              <div style={{ fontSize: 13, lineHeight: 1.4, color: muted, marginTop: 4 }}>{s.label}</div>
            </div>
          ))}
        </section>
        {/* Tu negocio ya aparece en Google: prueba con cifras reales de
        Search Console (ver GOOGLE_SEARCH_CONSOLE arriba). Va justo después
        de las cifras en vivo y antes de los planes. Mismo lenguaje visual
        que las cifras: tarjetas con radio 24 y número grande en acento. */}
        <section style={{ marginTop: 64 }}>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 16 }}>
            <img src="/googlelogo.svg" alt="Google" style={{ width: 32, height: 32, objectFit: 'contain' }} />
          </div>
          <Reveal><h2 style={{ fontFamily: 'inherit', fontSize: 26, fontWeight: 600, letterSpacing: '-.035em', textAlign: 'center', margin: '0 0 8px' }}>{t("negocios_google_titulo", "Tu negocio ya aparece en Google")}</h2></Reveal>
          <Reveal delay={90}><p style={{ fontSize: 15, lineHeight: 1.55, color: muted, textAlign: 'center', margin: '0 auto 28px', maxWidth: 560 }}>{t("negocios_google_texto", "Los negocios de CityMap reciben visitas reales desde el buscador: ${clicks} clics y ${impressions} impresiones en los últimos 28 días. Sin pagar anuncios, la gente ya llega a tu menú y a tu perfil desde Google.", { clicks: GOOGLE_SEARCH_CONSOLE.clicks, impressions: impressionsDisplay })}</p></Reveal>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 12, maxWidth: 720, margin: '0 auto' }}>
            <div className="stat-card" style={{ textAlign: 'center', padding: '22px 12px', background: surface, border: `1px solid ${line}`, borderRadius: 24 }}>
              <div style={{ fontSize: 34, fontWeight: 800, lineHeight: 1.1, letterSpacing: '-.04em', fontVariantNumeric: 'tabular-nums', color: accent }}>{GOOGLE_SEARCH_CONSOLE.clicks}</div>
              <div style={{ fontSize: 13, lineHeight: 1.4, color: muted, marginTop: 4 }}>{t("negocios_google_clics", "clics")}</div>
              <div style={{ fontSize: 12, lineHeight: 1.4, color: muted, marginTop: 2 }}>{t("negocios_google_periodo", "últimos 28 días")}</div>
            </div>
            <div className="stat-card" style={{ textAlign: 'center', padding: '22px 12px', background: surface, border: `1px solid ${line}`, borderRadius: 24 }}>
              <div style={{ fontSize: 34, fontWeight: 800, lineHeight: 1.1, letterSpacing: '-.04em', fontVariantNumeric: 'tabular-nums', color: accent }}>{impressionsDisplay}</div>
              <div style={{ fontSize: 13, lineHeight: 1.4, color: muted, marginTop: 4 }}>{t("negocios_google_impresiones", "impresiones")}</div>
              <div style={{ fontSize: 12, lineHeight: 1.4, color: muted, marginTop: 2 }}>{t("negocios_google_periodo", "últimos 28 días")}</div>
            </div>
          </div>
          <Reveal><p style={{ fontSize: 14, lineHeight: 1.6, color: muted, textAlign: 'center', margin: '20px auto 0', maxWidth: 560 }}>{t("negocios_google_ejemplos", "El menú de Formentera recibió ${formentera} visitas desde Google; Campomar, ${campomar}; y Akami Sushi, ${akami}.", { formentera: GOOGLE_SEARCH_CONSOLE.examples.formentera, campomar: GOOGLE_SEARCH_CONSOLE.examples.campomar, akami: GOOGLE_SEARCH_CONSOLE.examples.akami })}</p></Reveal>
          <Reveal delay={90}><p style={{ fontSize: 13, lineHeight: 1.5, color: muted, textAlign: 'center', margin: '12px auto 0', maxWidth: 560 }}>{t("negocios_google_solo_google", "Esto es solo el tráfico que llega desde Google.")}</p></Reveal>
        </section>
        {/* Beneficios estilo iOS (25 nov 2026, Jonathan, opción A):
        lista agrupada como Ajustes: una sola caja blanca, filas con
        línea fina entre ellas, icono de línea en tinta (sin cuadro azul
        ni color de acento) a la izquierda y título + texto a la derecha.
        Título y subtítulo alineados a la izquierda, como en el mockup. */}
        <section style={{ maxWidth: 720, margin: '64px auto 0' }}>
          <h2 style={{ fontFamily: 'inherit', fontSize: 26, fontWeight: 600, letterSpacing: '-.035em', textAlign: 'left', margin: '0 0 8px' }}>{t("negocios_beneficios_titulo", "Por qué CityMap")}</h2>
          <p style={{ fontSize: 15, lineHeight: 1.55, color: muted, textAlign: 'left', margin: '0 0 28px', maxWidth: 480 }}>{t("negocios_beneficios_sub", "Lo que gana tu negocio")}</p>
          <div className="benefits-list" style={{ background: surface, border: `1px solid ${line}`, borderRadius: 24, boxShadow: 'var(--plans-shadow)' }}>
            {benefits.map((b, i) => (
              <div key={b.title}>
                {i > 0 && <div aria-hidden="true" style={{ height: 1, background: line, margin: '0 20px' }} />}
                <div className="benefits-row" style={{ display: 'flex', gap: 16, padding: '20px', alignItems: 'flex-start' }}>
                  <div style={{ flex: '0 0 30px', display: 'flex', justifyContent: 'center', paddingTop: 2 }}>
                    <Icon name={b.icon} size={30} color={ink} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <h3 style={{ fontSize: 16, fontWeight: 700, letterSpacing: '-.015em', lineHeight: 1.3, margin: '0 0 6px' }}>{b.title}</h3>
                    <p style={{ fontSize: 14, lineHeight: 1.6, color: muted, margin: 0 }}>{b.text}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
        <section style={{ marginTop: 64 }}>
          <h2 style={{ fontFamily: 'inherit', fontSize: 26, fontWeight: 600, letterSpacing: '-.035em', textAlign: 'center', margin: '0 0 28px' }}>{t("negocios_como_titulo", "Cómo funciona")}</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))', gap: 16 }}>
            {steps.map(s => (
              <article key={s.n} style={{ padding: '24px', background: surface, border: `1px solid ${line}`, borderRadius: 22 }}>
                <div style={{ width: 36, height: 36, borderRadius: 999, background: accent, color: dark ? '#101827' : '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, fontWeight: 700, marginBottom: 14 }}>{s.n}</div>
                <h3 style={{ fontSize: 17, fontWeight: 700, letterSpacing: '-.015em', lineHeight: 1.3, margin: '0 0 8px' }}>{s.title}</h3>
                <p style={{ fontSize: 14, lineHeight: 1.6, color: muted, margin: 0 }}>{s.text}</p>
              </article>
            ))}
          </div>
        </section>
        <section id="planes" style={{ marginTop: 64, scrollMarginTop: 80 }}>
          <Reveal><h2 style={{ fontFamily: 'inherit', fontSize: 26, fontWeight: 600, letterSpacing: '-.035em', textAlign: 'center', margin: '0 0 8px' }}>{t("negocios_planes_titulo", "Planes")}</h2></Reveal>
          <Reveal delay={90}><p style={{ fontSize: 15, lineHeight: 1.55, color: muted, textAlign: 'center', margin: '0 auto 24px', maxWidth: 480 }}>{t("negocios_planes_sub", "Precios por negocio. Pago mensual o anual (el anual sale 17% menos).")}</p></Reveal>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, marginBottom: 26 }}>
            <div role="group" aria-label={t("cuenta_periodo_facturacion", "Periodo de facturación")} style={{ display: 'inline-flex', padding: 4, borderRadius: 999, background: dark ? '#2B2B2E' : '#E8E8ED', gap: 3 }}>
              {[['monthly', t("cuenta_mensual", "Mensual")], ['annual', t("cuenta_anual", "Anual")]].map(([value, label]) => <button key={value} aria-pressed={billing === value} onClick={() => setBilling(value)} style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 38, padding: '8px 17px', border: 0, borderRadius: 999, background: billing === value ? surface : 'transparent', boxShadow: billing === value ? '0 1px 5px rgba(0,0,0,.09)' : 'none', color: billing === value ? ink : muted, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>{label}{value === 'annual' && <span style={{ color: accent, fontSize: 11 }}>−17%</span>}</button>)}
            </div>
          </div>
          <div className="plans-grid" aria-label={t("negocios_planes_titulo", "Planes")}>
            {plans.map(p => {
              const btn = planButton(p);
              // Fideliza lleva su acento violeta (borde, etiqueta y botón):
              // especial pero elegante, sin saturar. Presencia sigue en
              // azul; Ventas y Gratuito, neutros.
              const planAccent = p.key === 'fideliza' ? (dark ? '#A78BFA' : '#6D28D9') : accent;
              const tagline = p.key === 'free' ? t("cuenta_para_empezar", "Para empezar") : p.key === 'pro' ? t("cuenta_para_visibilidad", "Para ganar visibilidad") : p.key === 'elite' ? t("cuenta_para_vender", "Para conectar y vender") : t("cuenta_para_crecer", "Para hacer crecer tu negocio");
              return (
                <article className="plans-card" data-plan={p.key} key={p.key}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, minHeight: 24, marginBottom: 12 }}>
                    <span style={{ fontSize: 12, color: muted, fontWeight: 500 }}>{tagline}</span>
                    {p.badge && <span style={{ fontSize: 11, fontWeight: 600, color: planAccent, background: p.key === 'fideliza' ? (dark ? 'rgba(167,139,250,0.18)' : '#F5F0FF') : (dark ? '#18304A' : '#EDF5FF'), padding: '5px 10px', borderRadius: 999 }}>{p.badge}</span>}
                  </div>
                  <h3 style={{ fontFamily: 'inherit', fontSize: 22, fontWeight: 700, letterSpacing: '-.015em', lineHeight: 1.2, margin: '0 0 7px' }}>Plan {p.name}</h3>
                  <p style={{ fontSize: 14, lineHeight: 1.5, color: muted, margin: '0 0 20px' }}>{p.desc}</p>
                  <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: 6 }}><strong style={{ fontSize: 36, fontWeight: 800, lineHeight: 1.1, letterSpacing: '-.05em', fontVariantNumeric: 'tabular-nums' }}>{billing === 'annual' ? p.priceAnnual : p.priceMonthly}</strong><span style={{ fontSize: 12, color: muted }}>{pricing.currency} / {billing === 'annual' ? t("cuenta_ano", "año") : t("cuenta_mes", "mes")}</span></div>
                  <p style={{ minHeight: 34, margin: '7px 0 18px', fontSize: 12, lineHeight: 1.5, color: muted }}>{priceNote(p)}</p>
                  <div className="plans-features">{p.features.map(f => <div className="plans-feature" key={f}><span aria-hidden="true" style={{ color: p.key === 'pro' || p.key === 'fideliza' ? planAccent : muted, fontSize: 15 }}>✓</span><span>{f}</span></div>)}</div>
                  <button className="plans-action" disabled={btn.disabled} onClick={btn.onClick} style={{ background: p.key === 'pro' ? accent : p.key === 'fideliza' ? planAccent : 'transparent', border: `1px solid ${p.key === 'pro' ? accent : p.key === 'fideliza' ? planAccent : line}`, color: p.key === 'pro' || p.key === 'fideliza' ? (dark ? '#101827' : '#FFFFFF') : ink }}>{btn.label}</button>
                  {/* Cancelar la suscripción (PLAN-E2, 9 dic 2026): bajo
                      «Tu plan actual», solo si el negocio tiene suscripción
                      en Stripe. Se cancela al final del periodo pagado; el
                      plan sigue activo hasta entonces y después baja a
                      Gratuito por webhook (PLAN-E1). */}
                  {isCurrent(p) && p.key !== "free" && biz?.stripe_subscription_id && (
                    cancelState.status === "done" ? (
                      <p style={{ fontSize: 13, lineHeight: 1.5, color: muted, textAlign: "center", margin: "12px 0 0" }}>{cancelState.end ? t("cuenta_cancelada_hasta", `Tu suscripción se cancela el ${cancelState.end.toLocaleDateString(lang === "en" ? "en-US" : "es-MX", { day: "numeric", month: "long", year: "numeric" })}. Después tu negocio baja al plan Gratuito.`, { date: cancelState.end.toLocaleDateString(lang === "en" ? "en-US" : "es-MX", { day: "numeric", month: "long", year: "numeric" }) }) : t("cuenta_cancelada_periodo", "Tu suscripción se cancela al final del periodo pagado. Después tu negocio baja al plan Gratuito.")}</p>
                    ) : biz?.plan_status === "canceling" ? (
                      <p style={{ fontSize: 13, lineHeight: 1.5, color: muted, textAlign: "center", margin: "12px 0 0" }}>{t("cuenta_cancelada_periodo", "Tu suscripción se cancela al final del periodo pagado. Después tu negocio baja al plan Gratuito.")}</p>
                    ) : (
                      <>
                        <button onClick={cancelSubscription} disabled={cancelState.status === "busy"} style={{ width: "100%", background: "transparent", border: "none", color: muted, fontSize: 13, fontWeight: 600, cursor: "pointer", padding: "12px 0 0", textDecoration: "underline" }}>{cancelState.status === "busy" ? t("cuenta_cancelando", "Cancelando…") : t("cuenta_cancelar_suscripcion", "Cancelar suscripción")}</button>
                        {cancelState.status === "error" && <p style={{ fontSize: 12, color: "#D94F3D", textAlign: "center", margin: "8px 0 0" }}>{cancelState.message}</p>}
                      </>
                    )
                  )}
                  <section aria-label={t("cuenta_vista_previa_plan", `Vista previa del plan ${p.name}`, { name: p.name })} style={{ marginTop: 24, paddingTop: 20, borderTop: `1px solid ${line}`, color: muted }}>
                    <Reveal><h3 style={{ fontSize: 13, fontWeight: 600, textAlign: "center", margin: "0 0 8px" }}>{t("cuenta_asi_se_vera", "Así se verá tu negocio")}</h3></Reveal>
                    {/* Insignia «Ejemplo» (15 nov 2026): la tarjeta y los
                    números de muestra (distancia, guardados) son de un
                    negocio real de CityMap, no del visitante. */}
                    <div style={{ textAlign: 'center', margin: '0 0 12px' }}><span style={{ fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 999, background: dark ? 'rgba(255,255,255,0.08)' : '#EEF2F7', color: muted }}>{t("cuenta_ejemplo", "Ejemplo")}</span></div>
                    {/* Medida real (22 nov 2026, Jonathan): la tarjeta de
                    ejemplo sale del relleno lateral de la tarjeta del plan
                    (márgenes -24px = el padding lateral del plan) para
                    quedar del mismo ancho que las tarjetas de las
                    categorías (350px en el teléfono: la vista 390px menos
                    los 20px de cada lado); así el nombre cabe en una línea
                    como ahí. Sin radio en el envoltorio: la tarjeta muestra
                    sus propias esquinas (18px la destacada, 16px las
                    demás), como en las categorías. */}
                    <div style={{ pointerEvents: 'none', overflow: 'hidden', margin: '12px -24px 0' }}>
                      {p.key === 'free' ? <CompactCard b={EJEMPLO_POR_PLAN.free} T={T} dark={dark} favIds={[]} toggleFav={() => {}} distStr="1.6 km" realFavs={4} forceOpen hideReviews /> : p.key === 'pro' ? <DestacadoCard b={EJEMPLO_POR_PLAN.pro} T={T} dark={dark} favIds={[]} toggleFav={() => {}} distStr="1.6 km" realFavs={12} forceOpen /> : p.key === 'fideliza' ? <FeaturedCard b={EJEMPLO_POR_PLAN.fideliza} T={T} dark={dark} favIds={[]} toggleFav={() => {}} distStr="1.6 km" realFavs={1} forceOpen /> : <FeaturedCard b={EJEMPLO_POR_PLAN.elite} T={T} dark={dark} favIds={[]} toggleFav={() => {}} distStr="1.6 km" realFavs={45} forceOpen />}
                    </div>
                    {/* Tarjeta de lealtad REAL en la vista previa de Fideliza
                    (15 nov 2026, Jonathan): la tarjeta azul de SSAM, con el
                    mismo componente que ven los clientes (LoyaltyCard).
                    Solo la tarjeta, sin fondo/modal/QR/botones de wallet.
                    El progreso es de muestra: 2 de 5 sellos, como en la
                    captura de referencia. Antes era un mockup morado con
                    9 círculos inventados; SSAM sí tiene tarjeta real. */}
                    {p.key === 'fideliza' && (
                      <div style={{ margin: '12px -24px 0', pointerEvents: 'none' }}>
                        <LoyaltyCard
                          member={{ stamps: 2 }}
                          card={SSAM_LOYALTY_CARD}
                          biz={EJEMPLO_POR_PLAN.fideliza}
                          onCardClick={() => {}}
                        />
                      </div>
                    )}
                    {p.screenshots && <div style={{ display: 'flex', gap: 8, overflowX: 'auto', marginTop: 14 }}>{p.screenshots.map((shot) => <div key={shot.url} style={{ flex: '0 0 100px', color: muted }}>
                      {/* Sin encabezado con el negocio (15 nov 2026, Jonathan):
                      el nombre se cortaba («SSAM Comida…») y se repetía en
                      cada captura; la captura y su etiqueta bastan. */}
                      <img src={shot.url} alt={shot.label} style={{ width: '100%', borderRadius: 10 }} /><span style={{ fontSize: 11 }}>{shot.label}</span>
                    </div>)}</div>}
                  </section>
                </article>
              );
            })}
          </div>
        </section>
        {/* Tabla comparativa (15 nov 2026, pedida por Jonathan): los cuatro
        planes con las mismas funciones que las tarjetas. Se genera sola
        desde el arreglo de planes (comparePlanFeatures + effectivePlanFeatures),
        igual que la tabla del modal de crear negocio: si un plan hereda
        una función, la fila lleva ✓. En móvil hace scroll horizontal. */}
        <section style={{ marginTop: 64 }}>
          <Reveal><h2 style={{ fontFamily: 'inherit', fontSize: 26, fontWeight: 600, letterSpacing: '-.035em', textAlign: 'center', margin: '0 0 8px' }}>{t("negocios_compara_titulo", "Compara los planes")}</h2></Reveal>
          <Reveal delay={90}><p style={{ fontSize: 15, lineHeight: 1.55, color: muted, textAlign: 'center', margin: '0 auto 28px', maxWidth: 480 }}>{t("negocios_compara_sub", "Todo lo que incluye cada plan. Cada plan incluye todo lo del anterior.")}</p></Reveal>
          <div style={{ overflowX: 'auto', background: surface, border: `1px solid ${line}`, borderRadius: 24, boxShadow: 'var(--plans-shadow)' }}>
            <table style={{ width: '100%', minWidth: 560, borderCollapse: 'collapse', fontSize: 14 }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left', padding: '16px 16px 12px', fontSize: 12, color: muted, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.04em' }}>{t("negocios_compara_funcion", "Función")}</th>
                  {plans.map(p => (
                    <th key={p.key} style={{ textAlign: 'center', padding: '16px 10px 12px', minWidth: 76 }}>
                      <div style={{ fontSize: 14, fontWeight: 700 }}>{p.name}</div>
                      <div style={{ fontSize: 12, color: muted, fontWeight: 500, marginTop: 2 }}>{billing === 'annual' ? p.priceAnnual : p.priceMonthly}{p.key === 'free' ? '' : ` / ${billing === 'annual' ? t("cuenta_ano", "año") : t("cuenta_mes", "mes")}`}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {comparePlanFeatures(plans).map((f, i) => (
                  <tr key={f} style={{ borderTop: `1px solid ${line}`, background: i % 2 ? (dark ? 'rgba(255,255,255,0.02)' : '#FAFAFC') : 'transparent' }}>
                    <td style={{ padding: '11px 16px', lineHeight: 1.4 }}>{f}</td>
                    {plans.map(p => {
                      const has = effectivePlanFeatures(plans, p.key).includes(f);
                      const colAccent = p.key === 'fideliza' ? (dark ? '#A78BFA' : '#6D28D9') : p.key === 'pro' ? accent : ink;
                      return <td key={p.key} style={{ textAlign: 'center', padding: '11px 10px', color: has ? colAccent : muted, fontWeight: has ? 700 : 400 }}>{has ? '✓' : '—'}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        {/* Ya están en CityMap: prueba social con negocios reales de la base
        (ver YA_ESTAN_EN_CITYMAP en negociosEjemplos.js). Va después de los
        planes y antes de las preguntas frecuentes. Solo nombre y ciudad
        sobre la foto (15 nov 2026, Jonathan: sin reseñas en esta tira).
        Las tarjetas abren la ficha con onBusinessTap (16 nov 2026): con
        solo navigate(href) la ficha no se abría — DetailView depende de
        que el negocio quede seleccionado y la URL sola dejaba la vista de
        la ciudad con la categoría activa (Restaurantes). Sin onBusinessTap,
        el enlace sigue con navigate como antes. */}
        <section style={{ marginTop: 64 }}>
          <Reveal><h2 style={{ fontFamily: 'inherit', fontSize: 26, fontWeight: 600, letterSpacing: '-.035em', textAlign: 'center', margin: '0 0 8px' }}>{t("negocios_ya_estan_titulo", "Ya están en CityMap")}</h2></Reveal>
          <Reveal delay={90}><p style={{ fontSize: 15, lineHeight: 1.55, color: muted, textAlign: 'center', margin: '0 auto 28px', maxWidth: 480 }}>{t("negocios_ya_estan_sub", "Negocios reales que ya reciben clientes desde CityMap.")}</p></Reveal>
          {/* Carrusel (16 nov 2026, Jonathan, opción B): 2 negocios a la vez
          en el celular y 4 en escritorio, con deslizamiento suave y orden
          aleatorio; avanza solo cada 4 s y al terminar la vuelta revuelve
          el orden. Puntos para cambiar de página y deslizamiento con el
          dedo. Cada tarjeta abre su ficha (onBusinessTap). */}
          {/* Zona de pausa (16 nov 2026): el cursor o el dedo sobre el
              carrusel o sobre los puntos pausa el avance automático, para
              que la tarjeta no se mueva bajo el dedo. Se reanuda 6 s
              después de la última interacción. */}
          <div ref={yaEstanRef} className="ya-estan-pause-zone" onMouseEnter={yaEstanPause} onMouseLeave={yaEstanScheduleResume}>
          <div
            className="ya-estan-viewport"
            onPointerDown={yaEstanPause}
            onPointerUp={yaEstanScheduleResume}
            onTouchStart={(e) => { yaEstanTouchX.current = e.touches[0].clientX; }}
            onTouchEnd={(e) => {
              const dx = e.changedTouches[0].clientX - (yaEstanTouchX.current || 0);
              if (Math.abs(dx) > 40) {
                if (dx < 0) yaEstanGoTo(yaEstanPage + 1);
                else yaEstanGoTo(yaEstanPage - 1);
              }
            }}
          >
            <div className="ya-estan-track" style={{ transform: `translateX(-${yaEstanPage * 100}%)`, transition: yaEstanInstant ? 'none' : undefined }}>
              {yaEstanChunks.map((pageItems, pi) => (
                <div key={pi} className="ya-estan-grid" style={{ flex: '0 0 100%' }}>
                  {pageItems.map((b) => {
                    const shortSlug = b.slug.startsWith(`${b.city_slug}-`) ? b.slug.slice(b.city_slug.length + 1) : b.slug;
                    const href = `/${b.city_slug}/${shortSlug}`;
                    return (
                      <a key={b.id} href={href} onClick={(e) => { if (onBusinessTap) { e.preventDefault(); onBusinessTap(b); } else if (navigate) { e.preventDefault(); navigate(href); } }} className="ya-estan-card" style={{ position: 'relative' }}>
                        <img src={b.photos[0].url} alt={b.name} loading="lazy" style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', display: 'block' }} />
                        {/* La foto llena toda la tarjeta (15 nov 2026, Jonathan):
                        sin área blanca abajo; nombre, ciudad y calificación van
                        sobre la imagen con un degradado negro suave abajo. */}
                        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: '36px 14px 14px', background: 'linear-gradient(to top, rgba(0,0,0,0.65) 0%, rgba(0,0,0,0.25) 60%, rgba(0,0,0,0) 100%)' }}>
                          <div className="ya-estan-name" title={b.name} style={{ color: '#FFFFFF' }}>{b.name}</div>
                          <div style={{ fontSize: 13, lineHeight: 1.4, color: 'rgba(255,255,255,0.85)', marginTop: 2 }}>{b.cityName}</div>
                        </div>
                      </a>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
          {yaEstanPages > 1 && (
            <div role="tablist" aria-label={t("negocios_ya_estan_paginas", "Negocios en CityMap")} style={{ display: 'flex', justifyContent: 'center', gap: 6, marginTop: 14 }}>
              {yaEstanChunks.map((_, pi) => (
                <button key={pi} type="button" role="tab" aria-selected={pi === yaEstanPage} aria-label={`Página ${pi + 1} de ${yaEstanPages}`} onClick={() => yaEstanGoTo(pi)} style={{ width: pi === yaEstanPage ? 16 : 6, height: 6, borderRadius: 3, border: 'none', padding: 0, background: pi === yaEstanPage ? accent : muted, cursor: 'pointer', transition: 'width 0.3s ease, background-color 0.3s ease' }} />
              ))}
            </div>
          )}
          </div>
        </section>
        <section style={{ maxWidth: 720, margin: '64px auto 0' }}>
          <Reveal><h2 style={{ fontFamily: 'inherit', fontSize: 26, fontWeight: 600, letterSpacing: '-.035em', textAlign: 'center', margin: '0 0 22px' }}>{t("negocios_faq_titulo", "Preguntas frecuentes")}</h2></Reveal>
          {faqs.map(([q, a]) => <details className="plans-faq" key={q} style={{ padding: '20px 0', borderBottom: `1px solid ${line}` }}><summary>{q}</summary><p style={{ fontSize: 14, lineHeight: 1.65, color: muted, margin: '12px 26px 0 0' }}>{a}</p></details>)}
        </section>
        <section style={{ textAlign: 'center', margin: '64px auto 0', padding: '40px 20px', maxWidth: 720, background: surface, borderRadius: 24, border: `1px solid ${line}` }}>
          <Reveal><h2 style={{ fontFamily: 'inherit', fontSize: 26, fontWeight: 600, letterSpacing: '-.035em', margin: '0 0 8px' }}>{t("negocios_cierre_titulo", "Tu negocio ya lo buscan. Que lo encuentren.")}</h2></Reveal>
          <Reveal delay={90}><p style={{ fontSize: 15, lineHeight: 1.55, color: muted, margin: '0 auto 20px', maxWidth: 420 }}>{t("negocios_cierre_sub", "Súmate a los ${count} negocios que ya están en CityMap.", { count: liveStats.businesses })}</p></Reveal>
          <button onClick={() => onAddBiz?.()} style={{ minHeight: 48, padding: '12px 28px', border: 0, borderRadius: 999, background: accent, color: dark ? '#101827' : '#FFFFFF', fontSize: 15, fontWeight: 600, cursor: 'pointer' }}>{t("cuenta_crear_perfil_gratis", "Crear perfil gratis")}</button>
        </section>
      </main>
    </div>
  );
}
