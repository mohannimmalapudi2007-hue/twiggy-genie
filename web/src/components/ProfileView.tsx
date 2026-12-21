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
    <div className="max-w-4xl mx-auto p-4 grid md:grid-cols-2 gap-6">
      <form onSubmit={saveProfile} className="bg-white rounded-2xl border border-[#242A26]/10 p-6 space-y-4">
        <h2 className="text-lg font-semibold">Profile &amp; Guardrails</h2>
        <div>
          <label className="block text-xs font-medium text-[#242A26]/70 mb-1">Name</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-[#242A26]/15 bg-[#FDFBF7] text-sm"
          />
        </div>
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
              <option value="veg">Vegetarian</option>
              <option value="jain">Jain</option>
              <option value="eggetarian">Eggetarian</option>
              <option value="nonveg">Non-Veg</option>
            </select>
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-[#242A26]/70 mb-1">Delivery Address</label>
          <input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-[#242A26]/15 bg-[#FDFBF7] text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#242A26]/70 mb-1">Default Budget (₹)</label>
          <input
            type="number"
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-[#242A26]/15 bg-[#FDFBF7] text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#242A26]/70 mb-1.5">Allergens</label>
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
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium ${
                    active ? "bg-[#46664B] text-white" : "bg-[#F4F1EA] text-[#242A26]/75"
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
          className="w-full py-2.5 rounded-xl bg-[#46664B] text-white text-sm font-medium hover:bg-[#3a553e]"
        >
          {saved ? "Saved!" : "Save Profile"}
        </button>
      </form>

      <div className="bg-white rounded-2xl border border-[#242A26]/10 p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Key className="w-4 h-4 text-[#46664B]" /> MCP Access Tokens
          </h2>
          <button
            type="button"
            onClick={generateToken}
            className="px-3 py-1.5 rounded-xl bg-[#46664B] text-white text-xs font-medium"
          >
            New Token
          </button>
        </div>

        {newToken && (
          <div className="p-3 rounded-xl bg-[#F4F1EA] space-y-1.5 text-xs">
            <div className="font-semibold">Copy your new token (shown once):</div>
            <div className="flex items-center gap-2">
              <code className="flex-1 break-all bg-white p-2 rounded-lg border border-[#242A26]/10">
                {newToken}
              </code>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(newToken);
                  setCopied(true);
                }}
                className="p-2 rounded-lg bg-white border border-[#242A26]/10"
              >
                {copied ? <Check className="w-4 h-4 text-[#46664B]" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>
        )}

        <div className="p-3 rounded-xl bg-[#FDFBF7] border border-[#242A26]/10 text-xs space-y-1">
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
              className="flex items-center justify-between p-2.5 rounded-xl bg-[#FDFBF7] border border-[#242A26]/5 text-xs"
            >
              <div>
                <div className="font-medium">{t.label}</div>
                <div className="text-[#242A26]/55">
                  {t.revokedAt ? "Revoked" : `Expires ${new Date(t.expiresAt).toLocaleDateString()}`}
                </div>
              </div>
              {!t.revokedAt && (
                <button
                  type="button"
                  onClick={() => revoke(t.id)}
                  className="p-1.5 text-[#C8563E] hover:bg-[#E8735A]/10 rounded-lg"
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
