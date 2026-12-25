import { useEffect, useRef } from "react";

interface VaporParticle {
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  swayOffset: number;
  swayAmp: number;
}

/**
 * Pure rising white steam/vapor canvas layered over dish bowls.
 * Lightweight, respects prefers-reduced-motion, no ring or orbital particles.
 */
export function HeroBowl3D({
  className = "",
  density = 40,
  baseY = 0.52,
  maxOpacity = 0.58,
  spread = 0.48,
}: {
  mode?: "standalone" | "overlay";
  className?: string;
  density?: number;
  baseY?: number;
  maxOpacity?: number;
  spread?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    let width = 0;
    let height = 0;
    let rafId = 0;
    let time = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(120, rect.width);
      height = Math.max(120, rect.height);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const makeVapor = (randomStart = false): VaporParticle => ({
      x: (Math.random() - 0.5) * spread,
      y: randomStart ? -0.05 - Math.random() * 0.72 : -0.02 - Math.random() * 0.06,
      vy: 0.0022 + Math.random() * 0.0024,
      life: randomStart ? Math.random() * 165 : 0,
      maxLife: 135 + Math.random() * 95,
      size: 20 + Math.random() * 28,
      swayOffset: Math.random() * Math.PI * 2,
      swayAmp: 0.05 + Math.random() * 0.075,
    });

    const vaporParticles: VaporParticle[] = Array.from({ length: density }, () =>
      makeVapor(true)
    );

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      const cx = width * 0.5;
      const vaporBaseY = height * baseY;
      const radius = Math.min(width, height) * 0.42;

      for (const vp of vaporParticles) {
        if (!prefersReduced) {
          vp.life += 1;
          vp.y -= vp.vy;
          if (vp.life >= vp.maxLife) {
            Object.assign(vp, makeVapor(false));
          }
        }
        const progress = vp.life / vp.maxLife;
        const fadeIn = Math.min(1, progress * 3.4);
        const fadeOut = Math.pow(1 - progress, 1.45);
        const opacity = fadeIn * fadeOut * maxOpacity;

        const sway = Math.sin(time * 1.15 + vp.swayOffset + progress * 3.8) * vp.swayAmp;
        const px = cx + (vp.x + sway) * radius;
        const py = vaporBaseY + vp.y * radius * 1.25;
        const r = vp.size * (0.7 + progress * 1.25) * (radius / 165);

        const grad = ctx.createRadialGradient(px, py, 0, px, py, r);
        grad.addColorStop(0, `rgba(255, 255, 255, ${opacity.toFixed(3)})`);
        grad.addColorStop(0.5, `rgba(252, 250, 245, ${(opacity * 0.58).toFixed(3)})`);
        grad.addColorStop(1, "rgba(253, 251, 247, 0)");

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!prefersReduced) {
        time += 0.018;
        rafId = requestAnimationFrame(draw);
      }
    };

    draw();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [density, baseY, maxOpacity, spread]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
    />
  );
}
