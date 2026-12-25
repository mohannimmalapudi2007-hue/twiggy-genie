import { useEffect, useRef, useState } from "react";
import type { Diet } from "../types";
import { HeroBowl3D } from "./HeroBowl3D";

export interface DishCategory {
  id: Diet;
  label: string;
  shortLabel: string;
  dishTitle: string;
  badgeTop: string;
  accent: string;
  accentSoft: string;
  dotColor: string;
  image: string;
}

export const DISH_CATEGORIES: DishCategory[] = [
  {
    id: "veg",
    label: "Vegetarian",
    shortLabel: "Veg",
    dishTitle: "Paneer Tikka Pulao",
    badgeTop: "Pure Veg",
    accent: "#34523A",
    accentSoft: "#DCE7DD",
    dotColor: "#2F7D4A",
    image: "/dishes/veg.jpg",
  },
  {
    id: "jain",
    label: "Vegan",
    shortLabel: "Vegan",
    dishTitle: "Sattvic Dal Khichdi",
    badgeTop: "Vegan",
    accent: "#B87A1E",
    accentSoft: "#F6E9CE",
    dotColor: "#D48A1E",
    image: "/dishes/jain.jpg",
  },
  {
    id: "eggetarian",
    label: "Eggetarian",
    shortLabel: "Egg",
    dishTitle: "Masala Egg Rice",
    badgeTop: "Egg",
    accent: "#C6643F",
    accentSoft: "#F8E1D7",
    dotColor: "#D9693E",
    image: "/dishes/egg.jpg",
  },
  {
    id: "nonveg",
    label: "Non-Veg",
    shortLabel: "Non-Veg",
    dishTitle: "Chicken Biryani",
    badgeTop: "Non-Veg",
    accent: "#B9443B",
    accentSoft: "#F7DCD9",
    dotColor: "#C83E37",
    image: "/dishes/nonveg.jpg",
  },
];

export const ORBIT_ROLL_MS = 1200;
export const ORBIT_HOLD_MS = 4000;

function easeOutCubicQuart(t: number): number {
  return 1 - Math.pow(1 - t, 3.6);
}

/**
 * Full-bleed right-side OVAL dish turntable:
 * - Sculptural elliptical coral track (wider than tall).
 * - One huge hero bowl sits prominently filling the space beside the copy.
 * - Two neighboring bowls peek gracefully from the top-right and bottom-right edges.
 * - Fourth bowl stays off-screen right.
 * - Rising white steam drifts continuously from every visible dish.
 * - Dish name sits inside the circular category badge on the hero dish (no bottom arrow bar).
 */
