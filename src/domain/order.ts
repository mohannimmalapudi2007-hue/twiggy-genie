import crypto from "node:crypto";
import { ORDER_STATUS_FLOW, type OrderStatus } from "./types.js";

export function nextOrderStatus(current: OrderStatus): OrderStatus | null {
  if (current === "CANCELLED" || current === "DELIVERED") return null;
  const idx = ORDER_STATUS_FLOW.indexOf(current);
  if (idx === -1 || idx === ORDER_STATUS_FLOW.length - 1) return null;
  return ORDER_STATUS_FLOW[idx + 1];
}

export function canCancelOrder(status: OrderStatus): boolean {
  return status === "PLACED" || status === "ACCEPTED";
}

export interface SnapshotInput {
  userId: string;
  restaurantId: string;
  cartVersion: number;
  items: Array<{ dishId: string; quantity: number; unitPrice: number }>;
  total: number;
  address: string;
  diet: string;
  allergens: string[];
  maxTotal: number | null;
  defaultBudget: number | null;
}

export function computeCartSnapshotHash(input: SnapshotInput): string {
  const normalized = {
    userId: input.userId,
    restaurantId: input.restaurantId,
    cartVersion: input.cartVersion,
    items: [...input.items]
      .sort((a, b) => a.dishId.localeCompare(b.dishId))
      .map((i) => ({ dishId: i.dishId, quantity: i.quantity, unitPrice: i.unitPrice })),
    total: input.total,
    address: input.address,
    diet: input.diet,
    allergens: [...input.allergens].sort(),
    maxTotal: input.maxTotal,
    defaultBudget: input.defaultBudget,
  };
  return crypto.createHash("sha256").update(JSON.stringify(normalized)).digest("hex");
}

export function hashSecretToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("base64url");
}
