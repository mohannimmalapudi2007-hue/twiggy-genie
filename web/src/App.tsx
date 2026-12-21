import { useEffect, useRef, useState } from "react";
import {
  Send,
  Mic,
  MicOff,
  ChevronDown,
  ChevronRight,
  Sparkles,
  CheckCircle2,
  User,
  Package,
  LogOut,
  ShoppingBag,
} from "lucide-react";
import { api } from "./api";
import type { CartState, ChatMessage, Profile, ToolTraceEntry } from "./types";
import { AuthView } from "./components/AuthView";
import { CartPanel } from "./components/CartPanel";
import { OrdersView } from "./components/OrdersView";
import { ProfileView } from "./components/ProfileView";

type Tab = "chat" | "orders" | "profile";

function ToolTraceAccordion({ trace }: { trace: ToolTraceEntry[] }) {
  const [open, setOpen] = useState(false);
  if (!trace || trace.length === 0) return null;

  return (
    <div className="mt-2 rounded-xl border border-[#242A26]/10 bg-[#FDFBF7] text-xs">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between px-3 py-2 text-[#242A26]/70 font-medium"
      >
        <span className="flex items-center gap-1.5">
          {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          {trace.length} MCP tool call{trace.length > 1 ? "s" : ""}
        </span>
        <span className="text-[#46664B]">
          {trace.filter((t) => t.ok).length}/{trace.length} ok
        </span>
      </button>
      {open && (
        <div className="px-3 pb-2.5 space-y-1.5 border-t border-[#242A26]/10 pt-2">
          {trace.map((t, i) => (
            <div key={i} className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="font-mono font-semibold text-[#242A26]">{t.tool}</span>{" "}
                <span className={t.ok ? "text-[#242A26]/70" : "text-[#C8563E]"}>{t.summary}</span>
              </div>
              <span className="text-[#242A26]/45 shrink-0">{t.durationMs}ms</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function App() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [tab, setTab] = useState<Tab>("chat");
  const [cart, setCart] = useState<CartState | null>(null);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);

  const [conversationId, setConversationId] = useState<string | undefined>();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [listening, setListening] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api
      .getProfile()
      .then((res) => {
        setProfile(res.profile);
        return api.getCart().then(setCart);
      })
      .catch(() => undefined)
      .finally(() => setAuthChecked(true));
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function sendMessage(text: string, confirmAction = false) {
    if ((!text.trim() && !confirmAction) || sending) return;
    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: confirmAction ? "Yes, confirm order" : text.trim(),
    };
    setMessages((prev) => [...prev, userMsg]);
    if (!confirmAction) setInput("");
    setSending(true);

    try {
      const res = await api.sendChat({
        message: text.trim() || "yes",
        conversationId,
        confirmAction,
      });
      setConversationId(res.conversationId);
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: res.reply,
          toolTrace: res.toolTrace,
          preview: res.preview,
          needsHighValueConfirmation: res.needsHighValueConfirmation,
        },
      ]);
      const freshCart = await api.getCart();
      setCart(freshCart);
      if (res.orderPlaced) {
        setActiveOrderId(res.orderPlaced.order_id);
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: err instanceof Error ? err.message : "Something went wrong.",
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  function toggleVoice() {
    const SpeechRecognition =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ??
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    const rec = new SpeechRecognition() as {
      lang: string;
      interimResults: boolean;
      onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      onend: () => void;
      start: () => void;
    };
    rec.lang = "en-IN";
    rec.interimResults = false;
    setListening(true);
    rec.onresult = (e) => {
      const transcript = e.results[0]?.[0]?.transcript ?? "";
      if (transcript) setInput(transcript);
    };
    rec.onend = () => setListening(false);
    rec.start();
  }

  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FDFBF7] text-sm text-[#242A26]/60">
        Loading Twiggy Genie...
      </div>
    );
  }

  if (!profile) {
    return (
      <AuthView
        onAuthenticated={(p) => {
          setProfile(p);
          api.getCart().then(setCart).catch(() => undefined);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FDFBF7]">
      <header className="sticky top-0 z-20 bg-white/90 backdrop-blur border-b border-[#242A26]/10 px-4 py-3">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#46664B] text-white flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <div className="font-bold text-sm leading-tight">Twiggy Genie</div>
              <div className="text-[11px] text-[#242A26]/60">
                {profile.city} · {profile.diet}
                {profile.allergens.length > 0 ? ` · no ${profile.allergens.join(", ")}` : ""}
              </div>
            </div>
          </div>

          <nav className="flex items-center gap-1 bg-[#F4F1EA] p-1 rounded-xl text-xs font-medium">
            <button
              type="button"
              onClick={() => setTab("chat")}
              className={`px-3 py-1.5 rounded-lg transition ${
                tab === "chat" ? "bg-white text-[#242A26] shadow-xs" : "text-[#242A26]/65"
              }`}
            >
              Genie Chat
            </button>
            <button
              type="button"
              onClick={() => setTab("orders")}
              className={`px-3 py-1.5 rounded-lg transition flex items-center gap-1 ${
                tab === "orders" ? "bg-white text-[#242A26] shadow-xs" : "text-[#242A26]/65"
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              Orders
            </button>
            <button
              type="button"
              onClick={() => setTab("profile")}
              className={`px-3 py-1.5 rounded-lg transition flex items-center gap-1 ${
                tab === "profile" ? "bg-white text-[#242A26] shadow-xs" : "text-[#242A26]/65"
              }`}
            >
              <User className="w-3.5 h-3.5" />
              Profile &amp; MCP
            </button>
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileCartOpen((o) => !o)}
              className="md:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#F4F1EA] text-xs font-medium"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              {cart?.items.length ?? 0}
            </button>
            <button
              type="button"
              onClick={async () => {
                await api.logout();
                setProfile(null);
              }}
              aria-label="Sign out"
              className="p-2 rounded-xl text-[#242A26]/60 hover:bg-[#F4F1EA]"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {tab === "chat" && (
          <div className="max-w-6xl mx-auto p-4 grid md:grid-cols-3 gap-6 h-[calc(100vh-70px)]">
            <div className="md:col-span-2 bg-white rounded-2xl border border-[#242A26]/10 shadow-sm flex flex-col overflow-hidden">
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {messages.length === 0 && (
                  <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-[#F4F1EA] text-[#46664B] flex items-center justify-center">
                      <Sparkles className="w-6 h-6" />
                    </div>
                    <h2 className="text-lg font-semibold">What are you craving in {profile.city}?</h2>
                    <p className="text-sm text-[#242A26]/65">
                      Try: &ldquo;Order something spicy under ₹300 that arrives in 30 minutes&rdquo;
                    </p>
                  </div>
                )}

                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${
                        m.role === "user"
                          ? "bg-[#46664B] text-white"
                          : "bg-[#F4F1EA] text-[#242A26]"
                      }`}
                    >
                      <div className="whitespace-pre-wrap">{m.content}</div>
                      {m.toolTrace && <ToolTraceAccordion trace={m.toolTrace} />}

                      {m.preview && (
                        <div className="mt-3 p-3 rounded-xl bg-white border border-[#242A26]/10 space-y-2 text-xs">
                          <div className="font-semibold text-sm text-[#242A26]">
                            Order Preview · {m.preview.restaurant.name}
                          </div>
                          {m.preview.items.map((it) => (
                            <div key={it.dish_id} className="flex justify-between">
                              <span>
                                {it.quantity} × {it.name}
                              </span>
                              <span>₹{it.line_total}</span>
                            </div>
                          ))}
                          <div className="flex justify-between font-bold pt-1.5 border-t border-[#242A26]/10">
                            <span>Total (ETA {m.preview.eta_minutes} min)</span>
                            <span>₹{m.preview.total}</span>
                          </div>
                          <div className="text-[#242A26]/60">{m.preview.allergen_note}</div>
                          <button
                            type="button"
                            disabled={sending}
                            onClick={() => sendMessage("yes", true)}
                            className="w-full py-2 rounded-lg bg-[#46664B] text-white font-medium flex items-center justify-center gap-1.5"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            Confirm Order
                          </button>
                        </div>
                      )}

                      {m.needsHighValueConfirmation && (
                        <div className="mt-3">
                          <button
                            type="button"
                            disabled={sending}
                            onClick={() => sendMessage("yes", true)}
                            className="w-full py-2 rounded-lg bg-[#C8563E] text-white text-xs font-medium"
                          >
                            Confirm High-Value Order (&gt; ₹2,000)
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                <div ref={bottomRef} />
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendMessage(input);
                }}
                className="p-3 border-t border-[#242A26]/10 flex items-center gap-2 bg-white"
              >
                <button
                  type="button"
                  onClick={toggleVoice}
                  aria-label="Voice input"
                  className={`p-2.5 rounded-xl border transition ${
                    listening
                      ? "bg-[#E8735A] text-white border-[#E8735A]"
                      : "bg-[#F4F1EA] text-[#242A26]/70 border-transparent"
                  }`}
                >
                  {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask Genie to find food, swap a dish, or track your order..."
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#FDFBF7] border border-[#242A26]/15 text-sm focus:outline-none focus:ring-2 focus:ring-[#6B8F71]"
                />
                <button
                  type="submit"
                  disabled={sending || !input.trim()}
                  className="px-4 py-2.5 rounded-xl bg-[#46664B] text-white text-sm font-medium flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  Send
                </button>
              </form>
            </div>

            <div className="hidden md:block">
              <CartPanel
                cart={cart}
                profile={profile}
                onCartUpdated={setCart}
                onOrderPlaced={(id) => {
                  setActiveOrderId(id);
                  setTab("orders");
                }}
              />
            </div>

            {mobileCartOpen && (
              <div className="md:hidden fixed inset-0 z-30 bg-black/30 flex items-end">
                <div className="w-full max-h-[80vh] bg-white rounded-t-2xl p-4 overflow-y-auto">
                  <button
                    type="button"
                    onClick={() => setMobileCartOpen(false)}
                    className="mb-2 text-xs font-medium text-[#242A26]/60"
                  >
                    Close Cart
                  </button>
                  <CartPanel
                    cart={cart}
                    profile={profile}
                    onCartUpdated={setCart}
                    onOrderPlaced={(id) => {
                      setMobileCartOpen(false);
                      setActiveOrderId(id);
                      setTab("orders");
                    }}
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {tab === "orders" && <OrdersView initialOrderId={activeOrderId} />}
        {tab === "profile" && <ProfileView profile={profile} onProfileUpdated={setProfile} />}
      </main>
    </div>
  );
}
export default App;