export function OrbitDishShowcase({
  activeIndex,
  rotationStep,
  onSelectIndex,
  onHoverChange,
}: {
  activeIndex: number;
  rotationStep: number;
  onSelectIndex: (idx: number) => void;
  onHoverChange: (hovered: boolean) => void;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [stageSize, setStageSize] = useState({ width: 860, height: 740 });
  const [displayStep, setDisplayStep] = useState(rotationStep);
  const animStepRef = useRef(rotationStep);

  // Measure the right-side stage dynamically so the oval geometry scales cleanly on every viewport
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize({ width: rect.width, height: rect.height });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Smooth 60fps elliptical glide along the oval track when rotationStep changes
  useEffect(() => {
    const from = animStepRef.current;
    const to = rotationStep;
    if (from === to) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) {
      animStepRef.current = to;
      setDisplayStep(to);
      return;
    }

    let rafId = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ORBIT_ROLL_MS);
      const val = from + (to - from) * easeOutCubicQuart(t);
      animStepRef.current = val;
      setDisplayStep(val);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [rotationStep]);

  const { width: sw, height: sh } = stageSize;
  const isCompact = sw < 640;

  // True oval geometry: rx > ry (sculptural ellipse sweeping across the right half)
  const rx = isCompact ? sw * 0.58 : Math.min(540, Math.max(380, sw * 0.59));
  const ry = isCompact ? sh * 0.56 : Math.min(410, Math.max(310, sh * 0.56));
  const cx = isCompact ? sw * 0.96 : sw * 0.97;
  const cy = sh * 0.5;
  const strokeW = isCompact ? 34 : Math.round(Math.min(72, Math.max(52, sw * 0.08)));

  // Big bold dish sizes — active hero bowl fills the blank space between left copy and the oval arc
  const baseBowlSize = isCompact
    ? Math.min(256, Math.max(200, sw * 0.66))
    : Math.min(570, Math.max(390, Math.min(sw * 0.66, sh * 0.77)));

  const activeDish = DISH_CATEGORIES[activeIndex];

  // Position of the active bowl's lower-right rim for the circular category+name badge
  const heroX = cx - rx;
  const heroY = cy;
  const badgeSize = isCompact ? 96 : Math.round(Math.min(144, Math.max(114, baseBowlSize * 0.25)));
  const badgeOffset = baseBowlSize * 0.34;

  return (
    <div
      ref={stageRef}
      className="relative w-full h-[380px] sm:h-[520px] lg:h-[700px] xl:h-[748px] overflow-hidden select-none bg-[#FAF6EE]"
      onMouseEnter={() => onHoverChange(true)}
      onMouseLeave={() => onHoverChange(false)}
    >
      {/* Crisp anti-aliased coral OVAL ring + inner dashed orbital track */}
      <svg
        aria-hidden="true"
        width={sw}
        height={sh}
        className="absolute inset-0 pointer-events-none"
      >
        <defs>
          <filter id="ovalShadow" x="-15%" y="-15%" width="130%" height="130%">
            <feDropShadow dx="0" dy="14" stdDeviation="20" floodColor="#E8735A" floodOpacity="0.24" />
          </filter>
        </defs>
        <ellipse
          cx={cx}
          cy={cy}
          rx={rx}
          ry={ry}
          fill="#FAF6EE"
          stroke="#E8735A"
          strokeWidth={strokeW}
          filter="url(#ovalShadow)"
        />
        <ellipse
          cx={cx}
          cy={cy}
          rx={rx + strokeW * 0.62}
          ry={ry + strokeW * 0.62}
          fill="none"
          stroke="rgba(52,82,58,0.18)"
          strokeWidth="1.25"
          strokeDasharray="6 7"
        />
      </svg>

      {/* All 4 dishes gliding smoothly along the exact oval path */}
      {DISH_CATEGORIES.map((dish, idx) => {
        const thetaRad = Math.PI + (idx - displayStep) * (Math.PI / 2);
        const x = cx + rx * Math.cos(thetaRad);
        const y = cy + ry * Math.sin(thetaRad);

        // Smooth prominence curve: 1.0 at left apex (cos = -1), smaller on right/back (cos = +1)
        const cosT = Math.cos(thetaRad); // -1 = active hero, 0 = top/bottom edge peek, +1 = off-screen right
        const scale = 0.86 + (1 - cosT) * 0.07; // 1.00 active, 0.93 edge peeker, 0.86 back
        const opacity = cosT > 0.45 ? Math.max(0, 1 - (cosT - 0.45) / 0.35) : 1;
        const zIndex = Math.round((1 - cosT) * 20) + 10;
        const isActive = idx === activeIndex;

        return (
          <div
            key={dish.id}
            style={{
              left: `${x}px`,
              top: `${y}px`,
              width: `${baseBowlSize}px`,
              height: `${baseBowlSize}px`,
              transform: `translate(-50%, -50%) scale(${scale})`,
              opacity,
              zIndex,
            }}
            className="absolute pointer-events-none"
          >
            <button
              type="button"
              onClick={() => onSelectIndex(idx)}
              aria-label={`View ${dish.label} dish: ${dish.dishTitle}`}
              aria-pressed={isActive}
              className={`pointer-events-auto relative w-full h-full rounded-full p-0 bg-[#232729] cursor-pointer group focus:outline-none focus-visible:ring-4 focus-visible:ring-[#34523A]/35 ${
                isActive
                  ? "shadow-[0_44px_92px_-18px_rgba(25,32,27,0.46),0_16px_32px_-12px_rgba(25,32,27,0.28)]"
                  : "shadow-[0_26px_54px_-14px_rgba(25,32,27,0.34)] hover:brightness-105"
              }`}
            >
              {/* Overhead dish photo clipped precisely to the dark stoneware ceramic rim */}
              <div className="relative w-full h-full rounded-full overflow-hidden bg-[#232729]">
                <img
                  src={dish.image}
                  alt={`${dish.label} dish — ${dish.dishTitle}`}
                  draggable={false}
                  className="w-full h-full object-cover scale-[1.37] select-none transition-transform duration-700 group-hover:scale-[1.41]"
                />
                {/* Soft 3D overhead plate lighting sheen */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full pointer-events-none bg-[radial-gradient(circle_at_28%_24%,rgba(255,255,255,0.22)_0%,rgba(255,255,255,0)_44%,rgba(12,16,13,0.22)_100%)]"
                />
              </div>

              {/* Continuous soft rising white steam from EVERY dish */}
              <HeroBowl3D
                className="absolute -top-[16%] inset-x-0 bottom-[6%] z-20 w-full h-[110%]"
                density={isActive ? 36 : 22}
                baseY={0.6}
                maxOpacity={isActive ? 0.56 : 0.48}
                spread={0.58}
              />
            </button>
          </div>
        );
      })}

      {/* 5 natural finishing garnishes tucked snugly near the hero bowl rim (zero white halos via bg-[#FAF6EE] + mix-blend-multiply) */}
      {/* 1. Fresh mint sprig — ~38px clear outside upper-left (10:30) rim at arrow target */}
      <img
        src="/dishes/garnish-mint.jpg"
        alt=""
        aria-hidden="true"
        draggable={false}
        className="absolute top-[19%] left-[10%] sm:top-[21%] sm:left-[10%] z-40 -translate-x-1/2 -translate-y-1/2 pointer-events-none w-[54px] sm:w-[74px] lg:w-[88px] -rotate-[22deg] mix-blend-multiply brightness-[1.06] contrast-[1.06] select-none"
      />
      {/* 2. Red chilli slice — ~26px clear outside lower-left (8:30) rim at arrow target */}
      <img
        src="/dishes/garnish-chilli.jpg"
        alt=""
        aria-hidden="true"
        draggable={false}
        className="absolute top-[66%] left-[7%] sm:top-[67%] sm:left-[6%] z-40 -translate-x-1/2 -translate-y-1/2 pointer-events-none w-[40px] sm:w-[54px] lg:w-[64px] rotate-[28deg] mix-blend-multiply brightness-[1.06] contrast-[1.06] select-none"
      />
      {/* 3. Roasted golden cashew — moved per arrow down-right past upper coral arc */}
      <img
        src="/dishes/garnish-cashew.jpg"
        alt=""
        aria-hidden="true"
        draggable={false}
        className="hidden sm:block absolute top-[30%] left-[72%] lg:top-[30%] lg:left-[72%] z-40 -translate-x-1/2 -translate-y-1/2 pointer-events-none w-[54px] lg:w-[68px] rotate-[18deg] mix-blend-multiply brightness-[1.07] contrast-[1.08] select-none"
      />
      {/* 4. Second smaller mint sprig — nestled just off the lower (6:30) rim */}
      <img
        src="/dishes/garnish-mint.jpg"
        alt=""
        aria-hidden="true"
        draggable={false}
        className="hidden sm:block absolute top-[92%] left-[31%] lg:left-[29%] z-40 -translate-x-1/2 -translate-y-1/2 pointer-events-none w-[52px] lg:w-[64px] rotate-[58deg] mix-blend-multiply brightness-[1.06] contrast-[1.06] select-none"
      />
      {/* 5. Small red chilli slice — nestled ~38px off the right (3:00) rim */}
      <img
        src="/dishes/garnish-chilli.jpg"
        alt=""
        aria-hidden="true"
        draggable={false}
        className="absolute top-[47%] left-[77%] sm:top-[48%] sm:left-[75%] z-40 -translate-x-1/2 -translate-y-1/2 pointer-events-none w-[36px] sm:w-[46px] lg:w-[54px] -rotate-[42deg] mix-blend-multiply brightness-[1.06] contrast-[1.06] select-none"
      />

      {/* Floating circular badge on the lower-right rim of the hero dish containing Category + Dish Name */}
      <div
        key={`badge-${activeDish.id}`}
        style={{
          left: `${heroX + badgeOffset}px`,
          top: `${heroY + badgeOffset}px`,
          width: `${badgeSize}px`,
          height: `${badgeSize}px`,
          backgroundColor: activeDish.accent,
        }}
        className="absolute -translate-x-1/2 -translate-y-1/2 z-[60] rounded-full text-white shadow-[0_20px_42px_-10px_rgba(30,36,32,0.46)] ring-4 ring-[#FAF6EE] flex flex-col items-center justify-center text-center px-3 animate-badge-pop pointer-events-none"
      >
        <span className="text-[8.5px] sm:text-[9.5px] lg:text-[10px] font-semibold uppercase tracking-[0.14em] text-white/82 leading-none">
          {activeDish.badgeTop}
        </span>
        <span className="font-display text-[12px] sm:text-[13.5px] lg:text-[16px] font-medium leading-[1.12] mt-1.5">
          {activeDish.dishTitle}
        </span>
      </div>
    </div>
  );
}
