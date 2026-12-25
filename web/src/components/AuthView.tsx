import { useState, useEffect } from "react";
import {
  Sparkles,
  ShieldCheck,
  CheckCircle2,
  Eye,
  EyeOff,
  ArrowLeft,
  ArrowRight,
  Mail,
} from "lucide-react";
import { api } from "../api";
import type { Diet, Profile } from "../types";
import { HeroBowl3D } from "./HeroBowl3D";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
const DIETS: Array<{ value: Diet; label: string }> = [
  { value: "veg", label: "Vegetarian" },
  { value: "jain", label: "Jain" },
  { value: "eggetarian", label: "Eggetarian" },
  { value: "nonveg", label: "Non-Veg" },
];
const ALLERGENS: Array<{ value: string; label: string }> = [
  { value: "peanut", label: "Peanut" },
  { value: "tree_nut", label: "Tree nut" },
  { value: "dairy", label: "Dairy" },
  { value: "gluten", label: "Gluten" },
  { value: "soy", label: "Soy" },
  { value: "egg", label: "Egg" },
  { value: "shellfish", label: "Shellfish" },
];

const SAMPLE_PROMPTS = [
  {
    text: "Spicy veg dinner under ₹300, no peanuts",
    meta: "Filtered for diet & allergy · ETA 19 min",
  },
  {
    text: "Light Jain lunch, mild and fresh",
    meta: "Jain-friendly · Mild spice · Preview ready",
  },
  {
    text: "Chicken biryani for two in Mumbai",
    meta: "2 items · Total confirmed before ordering",
  },
];

