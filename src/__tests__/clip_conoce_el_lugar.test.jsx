import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { isDirectClipUrl, clipSectionApplies, shouldAutoplayClip } from "../lib/placeClip.js";

const detail = readFileSync(new URL("../views/DetailView.jsx", import.meta.url), "utf8");
const clip = readFileSync(new URL("../components/detail/PlaceClip.jsx", import.meta.url), "utf8");

describe("clip Conoce el lugar (opción D)", () => {
  it("detecta clip directo mp4/webm y no embeds", () => {
    expect(isDirectClipUrl("https://x.supabase.co/storage/v1/object/public/media/clips/a.mp4")).toBe(true);
    expect(isDirectClipUrl("https://cdn.example.com/a.webm?v=2")).toBe(true);
    expect(isDirectClipUrl("https://www.youtube.com/watch?v=G5CtAXgZTtc")).toBe(false);
    expect(isDirectClipUrl("https://www.tiktok.com/@x/video/123")).toBe(false);
    expect(isDirectClipUrl(null)).toBe(false);
  });

  it("solo planes de pago con video", () => {
    expect(clipSectionApplies("fideliza", "https://x/a.mp4")).toBe(true);
    expect(clipSectionApplies("elite", "https://youtube.com/watch?v=x")).toBe(true);
    expect(clipSectionApplies("free", "https://x/a.mp4")).toBe(false);
    expect(clipSectionApplies("fideliza", null)).toBe(false);
  });

  it("no reproduce solo en conexión lenta, ahorro de datos o menos movimiento", () => {
    expect(shouldAutoplayClip({})).toBe(true);
    expect(shouldAutoplayClip({ effectiveType: "4g" })).toBe(true);
    expect(shouldAutoplayClip({ effectiveType: "2g" })).toBe(false);
    expect(shouldAutoplayClip({ saveData: true })).toBe(false);
    expect(shouldAutoplayClip({ reducedMotion: true })).toBe(false);
  });

  it("la sección va tras VER MENÚ y antes de la galería, con título", () => {
    const menu = detail.indexOf("detalle_ver_menu");
    const section = detail.indexOf("detalle_conoce_lugar");
    const gallery = detail.indexOf("<GalleryLayout");
    expect(menu).toBeGreaterThan(-1);
    expect(section).toBeGreaterThan(menu);
    expect(gallery).toBeGreaterThan(section);
  });

  it("el clip no se descarga hasta verse y se pausa al salir", () => {
    expect(clip).toContain('preload="none"');
    expect(clip).toContain("IntersectionObserver");
    expect(clip).toContain("visibilitychange");
    expect(clip).toContain("muted");
    expect(clip).toContain("playsInline");
  });
});
