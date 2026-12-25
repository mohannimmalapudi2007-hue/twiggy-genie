import { useEffect, useState } from "react";
import { X, Eye, EyeOff, ArrowLeft, ArrowRight, Mail } from "lucide-react";
import { api } from "../api";
import type { Diet, Profile } from "../types";

export type AuthModalMode = "register" | "login" | "forgot" | "reset";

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
        className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-[#1E2420]/14 bg-[#FAF7F2]/65 text-[13.5px] text-[#1E2420] placeholder:text-[#1E2420]/40 transition focus:outline-none focus:bg-white focus:border-[#34523A] focus:ring-3 focus:ring-[#5E8264]/20"
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Hide password" : "Show password"}
        className="absolute inset-y-0 right-0 px-3 flex items-center text-[#1E2420]/45 hover:text-[#1E2420] transition cursor-pointer"
      >
        {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </div>
  );
}

export function AuthModal({
  isOpen,
  initialMode,
  initialDiet = "veg",
  onClose,
  onAuthenticated,
}: {
  isOpen: boolean;
  initialMode: "register" | "login";
  initialDiet?: Diet;
  onClose: () => void;
  onAuthenticated: (p: Profile) => void;
}) {
  const [mode, setMode] = useState<AuthModalMode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [city, setCity] = useState("Bengaluru");
  const [diet, setDiet] = useState<Diet>(initialDiet);
  const [allergens, setAllergens] = useState<string[]>([]);
  const [budget, setBudget] = useState("500");

  // Password reset state
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Sync mode & preselected diet whenever modal opens
  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setDiet(initialDiet);
      setError(null);
      setNotice(null);
    }
  }, [isOpen, initialMode, initialDiet]);

  // Close on Escape + lock page scroll while open
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  function switchMode(next: AuthModalMode) {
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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#1A201C]/42 backdrop-blur-[6px] animate-modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={
        mode === "register"
          ? "Create an account"
          : mode === "login"
            ? "Sign in"
            : "Reset password"
      }
    >
      <div
        className="relative w-full max-w-[430px] max-h-[92vh] overflow-y-auto bg-white rounded-[26px] border border-[#1E2420]/10 shadow-[0_32px_90px_-24px_rgba(20,26,22,0.38)] p-6 sm:p-7 animate-modal-pop"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close dialog"
          className="absolute top-4 right-4 w-8 h-8 rounded-full bg-[#F3EFE7] hover:bg-[#E8E2D6] text-[#1E2420]/65 hover:text-[#1E2420] flex items-center justify-center transition cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {mode === "register" || mode === "login" ? (
          <div className="pr-9 mb-5">
            <h2 className="font-display text-[24px] font-medium text-[#181E1A] leading-tight">
              {mode === "register" ? "Create your account" : "Welcome back"}
            </h2>
            <p className="text-[12.5px] text-[#1E2420]/58 mt-1">
              {mode === "register"
                ? "Save your diet, allergies, and typical budget once."
                : "Sign in to continue ordering with Genie."}
            </p>
            <div className="flex gap-1 mt-4 bg-[#F3EFE7] p-1 rounded-xl">
              <button
                type="button"
                onClick={() => switchMode("register")}
                className={`flex-1 py-2 text-[13px] font-semibold rounded-[9px] transition cursor-pointer ${
                  mode === "register"
                    ? "bg-white text-[#1E2420] shadow-[0_1px_4px_rgba(30,36,32,0.08)]"
                    : "text-[#1E2420]/55 hover:text-[#1E2420]"
                }`}
              >
                Register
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
          </div>
        ) : (
          <div className="pr-9 mb-5">
            <button
              type="button"
              onClick={() => switchMode("login")}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1E2420]/55 hover:text-[#1E2420] mb-3 transition cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Sign In
            </button>
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#F3EFE7] text-[#34523A] flex items-center justify-center shrink-0">
                <Mail className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-[16px] font-semibold text-[#1E2420]">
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
            className="mb-4 p-3 rounded-xl bg-[#E8735A]/12 border border-[#E8735A]/30 text-[#A13D27] text-xs leading-relaxed"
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
                htmlFor="modal-auth-name"
                className="block text-[11.5px] font-semibold text-[#1E2420]/72 mb-1"
              >
                Your name
              </label>
              <input
                id="modal-auth-name"
                type="text"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Aarav"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#1E2420]/14 bg-[#FAF7F2]/65 text-[13.5px] text-[#1E2420] placeholder:text-[#1E2420]/40 transition focus:outline-none focus:bg-white focus:border-[#34523A] focus:ring-3 focus:ring-[#5E8264]/20"
              />
            </div>
          )}

          {mode !== "reset" && (
            <div>
              <label
                htmlFor="modal-auth-email"
                className="block text-[11.5px] font-semibold text-[#1E2420]/72 mb-1"
              >
                Email address
              </label>
              <input
                id="modal-auth-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#1E2420]/14 bg-[#FAF7F2]/65 text-[13.5px] text-[#1E2420] placeholder:text-[#1E2420]/40 transition focus:outline-none focus:bg-white focus:border-[#34523A] focus:ring-3 focus:ring-[#5E8264]/20"
              />
            </div>
          )}

          {(mode === "register" || mode === "login") && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="modal-auth-password"
                  className="block text-[11.5px] font-semibold text-[#1E2420]/72"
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
                id="modal-auth-password"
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
                  htmlFor="modal-auth-otp"
                  className="block text-[11.5px] font-semibold text-[#1E2420]/72 mb-1"
                >
                  6-digit code
                </label>
                <input
                  id="modal-auth-otp"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="000000"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#1E2420]/14 bg-[#FAF7F2]/65 text-base font-semibold tracking-[0.35em] text-center text-[#1E2420] placeholder:text-[#1E2420]/25 transition focus:outline-none focus:bg-white focus:border-[#34523A] focus:ring-3 focus:ring-[#5E8264]/20"
                />
              </div>
              <div>
                <label
                  htmlFor="modal-auth-new-password"
                  className="block text-[11.5px] font-semibold text-[#1E2420]/72 mb-1"
                >
                  New password
                </label>
                <PasswordInput
                  id="modal-auth-new-password"
                  value={newPassword}
                  onChange={setNewPassword}
                  minLength={8}
                  autoComplete="new-password"
                  placeholder="At least 8 characters"
                />
              </div>
              <div>
                <label
                  htmlFor="modal-auth-confirm-password"
                  className="block text-[11.5px] font-semibold text-[#1E2420]/72 mb-1"
                >
                  Confirm new password
                </label>
                <PasswordInput
                  id="modal-auth-confirm-password"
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
                    htmlFor="modal-auth-city"
                    className="block text-[11.5px] font-semibold text-[#1E2420]/72 mb-1"
                  >
                    City
                  </label>
                  <select
                    id="modal-auth-city"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#1E2420]/14 bg-[#FAF7F2]/65 text-[13px] text-[#1E2420] focus:outline-none focus:bg-white focus:border-[#34523A] focus:ring-3 focus:ring-[#5E8264]/20"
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
                    htmlFor="modal-auth-diet"
                    className="block text-[11.5px] font-semibold text-[#1E2420]/72 mb-1"
                  >
                    Food preference
                  </label>
                  <select
                    id="modal-auth-diet"
                    value={diet}
                    onChange={(e) => setDiet(e.target.value as Diet)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#1E2420]/14 bg-[#FAF7F2]/65 text-[13px] text-[#1E2420] focus:outline-none focus:bg-white focus:border-[#34523A] focus:ring-3 focus:ring-[#5E8264]/20"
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
                  htmlFor="modal-auth-budget"
                  className="block text-[11.5px] font-semibold text-[#1E2420]/72 mb-1"
                >
                  Typical meal budget (₹, optional)
                </label>
                <input
                  id="modal-auth-budget"
                  type="number"
                  min={50}
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#1E2420]/14 bg-[#FAF7F2]/65 text-[13.5px] text-[#1E2420] focus:outline-none focus:bg-white focus:border-[#34523A] focus:ring-3 focus:ring-[#5E8264]/20"
                />
              </div>

              <div>
                <label className="block text-[11.5px] font-semibold text-[#1E2420]/72 mb-1.5">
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
                            : "bg-[#F3EFE7] text-[#1E2420]/72 border-transparent hover:bg-[#E7E1D5]"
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
            className="w-full py-2.5 mt-1 rounded-xl bg-[#34523A] hover:bg-[#27402C] text-white font-semibold text-[13.5px] shadow-[0_8px_20px_-8px_rgba(52,82,58,0.65)] transition flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            {loading
              ? "Please wait..."
              : mode === "register"
                ? (
                  <>
                    Create account &amp; start ordering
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
  );
}
