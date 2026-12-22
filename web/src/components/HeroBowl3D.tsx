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
 * Pure rising white steam/vapor canvas layered over the background rice bowl.
 * No rotating ring or orbital particles.
 */
export function HeroBowl3D({
  className = "",
}: {
  mode?: "standalone" | "overlay";
  className?: string;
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
      width = Math.max(200, rect.width);
      height = Math.max(200, rect.height);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const makeVapor = (randomStart = false): VaporParticle => ({
      x: (Math.random() - 0.5) * 0.42,
      y: randomStart ? -0.1 - Math.random() * 0.78 : -0.06 - Math.random() * 0.08,
      vy: 0.0022 + Math.random() * 0.0022,
      life: randomStart ? Math.random() * 190 : 0,
      maxLife: 160 + Math.random() * 120,
      size: 20 + Math.random() * 28,
      swayOffset: Math.random() * Math.PI * 2,
      swayAmp: 0.045 + Math.random() * 0.075,
    });

    const vaporParticles: VaporParticle[] = Array.from({ length: 48 }, () =>
      makeVapor(true)
    );

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      const cx = width * 0.5;
      const vaporBaseY = height * 0.45;
      const radius = Math.min(width, height) * 0.44;

      for (const vp of vaporParticles) {
        if (!prefersReduced) {
          vp.life += 1;
          vp.y -= vp.vy;
          if (vp.life >= vp.maxLife) {
            Object.assign(vp, makeVapor(false));
          }
        }
        const progress = vp.life / vp.maxLife;
        const fadeIn = Math.min(1, progress * 3.5);
        const fadeOut = Math.pow(1 - progress, 1.35);
        const opacity = fadeIn * fadeOut * 0.65;

        const sway = Math.sin(time * 1.15 + vp.swayOffset + progress * 4.2) * vp.swayAmp;
        const px = cx + (vp.x + sway) * radius * 1.15;
        const py = vaporBaseY + vp.y * radius * 1.35;
        const r = vp.size * (0.7 + progress * 1.35) * (radius / 180);

        const grad = ctx.createRadialGradient(px, py, 0, px, py, r);
        grad.addColorStop(0, `rgba(255, 255, 255, ${opacity.toFixed(3)})`);
        grad.addColorStop(0.5, `rgba(250, 248, 243, ${(opacity * 0.55).toFixed(3)})`);
        grad.addColorStop(1, "rgba(253, 251, 247, 0)");

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!prefersReduced) {
        time += 0.016;
        rafId = requestAnimationFrame(draw);
      }
    };

    draw();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
    />
  );
}
