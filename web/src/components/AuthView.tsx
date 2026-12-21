import { useState } from "react";
import { Sparkles, ShieldCheck, Utensils } from "lucide-react";
import { api } from "../api";
import type { Diet, Profile } from "../types";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
const DIETS: Array<{ value: Diet; label: string }> = [
  { value: "veg", label: "Vegetarian" },
  { value: "jain", label: "Jain" },
  { value: "eggetarian", label: "Eggetarian" },
  { value: "nonveg", label: "Non-Veg" },
];
const ALLERGENS = ["peanut", "tree_nut", "dairy", "gluten", "soy", "egg", "shellfish"];

export function AuthView({ onAuthenticated }: { onAuthenticated: (p: Profile) => void }) {
  const [mode, setMode] = useState<"login" | "register">("register");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [city, setCity] = useState("Bengaluru");
  const [diet, setDiet] = useState<Diet>("veg");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [budget, setBudget] = useState("500");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function toggleAllergen(a: string) {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === "login") {
        const res = await api.login({ email, password });
        onAuthenticated(res.profile);
      } else {
        const res = await api.register({
          email,
          password,
          name: name || "Twiggy User",
          city,
          diet,
          allergens,
          defaultBudget: budget ? Number(budget) : null,
        });
        onAuthenticated(res.profile);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FDFBF7] flex flex-col justify-center py-10 px-4">
      <div className="max-w-4xl mx-auto w-full grid md:grid-cols-2 gap-8 items-center">
        <div className="space-y-5">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#F4F1EA] text-[#46664B] text-sm font-medium">
            <Sparkles className="w-4 h-4" />
            Twiggy Genie · MCP Food Ordering
          </div>
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-[#242A26]">
            Order food naturally, with every guardrail enforced.
          </h1>
          <p className="text-[#242A26]/75 leading-relaxed">
            Tell Genie what you are craving in plain English or Hinglish, or connect Claude, Cursor,
            or any MCP client to your account. Your diet, allergens, and budget are enforced in
            server code on every step.
          </p>
          <div className="space-y-3 pt-2 text-sm text-[#242A26]/80">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#46664B]" />
              Hard allergen &amp; diet protection across all 3,000 dishes
            </div>
            <div className="flex items-center gap-2.5">
              <Utensils className="w-4 h-4 text-[#46664B]" />
              120 restaurants across 6 Indian cities with live order tracking
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#242A26]/10 shadow-sm p-6">
          <div className="flex gap-2 mb-5 bg-[#F4F1EA] p-1 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError(null);
              }}
              className={`flex-1 py-2 text-sm font-medium rounded-lg transition ${
                mode === "register" ? "bg-white text-[#242A26] shadow-xs" : "text-[#242A26]/65"
              }`}
            >
              Create Account
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError(null);
              }}
              className={`flex-1 py-2 text-sm font-medium rounded-lg transition ${
                mode === "login" ? "bg-white text-[#242A26] shadow-xs" : "text-[#242A26]/65"
              }`}
            >
              Sign In
            </button>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-[#E8735A]/10 border border-[#E8735A]/30 text-[#C8563E] text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "register" && (
              <div>
                <label className="block text-xs font-medium text-[#242A26]/70 mb-1">Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Aarav"
                  className="w-full px-3 py-2 rounded-xl border border-[#242A26]/15 bg-[#FDFBF7] text-sm focus:outline-none focus:ring-2 focus:ring-[#6B8F71]"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#242A26]/70 mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3 py-2 rounded-xl border border-[#242A26]/15 bg-[#FDFBF7] text-sm focus:outline-none focus:ring-2 focus:ring-[#6B8F71]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#242A26]/70 mb-1">Password</label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="w-full px-3 py-2 rounded-xl border border-[#242A26]/15 bg-[#FDFBF7] text-sm focus:outline-none focus:ring-2 focus:ring-[#6B8F71]"
              />
            </div>

            {mode === "register" && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#242A26]/70 mb-1">City</label>
                    <select
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#242A26]/15 bg-[#FDFBF7] text-sm"
                    >
                      {CITIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#242A26]/70 mb-1">Diet</label>
                    <select
                      value={diet}
                      onChange={(e) => setDiet(e.target.value as Diet)}
                      className="w-full px-3 py-2 rounded-xl border border-[#242A26]/15 bg-[#FDFBF7] text-sm"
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
                  <label className="block text-xs font-medium text-[#242A26]/70 mb-1">
                    Default Budget (₹, optional)
                  </label>
                  <input
                    type="number"
                    min={50}
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#242A26]/15 bg-[#FDFBF7] text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#242A26]/70 mb-1.5">
                    Allergens to block
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {ALLERGENS.map((a) => {
                      const active = allergens.includes(a);
                      return (
                        <button
                          key={a}
                          type="button"
                          onClick={() => toggleAllergen(a)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                            active
                              ? "bg-[#46664B] text-white border-[#46664B]"
                              : "bg-[#F4F1EA] text-[#242A26]/75 border-transparent"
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
              className="w-full py-2.5 rounded-xl bg-[#46664B] hover:bg-[#3a553e] text-white font-medium text-sm transition disabled:opacity-50"
            >
              {loading ? "Please wait..." : mode === "register" ? "Start Ordering" : "Sign In"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
