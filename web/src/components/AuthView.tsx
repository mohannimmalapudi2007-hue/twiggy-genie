import { useState } from "react";
import {
  Sparkles,
  ShieldCheck,
  CheckCircle2,
  MapPin,
  Eye,
  EyeOff,
  ArrowLeft,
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
const ALLERGENS = ["peanut", "tree_nut", "dairy", "gluten", "soy", "egg", "shellfish"];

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
        className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-[#242A26]/12 bg-[#FDFBF7] text-sm text-[#242A26] placeholder:text-[#242A26]/40 transition focus:outline-none focus:bg-white focus:border-[#46664B] focus:ring-2 focus:ring-[#6B8F71]/25"
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Hide password" : "Show password"}
        className="absolute inset-y-0 right-0 px-3 flex items-center text-[#242A26]/45 hover:text-[#242A26] transition"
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

  return (
    <div className="relative min-h-screen overflow-hidden flex flex-col bg-[#FDFBF7]">
      {/* Full-bleed steaming rice bowl background + subtle warm veil for readability */}
      <div className="pointer-events-none select-none fixed inset-0 z-0 overflow-hidden">
        <img
          src="/hero-bowl.jpg"
          alt=""
          aria-hidden="true"
          className="hero-float w-full h-full object-cover object-center scale-[1.06]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(253,251,247,0.12)_0%,rgba(253,251,247,0.38)_68%,rgba(253,251,247,0.58)_100%)]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#FDFBF7]/55 via-[#FDFBF7]/10 to-[#FDFBF7]/32"
        />
        <HeroBowl3D
          mode="overlay"
          className="absolute inset-0 w-full h-full opacity-95"
        />
      </div>

      {/* Calm minimal header */}
      <header className="relative z-10 w-full max-w-6xl mx-auto px-5 sm:px-8 pt-6 pb-2 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#3F5E44] text-white flex items-center justify-center shadow-xs">
            <Sparkles className="w-4 h-4" />
          </div>
          <span className="font-semibold text-[15px] tracking-tight text-[#242A26]">
            Twiggy Genie
          </span>
        </div>
        <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-[#242A26]/75 bg-white/85 backdrop-blur-xs border border-[#242A26]/10 px-3 py-1.5 rounded-full shadow-2xs">
          <MapPin className="w-3.5 h-3.5 text-[#3F5E44]" />
          Available in 6 Indian cities
        </span>
      </header>

      {/* Main split hero + auth card floating cleanly over the background */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-5 sm:px-8 py-8 md:py-12">
        <div className="max-w-6xl w-full grid lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          {/* Left column: clear, human value proposition */}
          <div className="lg:col-span-7 space-y-6 max-w-xl">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/85 backdrop-blur-xs border border-[#3F5E44]/15 text-[#3F5E44] text-xs font-semibold tracking-wide shadow-2xs">
              <Sparkles className="w-3.5 h-3.5" />
              Your personal food ordering assistant
            </div>

            <div className="space-y-4">
              <h1 className="font-display text-4xl sm:text-[52px] font-medium leading-[1.08] tracking-tight text-[#1A201C] drop-shadow-[0_1px_12px_rgba(253,251,247,0.9)]">
                Good food, ordered just the way you like it.
              </h1>
              <p className="text-[15px] sm:text-base text-[#1E2420]/82 leading-relaxed max-w-lg font-medium drop-shadow-[0_1px_8px_rgba(253,251,247,0.9)]">
                Tell Genie what you&apos;re craving in English or Hinglish. It remembers your diet,
                avoids ingredients you&apos;re allergic to, stays within your budget, and always
                asks before placing an order.
              </p>
            </div>

            {/* Three plain-language benefits */}
            <div className="space-y-3.5 pt-1">
              <div className="flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-xl bg-white/90 backdrop-blur-xs border border-[#242A26]/10 shadow-xs flex items-center justify-center shrink-0 mt-0.5">
                  <ShieldCheck className="w-4 h-4 text-[#3F5E44]" />
                </div>
                <div>
                  <div className="text-sm font-semibold text-[#1E2420]">
                    Matches your diet &amp; allergies
                  </div>
                  <div className="text-xs sm:text-[13px] text-[#1E2420]/75 mt-0.5">
                    Vegetarian, Jain, Eggetarian, or Non-Veg — dishes that don&apos;t fit are kept
                    out automatically.
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-xl bg-white/90 backdrop-blur-xs border border-[#242A26]/10 shadow-xs flex items-center justify-center shrink-0 mt-0.5">
                  <CheckCircle2 className="w-4 h-4 text-[#3F5E44]" />
                </div>
                <div>
                  <div className="text-sm font-semibold text-[#1E2420]">
                    Always confirms before you pay
                  </div>
                  <div className="text-xs sm:text-[13px] text-[#1E2420]/75 mt-0.5">
                    Review your dishes, total price, and delivery time before anything is ordered.
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-xl bg-white/90 backdrop-blur-xs border border-[#242A26]/10 shadow-xs flex items-center justify-center shrink-0 mt-0.5">
                  <MapPin className="w-4 h-4 text-[#C8563E]" />
                </div>
                <div>
                  <div className="text-sm font-semibold text-[#1E2420]">
                    Live updates from kitchen to door
                  </div>
                  <div className="text-xs sm:text-[13px] text-[#1E2420]/75 mt-0.5">
                    Track every step across Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, and Pune.
                  </div>
                </div>
              </div>
            </div>

            {/* Subtle example chat card */}
            <div className="inline-flex items-center gap-3 px-4 py-3 rounded-2xl bg-white/88 backdrop-blur-xs border border-[#242A26]/10 shadow-xs max-w-md">
              <div className="w-7 h-7 rounded-lg bg-[#F4F1EA] flex items-center justify-center shrink-0">
                <Sparkles className="w-3.5 h-3.5 text-[#3F5E44]" />
              </div>
              <p className="text-xs sm:text-[13px] text-[#242A26]/80 leading-snug">
                Try saying:{" "}
                <span className="font-semibold text-[#1E2420]">
                  &ldquo;Something spicy under ₹300, no peanuts, veg&rdquo;
                </span>
              </p>
            </div>

            {/* Simple stats strip */}
            <div className="flex items-center gap-7 sm:gap-10 pt-3 border-t border-[#242A26]/12">
              <div>
                <div className="font-display text-2xl font-semibold text-[#1E2420]">120</div>
                <div className="text-xs font-medium text-[#1E2420]/65">Restaurants</div>
              </div>
              <div>
                <div className="font-display text-2xl font-semibold text-[#1E2420]">3,000+</div>
                <div className="text-xs font-medium text-[#1E2420]/65">Curated dishes</div>
              </div>
              <div>
                <div className="font-display text-2xl font-semibold text-[#1E2420]">6</div>
                <div className="text-xs font-medium text-[#1E2420]/65">Indian cities</div>
              </div>
            </div>
          </div>

          {/* Right column: crisp frosted authentication card */}
          <div className="lg:col-span-5 w-full max-w-[440px] mx-auto lg:ml-auto lg:mr-0">
            <div className="bg-white/95 backdrop-blur-md rounded-[22px] border border-[#242A26]/12 shadow-[0_18px_48px_-16px_rgba(36,42,38,0.18)] p-6 sm:p-7">
              {mode === "register" || mode === "login" ? (
                <div className="flex gap-1.5 mb-6 bg-[#F4F1EA] p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => switchMode("register")}
                    className={`flex-1 py-2 text-sm font-medium rounded-lg transition ${
                      mode === "register"
                        ? "bg-white text-[#242A26] shadow-xs"
                        : "text-[#242A26]/60 hover:text-[#242A26]"
                    }`}
                  >
                    Create Account
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode("login")}
                    className={`flex-1 py-2 text-sm font-medium rounded-lg transition ${
                      mode === "login"
                        ? "bg-white text-[#242A26] shadow-xs"
                        : "text-[#242A26]/60 hover:text-[#242A26]"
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
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#242A26]/60 hover:text-[#242A26] mb-3 transition"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back to Sign In
                  </button>
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-[#F4F1EA] text-[#3F5E44] flex items-center justify-center">
                      <Mail className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-base font-semibold text-[#242A26]">
                        {mode === "forgot" ? "Reset your password" : "Enter verification code"}
                      </h2>
                      <p className="text-xs text-[#242A26]/60">
                        {mode === "forgot"
                          ? "We'll email a 6-digit code to your account."
                          : `Enter the 6-digit code sent to ${email}.`}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="mb-4 p-3 rounded-xl bg-[#E8735A]/10 border border-[#E8735A]/30 text-[#B4462E] text-xs sm:text-[13px]"
                >
                  {error}
                </div>
              )}

              {notice && (
                <div
                  role="status"
                  className="mb-4 p-3 rounded-xl bg-[#3F5E44]/10 border border-[#3F5E44]/25 text-[#2F4A33] text-xs sm:text-[13px]"
                >
                  {notice}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === "register" && (
                  <div>
                    <label
                      htmlFor="auth-name"
                      className="block text-xs font-medium text-[#242A26]/75 mb-1.5"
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
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#242A26]/12 bg-[#FDFBF7] text-sm text-[#242A26] placeholder:text-[#242A26]/40 transition focus:outline-none focus:bg-white focus:border-[#46664B] focus:ring-2 focus:ring-[#6B8F71]/25"
                    />
                  </div>
                )}

                {mode !== "reset" && (
                  <div>
                    <label
                      htmlFor="auth-email"
                      className="block text-xs font-medium text-[#242A26]/75 mb-1.5"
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
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#242A26]/12 bg-[#FDFBF7] text-sm text-[#242A26] placeholder:text-[#242A26]/40 transition focus:outline-none focus:bg-white focus:border-[#46664B] focus:ring-2 focus:ring-[#6B8F71]/25"
                    />
                  </div>
                )}

                {(mode === "register" || mode === "login") && (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="auth-password"
                        className="block text-xs font-medium text-[#242A26]/75"
                      >
                        Password
                      </label>
                      {mode === "login" && (
                        <button
                          type="button"
                          onClick={() => switchMode("forgot")}
                          className="text-xs font-medium text-[#3F5E44] hover:text-[#2F4A33] hover:underline transition"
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
                        className="block text-xs font-medium text-[#242A26]/75 mb-1.5"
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
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#242A26]/12 bg-[#FDFBF7] text-base font-semibold tracking-[0.35em] text-center text-[#242A26] placeholder:text-[#242A26]/30 transition focus:outline-none focus:bg-white focus:border-[#46664B] focus:ring-2 focus:ring-[#6B8F71]/25"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="auth-new-password"
                        className="block text-xs font-medium text-[#242A26]/75 mb-1.5"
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
                        className="block text-xs font-medium text-[#242A26]/75 mb-1.5"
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
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="auth-city"
                          className="block text-xs font-medium text-[#242A26]/75 mb-1.5"
                        >
                          City
                        </label>
                        <select
                          id="auth-city"
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          className="w-full px-3 py-2.5 rounded-xl border border-[#242A26]/12 bg-[#FDFBF7] text-sm text-[#242A26] focus:outline-none focus:bg-white focus:border-[#46664B] focus:ring-2 focus:ring-[#6B8F71]/25"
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
                          className="block text-xs font-medium text-[#242A26]/75 mb-1.5"
                        >
                          Food preference
                        </label>
                        <select
                          id="auth-diet"
                          value={diet}
                          onChange={(e) => setDiet(e.target.value as Diet)}
                          className="w-full px-3 py-2.5 rounded-xl border border-[#242A26]/12 bg-[#FDFBF7] text-sm text-[#242A26] focus:outline-none focus:bg-white focus:border-[#46664B] focus:ring-2 focus:ring-[#6B8F71]/25"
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
                        className="block text-xs font-medium text-[#242A26]/75 mb-1.5"
                      >
                        Typical meal budget (₹, optional)
                      </label>
                      <input
                        id="auth-budget"
                        type="number"
                        min={50}
                        value={budget}
                        onChange={(e) => setBudget(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#242A26]/12 bg-[#FDFBF7] text-sm text-[#242A26] focus:outline-none focus:bg-white focus:border-[#46664B] focus:ring-2 focus:ring-[#6B8F71]/25"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#242A26]/75 mb-2">
                        Allergies to avoid
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {ALLERGENS.map((a) => {
                          const active = allergens.includes(a);
                          return (
                            <button
                              key={a}
                              type="button"
                              onClick={() => toggleAllergen(a)}
                              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition ${
                                active
                                  ? "bg-[#3F5E44] text-white border-[#3F5E44] shadow-2xs"
                                  : "bg-[#F4F1EA]/80 text-[#242A26]/75 border-transparent hover:bg-[#EAE5DA]"
                              }`}
                            >
                              {a.replace("_", " ")}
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
                  className="w-full py-2.5 mt-1 rounded-xl bg-[#3F5E44] hover:bg-[#324B36] text-white font-semibold text-sm shadow-xs transition disabled:opacity-50"
                >
                  {loading
                    ? "Please wait..."
                    : mode === "register"
                      ? "Create account & start ordering"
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
                    className="w-full text-center text-xs font-medium text-[#3F5E44] hover:underline disabled:opacity-50"
                  >
                    Didn&apos;t receive it? Send a new code
                  </button>
                )}
              </form>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
