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
  AlertTriangle,
  X,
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
  const [budgetWarningOpen, setBudgetWarningOpen] = useState(false);
  const lastWarnedOverTotalRef = useRef<number>(0);
  const bottomRef = useRef<HTMLDivElement>(null);

  const activeBudgetCap = cart?.max_total ?? profile?.defaultBudget ?? null;
  const cartTotal = cart?.total ?? 0;
  const overBudgetAmount =
    activeBudgetCap !== null && cartTotal > activeBudgetCap ? cartTotal - activeBudgetCap : 0;

  useEffect(() => {
    if (overBudgetAmount > 0) {
      if (cartTotal > lastWarnedOverTotalRef.current) {
        lastWarnedOverTotalRef.current = cartTotal;
        setBudgetWarningOpen(true);
      }
    } else {
      lastWarnedOverTotalRef.current = 0;
      setBudgetWarningOpen(false);
    }
  }, [overBudgetAmount, cartTotal]);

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
    <div className="relative min-h-screen flex flex-col bg-[#FAF6EE] overflow-x-clip">
      {/* Large atmospheric full-bleed background food photograph visible behind glassy Chat & Cart */}
      {tab === "chat" && (
        <div aria-hidden="true" className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
          <img
            src="/hero-bowl.jpg"
            alt=""
            className="w-full h-full object-cover object-[50%_62%] scale-[1.12] select-none opacity-95"
          />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_48%,rgba(250,246,238,0.12)_0%,rgba(250,246,238,0.34)_65%,rgba(250,246,238,0.52)_100%)]" />
        </div>
      )}

      <header className="relative z-20 sticky top-0 bg-[#FAF8F4]/72 backdrop-blur-xl backdrop-saturate-[160%] border-b border-white/75 px-4 py-3 shadow-[0_2px_20px_-10px_rgba(20,26,22,0.12)]">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#34523A] text-white flex items-center justify-center shadow-xs">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <div className="font-bold text-sm leading-tight text-[#141A16]">Twiggy Genie</div>
              <div className="text-[11px] text-[#141A16]/65">
                {profile.city} · {profile.diet}
                {profile.allergens.length > 0 ? ` · no ${profile.allergens.join(", ")}` : ""}
              </div>
            </div>
          </div>

          <nav className="flex items-center gap-1 bg-white/55 border border-white/70 p-1 rounded-xl text-xs font-medium backdrop-blur-sm">
            <button
              type="button"
              onClick={() => setTab("chat")}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                tab === "chat" ? "bg-white/92 text-[#141A16] shadow-xs" : "text-[#141A16]/68 hover:text-[#141A16]"
              }`}
            >
              Genie Chat
            </button>
            <button
              type="button"
              onClick={() => setTab("orders")}
              className={`px-3 py-1.5 rounded-lg transition flex items-center gap-1 cursor-pointer ${
                tab === "orders" ? "bg-white/92 text-[#141A16] shadow-xs" : "text-[#141A16]/68 hover:text-[#141A16]"
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              Orders
            </button>
            <button
              type="button"
              onClick={() => setTab("profile")}
              className={`px-3 py-1.5 rounded-lg transition flex items-center gap-1 cursor-pointer ${
                tab === "profile" ? "bg-white/92 text-[#141A16] shadow-xs" : "text-[#141A16]/68 hover:text-[#141A16]"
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
              className="md:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/70 border border-white/80 text-xs font-medium cursor-pointer"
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
              className="p-2 rounded-xl text-[#141A16]/65 hover:bg-white/70 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1">
        {tab === "chat" && (
          <div className="max-w-6xl mx-auto p-4 grid md:grid-cols-3 gap-6 h-[calc(100vh-70px)]">
            <div className="md:col-span-2 bg-[#FAF8F4]/58 backdrop-blur-[20px] backdrop-saturate-[185%] rounded-2xl border border-white/80 ring-1 ring-[#1E2420]/8 shadow-[inset_0_1.5px_1px_rgba(255,255,255,0.92),0_22px_54px_-22px_rgba(20,26,22,0.24)] flex flex-col overflow-hidden">
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {messages.length === 0 && (
                  <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-white/75 border border-white/85 text-[#34523A] flex items-center justify-center shadow-xs">
                      <Sparkles className="w-6 h-6" />
                    </div>
                    <h2 className="font-display text-2xl font-medium text-[#141A16]">
                      What are you craving in {profile.city}?
                    </h2>
                    <p className="text-sm text-[#141A16]/72">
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
                          ? "bg-[#34523A]/95 text-white shadow-sm"
                          : "bg-white/80 backdrop-blur-md border border-white/85 text-[#141A16] shadow-[0_4px_16px_-8px_rgba(20,26,22,0.12)]"
                      }`}
                    >
                      <div className="whitespace-pre-wrap">{m.content}</div>
                      {m.toolTrace && <ToolTraceAccordion trace={m.toolTrace} />}

                      {m.preview && (
                        <div className="mt-3 p-3 rounded-xl bg-white/90 border border-[#1E2420]/10 space-y-2 text-xs">
                          <div className="font-semibold text-sm text-[#141A16]">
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
                          <div className="flex justify-between font-bold pt-1.5 border-t border-[#1E2420]/10">
                            <span>Total (ETA {m.preview.eta_minutes} min)</span>
                            <span>₹{m.preview.total}</span>
                          </div>
                          <div className="text-[#141A16]/65">{m.preview.allergen_note}</div>
                          <button
                            type="button"
                            disabled={sending}
                            onClick={() => sendMessage("yes", true)}
                            className="w-full py-2 rounded-lg bg-[#34523A] text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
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
                            className="w-full py-2 rounded-lg bg-[#C8563E] text-white text-xs font-medium cursor-pointer"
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
                className="p-3 border-t border-white/75 flex items-center gap-2 bg-white/48 backdrop-blur-md"
              >
                <button
                  type="button"
                  onClick={toggleVoice}
                  aria-label="Voice input"
                  className={`p-2.5 rounded-xl border transition cursor-pointer ${
                    listening
                      ? "bg-[#E8735A] text-white border-[#E8735A]"
                      : "bg-white/75 text-[#141A16]/75 border-white/80 hover:bg-white"
                  }`}
                >
                  {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask Genie to find food, swap a dish, or track your order..."
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-white/76 border border-white/85 text-sm text-[#141A16] placeholder:text-[#141A16]/48 focus:outline-none focus:bg-white/95 focus:ring-2 focus:ring-[#34523A]/35"
                />
                <button
                  type="submit"
                  disabled={sending || !input.trim()}
                  className="px-4 py-2.5 rounded-xl bg-[#34523A]/95 hover:bg-[#27402C] text-white text-sm font-semibold flex items-center gap-1.5 disabled:opacity-50 transition cursor-pointer"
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
              <div className="md:hidden fixed inset-0 z-30 bg-[#1E2420]/20 backdrop-blur-sm flex items-end">
                <div className="w-full max-h-[82vh] bg-[#FAF8F4]/78 backdrop-blur-2xl rounded-t-3xl border-t border-white/80 p-4 overflow-y-auto">
                  <button
                    type="button"
                    onClick={() => setMobileCartOpen(false)}
                    className="mb-2 text-xs font-semibold text-[#141A16]/70 cursor-pointer"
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

      {/* Frosted-glass over-budget warning popup */}
      {budgetWarningOpen && activeBudgetCap !== null && overBudgetAmount > 0 && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1E2420]/18 backdrop-blur-[4px]"
          onClick={() => setBudgetWarningOpen(false)}
          role="alertdialog"
          aria-modal="true"
          aria-label="Cart exceeds your budget"
        >
          <div
            className="relative w-full max-w-[400px] rounded-[26px] bg-[#FAF8F4]/72 backdrop-blur-[24px] backdrop-saturate-[180%] border border-white/85 ring-1 ring-[#E8735A]/30 shadow-[inset_0_1.5px_1px_rgba(255,255,255,0.95),0_28px_80px_-20px_rgba(20,26,22,0.34)] p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setBudgetWarningOpen(false)}
              aria-label="Dismiss warning"
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/70 hover:bg-white border border-white/80 text-[#141A16]/70 flex items-center justify-center transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-start gap-3 pr-8">
              <div className="w-10 h-10 rounded-2xl bg-[#E8735A]/18 border border-[#E8735A]/35 text-[#B43B22] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-[21px] font-medium text-[#141A16] leading-tight">
                  Over your budget
                </h2>
                <p className="text-[13px] text-[#141A16]/74 mt-1.5 leading-relaxed">
                  Your cart total is <strong className="text-[#141A16]">₹{cartTotal}</strong>,
                  which exceeds your budget of{" "}
                  <strong className="text-[#141A16]">₹{activeBudgetCap}</strong> by{" "}
                  <strong className="text-[#A83720]">₹{overBudgetAmount}</strong>.
                </p>
              </div>
            </div>

            <div className="mt-4 p-3 rounded-xl bg-white/68 border border-white/80 flex items-center justify-between text-xs">
              <span className="text-[#141A16]/68">Cart total vs budget</span>
              <span className="font-semibold text-[#A83720]">
                ₹{cartTotal} / ₹{activeBudgetCap}
              </span>
            </div>

            <div className="mt-5 flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={() => setBudgetWarningOpen(false)}
                className="flex-1 py-2.5 px-4 rounded-xl bg-white/80 hover:bg-white border border-[#1E2420]/12 text-[#141A16] text-[13px] font-semibold transition cursor-pointer"
              >
                Review cart
              </button>
              <button
                type="button"
                onClick={() => {
                  setBudgetWarningOpen(false);
                  void sendMessage(`Please suggest options to keep my order within ₹${activeBudgetCap}`);
                }}
                className="flex-1 py-2.5 px-4 rounded-xl bg-[#34523A] hover:bg-[#27402C] text-white text-[13px] font-semibold transition cursor-pointer"
              >
                Find cheaper options
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
export default App;