function PasswordInput({
  id,
  value,
  onChange,
  placeholder,
  minLength,
  required = true,
  autoComplete,
}: {
  id?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  minLength?: number;
  required?: boolean;
  autoComplete?: string;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <input
        id={id}
        type={visible ? "text" : "password"}
        required={required}
        minLength={minLength}
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-[#1E2420]/12 bg-[#FAF7F2]/60 text-[13.5px] text-[#1E2420] placeholder:text-[#1E2420]/38 transition focus:outline-none focus:bg-white focus:border-[#34523A] focus:ring-3 focus:ring-[#5E8264]/18"
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Hide password" : "Show password"}
        className="absolute inset-y-0 right-0 px-3 flex items-center text-[#1E2420]/40 hover:text-[#1E2420] transition cursor-pointer"
      >
        {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </div>
  );
}

type AuthMode = "register" | "login" | "forgot" | "reset";

export function AuthView({ onAuthenticated }: { onAuthenticated: (p: Profile) => void }) {
  const [mode, setMode] = useState<AuthMode>("register");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [city, setCity] = useState("Bengaluru");
  const [diet, setDiet] = useState<Diet>("veg");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [budget, setBudget] = useState("500");

  // Password reset state
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");

  // Subtle rotating prompt showcase
  const [promptIdx, setPromptIdx] = useState(0);
  useEffect(() => {
    const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;
    const t = setInterval(() => {
      setPromptIdx((i) => (i + 1) % SAMPLE_PROMPTS.length);
    }, 4500);
    return () => clearInterval(t);
  }, []);

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function switchMode(next: AuthMode) {
    setMode(next);
    setError(null);
    if (next !== "login") setNotice(null);
  }

  function toggleAllergen(a: string) {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      if (mode === "login") {
        const res = await api.login({ email, password });
        onAuthenticated(res.profile);
      } else if (mode === "register") {
        const res = await api.register({
          email,
          password,
          name: name.trim() || "Twiggy User",
          city,
          diet,
          allergens,
          defaultBudget: budget ? Number(budget) : null,
        });
        onAuthenticated(res.profile);
      } else if (mode === "forgot") {
        const res = await api.forgotPassword(email.trim());
        setNotice(
          res.emailConfigured === false
            ? "Verification code generated (local dev mode — check server logs)."
            : res.message
        );
        setOtp("");
        setNewPassword("");
        setConfirmNewPassword("");
        setMode("reset");
      } else if (mode === "reset") {
        if (newPassword !== confirmNewPassword) {
          setError("Passwords do not match.");
          return;
        }
        const res = await api.resetPassword({
          email: email.trim(),
          otp: otp.trim(),
          newPassword,
        });
        setPassword("");
        setOtp("");
        setNewPassword("");
        setConfirmNewPassword("");
        setMode("login");
        setNotice(res.message || "Password updated. You can sign in now.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleResendOtp() {
    if (!email.trim()) return;
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const res = await api.forgotPassword(email.trim());
      setNotice(
        res.emailConfigured === false
          ? "A fresh code was generated (local dev mode — check server logs)."
          : "A fresh 6-digit code has been sent if your account exists."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not resend code.");
    } finally {
      setLoading(false);
    }
  }

  const activePrompt = SAMPLE_PROMPTS[promptIdx];

  return (
    <div className="min-h-screen landing-canvas flex flex-col">
      {/* Minimal editorial header */}
      <header className="w-full max-w-[1280px] mx-auto px-6 sm:px-10 pt-6 pb-2 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-[10px] bg-[#34523A] text-white flex items-center justify-center shadow-xs">
            <Sparkles className="w-4 h-4" />
          </div>
          <span className="font-semibold text-[15px] tracking-[-0.015em] text-[#1E2420]">
            Twiggy Genie
          </span>
        </div>

        <p className="hidden md:block text-[12px] tracking-wide text-[#1E2420]/50">
          Bengaluru &middot; Mumbai &middot; Delhi &middot; Hyderabad &middot; Chennai &middot; Pune
        </p>
        <span className="md:hidden text-[11.5px] font-medium text-[#1E2420]/60">
          6 Indian cities
        </span>
      </header>

      {/* Balanced 3-zone editorial showcase: Copy | Steaming Bowl | Auth Card */}
      <main className="flex-1 flex items-center justify-center w-full max-w-[1280px] mx-auto px-6 sm:px-10 py-6 lg:py-10">
        <div className="w-full grid lg:grid-cols-12 gap-8 lg:gap-6 items-center">
          {/* Zone 1: Editorial Copy & Live Prompt Preview */}
          <div className="lg:col-span-4 space-y-6 animate-rise">
            <div className="inline-flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-[0.12em] text-[#34523A]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#34523A]" />
              Smart food ordering
            </div>

            <h1 className="font-display text-[38px] sm:text-[44px] xl:text-[48px] font-medium leading-[1.08] tracking-[-0.025em] text-[#181E1A]">
              Good food, ordered{" "}
              <em className="italic font-normal text-[#34523A] whitespace-nowrap">just the way</em>{" "}
              you like it.
            </h1>

            <p className="text-[14.5px] sm:text-[15px] text-[#1E2420]/68 leading-[1.65] max-w-[38ch]">
              Ask in English or Hinglish. Genie remembers your diet, avoids allergens, respects
              your budget, and always checks with you before ordering.
            </p>

            {/* Quiet interactive prompt preview */}
            <div className="rounded-2xl bg-white/85 backdrop-blur-xs border border-[#1E2420]/8 p-3.5 shadow-[0_6px_24px_-12px_rgba(30,36,32,0.08)] max-w-sm min-h-[88px] flex flex-col justify-between">
              <div className="flex items-start gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-[#F2EEE6] flex items-center justify-center shrink-0 mt-0.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#34523A]" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-medium text-[#1E2420] leading-snug">
                    &ldquo;{activePrompt.text}&rdquo;
                  </div>
                  <div className="flex items-center gap-1.5 mt-1 text-[11.5px] text-[#34523A] font-medium">
                    <CheckCircle2 className="w-3 h-3 shrink-0" />
                    <span>{activePrompt.meta}</span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 mt-3 pl-9">
                {SAMPLE_PROMPTS.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-label={`Show example ${i + 1}`}
                    onClick={() => setPromptIdx(i)}
                    className={`h-1 rounded-full transition-all cursor-pointer ${
                      i === promptIdx ? "w-5 bg-[#34523A]" : "w-1.5 bg-[#1E2420]/15 hover:bg-[#1E2420]/30"
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Crisp hairline stats */}
            <div className="flex items-center gap-8 pt-4 border-t border-[#1E2420]/10 max-w-sm">
              <div>
                <div className="font-display text-[26px] leading-none font-medium text-[#181E1A]">
                  120
                </div>
                <div className="text-[11.5px] text-[#1E2420]/55 mt-1.5">Restaurants</div>
              </div>
              <div>
                <div className="font-display text-[26px] leading-none font-medium text-[#181E1A]">
                  3,000+
                </div>
                <div className="text-[11.5px] text-[#1E2420]/55 mt-1.5">Dishes</div>
              </div>
              <div>
                <div className="font-display text-[26px] leading-none font-medium text-[#181E1A]">
                  6
                </div>
                <div className="text-[11.5px] text-[#1E2420]/55 mt-1.5">Cities</div>
              </div>
            </div>
          </div>

          {/* Zone 2: Clean, Unobstructed Steaming Bowl Showcase */}
          <div className="lg:col-span-4 flex flex-col items-center justify-center animate-rise-delay">
            <div className="relative w-full max-w-[400px] aspect-[4/3.5] flex items-center justify-center overflow-visible">
              {/* Wide seamless ambient sage-linen wash so white steam glows naturally with zero hard edge */}
              <div
                aria-hidden="true"
                className="absolute -inset-10 rounded-full bg-[radial-gradient(circle_at_50%_46%,rgba(222,228,215,0.58)_0%,rgba(238,234,225,0.32)_44%,rgba(250,247,242,0)_72%)] pointer-events-none"
              />
              <img
                src="/hero-bowl.jpg"
                alt="Steaming saffron biryani in a sage-rimmed ceramic bowl"
                className="hero-bowl-soft relative z-10 w-full h-full object-contain scale-[1.24] mix-blend-multiply select-none pointer-events-none"
              />
              {/* Soft rising white steam rising naturally out of the hot bowl */}
              <HeroBowl3D className="absolute -top-6 inset-x-0 bottom-0 z-20 w-full h-[calc(100%+1.5rem)]" />
            </div>

            <div className="flex items-center gap-4 text-[11.5px] text-[#1E2420]/55 mt-2">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#34523A]" />
                Allergen-checked
              </span>
              <span className="text-[#1E2420]/20">&bull;</span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#34523A]" />
                Confirm before ordering
              </span>
            </div>
          </div>

          {/* Zone 3: Crisp Tactile Auth Card */}
          <div className="lg:col-span-4 w-full max-w-[400px] mx-auto lg:ml-auto lg:mr-0 animate-rise-delay-2">
            <div className="bg-white rounded-[24px] border border-[#1E2420]/9 shadow-[0_24px_60px_-24px_rgba(30,36,32,0.16),0_2px_8px_-2px_rgba(30,36,32,0.04)] p-6 sm:p-7">
              {mode === "register" || mode === "login" ? (
                <div className="flex gap-1 mb-5 bg-[#F2EEE6] p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => switchMode("register")}
                    className={`flex-1 py-2 text-[13px] font-semibold rounded-[9px] transition cursor-pointer ${
                      mode === "register"
                        ? "bg-white text-[#1E2420] shadow-[0_1px_4px_rgba(30,36,32,0.08)]"
                        : "text-[#1E2420]/55 hover:text-[#1E2420]"
                    }`}
                  >
                    Create Account
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode("login")}
                    className={`flex-1 py-2 text-[13px] font-semibold rounded-[9px] transition cursor-pointer ${
                      mode === "login"
                        ? "bg-white text-[#1E2420] shadow-[0_1px_4px_rgba(30,36,32,0.08)]"
                        : "text-[#1E2420]/55 hover:text-[#1E2420]"
                    }`}
                  >
                    Sign In
                  </button>
                </div>
              ) : (
                <div className="mb-5">
                  <button
                    type="button"
                    onClick={() => switchMode("login")}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1E2420]/55 hover:text-[#1E2420] mb-3 transition cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back to Sign In
                  </button>
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-[#F2EEE6] text-[#34523A] flex items-center justify-center shrink-0">
                      <Mail className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-[15px] font-semibold text-[#1E2420]">
                        {mode === "forgot" ? "Reset your password" : "Enter verification code"}
                      </h2>
                      <p className="text-xs text-[#1E2420]/58">
                        {mode === "forgot"
                          ? "We'll email a 6-digit code to your account."
                          : `Sent to ${email}.`}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="mb-4 p-3 rounded-xl bg-[#D96950]/10 border border-[#D96950]/25 text-[#A53E28] text-xs leading-relaxed"
                >
                  {error}
                </div>
              )}

              {notice && (
                <div
                  role="status"
                  className="mb-4 p-3 rounded-xl bg-[#34523A]/8 border border-[#34523A]/20 text-[#28422E] text-xs leading-relaxed"
                >
                  {notice}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-3.5">
                {mode === "register" && (
                  <div>
                    <label
                      htmlFor="auth-name"
                      className="block text-[11.5px] font-semibold text-[#1E2420]/70 mb-1"
                    >
                      Your name
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      autoComplete="name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Aarav"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#1E2420]/12 bg-[#FAF7F2]/60 text-[13.5px] text-[#1E2420] placeholder:text-[#1E2420]/38 transition focus:outline-none focus:bg-white focus:border-[#34523A] focus:ring-3 focus:ring-[#5E8264]/18"
                    />
                  </div>
                )}

                {mode !== "reset" && (
                  <div>
                    <label
                      htmlFor="auth-email"
                      className="block text-[11.5px] font-semibold text-[#1E2420]/70 mb-1"
                    >
                      Email address
                    </label>
                    <input
                      id="auth-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#1E2420]/12 bg-[#FAF7F2]/60 text-[13.5px] text-[#1E2420] placeholder:text-[#1E2420]/38 transition focus:outline-none focus:bg-white focus:border-[#34523A] focus:ring-3 focus:ring-[#5E8264]/18"
                    />
                  </div>
                )}

                {(mode === "register" || mode === "login") && (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label
                        htmlFor="auth-password"
                        className="block text-[11.5px] font-semibold text-[#1E2420]/70"
                      >
                        Password
                      </label>
                      {mode === "login" && (
                        <button
                          type="button"
                          onClick={() => switchMode("forgot")}
                          className="text-[11.5px] font-semibold text-[#34523A] hover:underline transition cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <PasswordInput
                      id="auth-password"
                      value={password}
                      onChange={setPassword}
                      minLength={mode === "register" ? 8 : 1}
                      autoComplete={mode === "register" ? "new-password" : "current-password"}
                      placeholder={
                        mode === "register" ? "At least 8 characters" : "Enter your password"
                      }
                    />
                  </div>
                )}

                {mode === "reset" && (
                  <>
                    <div>
                      <label
                        htmlFor="auth-otp"
                        className="block text-[11.5px] font-semibold text-[#1E2420]/70 mb-1"
                      >
                        6-digit code
                      </label>
                      <input
                        id="auth-otp"
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]{6}"
                        maxLength={6}
                        required
                        value={otp}
                        onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                        placeholder="000000"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#1E2420]/12 bg-[#FAF7F2]/60 text-base font-semibold tracking-[0.35em] text-center text-[#1E2420] placeholder:text-[#1E2420]/25 transition focus:outline-none focus:bg-white focus:border-[#34523A] focus:ring-3 focus:ring-[#5E8264]/18"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="auth-new-password"
                        className="block text-[11.5px] font-semibold text-[#1E2420]/70 mb-1"
                      >
                        New password
                      </label>
                      <PasswordInput
                        id="auth-new-password"
                        value={newPassword}
                        onChange={setNewPassword}
                        minLength={8}
                        autoComplete="new-password"
                        placeholder="At least 8 characters"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="auth-confirm-password"
                        className="block text-[11.5px] font-semibold text-[#1E2420]/70 mb-1"
                      >
                        Confirm new password
                      </label>
                      <PasswordInput
                        id="auth-confirm-password"
                        value={confirmNewPassword}
                        onChange={setConfirmNewPassword}
                        minLength={8}
                        autoComplete="new-password"
                        placeholder="Re-enter your new password"
                      />
                    </div>
                  </>
                )}

                {mode === "register" && (
                  <>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label
                          htmlFor="auth-city"
                          className="block text-[11.5px] font-semibold text-[#1E2420]/70 mb-1"
                        >
                          City
                        </label>
                        <select
                          id="auth-city"
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          className="w-full px-3 py-2.5 rounded-xl border border-[#1E2420]/12 bg-[#FAF7F2]/60 text-[13px] text-[#1E2420] focus:outline-none focus:bg-white focus:border-[#34523A] focus:ring-3 focus:ring-[#5E8264]/18"
                        >
                          {CITIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label
                          htmlFor="auth-diet"
                          className="block text-[11.5px] font-semibold text-[#1E2420]/70 mb-1"
                        >
                          Food preference
                        </label>
                        <select
                          id="auth-diet"
                          value={diet}
                          onChange={(e) => setDiet(e.target.value as Diet)}
                          className="w-full px-3 py-2.5 rounded-xl border border-[#1E2420]/12 bg-[#FAF7F2]/60 text-[13px] text-[#1E2420] focus:outline-none focus:bg-white focus:border-[#34523A] focus:ring-3 focus:ring-[#5E8264]/18"
                        >
                          {DIETS.map((d) => (
                            <option key={d.value} value={d.value}>
                              {d.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="auth-budget"
                        className="block text-[11.5px] font-semibold text-[#1E2420]/70 mb-1"
                      >
                        Typical meal budget (₹, optional)
                      </label>
                      <input
                        id="auth-budget"
                        type="number"
                        min={50}
                        value={budget}
                        onChange={(e) => setBudget(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-xl border border-[#1E2420]/12 bg-[#FAF7F2]/60 text-[13.5px] text-[#1E2420] focus:outline-none focus:bg-white focus:border-[#34523A] focus:ring-3 focus:ring-[#5E8264]/18"
                      />
                    </div>

                    <div>
                      <label className="block text-[11.5px] font-semibold text-[#1E2420]/70 mb-1.5">
                        Allergies to avoid
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {ALLERGENS.map((a) => {
                          const active = allergens.includes(a.value);
                          return (
                            <button
                              key={a.value}
                              type="button"
                              onClick={() => toggleAllergen(a.value)}
                              className={`px-2.5 py-1 rounded-lg text-[11.5px] font-medium border transition cursor-pointer ${
                                active
                                  ? "bg-[#34523A] text-white border-[#34523A]"
                                  : "bg-[#F2EEE6]/80 text-[#1E2420]/70 border-transparent hover:bg-[#E7E2D7]"
                              }`}
                            >
                              {a.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 mt-1 rounded-xl bg-[#34523A] hover:bg-[#2A422F] text-white font-semibold text-[13.5px] shadow-[0_6px_18px_-8px_rgba(52,82,58,0.65)] transition flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  {loading
                    ? "Please wait..."
                    : mode === "register"
                      ? (
                        <>
                          Start ordering
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )
                      : mode === "login"
                        ? "Sign In"
                        : mode === "forgot"
                          ? "Send verification code"
                          : "Update password"}
                </button>

                {mode === "reset" && (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleResendOtp}
                    className="w-full text-center text-xs font-medium text-[#34523A] hover:underline disabled:opacity-50 cursor-pointer"
                  >
                    Didn&apos;t receive it? Send a new code
                  </button>
                )}
              </form>
            </div>
          </div>
        </div>
      </main>

      {/* Quiet single-line footer */}
      <footer className="w-full max-w-[1280px] mx-auto px-6 sm:px-10 pb-5 pt-2 flex flex-wrap items-center justify-center sm:justify-between gap-2 text-[11.5px] text-[#1E2420]/45">
        <span>No hidden fees &middot; Diet &amp; allergen checks on every dish</span>
        <span>Cancel anytime before kitchen preparation</span>
      </footer>
    </div>
  );
}
