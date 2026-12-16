import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import {
  isDirectClipUrl,
  clipSectionApplies,
  headerClipApplies,
  embedSectionApplies,
  shouldAutoplayClip,
} from "../lib/placeClip.js";

const placeClipSrc = readFileSync(new URL("../lib/placeClip.js", import.meta.url), "utf8");
const detail = readFileSync(new URL("../views/DetailView.jsx", import.meta.url), "utf8");
const clip = readFileSync(new URL("../components/detail/PlaceClip.jsx", import.meta.url), "utf8");
const i18nEs = readFileSync(new URL("../lib/i18n.js", import.meta.url), "utf8");
const i18nEn = readFileSync(new URL("../lib/i18n-en.js", import.meta.url), "utf8");

describe("clip en el encabezado con autoplay (opción A)", () => {
  it("detecta clip directo mp4/webm y no embeds", () => {
    expect(isDirectClipUrl("https://x.supabase.co/storage/v1/object/public/media/clips/a.mp4")).toBe(true);
    expect(isDirectClipUrl("https://cdn.example.com/a.webm?v=2")).toBe(true);
    expect(isDirectClipUrl("https://www.youtube.com/watch?v=G5CtAXgZTtc")).toBe(false);
    expect(isDirectClipUrl("https://www.tiktok.com/@x/video/123")).toBe(false);
    expect(isDirectClipUrl(null)).toBe(false);
  });

  it("solo planes de pago: nativo al encabezado, embed a la sección", () => {
    expect(headerClipApplies("fideliza", "https://x/a.mp4")).toBe(true);
    expect(headerClipApplies("elite", "https://youtube.com/watch?v=x")).toBe(false);
    expect(headerClipApplies("free", "https://x/a.mp4")).toBe(false);
    expect(headerClipApplies("fideliza", null)).toBe(false);
    expect(embedSectionApplies("elite", "https://youtube.com/watch?v=x")).toBe(true);
    expect(embedSectionApplies("elite", "https://x/a.mp4")).toBe(false);
    expect(embedSectionApplies("free", "https://www.tiktok.com/@x/video/123")).toBe(false);
    expect(clipSectionApplies("pro", "https://x/a.webm")).toBe(true);
  });

  it("no reproduce solo en conexión lenta, ahorro de datos o menos movimiento", () => {
    expect(shouldAutoplayClip({})).toBe(true);
    expect(shouldAutoplayClip({ effectiveType: "4g" })).toBe(true);
    expect(shouldAutoplayClip({ effectiveType: "2g" })).toBe(false);
    expect(shouldAutoplayClip({ effectiveType: "slow-2g" })).toBe(false);
    expect(shouldAutoplayClip({ saveData: true })).toBe(false);
    expect(shouldAutoplayClip({ reducedMotion: true })).toBe(false);
  });

  it("el clip nativo va en el encabezado, una sola vez, sin sección duplicada", () => {
    const header = detail.indexOf("Header Image Full Bleed");
    const placeClip = detail.indexOf("<PlaceClip");
    const card = detail.indexOf("White Card Overlapping");
    expect(header).toBeGreaterThan(-1);
    expect(placeClip).toBeGreaterThan(header);
    expect(card).toBeGreaterThan(placeClip);
    expect(detail.match(/<PlaceClip/g)).toHaveLength(1);
    // La sección «Conoce el lugar» queda solo para embeds.
    expect(detail).toContain("embedSectionApplies(business.plan, business.video_url)");
    const menu = detail.indexOf("detalle_ver_menu");
    const section = detail.indexOf("detalle_conoce_lugar");
    const gallery = detail.indexOf("<GalleryLayout");
    expect(section).toBeGreaterThan(menu);
    expect(gallery).toBeGreaterThan(section);
  });

  it("autoplay mudo en repetición con foto de respaldo, sin controles", () => {
    expect(clip).toContain("autoPlay={autoplayAllowed}");
    expect(clip).toContain("muted");
    expect(clip).toContain("loop");
    expect(clip).toContain("playsInline");
    expect(clip).toContain("poster={poster || undefined}");
    expect(clip).not.toContain("controls");
    // Sin autoplay permitido no se descarga: src ausente y preload none.
    expect(clip).toContain("src={load ? src : undefined}");
    expect(clip).toContain('preload={autoplayAllowed ? "auto" : "none"}');
    expect(clip).toContain("useState(autoplayAllowed)");
  });

  it("se pausa fuera de pantalla y al cambiar de app; si falla queda la foto", () => {
    expect(clip).toContain("IntersectionObserver");
    expect(clip).toContain("visibilitychange");
    expect(clip).toContain("onError");
    expect(clip).toContain("setFailed(true)");
    // El video va transparente hasta reproducir: foto visible si el
    // autoplay es rechazado.
    expect(clip).toContain("opacity: started ? 1 : 0");
  });

  it("aria-label de reproducir/pausar en ES y EN", () => {
    expect(i18nEs).toContain('"detalle_clip_reproducir": "Reproducir clip de {nombre}"');
    expect(i18nEs).toContain('"detalle_clip_pausar": "Pausar clip de {nombre}"');
    expect(i18nEn).toContain('"detalle_clip_reproducir": "Play clip of {nombre}"');
    expect(i18nEn).toContain('"detalle_clip_pausar": "Pause clip of {nombre}"');
    expect(clip).toContain("aria-label={playing ? pauseLabel : playLabel}");
  });

  it("receta de producción: nativo hasta 1080×810, sin bajar a 720", () => {
    expect(placeClipSrc).toContain("1080×810");
    expect(placeClipSrc).toContain("CRF 26 en 1080×810");
    expect(placeClipSrc).toContain("hqdn3d=1.5:1.5:6:6");
    // Fuente baja (Varadero, 360×640): denoise + sharpen, no escalar sin más.
    expect(placeClipSrc).toContain("hqdn3d=2:2:8:8");
    expect(placeClipSrc).not.toContain("tope ~300 KB");
    expect(placeClipSrc).not.toContain("640×480");
  });

  it("la lista de tarjetas sigue solo con fotos, sin video", () => {
    const cardsDir = new URL("../components/cards/", import.meta.url);
    for (const file of readdirSync(cardsDir)) {
      if (!file.endsWith(".jsx")) continue;
      const src = readFileSync(new URL(file, cardsDir), "utf8");
      expect(src, file).not.toContain("<video");
      expect(src, file).not.toContain("video_url");
      expect(src, file).not.toContain("PlaceClip");
    }
  });
});
