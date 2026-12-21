import { eq, inArray } from "drizzle-orm";
import type { Database } from "../db/index.js";
import { restaurants, dishes } from "../db/schema.js";
import { calculateEtaMinutes, normalizeCity } from "../domain/eta.js";
import { isRestaurantOpenAt } from "../domain/opening.js";
import { checkDish } from "../domain/policy.js";
import { safeDishName, safeRestaurantName } from "../domain/sanitize.js";
import {
  DomainError,
  type CartRestrictions,
  type Clock,
  type UserProfile,
} from "../domain/types.js";

export interface SearchFilters {
  query?: string;
  cuisine?: string;
  veg_only?: boolean;
  min_price?: number;
  max_price?: number;
  min_rating?: number;
  max_eta_minutes?: number;
  min_spice?: number;
  max_spice?: number;
  exclude_allergens?: string[];
  limit?: number;
  cursor?: string;
}

export async function searchRestaurantsService(
  db: Database,
  profile: UserProfile,
  cartRestrictions: CartRestrictions | null,
  filters: SearchFilters,
  clock: Clock,
  enforceOpenHours: boolean
) {
  const userCity = normalizeCity(profile.city);
  if (!userCity) {
    throw new DomainError("NOT_SERVICEABLE", `City "${profile.city}" is not serviceable.`);
  }

  const now = clock.now();
  const restRows = await db
    .select()
    .from(restaurants)
    .where(eq(restaurants.city, userCity));

  const openRests = restRows.filter((r) => {
    const status = isRestaurantOpenAt(r, now, enforceOpenHours);
    if (!status.open) return false;
    if (filters.cuisine && r.cuisine.toLowerCase() !== filters.cuisine.trim().toLowerCase()) {
      return false;
    }
    if (filters.min_rating !== undefined && r.rating < filters.min_rating) {
      return false;
    }
    return true;
  });

  if (openRests.length === 0) {
    return { restaurants: [], next_cursor: null };
  }

  const restIds = openRests.map((r) => r.id);
  const dishRows = await db
    .select()
    .from(dishes)
    .where(inArray(dishes.restaurantId, restIds));

  const dishesByRest = new Map<string, typeof dishRows>();
  for (const d of dishRows) {
    const list = dishesByRest.get(d.restaurantId) ?? [];
    list.push(d);
    dishesByRest.set(d.restaurantId, list);
  }

  const mergedRestrictions: CartRestrictions = {
    diet: filters.veg_only ? "veg" : cartRestrictions?.diet,
    allergens: [
      ...(cartRestrictions?.allergens ?? []),
      ...(filters.exclude_allergens ?? []),
    ],
  };

  const queryLower = filters.query?.trim().toLowerCase();
  const results: Array<{
    id: string;
    name: string;
    city: string;
    cuisine: string;
    rating: number;
    price_band: number;
    is_open_now: boolean;
    eta_minutes: number;
    matching_dishes: Array<{
      id: string;
      name: string;
      veg_type: string;
      jain_friendly: boolean;
      spice_level: number;
      allergens: string[];
      price: number;
      prep_minutes: number;
      rating: number;
      eta_minutes: number;
    }>;
  }> = [];

  for (const r of openRests) {
    const safeRest = safeRestaurantName(r.name);
    const restMatchesQuery = queryLower ? safeRest.name.toLowerCase().includes(queryLower) || r.cuisine.toLowerCase().includes(queryLower) : false;

    const rDishes = dishesByRest.get(r.id) ?? [];
    const matching = [];

    for (const d of rDishes) {
      const safeD = safeDishName(d.name);
      if (queryLower && !restMatchesQuery && !safeD.name.toLowerCase().includes(queryLower)) {
        continue;
      }
      if (filters.min_price !== undefined && d.price < filters.min_price) continue;
      if (filters.max_price !== undefined && d.price > filters.max_price) continue;
      if (filters.min_spice !== undefined && d.spiceLevel < filters.min_spice) continue;
      if (filters.max_spice !== undefined && d.spiceLevel > filters.max_spice) continue;

      const dishEta = calculateEtaMinutes(d.prepMinutes, r.lat, r.lng, profile.lat, profile.lng);
      if (filters.max_eta_minutes !== undefined && dishEta > filters.max_eta_minutes) {
        continue;
      }

      const policy = checkDish(profile.diet, profile.allergens, mergedRestrictions, {
        name: d.name,
        vegType: d.vegType as "veg" | "egg" | "nonveg",
        jainFriendly: d.jainFriendly,
        allergens: d.allergens,
      });
      if (!policy.allowed) continue;

      matching.push({
        id: d.id,
        name: safeD.name,
        veg_type: d.vegType,
        jain_friendly: d.jainFriendly,
        spice_level: d.spiceLevel,
        allergens: d.allergens,
        price: d.price,
        prep_minutes: d.prepMinutes,
        rating: d.rating,
        eta_minutes: dishEta,
      });
    }

    if (matching.length === 0) continue;

    matching.sort((a, b) => b.rating - a.rating || a.price - b.price || a.id.localeCompare(b.id));
    const topDishes = matching.slice(0, 5);
    const minEta = Math.min(...matching.map((m) => m.eta_minutes));

    results.push({
      id: r.id,
      name: safeRest.name,
      city: r.city,
      cuisine: r.cuisine,
      rating: r.rating,
      price_band: r.priceBand,
      is_open_now: true,
      eta_minutes: minEta,
      matching_dishes: topDishes,
    });
  }

  results.sort((a, b) => b.rating - a.rating || a.eta_minutes - b.eta_minutes || a.id.localeCompare(b.id));

  const limit = Math.min(Math.max(filters.limit ?? 10, 1), 25);
  let offset = 0;
  if (filters.cursor) {
    try {
      const decoded = Number(Buffer.from(filters.cursor, "base64url").toString("utf8"));
      if (Number.isInteger(decoded) && decoded >= 0) offset = decoded;
    } catch {
      offset = 0;
    }
  }

  const page = results.slice(offset, offset + limit);
  const nextOffset = offset + page.length;
  const next_cursor =
    nextOffset < results.length
      ? Buffer.from(String(nextOffset), "utf8").toString("base64url")
      : null;

  return { restaurants: page, next_cursor };
}

