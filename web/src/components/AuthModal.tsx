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

const GLASS_INPUT_CLASS =
  "w-full px-3.5 py-2.5 rounded-xl border border-white/85 bg-white/78 backdrop-blur-md text-[13.5px] text-[#141A16] placeholder:text-[#141A16]/48 shadow-[inset_0_1px_2px_rgba(20,26,22,0.04)] transition focus:outline-none focus:bg-white/95 focus:border-[#34523A] focus:ring-3 focus:ring-[#34523A]/18";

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
        className={`${GLASS_INPUT_CLASS} pr-10`}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Hide password" : "Show password"}
        className="absolute inset-y-0 right-0 px-3 flex items-center text-[#141A16]/55 hover:text-[#141A16] transition cursor-pointer"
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
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#1E2420]/16 backdrop-blur-[5px]"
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
      {/* Frosted liquid-glass card: vibrant blurred food glows through while every label stays razor sharp */}
      <div
        className="relative w-full max-w-[432px] max-h-[92vh] overflow-y-auto rounded-[28px] bg-[#FAF8F4]/68 backdrop-blur-[28px] backdrop-saturate-[180%] border border-white/80 ring-1 ring-[#1E2420]/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_32px_90px_-22px_rgba(20,26,22,0.32)] p-6 sm:p-7"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close dialog"
          className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/60 hover:bg-white/90 border border-white/75 text-[#141A16]/70 hover:text-[#141A16] flex items-center justify-center transition cursor-pointer shadow-xs"
        >
          <X className="w-4 h-4" />
        </button>

        {mode === "register" || mode === "login" ? (
          <div className="pr-9 mb-5">
            <h2 className="font-display text-[25px] font-medium text-[#141A16] leading-tight">
              {mode === "register" ? "Create your account" : "Welcome back"}
            </h2>
            <p className="text-[12.5px] text-[#141A16]/68 mt-1">
              {mode === "register"
                ? "Save your diet, allergies, and typical budget once."
                : "Sign in to continue ordering with Genie."}
            </p>
            <div className="flex gap-1 mt-4 bg-white/40 border border-white/60 p-1 rounded-xl backdrop-blur-sm">
              <button
                type="button"
                onClick={() => switchMode("register")}
                className={`flex-1 py-2 text-[13px] font-semibold rounded-[9px] transition cursor-pointer ${
                  mode === "register"
                    ? "bg-white/88 text-[#141A16] shadow-[0_2px_8px_rgba(30,36,32,0.08)]"
                    : "text-[#141A16]/60 hover:text-[#141A16]"
                }`}
              >
                Register
              </button>
              <button
                type="button"
                onClick={() => switchMode("login")}
                className={`flex-1 py-2 text-[13px] font-semibold rounded-[9px] transition cursor-pointer ${
                  mode === "login"
                    ? "bg-white/88 text-[#141A16] shadow-[0_2px_8px_rgba(30,36,32,0.08)]"
                    : "text-[#141A16]/60 hover:text-[#141A16]"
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
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#141A16]/65 hover:text-[#141A16] mb-3 transition cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Sign In
            </button>
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-white/65 border border-white/75 text-[#34523A] flex items-center justify-center shrink-0">
                <Mail className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-[16px] font-semibold text-[#141A16]">
                  {mode === "forgot" ? "Reset your password" : "Enter verification code"}
                </h2>
                <p className="text-xs text-[#141A16]/65">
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
            className="mb-4 p-3 rounded-xl bg-[#E8735A]/18 backdrop-blur-sm border border-[#E8735A]/38 text-[#8D2D19] text-xs font-medium leading-relaxed"
          >
            {error}
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="mb-4 p-3 rounded-xl bg-[#34523A]/14 backdrop-blur-sm border border-[#34523A]/28 text-[#1E3623] text-xs font-medium leading-relaxed"
          >
            {notice}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === "register" && (
            <div>
              <label
                htmlFor="modal-auth-name"
                className="block text-[11.5px] font-semibold text-[#141A16]/80 mb-1"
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
                className={GLASS_INPUT_CLASS}
              />
            </div>
          )}

          {mode !== "reset" && (
            <div>
              <label
                htmlFor="modal-auth-email"
                className="block text-[11.5px] font-semibold text-[#141A16]/80 mb-1"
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
                className={GLASS_INPUT_CLASS}
              />
            </div>
          )}

          {(mode === "register" || mode === "login") && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="modal-auth-password"
                  className="block text-[11.5px] font-semibold text-[#141A16]/80"
                >
                  Password
                </label>
                {mode === "login" && (
                  <button
                    type="button"
                    onClick={() => switchMode("forgot")}
                    className="text-[11.5px] font-semibold text-[#28442E] hover:underline transition cursor-pointer"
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
                  className="block text-[11.5px] font-semibold text-[#141A16]/80 mb-1"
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
                  className={`${GLASS_INPUT_CLASS} text-base font-semibold tracking-[0.35em] text-center`}
                />
              </div>
              <div>
                <label
                  htmlFor="modal-auth-new-password"
                  className="block text-[11.5px] font-semibold text-[#141A16]/80 mb-1"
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
                  className="block text-[11.5px] font-semibold text-[#141A16]/80 mb-1"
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
                    className="block text-[11.5px] font-semibold text-[#141A16]/80 mb-1"
                  >
                    City
                  </label>
                  <select
                    id="modal-auth-city"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-white/85 bg-white/78 backdrop-blur-md text-[13px] text-[#141A16] focus:outline-none focus:bg-white/95 focus:border-[#34523A] focus:ring-3 focus:ring-[#34523A]/18"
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
                    className="block text-[11.5px] font-semibold text-[#141A16]/80 mb-1"
                  >
                    Food preference
                  </label>
                  <select
                    id="modal-auth-diet"
                    value={diet}
                    onChange={(e) => setDiet(e.target.value as Diet)}
                    className="w-full px-3 py-2.5 rounded-xl border border-white/85 bg-white/78 backdrop-blur-md text-[13px] text-[#141A16] focus:outline-none focus:bg-white/95 focus:border-[#34523A] focus:ring-3 focus:ring-[#34523A]/18"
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
                  className="block text-[11.5px] font-semibold text-[#141A16]/80 mb-1"
                >
                  Typical meal budget (₹, optional)
                </label>
                <input
                  id="modal-auth-budget"
                  type="number"
                  min={50}
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  className={`${GLASS_INPUT_CLASS} py-2`}
                />
              </div>

              <div>
                <label className="block text-[11.5px] font-semibold text-[#141A16]/80 mb-1.5">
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
                            : "bg-white/72 text-[#141A16]/85 border-white/85 hover:bg-white/95"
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
            className="w-full py-2.5 mt-1 rounded-xl bg-[#34523A]/95 hover:bg-[#27402C] text-white font-semibold text-[13.5px] shadow-[0_10px_24px_-8px_rgba(52,82,58,0.65)] transition flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer backdrop-blur-sm"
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
              className="w-full text-center text-xs font-semibold text-[#28442E] hover:underline disabled:opacity-50 cursor-pointer"
            >
              Didn&apos;t receive it? Send a new code
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
