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
    <div className="bg-white rounded-2xl border border-[#242A26]/10 shadow-sm p-4 flex flex-col h-full">
      <div className="flex items-center justify-between pb-3 border-b border-[#242A26]/10">
        <div className="flex items-center gap-2 font-semibold text-sm">
          <ShoppingBag className="w-4 h-4 text-[#46664B]" />
          Your Cart
        </div>
        {cart?.eta_minutes && (
          <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-[#F4F1EA] text-[#242A26]/80">
            <Clock className="w-3 h-3" /> {cart.eta_minutes} min
          </span>
        )}
      </div>

      {error && (
        <div className="mt-3 p-2.5 rounded-xl bg-[#E8735A]/10 text-[#C8563E] text-xs">{error}</div>
      )}

      {!cart || cart.items.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center py-10 text-sm text-[#242A26]/55">
          <ShoppingBag className="w-8 h-8 mb-2 opacity-30" />
          <p>Your cart is empty.</p>
          <p className="text-xs mt-1">Ask Genie to find dishes in {profile.city}.</p>
        </div>
      ) : (
        <>
          {cart.restaurant && (
            <div className="mt-3 text-xs font-medium text-[#46664B]">
              {cart.restaurant.name} · {cart.restaurant.cuisine}
            </div>
          )}

          <div className="mt-3 space-y-2.5 flex-1 overflow-y-auto">
            {cart.items.map((item) => (
              <div
                key={item.dish_id}
                className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#FDFBF7] border border-[#242A26]/5"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium truncate">{item.name}</div>
                  <div className="text-xs text-[#242A26]/60">₹{item.unit_price} each</div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => updateQty(item.dish_id, item.quantity - 1)}
                    aria-label="Decrease quantity"
                    className="w-7 h-7 rounded-lg bg-[#F4F1EA] flex items-center justify-center hover:bg-[#e7e2d7]"
                  >
                    {item.quantity === 1 ? <Trash2 className="w-3.5 h-3.5" /> : <Minus className="w-3.5 h-3.5" />}
                  </button>
                  <span className="w-5 text-center text-xs font-semibold">{item.quantity}</span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => updateQty(item.dish_id, item.quantity + 1)}
                    aria-label="Increase quantity"
                    className="w-7 h-7 rounded-lg bg-[#F4F1EA] flex items-center justify-center hover:bg-[#e7e2d7]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 pt-3 border-t border-[#242A26]/10 space-y-1.5 text-sm">
            <div className="flex justify-between text-xs text-[#242A26]/65">
              <span>Charges</span>
              <span>{cart.charges_note}</span>
            </div>
            <div className="flex justify-between font-semibold text-base">
              <span>Total</span>
              <span>₹{cart.total}</span>
            </div>
            {budgetCap !== null && (
              <div className={`text-xs ${overBudget ? "text-[#C8563E] font-medium" : "text-[#46664B]"}`}>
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
                className="w-full py-2 rounded-xl bg-[#46664B] text-white text-sm font-medium hover:bg-[#3a553e] transition"
              >
                Preview &amp; Checkout
              </button>
            ) : (
              <div className="p-3 rounded-xl bg-[#F4F1EA] space-y-2 text-xs">
                <div className="font-semibold text-[#242A26]">
                  {hvId
                    ? `Confirm high-value order (₹${manualPreview.total} > ₹2,000)`
                    : `Ready to place for ₹${manualPreview.total}`}
                </div>
                <div className="text-[#242A26]/70">{manualPreview.allergen_note}</div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleManualPlace}
                  className="w-full py-2 rounded-lg bg-[#46664B] text-white font-medium flex items-center justify-center gap-1.5"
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
