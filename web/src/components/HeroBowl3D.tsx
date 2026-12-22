import { useEffect, useRef } from "react";

interface Particle3D {
  x: number;
  y: number;
  z: number;
  size: number;
  alpha: number;
  color: string;
}

interface VaporParticle {
  x: number;
  y: number;
  z: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  swayOffset: number;
  swayAmp: number;
}

/**
 * Interactive 3D particle food bowl & rising vapor canvas.
 * Inspired by refined dot-matrix 3D spheres, sculpted specifically for Twiggy Genie:
 * - Rotating 3D dotted ceramic bowl & spice dome when rendered standalone, or
 * - Crisp 3D orbital particle halo + continuous rising steam/vapor when layered over the hero bowl.
 */
export function HeroBowl3D({
  mode = "overlay",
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
    let dpr = 1;
    let rafId = 0;
    let time = 0;

    // Gentle pointer parallax
    let targetTiltX = 0;
    let targetTiltY = 0;
    let tiltX = 0;
    let tiltY = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(200, rect.width);
      height = Math.max(200, rect.height);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
      targetTiltY = Math.max(-1, Math.min(1, nx)) * 0.28;
      targetTiltX = Math.max(-1, Math.min(1, ny)) * 0.16;
    };

    const onPointerLeave = () => {
      targetTiltX = 0;
      targetTiltY = 0;
    };

    window.addEventListener("resize", resize);
    if (!prefersReduced) {
      window.addEventListener("pointermove", onPointerMove, { passive: true });
      window.addEventListener("pointerleave", onPointerLeave, { passive: true });
    }

    // Build 3D orbital spice/aroma ring particles (HackerRank Orchestrate-inspired dot sphere/halo)
    const palette = [
      "63, 94, 68",   // deep sage
      "107, 143, 113", // brand sage
      "200, 86, 62",  // warm terracotta coral
      "36, 42, 38",   // espresso ink
    ];

    const ringParticles: Particle3D[] = [];
    const ringCount = mode === "overlay" ? 560 : 900;

    // Outer thin tilted precision ring (echoing the Orchestrate particle silhouette)
    for (let i = 0; i < ringCount; i++) {
      const u = Math.random();
      const v = Math.random();
      const theta = u * 2 * Math.PI;
      const phi = Math.acos(2 * v - 1);

      let x: number;
      let y: number;
      let z: number;
      let size: number;
      let alpha: number;
      let color: string;

      if (mode === "overlay") {
        // 65% crisp tilted orbital halo, 35% sparse floating spherical dust
        if (i < ringCount * 0.65) {
          const r = 1.02 + (Math.random() - 0.5) * 0.08;
          x = r * Math.cos(theta);
          z = r * Math.sin(theta);
          y = (Math.random() - 0.5) * 0.06 + Math.sin(theta * 3) * 0.025;
          size = 0.9 + Math.random() * 1.1;
          alpha = 0.22 + Math.random() * 0.36;
          color = i % 5 === 0 ? palette[2] : i % 2 === 0 ? palette[0] : palette[1];
        } else {
          const r = 0.85 + Math.random() * 0.32;
          x = r * Math.sin(phi) * Math.cos(theta);
          y = r * Math.cos(phi) * 0.78;
          z = r * Math.sin(phi) * Math.sin(theta);
          size = 0.7 + Math.random() * 0.95;
          alpha = 0.08 + Math.random() * 0.16;
          color = i % 4 === 0 ? palette[3] : palette[1];
        }
      } else {
        // Standalone sculpted 3D ceramic bowl + spiced mound
        if (i < ringCount * 0.55) {
          const t = Math.random(); // 0 bottom -> 1 rim
          const r = 0.32 + Math.pow(t, 0.55) * 0.66;
          x = r * Math.cos(theta);
          z = r * Math.sin(theta);
          y = 0.42 - t * 0.52;
          size = 1.0 + Math.random() * 1.0;
          alpha = 0.28 + t * 0.42;
          color = t > 0.88 ? palette[0] : palette[3];
        } else if (i < ringCount * 0.82) {
          const r = Math.sqrt(Math.random()) * 0.9;
          x = r * Math.cos(theta);
          z = r * Math.sin(theta);
          y = -0.11 - Math.cos((r / 0.9) * (Math.PI / 2)) * 0.22;
          size = 1.1 + Math.random() * 1.1;
          alpha = 0.35 + Math.random() * 0.35;
          color = i % 3 === 0 ? palette[2] : palette[1];
        } else {
          const r = 1.12 + (Math.random() - 0.5) * 0.06;
          x = r * Math.cos(theta);
          z = r * Math.sin(theta);
          y = -0.05 + (Math.random() - 0.5) * 0.05;
          size = 0.85 + Math.random() * 0.9;
          alpha = 0.16 + Math.random() * 0.24;
          color = palette[1];
        }
      }

      ringParticles.push({ x, y, z, size, alpha, color });
    }

    // Soft rising white/ivory vapor smoke particles emerging from the bowl center
    const vaporCount = mode === "overlay" ? 44 : 52;
    const makeVapor = (randomStart = false): VaporParticle => ({
      x: (Math.random() - 0.5) * 0.36,
      y: randomStart ? -0.18 - Math.random() * 0.72 : -0.14 - Math.random() * 0.08,
      z: (Math.random() - 0.5) * 0.28,
      vy: 0.0022 + Math.random() * 0.0024,
      life: randomStart ? Math.random() * 180 : 0,
      maxLife: 150 + Math.random() * 110,
      size: 14 + Math.random() * 24,
      swayOffset: Math.random() * Math.PI * 2,
      swayAmp: 0.04 + Math.random() * 0.07,
    });
    const vaporParticles: VaporParticle[] = Array.from({ length: vaporCount }, () =>
      makeVapor(true)
    );

    const project = (x: number, y: number, z: number, cx: number, cy: number, radius: number) => {
      // Y-axis spin + gentle X tilt
      const rotY = time * 0.22 + tiltY;
      const rotX = 0.36 + tiltX;

      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const x1 = x * cosY - z * sinY;
      const z1 = x * sinY + z * cosY;

      const cosX = Math.cos(rotX);
      const sinX = Math.sin(rotX);
      const y2 = y * cosX - z1 * sinX;
      const z2 = y * sinX + z1 * cosX;

      const fov = 3.2;
      const scale = fov / (fov + z2 + 1.2);
      return {
        sx: cx + x1 * radius * scale,
        sy: cy + y2 * radius * scale,
        depth: z2,
        scale,
      };
    };

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      const cx = width * 0.5;
      const cy = mode === "overlay" ? height * 0.52 : height * 0.6;
      const radius = Math.min(width, height) * (mode === "overlay" ? 0.44 : 0.42);

      // Smooth pointer tilt interpolation
      tiltX += (targetTiltX - tiltX) * 0.05;
      tiltY += (targetTiltY - tiltY) * 0.05;

      // 1. Back half of orbital 3D particles (behind bowl/vapor)
      const projected = ringParticles.map((p) => ({
        ...p,
        ...project(p.x, p.y, p.z, cx, cy, radius),
      }));
      projected.sort((a, b) => b.depth - a.depth);

      for (const p of projected) {
        if (p.depth <= 0 && mode === "overlay") continue;
        const depthFade = Math.max(0.22, Math.min(1, 0.72 - p.depth * 0.32));
        ctx.beginPath();
        ctx.fillStyle = `rgba(${p.color}, ${(p.alpha * depthFade).toFixed(3)})`;
        ctx.arc(p.sx, p.sy, Math.max(0.55, p.size * p.scale), 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. Soft rising white/warm-ivory vapor plumes curling upward from bowl
      const vaporBaseY = mode === "overlay" ? height * 0.42 : height * 0.48;
      for (const vp of vaporParticles) {
        if (!prefersReduced) {
          vp.life += 1;
          vp.y -= vp.vy;
          if (vp.life >= vp.maxLife) {
            Object.assign(vp, makeVapor(false));
          }
        }
        const progress = vp.life / vp.maxLife;
        const fadeIn = Math.min(1, progress * 4);
        const fadeOut = Math.pow(1 - progress, 1.45);
        const opacity = fadeIn * fadeOut * (mode === "overlay" ? 0.42 : 0.36);

        const sway = Math.sin(time * 1.15 + vp.swayOffset + progress * 4.2) * vp.swayAmp;
        const px = cx + (vp.x + sway) * radius * 1.15;
        const py = vaporBaseY + vp.y * radius * 1.25;
        const r = vp.size * (0.65 + progress * 1.25) * (radius / 180);

        const grad = ctx.createRadialGradient(px, py, 0, px, py, r);
        grad.addColorStop(0, `rgba(255, 255, 252, ${opacity.toFixed(3)})`);
        grad.addColorStop(0.55, `rgba(244, 241, 234, ${(opacity * 0.45).toFixed(3)})`);
        grad.addColorStop(1, "rgba(253, 251, 247, 0)");

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Front half of orbital 3D particles (depth-layered in front)
      if (mode === "overlay") {
        for (const p of projected) {
          if (p.depth > 0) continue;
          const depthFade = Math.max(0.45, Math.min(1, 0.85 - p.depth * 0.3));
          ctx.beginPath();
          ctx.fillStyle = `rgba(${p.color}, ${(p.alpha * depthFade).toFixed(3)})`;
          ctx.arc(p.sx, p.sy, Math.max(0.6, p.size * p.scale), 0, Math.PI * 2);
          ctx.fill();
        }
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
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerleave", onPointerLeave);
    };
  }, [mode]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
    />
  );
}