export async function getMenuService(
  db: Database,
  profile: UserProfile,
  cartRestrictions: CartRestrictions | null,
  restaurantId: string,
  clock: Clock,
  enforceOpenHours: boolean
) {
  const restRows = await db
    .select()
    .from(restaurants)
    .where(eq(restaurants.id, restaurantId))
    .limit(1);

  if (restRows.length === 0) {
    throw new DomainError("NOT_FOUND", `Restaurant "${restaurantId}" not found.`);
  }
  const r = restRows[0];
  const userCity = normalizeCity(profile.city);
  const serviceable = userCity !== null && r.city === userCity;
  const openStatus = isRestaurantOpenAt(r, clock.now(), enforceOpenHours);

  const dishRows = await db
    .select()
    .from(dishes)
    .where(eq(dishes.restaurantId, restaurantId));

  dishRows.sort((a, b) => a.id.localeCompare(b.id));

  const safeRest = safeRestaurantName(r.name);
  const menuDishes = dishRows.map((d) => {
    const safeD = safeDishName(d.name);
    const policy = checkDish(profile.diet, profile.allergens, cartRestrictions, {
      name: d.name,
      vegType: d.vegType as "veg" | "egg" | "nonveg",
      jainFriendly: d.jainFriendly,
      allergens: d.allergens,
    });
    const blockedReasons: string[] = [];
    if (!serviceable) blockedReasons.push(`Restaurant is in ${r.city}, outside your city (${profile.city}).`);
    if (!openStatus.open && openStatus.reason) blockedReasons.push(openStatus.reason);
    blockedReasons.push(...policy.reasons);

    return {
      id: d.id,
      restaurant_id: d.restaurantId,
      name: safeD.name,
      veg_type: d.vegType,
      jain_friendly: d.jainFriendly,
      spice_level: d.spiceLevel,
      allergens: d.allergens,
      price: d.price,
      prep_minutes: d.prepMinutes,
      rating: d.rating,
      eta_minutes: calculateEtaMinutes(d.prepMinutes, r.lat, r.lng, profile.lat, profile.lng),
      orderable_for_you: serviceable && openStatus.open && policy.allowed,
      blocked_reasons: blockedReasons,
    };
  });

  const maxPrep = dishRows.length > 0 ? Math.max(...dishRows.map((d) => d.prepMinutes)) : 15;
  const baseEta = calculateEtaMinutes(maxPrep, r.lat, r.lng, profile.lat, profile.lng);

  return {
    restaurant: {
      id: r.id,
      name: safeRest.name,
      city: r.city,
      cuisine: r.cuisine,
      rating: r.rating,
      price_band: r.priceBand,
      open_hours: r.openHours,
      is_open: r.isOpen,
      is_open_now: openStatus.open,
      closed_reason: openStatus.open ? null : openStatus.reason ?? null,
      serviceable,
      eta_minutes: baseEta,
    },
    dishes: menuDishes,
  };
}
