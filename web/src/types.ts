export type Diet = "veg" | "jain" | "eggetarian" | "nonveg";

export interface Profile {
  userId: string;
  name: string;
  city: string;
  address: string;
  lat: number;
  lng: number;
  diet: Diet;
  allergens: string[];
  defaultBudget: number | null;
}

export interface CartItem {
  dish_id: string;
  name: string;
  unit_price: number;
  quantity: number;
  line_total: number;
  prep_minutes: number;
  spice_level: number;
  veg_type: string;
  jain_friendly: boolean;
  allergens: string[];
}

export interface CartState {
  cart_id: string;
  restaurant: {
    id: string;
    name: string;
    cuisine: string;
    is_open_now: boolean;
  } | null;
  items: CartItem[];
  subtotal: number;
  gst: number;
  delivery_fee: number;
  packaging_fee: number;
  total: number;
  charges_note: string;
  max_total: number | null;
  restrictions: {
    diet: string;
    allergens: string[];
  };
  eta_minutes: number | null;
  version: number;
}

export interface ToolTraceEntry {
  tool: string;
  args: Record<string, unknown>;
  ok: boolean;
  summary: string;
  durationMs: number;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  toolTrace?: ToolTraceEntry[];
  preview?: OrderPreview | null;
  needsHighValueConfirmation?: boolean;
}

export interface OrderPreview {
  confirmation_id: string;
  expires_at: string;
  restaurant: { id: string; name: string };
  items: Array<{
    dish_id: string;
    name: string;
    unit_price: number;
    quantity: number;
    line_total: number;
  }>;
  charges: {
    subtotal: number;
    gst: number;
    delivery_fee: number;
    packaging_fee: number;
    note: string;
  };
  total: number;
  address: string;
  eta_minutes: number;
  allergen_note: string;
  requires_acknowledgement: string[];
  requires_high_value_confirmation: boolean;
}

export interface OrderSummary {
  id: string;
  restaurantId: string;
  restaurantName: string;
  status: string;
  total: number;
  etaMinutes: number;
  deliveryAddress: string;
  createdAt: string;
}

export interface OrderDetail {
  order_id: string;
  restaurant_id: string;
  restaurant_name: string;
  status: string;
  total: number;
  eta_minutes: number;
  remaining_eta_minutes: number;
  delivery_address: string;
  items: Array<{
    dish_id: string;
    name: string;
    unit_price: number;
    quantity: number;
  }>;
  timeline: Array<{
    status: string;
    note: string;
    at: string;
  }>;
}
