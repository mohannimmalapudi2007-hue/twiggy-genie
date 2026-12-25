/**
 * Calm, full-bleed warm sunlit oak wooden table backdrop shared across all three
 * authenticated tabs (Genie Chat, Orders, Profile & MCP).
 *
 * Uses realistic horizontal plank seams + organic SVG wood-grain turbulence +
 * diagonal morning light + a few subtle natural table accents near the edges.
 * Zero bowls and zero busy geometric arcs.
 *
 * Note: Once the image-generation quota resets (or if a custom photo is placed
 * at /public/table-bg.jpg), swap this easily for a single full-bleed <img>.
 */
export function AppBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden select-none"
      style={{
        backgroundColor: "#C8A47E",
        backgroundImage: [
          // Diagonal soft morning sunlight falling across the table from top-left
          "radial-gradient(ellipse 95% 80% at 18% 12%, rgba(255,244,224,0.42), rgba(255,244,224,0) 62%)",
          // Warm depth vignette at bottom-right & outer edges
          "radial-gradient(ellipse 90% 85% at 88% 90%, rgba(74,48,28,0.34), rgba(74,48,28,0) 62%)",
          // Realistic alternating weathered oak horizontal plank tones
          "linear-gradient(180deg, #D3B28E 0%, #CCA882 14.1%, #8A6546 14.25%, #8A6546 14.5%, #C9A47E 14.65%, #C19B74 28.4%, #7E5A3C 28.55%, #7E5A3C 28.8%, #D1B08C 28.95%, #C7A27B 42.7%, #835E3F 42.85%, #835E3F 43.1%, #C59F78 43.25%, #BC956E 57.0%, #7C583B 57.15%, #7C583B 57.4%, #CFAF8A 57.55%, #C49E77 71.3%, #825D3F 71.45%, #825D3F 71.7%, #C8A37C 71.85%, #BF9871 85.6%, #7D593C 85.75%, #7D593C 86.0%, #CBA781 86.15%, #BE976F 100%)",
        ].join(", "),
      }}
    >
      {/* Procedural organic oak wood-grain texture stretched softly across every plank */}
      <svg
        className="absolute inset-0 w-full h-full opacity-[0.26] mix-blend-multiply"
        preserveAspectRatio="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <filter id="oakGrain" x="0%" y="0%" width="100%" height="100%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.008 0.11"
              numOctaves="4"
              seed="11"
              result="noise"
            />
            <feColorMatrix
              type="matrix"
              values="
                0.35 0 0 0 0.25
                0.22 0 0 0 0.16
                0.12 0 0 0 0.08
                0    0 0 0.9 0
              "
            />
          </filter>
        </defs>
        <rect width="100%" height="100%" filter="url(#oakGrain)" />
      </svg>

      {/* Subtle plank highlight bevels along seams for tactile depth */}
      <div
        className="absolute inset-0 opacity-30"
        style={{
          backgroundImage:
            "repeating-linear-gradient(180deg, transparent 0%, transparent 14.0%, rgba(255,248,236,0.28) 14.12%, transparent 14.6%)",
        }}
      />

      {/* Quiet, organic table accents resting naturally near outer corners (zero bowls) */}
      <img
        src="/dishes/garnish-mint.jpg"
        alt=""
        draggable={false}
        className="hidden md:block absolute top-[12%] left-[3.5%] w-[88px] lg:w-[106px] -rotate-[26deg] mix-blend-multiply brightness-[1.08] contrast-[1.08] opacity-90 drop-shadow-[0_10px_14px_rgba(52,32,16,0.28)]"
      />
      <img
        src="/dishes/garnish-cashew.jpg"
        alt=""
        draggable={false}
        className="hidden md:block absolute bottom-[14%] left-[5%] w-[58px] lg:w-[68px] rotate-[22deg] mix-blend-multiply brightness-[1.08] contrast-[1.08] opacity-90 drop-shadow-[0_8px_12px_rgba(52,32,16,0.26)]"
      />
      <img
        src="/dishes/garnish-chilli.jpg"
        alt=""
        draggable={false}
        className="hidden md:block absolute top-[16%] right-[4%] w-[54px] lg:w-[64px] rotate-[38deg] mix-blend-multiply brightness-[1.08] contrast-[1.08] opacity-88 drop-shadow-[0_8px_12px_rgba(52,32,16,0.26)]"
      />
      <img
        src="/dishes/garnish-mint.jpg"
        alt=""
        draggable={false}
        className="hidden md:block absolute bottom-[11%] right-[3.5%] w-[82px] lg:w-[98px] rotate-[138deg] mix-blend-multiply brightness-[1.08] contrast-[1.08] opacity-88 drop-shadow-[0_10px_14px_rgba(52,32,16,0.28)]"
      />

      {/* Soft warm atmospheric veil keeping frosted glass cards ultra-calm and legible */}
      <div className="absolute inset-0 bg-[#FAF4EA]/18" />
    </div>
  );
}
