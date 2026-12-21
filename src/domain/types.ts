export type Diet = "veg" | "jain" | "eggetarian" | "nonveg";
export type VegType = "veg" | "egg" | "nonveg";

export const KNOWN_ALLERGENS = [
  "dairy",
  "gluten",
  "soy",
  "peanut",
  "tree_nut",
  "egg",
  "shellfish",
] as const;

export type KnownAllergen = (typeof KNOWN_ALLERGENS)[number];

export const ORDER_STATUS_FLOW = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
] as const;

export type OrderStatus = (typeof ORDER_STATUS_FLOW)[number] | "CANCELLED";

export type DomainErrorCode =
  | "ALLERGEN_CONFLICT"
  | "DIET_CONFLICT"
  | "OVER_BUDGET"
  | "RESTAURANT_CLOSED"
  | "NOT_SERVICEABLE"
  | "CART_EMPTY"
  | "CART_RESTAURANT_CONFLICT"
  | "CONFIRMATION_INVALID"
  | "CONFIRMATION_EXPIRED"
  | "CONFIRMATION_USED"
  | "CART_CHANGED"
  | "HIGH_VALUE_CONFIRMATION_REQUIRED"
  | "ACKNOWLEDGEMENT_REQUIRED"
  | "ORDER_NOT_CANCELLABLE"
  | "NOT_FOUND"
  | "INVALID_QUANTITY";

export class DomainError extends Error {
  readonly code: DomainErrorCode;
  readonly hint?: string;

  constructor(code: DomainErrorCode, message: string, hint?: string) {
    super(message);
    this.name = "DomainError";
    this.code = code;
    this.hint = hint;
  }
}

export interface RestaurantRecord {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  openHours: string;
  isOpen: boolean;
  priceBand: number;
}

export interface DishRecord {
  id: string;
  restaurantId: string;
  name: string;
  vegType: VegType;
  jainFriendly: boolean;
  spiceLevel: number;
  allergens: string[];
  price: number;
  prepMinutes: number;
  rating: number;
}

export interface UserProfile {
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

export interface CartRestrictions {
  diet?: Diet;
  allergens: string[];
}

export interface Clock {
  now(): Date;
}

export const systemClock: Clock = {
  now: () => new Date(),
};
