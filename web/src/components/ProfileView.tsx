import { useEffect, useState } from "react";
import { Key, Copy, Trash2, Check } from "lucide-react";
import { api } from "../api";
import type { Diet, Profile } from "../types";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
const ALLERGENS = ["peanut", "tree_nut", "dairy", "gluten", "soy", "egg", "shellfish"];

export function ProfileView({
  profile,
  onProfileUpdated,
}: {
  profile: Profile;
  onProfileUpdated: (p: Profile) => void;
}) {
  const [name, setName] = useState(profile.name);
  const [city, setCity] = useState(profile.city);
  const [address, setAddress] = useState(profile.address);
  const [diet, setDiet] = useState<Diet>(profile.diet);
  const [allergens, setAllergens] = useState<string[]>(profile.allergens);
  const [budget, setBudget] = useState(profile.defaultBudget ? String(profile.defaultBudget) : "");
  const [saved, setSaved] = useState(false);

  const [tokens, setTokens] = useState<
    Array<{ id: string; label: string; expiresAt: string; revokedAt: string | null }>
  >([]);
  const [newToken, setNewToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    api.listTokens().then((r) => setTokens(r.tokens)).catch(() => undefined);
  }, []);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaved(false);
    const res = await api.updateProfile({
      name,
      city,
      address,
      diet,
      allergens,
      defaultBudget: budget ? Number(budget) : null,
    });
    onProfileUpdated(res.profile);
    setAddress(res.profile.address);
    setSaved(true);
  }

  async function generateToken() {
    const res = await api.createToken("Personal MCP Client");
    setNewToken(res.token);
    const list = await api.listTokens();
    setTokens(list.tokens);
  }

  async function revoke(id: string) {
    await api.revokeToken(id);
    const list = await api.listTokens();
    setTokens(list.tokens);
  }

  const mcpUrl = `${window.location.origin}/mcp`;

  return (
    <div className="max-w-4xl mx-auto p-4 sm:py-6 grid md:grid-cols-2 gap-6">
      <form
        onSubmit={saveProfile}
        className="bg-[#FFFDF9]/42 backdrop-blur-[20px] backdrop-saturate-[195%] rounded-2xl border border-white/80 ring-1 ring-[#1E2420]/6 shadow-[inset_0_1.5px_1px_rgba(255,255,255,0.95),0_26px_68px_-24px_rgba(20,26,22,0.24)] p-6 space-y-4"
      >
        <h2 className="font-display text-xl font-medium text-[#141A16]">Profile &amp; Guardrails</h2>
        <div>
          <label className="block text-xs font-semibold text-[#141A16]/78 mb-1">Name</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-white/80 bg-white/66 backdrop-blur-md text-sm text-[#141A16] focus:outline-none focus:bg-white/92 focus:ring-2 focus:ring-[#34523A]/25"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#141A16]/78 mb-1">City</label>
            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-white/80 bg-white/66 backdrop-blur-md text-sm text-[#141A16] focus:outline-none focus:bg-white/92 focus:ring-2 focus:ring-[#34523A]/25"
            >
              {CITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#141A16]/78 mb-1">Diet</label>
            <select
              value={diet}
              onChange={(e) => setDiet(e.target.value as Diet)}
              className="w-full px-3 py-2 rounded-xl border border-white/80 bg-white/66 backdrop-blur-md text-sm text-[#141A16] focus:outline-none focus:bg-white/92 focus:ring-2 focus:ring-[#34523A]/25"
            >
              <option value="veg">Vegetarian</option>
              <option value="jain">Jain</option>
              <option value="eggetarian">Eggetarian</option>
              <option value="nonveg">Non-Veg</option>
            </select>
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold text-[#141A16]/78 mb-1">Delivery Address</label>
          <input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-white/80 bg-white/66 backdrop-blur-md text-sm text-[#141A16] focus:outline-none focus:bg-white/92 focus:ring-2 focus:ring-[#34523A]/25"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-[#141A16]/78 mb-1">Default Budget (₹)</label>
          <input
            type="number"
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-white/80 bg-white/66 backdrop-blur-md text-sm text-[#141A16] focus:outline-none focus:bg-white/92 focus:ring-2 focus:ring-[#34523A]/25"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-[#141A16]/78 mb-1.5">Allergens</label>
          <div className="flex flex-wrap gap-1.5">
            {ALLERGENS.map((a) => {
              const active = allergens.includes(a);
              return (
                <button
                  key={a}
                  type="button"
                  onClick={() =>
                    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]))
                  }
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition cursor-pointer ${
                    active
                      ? "bg-[#34523A] text-white border-[#34523A]"
                      : "bg-white/60 text-[#141A16]/82 border-white/75 hover:bg-white/88"
                  }`}
                >
                  {a.replace("_", " ")}
                </button>
              );
            })}
          </div>
        </div>
        <button
          type="submit"
          className="w-full py-2.5 rounded-xl bg-[#34523A]/95 text-white text-sm font-semibold hover:bg-[#27402C] shadow-[0_8px_20px_-8px_rgba(52,82,58,0.6)] transition cursor-pointer"
        >
          {saved ? "Saved!" : "Save Profile"}
        </button>
      </form>

      <div className="bg-[#FFFDF9]/42 backdrop-blur-[20px] backdrop-saturate-[195%] rounded-2xl border border-white/80 ring-1 ring-[#1E2420]/6 shadow-[inset_0_1.5px_1px_rgba(255,255,255,0.95),0_26px_68px_-24px_rgba(20,26,22,0.24)] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-medium text-[#141A16] flex items-center gap-2">
            <Key className="w-4 h-4 text-[#34523A]" /> MCP Access Tokens
          </h2>
          <button
            type="button"
            onClick={generateToken}
            className="px-3 py-1.5 rounded-xl bg-[#34523A]/95 hover:bg-[#27402C] text-white text-xs font-semibold transition cursor-pointer"
          >
            New Token
          </button>
        </div>

        {newToken && (
          <div className="p-3 rounded-xl bg-white/68 border border-white/80 space-y-1.5 text-xs">
            <div className="font-semibold text-[#141A16]">Copy your new token (shown once):</div>
            <div className="flex items-center gap-2">
              <code className="flex-1 break-all bg-white/88 p-2 rounded-lg border border-[#1E2420]/10">
                {newToken}
              </code>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(newToken);
                  setCopied(true);
                }}
                className="p-2 rounded-lg bg-white/88 border border-[#1E2420]/10 cursor-pointer"
              >
                {copied ? <Check className="w-4 h-4 text-[#34523A]" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>
        )}

        <div className="p-3 rounded-xl bg-white/62 border border-white/80 text-xs space-y-1 text-[#141A16]">
          <div className="font-semibold">Connect Cursor / Claude Desktop / MCP Inspector</div>
          <div>
            Endpoint: <code className="font-mono">{mcpUrl}</code>
          </div>
          <div>Header: <code>Authorization: Bearer &lt;your-token&gt;</code></div>
        </div>

        <div className="space-y-2">
          {tokens.map((t) => (
            <div
              key={t.id}
              className="flex items-center justify-between p-2.5 rounded-xl bg-white/60 border border-white/75 text-xs"
            >
              <div>
                <div className="font-medium text-[#141A16]">{t.label}</div>
                <div className="text-[#141A16]/60">
                  {t.revokedAt ? "Revoked" : `Expires ${new Date(t.expiresAt).toLocaleDateString()}`}
                </div>
              </div>
              {!t.revokedAt && (
                <button
                  type="button"
                  onClick={() => revoke(t.id)}
                  className="p-1.5 text-[#B43B22] hover:bg-[#E8735A]/15 rounded-lg transition cursor-pointer"
                  aria-label="Revoke token"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
