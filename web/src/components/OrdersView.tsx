import { useEffect, useState } from "react";
import { Package, Clock, XCircle } from "lucide-react";
import { api } from "../api";
import type { OrderDetail, OrderSummary } from "../types";

export function OrdersView({ initialOrderId }: { initialOrderId?: string | null }) {
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [selected, setSelected] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sseReconnecting, setSseReconnecting] = useState(false);

  async function loadOrders() {
    setLoading(true);
    try {
      const res = await api.listOrders();
      setOrders(res.orders);
      const targetId = initialOrderId ?? res.orders[0]?.id;
      if (targetId) {
        const detail = await api.trackOrder(targetId);
        setSelected(detail);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load orders");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadOrders();
  }, [initialOrderId]);

  // G3: Live SSE tracking for selected active order
  useEffect(() => {
    if (!selected) return;
    if (selected.status === "DELIVERED" || selected.status === "CANCELLED") return;

    const es = new EventSource(`/api/orders/${selected.order_id}/events`, {
      withCredentials: true,
    });
    es.onopen = () => setSseReconnecting(false);
    es.onerror = () => setSseReconnecting(true);
    es.addEventListener("snapshot", (ev) => {
      try {
        const snap = JSON.parse((ev as MessageEvent).data) as OrderDetail;
        setSelected(snap);
        setSseReconnecting(false);
      } catch {
        // ignore
      }
    });
    es.addEventListener("status", (ev) => {
      try {
        const payload = JSON.parse((ev as MessageEvent).data) as {
          status: string;
          note: string;
          at: string;
        };
        setSelected((prev) =>
          prev
            ? {
                ...prev,
                status: payload.status,
                timeline: [...prev.timeline, { status: payload.status, note: payload.note, at: payload.at }],
              }
            : prev
        );
        setOrders((prev) =>
          prev.map((o) => (o.id === selected.order_id ? { ...o, status: payload.status } : o))
        );
      } catch {
        // ignore malformed event
      }
    });
    return () => es.close();
  }, [selected?.order_id, selected?.status]);

  async function handleCancel(orderId: string) {
    setError(null);
    try {
      await api.cancelOrder(orderId);
      const detail = await api.trackOrder(orderId);
      setSelected(detail);
      setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status: "CANCELLED" } : o)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not cancel order");
    }
  }

  if (loading) {
    return <div className="p-8 text-center text-sm text-[#242A26]/60">Loading orders...</div>;
  }

  return (
    <div className="max-w-5xl mx-auto p-4 sm:py-6 grid md:grid-cols-3 gap-6">
      <div className="space-y-3">
        <h2 className="font-display text-xl font-medium text-[#141A16]">Order History</h2>
        {orders.length === 0 ? (
          <div className="p-6 bg-[#FFFDF9]/52 backdrop-blur-[22px] backdrop-saturate-[185%] rounded-2xl border border-white/80 ring-1 ring-[#1E2420]/8 shadow-[inset_0_1.5px_1px_rgba(255,255,255,0.92),0_18px_46px_-22px_rgba(40,26,14,0.3)] text-sm text-[#141A16]/72">
            No orders yet.
          </div>
        ) : (
          orders.map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={async () => setSelected(await api.trackOrder(o.id))}
              className={`w-full text-left p-3.5 rounded-2xl border transition backdrop-blur-[20px] backdrop-saturate-[195%] cursor-pointer ${
                selected?.order_id === o.id
                  ? "bg-[#FFFDF9]/72 border-[#34523A]/55 shadow-[inset_0_1px_1px_rgba(255,255,255,0.95),0_14px_34px_-16px_rgba(40,26,14,0.28)]"
                  : "bg-[#FFFDF9]/50 border-white/75 hover:bg-[#FFFDF9]/66"
              }`}
            >
              <div className="flex justify-between items-center">
                <span className="font-semibold text-sm text-[#141A16]">{o.restaurantName}</span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-white/70 border border-white/75 font-medium text-[#141A16]">
                  {o.status}
                </span>
              </div>
              <div className="text-xs text-[#141A16]/65 mt-1">
                {o.id} · ₹{o.total}
              </div>
            </button>
          ))
        )}
      </div>

      <div className="md:col-span-2">
        {error && (
          <div className="mb-4 p-3 rounded-xl bg-[#E8735A]/15 border border-[#E8735A]/30 text-[#9B3520] text-sm font-medium backdrop-blur-md">{error}</div>
        )}
        {sseReconnecting && (
          <div className="mb-4 p-2.5 rounded-xl bg-white/60 border border-white/75 text-[#141A16]/75 text-xs backdrop-blur-md">
            Reconnecting live order stream...
          </div>
        )}
        {selected ? (
          <div className="bg-[#FFFDF9]/52 backdrop-blur-[22px] backdrop-saturate-[185%] rounded-2xl border border-white/80 ring-1 ring-[#1E2420]/8 shadow-[inset_0_1.5px_1px_rgba(255,255,255,0.95),0_26px_68px_-24px_rgba(40,26,14,0.34)] p-6 space-y-5">
            <div className="flex flex-wrap justify-between items-start gap-3">
              <div>
                <div className="text-xs text-[#141A16]/60">{selected.order_id}</div>
                <h3 className="text-xl font-bold text-[#141A16]">{selected.restaurant_name}</h3>
                <div className="text-sm text-[#141A16]/72 mt-0.5">{selected.delivery_address}</div>
              </div>
              <div className="text-right">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#34523A]/14 border border-[#34523A]/20 text-[#28442E] text-sm font-semibold">
                  <Package className="w-4 h-4" />
                  {selected.status}
                </span>
                <div className="text-xs text-[#141A16]/65 mt-1 flex items-center justify-end gap-1">
                  <Clock className="w-3 h-3" />
                  {selected.remaining_eta_minutes > 0
                    ? `${selected.remaining_eta_minutes} min remaining`
                    : "Completed"}
                </div>
              </div>
            </div>

            <div className="border-t border-[#1E2420]/10 pt-4 space-y-2">
              {selected.items.map((item) => (
                <div key={item.dish_id} className="flex justify-between text-sm text-[#141A16]">
                  <span>
                    {item.quantity} × {item.name}
                  </span>
                  <span className="font-medium">₹{item.unit_price * item.quantity}</span>
                </div>
              ))}
              <div className="flex justify-between font-bold text-[#141A16] pt-2 border-t border-[#1E2420]/10">
                <span>Total</span>
                <span>₹{selected.total}</span>
              </div>
            </div>

            <div className="border-t border-[#1E2420]/10 pt-4">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#141A16]/58 mb-3">
                Live Timeline
              </h4>
              <div className="space-y-2.5">
                {selected.timeline.map((ev, idx) => (
                  <div key={idx} className="flex items-start gap-3 text-sm">
                    <div className="w-2 h-2 rounded-full bg-[#34523A] mt-1.5 shrink-0" />
                    <div>
                      <span className="font-semibold text-[#141A16]">{ev.status}</span> —{" "}
                      <span className="text-[#141A16]/78">{ev.note}</span>
                      <div className="text-xs text-[#141A16]/50">
                        {new Date(ev.at).toLocaleTimeString()}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {(selected.status === "PLACED" || selected.status === "ACCEPTED") && (
              <button
                type="button"
                onClick={() => handleCancel(selected.order_id)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/55 border border-[#C8563E]/35 text-[#B43B22] text-sm font-medium hover:bg-[#E8735A]/15 transition cursor-pointer"
              >
                <XCircle className="w-4 h-4" />
                Cancel Order
              </button>
            )}
          </div>
        ) : (
          <div className="p-8 bg-[#FFFDF9]/52 backdrop-blur-[22px] backdrop-saturate-[185%] rounded-2xl border border-white/80 text-center text-sm text-[#141A16]/70">
            Select an order to view live tracking.
          </div>
        )}
      </div>
    </div>
  );
}
