import { useEffect, useState } from "react";
import {
  Sparkles,
  Leaf,
  Flower2,
  Egg,
  Flame,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
} from "lucide-react";
import type { Diet, Profile } from "../types";
import { AuthModal } from "./AuthModal";
import {
  DISH_CATEGORIES,
  ORBIT_HOLD_MS,
  ORBIT_ROLL_MS,
  OrbitDishShowcase,
} from "./OrbitDishShowcase";

const CATEGORY_ICONS: Record<Diet, typeof Leaf> = {
  veg: Leaf,
  jain: Flower2,
  eggetarian: Egg,
  nonveg: Flame,
};

export function AuthView({ onAuthenticated }: { onAuthenticated: (p: Profile) => void }) {
  // Orbit ring state — continuous rotationStep ensures circular forward movement
  const [activeIndex, setActiveIndex] = useState(0);
  const [rotationStep, setRotationStep] = useState(0);
  const [ringPaused, setRingPaused] = useState(false);

  // Modal auth state
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"register" | "login">("register");

  // Smooth continuous auto-roll: roll takes ORBIT_ROLL_MS (1.25s), then pauses briefly ORBIT_HOLD_MS (0.25s) before rolling to the next dish
  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced || ringPaused || modalOpen) return;

    const timer = setTimeout(() => {
      setRotationStep((s) => s + 1);
      setActiveIndex((i) => (i + 1) % DISH_CATEGORIES.length);
    }, ORBIT_ROLL_MS + ORBIT_HOLD_MS);

    return () => clearTimeout(timer);
  }, [rotationStep, ringPaused, modalOpen]);

  function selectDish(targetIdx: number) {
    if (targetIdx === activeIndex) return;
    const delta = (targetIdx - activeIndex + DISH_CATEGORIES.length) % DISH_CATEGORIES.length;
    setRotationStep((s) => s + delta);
    setActiveIndex(targetIdx);
  }

  function handleNext() {
    setRotationStep((s) => s + 1);
    setActiveIndex((i) => (i + 1) % DISH_CATEGORIES.length);
  }

  function handlePrev() {
    setRotationStep((s) => s - 1);
    setActiveIndex((i) => (i - 1 + DISH_CATEGORIES.length) % DISH_CATEGORIES.length);
  }

  function openAuth(mode: "register" | "login") {
    setModalMode(mode);
    setModalOpen(true);
  }

  const activeDish = DISH_CATEGORIES[activeIndex];

  return (
    <div className="min-h-screen bg-[#FAF6EE] text-[#1E2420] flex flex-col overflow-x-clip">
      {/* Clean top navigation bar: Logo on left, Sign In + Register buttons on top right */}
      <header className="relative z-40 w-full max-w-[1440px] mx-auto px-6 sm:px-10 lg:px-14 pt-6 pb-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-[11px] bg-[#34523A] text-white flex items-center justify-center shadow-sm">
            <Sparkles className="w-4.5 h-4.5" />
          </div>
          <span className="font-semibold text-[16px] tracking-[-0.015em] text-[#181E1A]">
            Twiggy Genie
          </span>
        </div>

        <nav aria-label="Account" className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => openAuth("login")}
            className="px-4 sm:px-5 py-2 rounded-full text-[13px] font-semibold text-[#1E2420] bg-white/95 hover:bg-white border border-[#1E2420]/14 shadow-[0_2px_10px_-4px_rgba(30,36,32,0.12)] transition cursor-pointer"
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => openAuth("register")}
            className="px-4 sm:px-5 py-2 rounded-full text-[13px] font-semibold text-white bg-[#34523A] hover:bg-[#27402C] shadow-[0_8px_20px_-8px_rgba(52,82,58,0.6)] transition cursor-pointer"
          >
            Register
          </button>
        </nav>
      </header>

      {/* Main split hero: Editorial copy left | Full-bleed giant rolling dish ring right */}
      <main className="relative flex-1 w-full flex flex-col lg:flex-row items-center overflow-x-clip">
        {/* LEFT SIDE — Twiggy Genie copy, 4 interactive diet pills, CTA, stats */}
        <div className="w-full lg:w-[46%] xl:w-[44%] px-6 sm:px-10 lg:pl-14 lg:pr-4 py-6 lg:py-8 relative z-30 animate-rise">
          <div className="max-w-[540px] lg:ml-auto lg:mr-0 space-y-6 lg:space-y-7">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/90 border border-[#1E2420]/8 text-[12px] font-medium text-[#34523A] shadow-[0_2px_10px_-4px_rgba(30,36,32,0.08)]">
              <Sparkles className="w-3.5 h-3.5 text-[#E8735A]" />
              Your personal food ordering assistant
            </div>

            <div className="space-y-3.5">
              <h1 className="font-display text-[42px] sm:text-[52px] xl:text-[56px] font-medium leading-[1.05] tracking-[-0.025em] text-[#181E1A]">
                Good food, ordered{" "}
                <em className="italic font-normal text-[#34523A] whitespace-nowrap">just the way</em>{" "}
                <span className="whitespace-nowrap">you like it.</span>
              </h1>
              <p className="text-[15.5px] sm:text-[16px] text-[#1E2420]/68 leading-[1.65] max-w-[44ch]">
                Tell Genie what you&apos;re craving in English or Hinglish. It remembers your diet,
                avoids ingredients you&apos;re allergic to, stays within your budget, and always
                asks before placing an order.
              </p>
            </div>

            {/* 4 interactive diet capsule pills (single balanced row even on mobile) */}
            <div
              role="tablist"
              aria-label="Explore food categories"
              className="grid grid-cols-4 gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-3 pt-1 max-w-[360px] sm:max-w-none"
            >
              {DISH_CATEGORIES.map((dish, idx) => {
                const Icon = CATEGORY_ICONS[dish.id];
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={dish.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => selectDish(idx)}
                    style={
                      isActive
                        ? { backgroundColor: dish.accentSoft, borderColor: `${dish.accent}45` }
                        : undefined
                    }
                    className={`flex flex-col items-center justify-center w-full sm:w-[86px] py-2.5 sm:py-3 rounded-full border transition-all duration-300 cursor-pointer ${
                      isActive
                        ? "shadow-[0_10px_24px_-12px_rgba(30,36,32,0.22)] -translate-y-1"
                        : "bg-white/88 border-[#1E2420]/8 hover:bg-white hover:-translate-y-0.5 shadow-[0_2px_10px_-6px_rgba(30,36,32,0.12)]"
                    }`}
                  >
                    <span
                      style={
                        isActive
                          ? { backgroundColor: "#FFFFFF", color: dish.accent }
                          : { color: "#1E2420" }
                      }
                      className="w-10 h-10 rounded-full bg-[#F3EFE7] flex items-center justify-center mb-2 transition-colors"
                    >
                      <Icon className="w-4.5 h-4.5" />
                    </span>
                    <span
                      className={`text-[11.5px] leading-none font-semibold ${
                        isActive ? "text-[#181E1A]" : "text-[#1E2420]/68"
                      }`}
                    >
                      {dish.shortLabel}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Primary CTA pill */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => openAuth("register")}
                className="inline-flex items-center gap-3 pl-5 pr-2 py-2 rounded-full bg-white border border-[#1E2420]/10 shadow-[0_10px_30px_-14px_rgba(30,36,32,0.2)] hover:shadow-[0_14px_34px_-14px_rgba(30,36,32,0.28)] transition group cursor-pointer"
              >
                <span className="text-[13.5px] font-medium text-[#1E2420]/80">
                  Order{" "}
                  <strong className="font-semibold text-[#181E1A]">{activeDish.label}</strong>{" "}
                  dishes with Genie
                </span>
                <span className="w-9 h-9 rounded-full bg-[#34523A] group-hover:bg-[#27402C] text-white flex items-center justify-center transition">
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                </span>
              </button>
            </div>

            {/* Compact stats */}
            <div className="flex flex-wrap items-center gap-x-8 gap-y-4 pt-3 border-t border-[#1E2420]/10 max-w-md">
              <div>
                <div className="font-display text-[26px] font-medium leading-none text-[#181E1A]">
                  120
                </div>
                <div className="text-[11.5px] text-[#1E2420]/55 mt-1">Restaurants</div>
              </div>
              <div>
                <div className="font-display text-[26px] font-medium leading-none text-[#181E1A]">
                  3,000+
                </div>
                <div className="text-[11.5px] text-[#1E2420]/55 mt-1">Dishes</div>
              </div>
              <div>
                <div className="font-display text-[26px] font-medium leading-none text-[#181E1A]">
                  6
                </div>
                <div className="text-[11.5px] text-[#1E2420]/55 mt-1">Cities</div>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT SIDE — Full-bleed edge-to-edge giant rolling dish ring */}
        <div className="w-full lg:w-[54%] xl:w-[56%] relative z-10 animate-rise-delay">
          <OrbitDishShowcase
            activeIndex={activeIndex}
            rotationStep={rotationStep}
            onSelectIndex={selectDish}
            onPrev={handlePrev}
            onNext={handleNext}
            onHoverChange={setRingPaused}
          />
        </div>
      </main>

      {/* Minimal quiet footer */}
      <footer className="relative z-40 w-full max-w-[1440px] mx-auto px-6 sm:px-10 lg:px-14 pb-5 pt-3 flex flex-wrap items-center justify-between gap-3 text-[12px] text-[#1E2420]/54">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#34523A]" />
            Allergen &amp; diet checks on every dish
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#34523A]" />
            Always confirms before placing an order
          </span>
        </div>
        <span>Bengaluru &middot; Mumbai &middot; Delhi &middot; Hyderabad &middot; Chennai &middot; Pune</span>
      </footer>

      {/* Sign In / Register / Forgot Password OTP Modal */}
      <AuthModal
        isOpen={modalOpen}
        initialMode={modalMode}
        initialDiet={activeDish.id}
        onClose={() => setModalOpen(false)}
        onAuthenticated={onAuthenticated}
      />
    </div>
  );
}
