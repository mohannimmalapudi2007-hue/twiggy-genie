import { useState } from "react";
import { ShoppingBag, Plus, Minus, Trash2, Clock, CheckCircle2 } from "lucide-react";
import { api } from "../api";
import type { CartState, OrderPreview, Profile } from "../types";

export function CartPanel({
  cart,
  profile,
  onCartUpdated,
  onOrderPlaced,
}: {
  cart: CartState | null;
  profile: Profile;
  onCartUpdated: (c: CartState) => void;
  onOrderPlaced: (orderId: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [manualPreview, setManualPreview] = useState<OrderPreview | null>(null);
  const [hvId, setHvId] = useState<string | null>(null);

  async function updateQty(dishId: string, qty: number) {
    setBusy(true);
    setError(null);
    setManualPreview(null);
    setHvId(null);
    try {
      const updated = await api.updateCartItem({
        dish_id: dishId,
        quantity: Math.max(0, qty),
        mode: "set",
      });
      onCartUpdated(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update cart");
    } finally {
      setBusy(false);
    }
  }

  async function handleManualPreview() {
    setBusy(true);
    setError(null);
    try {
      const p = await api.previewOrder();
      setManualPreview(p);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Preview failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleManualPlace() {
    if (!manualPreview) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.placeOrder({
        confirmation_id: manualPreview.confirmation_id,
        acknowledge_over_budget: manualPreview.requires_acknowledgement.includes("over_default_budget"),
        high_value_confirmation_id: hvId ?? undefined,
      });
      setManualPreview(null);
      setHvId(null);
      const fresh = await api.getCart();
      onCartUpdated(fresh);
      onOrderPlaced(res.order_id);
    } catch (err) {
      const e = err as Error & { code?: string; payload?: { high_value_confirmation_id?: string } };
      if (e.code === "HIGH_VALUE_CONFIRMATION_REQUIRED" && e.payload?.high_value_confirmation_id) {
        setHvId(e.payload.high_value_confirmation_id);
      } else {
        setError(e.message);
      }
    } finally {
      setBusy(false);
    }
  }

  const budgetCap = cart?.max_total ?? profile.defaultBudget;
  const overBudget = budgetCap !== null && (cart?.total ?? 0) > budgetCap;

  return (
    <div className="bg-[#FAF8F4]/58 backdrop-blur-[20px] backdrop-saturate-[185%] rounded-2xl border border-white/80 ring-1 ring-[#1E2420]/8 shadow-[inset_0_1.5px_1px_rgba(255,255,255,0.92),0_22px_54px_-22px_rgba(20,26,22,0.24)] p-4 flex flex-col h-full">
      <div className="flex items-center justify-between pb-3 border-b border-[#1E2420]/10">
        <div className="flex items-center gap-2 font-semibold text-sm text-[#141A16]">
          <ShoppingBag className="w-4 h-4 text-[#34523A]" />
          Your Cart
        </div>
        {cart?.eta_minutes && (
          <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-white/70 border border-white/75 text-[#141A16]/80">
            <Clock className="w-3 h-3" /> {cart.eta_minutes} min
          </span>
        )}
      </div>

      {error && (
        <div className="mt-3 p-2.5 rounded-xl bg-[#E8735A]/15 border border-[#E8735A]/30 text-[#9B3520] text-xs font-medium">{error}</div>
      )}

      {!cart || cart.items.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center py-10 text-sm text-[#141A16]/65">
          <ShoppingBag className="w-8 h-8 mb-2 opacity-35" />
          <p className="font-medium">Your cart is empty.</p>
          <p className="text-xs mt-1 text-[#141A16]/55">Ask Genie to find dishes in {profile.city}.</p>
        </div>
      ) : (
        <>
          {cart.restaurant && (
            <div className="mt-3 text-xs font-semibold text-[#2E4B34]">
              {cart.restaurant.name} · {cart.restaurant.cuisine}
            </div>
          )}

          <div className="mt-3 space-y-2.5 flex-1 overflow-y-auto">
            {cart.items.map((item) => (
              <div
                key={item.dish_id}
                className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white/72 border border-white/80 shadow-[0_2px_8px_-4px_rgba(20,26,22,0.08)]"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#141A16] truncate">{item.name}</div>
                  <div className="text-xs text-[#141A16]/62">₹{item.unit_price} each</div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => updateQty(item.dish_id, item.quantity - 1)}
                    aria-label="Decrease quantity"
                    className="w-7 h-7 rounded-lg bg-white/80 border border-[#1E2420]/10 flex items-center justify-center hover:bg-white cursor-pointer"
                  >
                    {item.quantity === 1 ? <Trash2 className="w-3.5 h-3.5" /> : <Minus className="w-3.5 h-3.5" />}
                  </button>
                  <span className="w-5 text-center text-xs font-semibold text-[#141A16]">{item.quantity}</span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => updateQty(item.dish_id, item.quantity + 1)}
                    aria-label="Increase quantity"
                    className="w-7 h-7 rounded-lg bg-white/80 border border-[#1E2420]/10 flex items-center justify-center hover:bg-white cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 pt-3 border-t border-[#1E2420]/10 space-y-1.5 text-sm">
            <div className="flex justify-between text-xs text-[#141A16]/68">
              <span>Charges</span>
              <span>{cart.charges_note}</span>
            </div>
            <div className="flex justify-between font-semibold text-base text-[#141A16]">
              <span>Total</span>
              <span>₹{cart.total}</span>
            </div>
            {budgetCap !== null && (
              <div className={`text-xs ${overBudget ? "text-[#A83720] font-semibold" : "text-[#2E4B34] font-medium"}`}>
                {overBudget
                  ? `Over budget cap (₹${budgetCap}) by ₹${cart.total - budgetCap}`
                  : `Within budget (₹${budgetCap})`}
              </div>
            )}
          </div>

          <div className="mt-3 space-y-2">
            {!manualPreview ? (
              <button
                type="button"
                disabled={busy}
                onClick={handleManualPreview}
                className="w-full py-2 rounded-xl bg-[#34523A]/95 text-white text-sm font-semibold hover:bg-[#27402C] shadow-[0_8px_18px_-8px_rgba(52,82,58,0.55)] transition cursor-pointer"
              >
                Preview &amp; Checkout
              </button>
            ) : (
              <div className="p-3 rounded-xl bg-white/76 border border-white/85 space-y-2 text-xs">
                <div className="font-semibold text-[#141A16]">
                  {hvId
                    ? `Confirm high-value order (₹${manualPreview.total} > ₹2,000)`
                    : `Ready to place for ₹${manualPreview.total}`}
                </div>
                <div className="text-[#141A16]/70">{manualPreview.allergen_note}</div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleManualPlace}
                  className="w-full py-2 rounded-lg bg-[#34523A] text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {hvId ? "Confirm ₹2,000+ Order" : "Confirm & Place Order"}
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
