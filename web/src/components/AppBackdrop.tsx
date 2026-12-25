/**
 * Shared full-bleed multi-dish editorial backdrop rendered behind ALL three
 * authenticated tabs (Genie Chat, Orders, Profile & MCP).
 * Fills the outer margins with rich food bowls, garnishes, and subtle coral/sage
 * culinary arcs so every frosted-glass container glows harmoniously over the same scene.
 */
export function AppBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden bg-[#FAF5EB]"
    >
      {/* Subtle warm ambient studio light washes */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            "radial-gradient(900px circle at 12% 18%, rgba(232,115,90,0.12), transparent 58%), radial-gradient(920px circle at 88% 82%, rgba(94,130,100,0.14), transparent 58%), radial-gradient(760px circle at 50% 50%, rgba(255,252,245,0.65), transparent 72%)",
        }}
      />

      {/* Sculptural sweeping coral & sage curved arcs anchoring left & right margins */}
      <svg
        className="absolute inset-0 w-full h-full"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        {/* Left sweeping coral arc */}
        <circle
          cx="-110"
          cy="450"
          r="390"
          stroke="#E8735A"
          strokeOpacity="0.24"
          strokeWidth="46"
        />
        <circle
          cx="-110"
          cy="450"
          r="438"
          stroke="#34523A"
          strokeOpacity="0.16"
          strokeWidth="1.5"
          strokeDasharray="7 9"
        />

        {/* Right sweeping sage arc */}
        <circle
          cx="1550"
          cy="450"
          r="395"
          stroke="#5E8264"
          strokeOpacity="0.22"
          strokeWidth="46"
        />
        <circle
          cx="1550"
          cy="450"
          r="444"
          stroke="#E8735A"
          strokeOpacity="0.22"
          strokeWidth="1.5"
          strokeDasharray="7 9"
        />

        {/* Delicate floating spice rings for editorial rhythm */}
        <circle cx="235" cy="445" r="9" stroke="#E8735A" strokeOpacity="0.4" strokeWidth="1.5" />
        <circle cx="1215" cy="440" r="7" stroke="#34523A" strokeOpacity="0.35" strokeWidth="1.5" />
        <circle cx="268" cy="472" r="3.5" fill="#34523A" fillOpacity="0.28" />
        <circle cx="1186" cy="410" r="3.5" fill="#E8735A" fillOpacity="0.35" />
      </svg>

      {/* Top-left dish bowl — Paneer Tikka Pulao */}
      <div className="absolute -top-[90px] -left-[105px] w-[280px] h-[280px] sm:w-[340px] sm:h-[340px] lg:w-[400px] lg:h-[400px] rounded-full overflow-hidden bg-[#232729] shadow-[0_32px_70px_-20px_rgba(25,32,27,0.34)]">
        <img
          src="/dishes/veg.jpg"
          alt=""
          draggable={false}
          className="w-full h-full object-cover scale-[1.37]"
        />
      </div>

      {/* Bottom-left dish bowl — Sattvic Dal Khichdi */}
      <div className="absolute -bottom-[110px] -left-[110px] w-[290px] h-[290px] sm:w-[350px] sm:h-[350px] lg:w-[410px] lg:h-[410px] rounded-full overflow-hidden bg-[#232729] shadow-[0_32px_70px_-20px_rgba(25,32,27,0.34)]">
        <img
          src="/dishes/jain.jpg"
          alt=""
          draggable={false}
          className="w-full h-full object-cover scale-[1.37]"
        />
      </div>

      {/* Top-right dish bowl — Masala Egg Rice */}
      <div className="absolute -top-[100px] -right-[105px] w-[280px] h-[280px] sm:w-[340px] sm:h-[340px] lg:w-[400px] lg:h-[400px] rounded-full overflow-hidden bg-[#232729] shadow-[0_32px_70px_-20px_rgba(25,32,27,0.34)]">
        <img
          src="/dishes/egg.jpg"
          alt=""
          draggable={false}
          className="w-full h-full object-cover scale-[1.37]"
        />
      </div>

      {/* Bottom-right dish bowl — Hyderabadi Chicken Biryani */}
      <div className="absolute -bottom-[115px] -right-[110px] w-[290px] h-[290px] sm:w-[350px] sm:h-[350px] lg:w-[410px] lg:h-[410px] rounded-full overflow-hidden bg-[#232729] shadow-[0_32px_70px_-20px_rgba(25,32,27,0.34)]">
        <img
          src="/dishes/nonveg.jpg"
          alt=""
          draggable={false}
          className="w-full h-full object-cover scale-[1.37]"
        />
      </div>

      {/* Subtle warm centerpiece dish softly glowing right behind the glassy cards */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[560px] h-[560px] sm:w-[680px] sm:h-[680px] rounded-full overflow-hidden bg-[#232729] opacity-55 shadow-[0_40px_100px_-20px_rgba(25,32,27,0.22)]">
        <img
          src="/dishes/nonveg.jpg"
          alt=""
          draggable={false}
          className="w-full h-full object-cover scale-[1.37]"
        />
      </div>

      {/* Natural scattered finishing garnishes on the open left & right margins */}
      <img
        src="/dishes/garnish-mint.jpg"
        alt=""
        draggable={false}
        className="hidden md:block absolute top-[38%] left-[4%] w-[78px] lg:w-[92px] -rotate-[24deg] mix-blend-multiply brightness-[1.06] contrast-[1.06]"
      />
      <img
        src="/dishes/garnish-chilli.jpg"
        alt=""
        draggable={false}
        className="hidden md:block absolute top-[57%] left-[8%] w-[52px] lg:w-[62px] rotate-[30deg] mix-blend-multiply brightness-[1.06] contrast-[1.06]"
      />
      <img
        src="/dishes/garnish-cashew.jpg"
        alt=""
        draggable={false}
        className="hidden md:block absolute top-[36%] right-[5%] w-[60px] lg:w-[72px] rotate-[18deg] mix-blend-multiply brightness-[1.07] contrast-[1.08]"
      />
      <img
        src="/dishes/garnish-mint.jpg"
        alt=""
        draggable={false}
        className="hidden md:block absolute top-[56%] right-[4%] w-[72px] lg:w-[86px] rotate-[145deg] mix-blend-multiply brightness-[1.06] contrast-[1.06]"
      />
      <img
        src="/dishes/garnish-chilli.jpg"
        alt=""
        draggable={false}
        className="hidden lg:block absolute top-[18%] left-[19%] w-[46px] -rotate-[35deg] mix-blend-multiply brightness-[1.06] contrast-[1.06]"
      />
      <img
        src="/dishes/garnish-cashew.jpg"
        alt=""
        draggable={false}
        className="hidden lg:block absolute bottom-[17%] right-[19%] w-[54px] -rotate-[22deg] mix-blend-multiply brightness-[1.07] contrast-[1.08]"
      />

      {/* Gentle atmospheric veil so text inside translucent glass cards stays effortless to read */}
      <div className="absolute inset-0 bg-[#FAF5EB]/14" />
    </div>
  );
}
