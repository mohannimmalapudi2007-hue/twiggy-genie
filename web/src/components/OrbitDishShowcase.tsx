import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Diet } from "../types";

export interface DishCategory {
  id: Diet;
  label: string;
  shortLabel: string;
  dishTitle: string;
  badgeTop: string;
  badgeSub: string;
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
    badgeSub: "Fresh herbs",
    accent: "#34523A",
    accentSoft: "#DCE7DD",
    dotColor: "#2F7D4A",
    image: "/dishes/veg.jpg",
  },
  {
    id: "jain",
    label: "Jain",
    shortLabel: "Jain",
    dishTitle: "Sattvic Dal Khichdi",
    badgeTop: "Jain",
    badgeSub: "No root veg",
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
    badgeSub: "Spiced curry",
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
    badgeSub: "Classic spice",
    accent: "#B9443B",
    accentSoft: "#F7DCD9",
    dotColor: "#C83E37",
    image: "/dishes/nonveg.jpg",
  },
];

/**
 * Circular 3D dish turntable ring anchored on the right side of the hero.
 * All four diet categories orbit smoothly around the coral ring one by one,
 * keeping each dish upright with layered 3D shadows and depth cues.
 */
export function OrbitDishShowcase({
  activeIndex,
  rotationStep,
  onSelectIndex,
  onPrev,
  onNext,
  onHoverChange,
}: {
  activeIndex: number;
  rotationStep: number;
  onSelectIndex: (idx: number) => void;
  onPrev: () => void;
  onNext: () => void;
  onHoverChange: (hovered: boolean) => void;
}) {
  const activeDish = DISH_CATEGORIES[activeIndex];

  return (
    <div
      className="relative w-full select-none flex flex-col items-center justify-center lg:justify-end"
      onMouseEnter={() => onHoverChange(true)}
      onMouseLeave={() => onHoverChange(false)}
    >
      <div className="relative w-full h-[310px] sm:h-[460px] lg:h-[540px] flex items-center justify-center lg:justify-end">
        {/* Orbit coordinate space centered inside mobile viewport, pulled gracefully right on desktop */}
        <div className="relative w-[224px] h-[224px] translate-x-[14%] sm:translate-x-[6%] sm:w-[390px] sm:h-[390px] lg:w-[480px] lg:h-[480px] lg:translate-x-[16%] xl:translate-x-[20%] shrink-0">
          {/* Architectural bold curved coral ring (echoing the sculptural arc motif) */}
          <div
            aria-hidden="true"
            className="absolute inset-0 rounded-full border-[24px] sm:border-[42px] lg:border-[54px] border-[#E8735A] shadow-[inset_0_8px_28px_rgba(140,48,30,0.14),0_20px_55px_-28px_rgba(232,115,90,0.45)]"
          />

          {/* Inner soft cream fill disc for crisp figure-ground contrast */}
          <div
            aria-hidden="true"
            className="absolute inset-[24px] sm:inset-[42px] lg:inset-[54px] rounded-full bg-[#FAF6EE]"
          />

          {/* Delicate rotating dashed orbital guide ring connecting all 4 dishes */}
          <div
            aria-hidden="true"
            className="absolute -inset-[8px] sm:-inset-[14px] rounded-full border border-dashed border-[#34523A]/20 pointer-events-none transition-transform duration-[950ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{ transform: `rotate(${rotationStep * -90}deg)` }}
          />

          {/* Vertical outlined editorial watermark cleanly inside the flat cream interior */}
          <div
            aria-hidden="true"
            className="hidden sm:flex absolute right-[76px] lg:right-[104px] top-1/2 -translate-y-1/2 pointer-events-none items-center justify-center z-0"
          >
            <span
              key={activeDish.id}
              className="orbit-watermark font-display font-semibold uppercase tracking-[0.09em] text-[21px] lg:text-[25px] leading-none whitespace-nowrap animate-fade-word"
            >
              {activeDish.label}
            </span>
          </div>

          {/* Soft ambient floating spice herbs subtly accenting the left rim */}
          <span
            aria-hidden="true"
            className="hidden sm:block absolute left-[-24%] top-[14%] w-2.5 h-2.5 rounded-full bg-[#E8735A]/75 shadow-sm orbit-float-slow"
          />
          <span
            aria-hidden="true"
            className="hidden sm:block absolute left-[-32%] top-[36%] w-3 h-1.5 rounded-full bg-[#5E8264]/70 rotate-45 orbit-float-mid"
          />
          <span
            aria-hidden="true"
            className="hidden sm:block absolute left-[-20%] bottom-[16%] w-2 h-2 rounded-full bg-[#D48A1E]/70 orbit-float-mid"
          />
          <span
            aria-hidden="true"
            className="hidden sm:block absolute left-[-33%] bottom-[38%] w-2.5 h-1 rounded-full bg-[#34523A]/55 -rotate-12 orbit-float-slow"
          />

          {/* Circular rotating stage carrying all 4 3D dishes around the ring */}
          <div className="absolute inset-0 z-10" style={{ perspective: "1200px" }}>
            {DISH_CATEGORIES.map((dish, idx) => {
              // Active dish always sits at 180deg (far LEFT spotlight facing the headline).
              // Using continuous rotationStep keeps rotation smooth & always circular.
              const angleDeg = 180 + (idx - rotationStep) * 90;
              const norm = ((idx - activeIndex) % 4 + 4) % 4;
              const isActive = norm === 0;
              const isRightBack = norm === 2;

              // Slight 3D tilt for side dishes while keeping the spotlight dish flat & monumental
              const tiltX = norm === 1 ? 8 : norm === 3 ? -8 : 0;
              const tiltY = isActive ? 0 : isRightBack ? -12 : 10;
              const scale = isActive ? 1 : isRightBack ? 0.28 : 0.36;
              const opacity = isActive ? 1 : isRightBack ? 0.45 : 0.96;
              const zIndex = isActive ? 30 : isRightBack ? 10 : 20;

              return (
                <div
                  key={dish.id}
                  style={{
                    transform: `rotate(${angleDeg}deg)`,
                    zIndex,
                    transition: "transform 950ms cubic-bezier(0.22, 1, 0.36, 1)",
                  }}
                  className="absolute inset-0 pointer-events-none"
                >
                  {/* Explicit anchor at circumference (right center of orbit circle); button uses shrink-0 so it never collapses */}
                  <div className="absolute top-1/2 right-0 w-0 h-0 flex items-center justify-center">
                    <button
                      type="button"
                      onClick={() => onSelectIndex(idx)}
                      aria-label={`View ${dish.label} dish: ${dish.dishTitle}`}
                      aria-pressed={isActive}
                      style={{
                        transform: `rotate(${-angleDeg}deg) scale(${scale}) perspective(900px) rotateX(${tiltX}deg) rotateY(${tiltY}deg)`,
                        opacity,
                        transition:
                          "transform 950ms cubic-bezier(0.22, 1, 0.36, 1), opacity 650ms ease, box-shadow 650ms ease",
                      }}
                      className={`pointer-events-auto shrink-0 relative rounded-full p-0 bg-[#232729] cursor-pointer group focus:outline-none focus-visible:ring-4 focus-visible:ring-[#34523A]/35 w-[166px] h-[166px] sm:w-[265px] sm:h-[265px] lg:w-[320px] lg:h-[320px] ${
                        isActive
                          ? "shadow-[0_28px_56px_-14px_rgba(25,32,27,0.44),0_10px_22px_-8px_rgba(25,32,27,0.28)]"
                          : "shadow-[0_22px_42px_-12px_rgba(25,32,27,0.34)] ring-[6px] ring-white/90 hover:brightness-105"
                      }`}
                    >
                      {/* Inner bowl photo clipped precisely to the dark stoneware rim — zero white ring or boxy edges */}
                      <div className="relative w-full h-full rounded-full overflow-hidden bg-[#232729]">
                        <img
                          src={dish.image}
                          alt={`${dish.label} dish — ${dish.dishTitle}`}
                          draggable={false}
                          className="w-full h-full object-cover scale-[1.37] select-none transition-transform duration-700 group-hover:scale-[1.41]"
                        />
                        {/* Subtle 3D overhead rim lighting highlight */}
                        <div
                          aria-hidden="true"
                          className="absolute inset-0 rounded-full pointer-events-none bg-[radial-gradient(circle_at_30%_26%,rgba(255,255,255,0.2)_0%,rgba(255,255,255,0)_44%,rgba(12,16,13,0.22)_100%)]"
                        />
                      </div>

                      {/* Crisp diet pill anchored neatly over the side bowl rim so it never collides with the footer */}
                      {!isActive && !isRightBack && (
                        <div
                          className="absolute left-1/2 -translate-x-1/2 -bottom-6 whitespace-nowrap px-7 py-2.5 rounded-full bg-white shadow-xl border border-[#1E2420]/10 text-[30px] sm:text-[32px] font-semibold tracking-tight text-[#1E2420] flex items-center gap-3.5"
                        >
                          <span
                            className="w-4.5 h-4.5 rounded-full shrink-0"
                            style={{ backgroundColor: dish.dotColor }}
                          />
                          {dish.shortLabel}
                        </div>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Sculptural floating circular badge overlapping the lower-right rim of the active dish */}
          <div
            key={`badge-${activeDish.id}`}
            style={{ backgroundColor: activeDish.accent }}
            className="absolute left-[11%] sm:left-[10%] lg:left-[8%] bottom-[9%] sm:bottom-[10%] lg:bottom-[11%] z-40 w-[64px] h-[64px] sm:w-[92px] sm:h-[92px] lg:w-[96px] lg:h-[96px] rounded-full text-white shadow-[0_16px_34px_-10px_rgba(30,36,32,0.42)] ring-3 sm:ring-4 ring-[#FAF6EE] flex flex-col items-center justify-center text-center px-1.5 animate-badge-pop pointer-events-none"
          >
            <span className="font-display text-[13px] sm:text-[18px] lg:text-[19px] font-medium leading-none">
              {activeDish.badgeTop}
            </span>
            <span className="text-[8.5px] sm:text-[10px] lg:text-[10.5px] font-medium tracking-wide text-white/90 mt-0.5 sm:mt-1 leading-tight">
              {activeDish.badgeSub}
            </span>
          </div>

          {/* Desktop discrete circular orbit navigation arrows below the featured spotlight bowl */}
          <div className="hidden lg:flex absolute left-[-26%] bottom-[0%] z-40 items-center gap-2">
            <button
              type="button"
              onClick={onPrev}
              aria-label="Previous dish"
              className="w-9 h-9 rounded-full bg-white hover:bg-[#F3EFE7] text-[#1E2420] border border-[#1E2420]/10 shadow-sm flex items-center justify-center transition cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onNext}
              aria-label="Next dish"
              className="w-9 h-9 rounded-full bg-white hover:bg-[#F3EFE7] text-[#1E2420] border border-[#1E2420]/10 shadow-sm flex items-center justify-center transition cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <span className="ml-1 text-[12px] font-medium text-[#1E2420]/62 whitespace-nowrap">
              {activeDish.dishTitle}
            </span>
          </div>
        </div>
      </div>

      {/* Mobile & tablet navigation bar cleanly below the orbit ring — zero overlap with satellite bowls */}
      <div className="flex lg:hidden items-center justify-center gap-2.5 mt-4 relative z-40">
        <button
          type="button"
          onClick={onPrev}
          aria-label="Previous dish"
          className="w-9 h-9 rounded-full bg-white hover:bg-[#F3EFE7] text-[#1E2420] border border-[#1E2420]/10 shadow-sm flex items-center justify-center transition cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="text-[12.5px] font-medium text-[#1E2420]/70 min-w-[140px] text-center">
          {activeDish.dishTitle}
        </span>
        <button
          type="button"
          onClick={onNext}
          aria-label="Next dish"
          className="w-9 h-9 rounded-full bg-white hover:bg-[#F3EFE7] text-[#1E2420] border border-[#1E2420]/10 shadow-sm flex items-center justify-center transition cursor-pointer"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
