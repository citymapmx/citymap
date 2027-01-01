import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import {
  NEW_YEAR_FIREWORKS_STORAGE_KEY,
  isNewYearCelebrationActive,
  localDateKey,
  shouldShowNewYearFireworks,
} from '../../lib/newYearCelebration.js';

// Animación temporal de Año Nuevo 2027 (31 dic 2026, A+B de Jonathan):
// A) fuegos artificiales suaves sobre el héroe al entrar, solo la
//    primera vez del día, unos segundos y desaparecen solos.
// B) confeti dorado al tocar el título de la ciudad o el logotipo.
// Activa del 31 dic 2026 al 2 ene 2027 (fecha local) y luego se apaga
// sola. Canvas propio sin librerías, pocas partículas y DPR acotado
// para el Motorola; pointer-events none (nunca tapa ni bloquea
// toques) y respeta «Reducir movimiento» en A y en B.

const FIREWORK_COLORS = ['#F6C453', '#FFD98A', '#FA2D48', '#38BDF8', '#A78BFA', '#34D399'];
const CONFETTI_COLORS = ['#F6C453', '#FFD98A', '#D9A441', '#FFF3C4'];

const prefersReducedMotion = () =>
  typeof window !== 'undefined'
  && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

const NewYearCelebration = forwardRef(function NewYearCelebration(
  { dark = false, isBackground = false },
  ref,
) {
  const canvasRef = useRef(null);
  const particlesRef = useRef([]);
  const rafRef = useRef(0);
  const timersRef = useRef([]);
  const darkRef = useRef(dark);
  darkRef.current = dark;
  const active = isNewYearCelebrationActive();

  const sizeCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return null;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const pixelWidth = Math.round(width * dpr);
    const pixelHeight = Math.round(height * dpr);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { canvas, ctx, width, height };
  };

  const runLoop = () => {
    if (rafRef.current) return;
    let last = performance.now();
    const frame = (now) => {
      rafRef.current = 0;
      const sized = sizeCanvas();
      if (!sized) {
        particlesRef.current = [];
        return;
      }
      const { ctx, width, height } = sized;
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      ctx.clearRect(0, 0, width, height);
      particlesRef.current = particlesRef.current.filter((p) => {
        p.life -= dt;
        if (p.life <= 0) return false;
        p.vy += p.gravity * dt;
        p.vx *= p.drag;
        p.vy *= p.drag;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rotation += p.spin * dt;
        const alpha = Math.max(0, Math.min(1, p.life / p.fade));
        ctx.globalAlpha = alpha * (darkRef.current ? 0.95 : 0.85);
        ctx.fillStyle = p.color;
        if (p.kind === 'confetti') {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
          ctx.restore();
        } else {
          // Estela corta sin shadowBlur (caro en gama baja).
          ctx.strokeStyle = p.color;
          ctx.lineWidth = p.size;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        }
        return p.y < height + 24;
      });
      ctx.globalAlpha = 1;
      if (particlesRef.current.length > 0) {
        rafRef.current = requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };
    rafRef.current = requestAnimationFrame(frame);
  };

  const spawnFirework = (xRatio, yRatio) => {
    const sized = sizeCanvas();
    if (!sized) return;
    const { width, height } = sized;
    const cx = width * xRatio;
    const cy = height * yRatio;
    const count = 42;
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.12;
      const speed = 55 + Math.random() * 95;
      particlesRef.current.push({
        kind: 'firework',
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 18,
        gravity: 62,
        drag: 0.985,
        size: 1.6 + Math.random() * 1.4,
        color: FIREWORK_COLORS[i % FIREWORK_COLORS.length],
        life: 1.15 + Math.random() * 0.65,
        fade: 0.85,
        rotation: 0,
        spin: 0,
      });
    }
    runLoop();
  };

  const spawnConfetti = (x, y) => {
    const sized = sizeCanvas();
    if (!sized) return;
    const { width, height } = sized;
    const cx = Number.isFinite(x) ? x : width / 2;
    const cy = Number.isFinite(y) ? y : height / 3;
    for (let i = 0; i < 64; i += 1) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
      const speed = 130 + Math.random() * 210;
      particlesRef.current.push({
        kind: 'confetti',
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        gravity: 340,
        drag: 0.992,
        size: 5 + Math.random() * 5,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        life: 1.25 + Math.random() * 0.75,
        fade: 0.7,
        rotation: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 14,
      });
    }
    runLoop();
  };

  // B: confeti dorado al tocar título/logotipo (lo llama HomeHero con
  // las coordenadas del toque relativas al héroe).
  useImperativeHandle(ref, () => ({
    celebrate(x, y) {
      if (!isNewYearCelebrationActive() || prefersReducedMotion()) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      spawnConfetti(x, y);
    },
  }));

  // A: fuegos al entrar, solo primera vez del día. Si el inicio nace
  // en fondo (keep-alive) espera a pasar a primer plano; la marca del
  // día se guarda antes de animar para no repetir al navegar.
  useEffect(() => {
    if (!active || isBackground) return undefined;
    let lastShownDate = null;
    try {
      lastShownDate = window.localStorage.getItem(NEW_YEAR_FIREWORKS_STORAGE_KEY);
    } catch {
      // Sin almacenamiento (modo privado estricto) se anima igual una
      // vez por montaje; el guard de abajo evita repetir en la sesión.
    }
    if (!shouldShowNewYearFireworks({
      lastShownDate,
      reducedMotion: prefersReducedMotion(),
      isBackground,
    })) return undefined;
    try {
      window.localStorage.setItem(NEW_YEAR_FIREWORKS_STORAGE_KEY, localDateKey());
    } catch { /* ver arriba */ }
    const bursts = [
      [120, 0.24, 0.30],
      [820, 0.76, 0.22],
      [1520, 0.50, 0.38],
    ];
    timersRef.current = bursts.map(([delay, x, y]) => (
      window.setTimeout(() => spawnFirework(x, y), delay)
    ));
    return () => {
      timersRef.current.forEach((timer) => window.clearTimeout(timer));
      timersRef.current = [];
    };
    // spawnFirework es estable en la práctica (refs); solo debe correr
    // al entrar a primer plano dentro de la ventana activa.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, isBackground]);

  useEffect(() => () => {
    timersRef.current.forEach((timer) => window.clearTimeout(timer));
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    particlesRef.current = [];
  }, []);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-new-year-celebration="2027"
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        zIndex: 2,
        pointerEvents: 'none',
      }}
    />
  );
});

export default NewYearCelebration;
