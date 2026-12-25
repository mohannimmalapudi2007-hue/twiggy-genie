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

export const ORBIT_ROLL_MS = 1250;
export const ORBIT_HOLD_MS = 250;

/**
 * Full-bleed right-side circular dish turntable:
 * - Only ONE massive hero dish sits fully in view on the left arc of the coral ring.
 * - The two neighboring dishes peek subtly in from the top-right and bottom-right edges.
 * - The fourth dish sits completely off-screen to the right.
 * - Dishes roll smoothly around the circular ring with a brief 0.25s pause between rolls.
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
      className="relative w-full h-full select-none flex flex-col items-center justify-center"
      onMouseEnter={() => onHoverChange(true)}
      onMouseLeave={() => onHoverChange(false)}
    >
      {/* Clipped viewport band for the sweeping giant ring and peeking top/bottom edge bowls */}
      <div className="relative w-full h-[360px] sm:h-[520px] lg:h-[700px] xl:h-[740px] overflow-hidden">
        {/* Giant ring centered right on the far-right viewport edge so 1 bowl is full and 2 peek at top/bottom edges */}
        <div
          className="absolute top-1/2 -translate-y-1/2 right-[-190px] sm:right-[-250px] lg:right-[-330px] xl:right-[-375px] w-[330px] h-[330px] sm:w-[500px] sm:h-[500px] lg:w-[700px] lg:h-[700px] xl:w-[760px] xl:h-[760px]"
        >
          {/* Bold sweeping coral ring */}
          <div
            aria-hidden="true"
            className="absolute inset-0 rounded-full border-[32px] sm:border-[48px] lg:border-[64px] xl:border-[72px] border-[#E8735A] shadow-[inset_0_10px_36px_rgba(140,48,30,0.14),0_24px_64px_-28px_rgba(232,115,90,0.42)]"
          />

          {/* Soft cream inner disc */}
          <div
            aria-hidden="true"
            className="absolute inset-[32px] sm:inset-[48px] lg:inset-[64px] xl:inset-[72px] rounded-full bg-[#FAF6EE]"
          />

          {/* Delicate rotating dashed orbital guide track */}
          <div
            aria-hidden="true"
            className="absolute -inset-[10px] sm:-inset-[16px] rounded-full border border-dashed border-[#34523A]/20 pointer-events-none"
            style={{
              transform: `rotate(${rotationStep * -90}deg)`,
              transition: `transform ${ORBIT_ROLL_MS}ms cubic-bezier(0.32, 0.72, 0, 1)`,
            }}
          />

          {/* Circular rotating stage carrying all 4 massive 3D stoneware bowls */}
          <div className="absolute inset-0 z-10" style={{ perspective: "1400px" }}>
            {DISH_CATEGORIES.map((dish, idx) => {
              const angleDeg = 180 + (idx - rotationStep) * 90;
              const norm = ((idx - activeIndex) % 4 + 4) % 4;
              const isActive = norm === 0;
              const isRightBack = norm === 2;

              // Active hero bowl is monumental (scale 1); top/bottom edge peekers stay very large (0.86);
              // back 4th dish stays tucked completely off-screen right. Solid opacity avoids ghosting mid-roll.
              const scale = isActive ? 1 : isRightBack ? 0.72 : 0.86;
              const opacity = isRightBack ? 0 : 1;
              const zIndex = isActive ? 30 : isRightBack ? 5 : 20;

              return (
                <div
                  key={dish.id}
                  style={{
                    transform: `rotate(${angleDeg}deg)`,
                    zIndex,
                    transition: `transform ${ORBIT_ROLL_MS}ms cubic-bezier(0.32, 0.72, 0, 1)`,
                  }}
                  className="absolute inset-0 pointer-events-none"
                >
                  <div className="absolute top-1/2 right-0 w-0 h-0 flex items-center justify-center">
                    <button
                      type="button"
                      onClick={() => onSelectIndex(idx)}
                      aria-label={`View ${dish.label} dish: ${dish.dishTitle}`}
                      aria-pressed={isActive}
                      style={{
                        transform: `rotate(${-angleDeg}deg) scale(${scale})`,
                        opacity,
                        transition: `transform ${ORBIT_ROLL_MS}ms cubic-bezier(0.32, 0.72, 0, 1), opacity 650ms ease, box-shadow 650ms ease`,
                      }}
                      className={`pointer-events-auto shrink-0 relative rounded-full p-0 bg-[#232729] cursor-pointer group focus:outline-none focus-visible:ring-4 focus-visible:ring-[#34523A]/35 w-[228px] h-[228px] sm:w-[320px] sm:h-[320px] lg:w-[420px] lg:h-[420px] xl:w-[460px] xl:h-[460px] ${
                        isActive
                          ? "shadow-[0_42px_88px_-18px_rgba(25,32,27,0.46),0_16px_32px_-12px_rgba(25,32,27,0.28)]"
                          : "shadow-[0_26px_54px_-14px_rgba(25,32,27,0.34)] hover:brightness-105"
                      }`}
                    >
                      {/* Inner photo clipped precisely to the dark stoneware ceramic rim */}
                      <div className="relative w-full h-full rounded-full overflow-hidden bg-[#232729]">
                        <img
                          src={dish.image}
                          alt={`${dish.label} dish — ${dish.dishTitle}`}
                          draggable={false}
                          className="w-full h-full object-cover scale-[1.37] select-none transition-transform duration-700 group-hover:scale-[1.41]"
                        />
                        {/* Realistic 3D overhead plate lighting sheen */}
                        <div
                          aria-hidden="true"
                          className="absolute inset-0 rounded-full pointer-events-none bg-[radial-gradient(circle_at_28%_24%,rgba(255,255,255,0.22)_0%,rgba(255,255,255,0)_44%,rgba(12,16,13,0.22)_100%)]"
                        />
                      </div>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Floating circular category badge resting on the lower-right rim of the hero bowl */}
          <div
            key={`badge-${activeDish.id}`}
            style={{ backgroundColor: activeDish.accent }}
            className="absolute left-[-6%] sm:left-[8%] lg:left-[12%] xl:left-[13%] bottom-[12%] sm:bottom-[17%] lg:bottom-[19%] z-40 w-[72px] h-[72px] sm:w-[98px] sm:h-[98px] lg:w-[114px] lg:h-[114px] rounded-full text-white shadow-[0_18px_38px_-10px_rgba(30,36,32,0.44)] ring-4 ring-[#FAF6EE] flex flex-col items-center justify-center text-center px-2 animate-badge-pop pointer-events-none"
          >
            <span className="font-display text-[15px] sm:text-[19px] lg:text-[22px] font-medium leading-none">
              {activeDish.badgeTop}
            </span>
            <span className="text-[9.5px] sm:text-[10.5px] lg:text-[11.5px] font-medium tracking-wide text-white/92 mt-1 leading-tight">
              {activeDish.badgeSub}
            </span>
          </div>
        </div>

        {/* Desktop navigation controls cleanly tucked below the giant hero bowl */}
        <div className="hidden lg:flex items-center gap-2.5 absolute bottom-5 left-4 xl:left-6 z-40">
          <button
            type="button"
            onClick={onPrev}
            aria-label="Previous dish"
            className="w-9 h-9 rounded-full bg-white/95 hover:bg-white text-[#1E2420] border border-[#1E2420]/10 shadow-sm flex items-center justify-center transition cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onNext}
            aria-label="Next dish"
            className="w-9 h-9 rounded-full bg-white/95 hover:bg-white text-[#1E2420] border border-[#1E2420]/10 shadow-sm flex items-center justify-center transition cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <span
            key={activeDish.id}
            className="ml-1 px-3 py-1 rounded-full bg-white/85 backdrop-blur-xs border border-[#1E2420]/8 text-[12.5px] font-medium text-[#1E2420]/78 whitespace-nowrap"
          >
            {activeDish.dishTitle}
          </span>
        </div>
      </div>

      {/* Mobile & tablet navigation bar cleanly below the clipped orbit stage */}
      <div className="flex lg:hidden items-center justify-center gap-2.5 pt-3 pb-1 relative z-40">
        <button
          type="button"
          onClick={onPrev}
          aria-label="Previous dish"
          className="w-9 h-9 rounded-full bg-white hover:bg-[#F3EFE7] text-[#1E2420] border border-[#1E2420]/10 shadow-sm flex items-center justify-center transition cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="text-[12.5px] font-medium text-[#1E2420]/75 min-w-[146px] text-center">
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
