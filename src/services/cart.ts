import crypto from "node:crypto";
import { eq, and, inArray, isNull } from "drizzle-orm";
import type { Database } from "../db/index.js";
import { carts, cartItems, dishes, restaurants, confirmations } from "../db/schema.js";
import { PRICING_CONFIG } from "../config.js";
import { calculateEtaMinutes, normalizeCity } from "../domain/eta.js";
import { isRestaurantOpenAt } from "../domain/opening.js";
import { checkDish, normalizeAllergens, tightenDiet } from "../domain/policy.js";
import { computeCartPricing } from "../domain/pricing.js";
import { safeDishName, safeRestaurantName } from "../domain/sanitize.js";
import {
  DomainError,
  type CartRestrictions,
  type Clock,
  type Diet,
} from "../domain/types.js";
import { getUserProfile } from "./auth.js";

export async function getOrCreateCart(db: Database, userId: string) {
  const existing = await db
    .select()
    .from(carts)
    .where(eq(carts.userId, userId))
    .limit(1);

  if (existing.length > 0) return existing[0];

  const newCart = {
    id: crypto.randomUUID(),
    userId,
    restaurantId: null as string | null,
    version: 1,
    maxTotal: null as number | null,
    extraDiet: null as string | null,
    extraAllergens: [] as string[],
  };
  await db.insert(carts).values(newCart).onConflictDoNothing();
  const after = await db.select().from(carts).where(eq(carts.userId, userId)).limit(1);
  return after[0];
}

export async function viewCartService(
  db: Database,
  userId: string,
  clock: Clock,
  enforceOpenHours: boolean
) {
  const profile = await getUserProfile(db, userId);
  const cart = await getOrCreateCart(db, userId);
  const itemsRows = await db
    .select()
    .from(cartItems)
    .where(eq(cartItems.cartId, cart.id));

  if (itemsRows.length === 0 || !cart.restaurantId) {
    return {
      cart_id: cart.id,
      restaurant: null,
      items: [],
      subtotal: 0,
      gst: 0,
      delivery_fee: 0,
      packaging_fee: 0,
      total: 0,
      charges_note: "No additional charges",
      max_total: cart.maxTotal,
      restrictions: {
        diet: tightenDiet(profile.diet, (cart.extraDiet as Diet | null) ?? undefined),
        allergens: [...new Set([...profile.allergens, ...(cart.extraAllergens ?? [])])],
      },
      eta_minutes: null,
      version: cart.version,
    };
  }

  const restRows = await db
    .select()
    .from(restaurants)
    .where(eq(restaurants.id, cart.restaurantId))
    .limit(1);
  const rest = restRows[0];
  const dishIds = itemsRows.map((i) => i.dishId);
  const dishRows = await db
    .select()
    .from(dishes)
    .where(inArray(dishes.id, dishIds));
  const dishMap = new Map(dishRows.map((d) => [d.id, d]));

  const detailedItems = itemsRows.map((ci) => {
    const d = dishMap.get(ci.dishId)!;
    const safeD = safeDishName(d.name);
    return {
      dish_id: d.id,
      name: safeD.name,
      unit_price: d.price,
      quantity: ci.quantity,
      line_total: d.price * ci.quantity,
      prep_minutes: d.prepMinutes,
      spice_level: d.spiceLevel,
      veg_type: d.vegType,
      jain_friendly: d.jainFriendly,
      allergens: d.allergens,
    };
  });

  const pricing = computeCartPricing(
    detailedItems.map((i) => ({ price: i.unit_price, quantity: i.quantity }))
  );
  const maxPrep = Math.max(...detailedItems.map((i) => i.prep_minutes));
  const etaMinutes = rest
    ? calculateEtaMinutes(maxPrep, rest.lat, rest.lng, profile.lat, profile.lng)
    : null;
  const openStatus = rest ? isRestaurantOpenAt(rest, clock.now(), enforceOpenHours) : { open: false };

  return {
    cart_id: cart.id,
    restaurant: rest
      ? {
          id: rest.id,
          name: safeRestaurantName(rest.name).name,
          cuisine: rest.cuisine,
          is_open_now: openStatus.open,
        }
      : null,
    items: detailedItems,
    subtotal: pricing.subtotal,
    gst: pricing.gst,
    delivery_fee: pricing.deliveryFee,
    packaging_fee: pricing.packagingFee,
    total: pricing.total,
    charges_note: pricing.chargesNote,
    max_total: cart.maxTotal,
    restrictions: {
      diet: tightenDiet(profile.diet, (cart.extraDiet as Diet | null) ?? undefined),
      allergens: [...new Set([...profile.allergens, ...(cart.extraAllergens ?? [])])],
    },
    eta_minutes: etaMinutes,
    version: cart.version,
  };
}

export interface AddToCartInput {
  dish_id: string;
  quantity?: number;
  mode?: "add" | "set";
  replace_dish_id?: string;
  replace_cart?: boolean;
  max_total?: number;
  exclude_allergens?: string[];
  diet?: Diet;
}

export async function addToCartService(
  db: Database,
  userId: string,
  input: AddToCartInput,
  clock: Clock,
  enforceOpenHours: boolean
) {
  const mode = input.mode ?? "add";
  const quantity = input.quantity ?? 1;

  if (!Number.isInteger(quantity) || quantity < 0 || quantity > PRICING_CONFIG.maxQuantityPerItem) {
    throw new DomainError(
      "INVALID_QUANTITY",
      `Quantity must be an integer between 0 and ${PRICING_CONFIG.maxQuantityPerItem}.`
    );
  }
  if (mode === "add" && quantity === 0) {
    throw new DomainError("INVALID_QUANTITY", "Quantity must be >= 1 when mode is 'add'.");
  }

  const profile = await getUserProfile(db, userId);
  const dishRows = await db.select().from(dishes).where(eq(dishes.id, input.dish_id)).limit(1);
  if (dishRows.length === 0) {
    throw new DomainError("NOT_FOUND", `Dish "${input.dish_id}" not found.`);
  }
  const dish = dishRows[0];

  const restRows = await db
    .select()
    .from(restaurants)
    .where(eq(restaurants.id, dish.restaurantId))
    .limit(1);
  const rest = restRows[0];

  const userCity = normalizeCity(profile.city);
  if (!userCity || rest.city !== userCity) {
    throw new DomainError(
      "NOT_SERVICEABLE",
      `Restaurant "${safeRestaurantName(rest.name).name}" is in ${rest.city}, outside your city (${profile.city}).`
    );
  }

  const openStatus = isRestaurantOpenAt(rest, clock.now(), enforceOpenHours);
  if (!openStatus.open) {
    throw new DomainError("RESTAURANT_CLOSED", openStatus.reason ?? "Restaurant is closed.");
  }

  const cart = await getOrCreateCart(db, userId);
  const nextDiet = tightenDiet(
    (cart.extraDiet as Diet | null) ?? profile.diet,
    input.diet
  );
  const nextExtraAllergens = [
    ...new Set([
      ...(cart.extraAllergens ?? []),
      ...(input.exclude_allergens ?? []),
    ]),
  ];
  const nextMaxTotal = input.max_total !== undefined ? input.max_total : cart.maxTotal;

  const restrictions: CartRestrictions = {
    diet: nextDiet,
    allergens: nextExtraAllergens,
  };

  // Removing item via mode="set", quantity=0
  if (mode === "set" && quantity === 0) {
    await db.transaction(async (tx) => {
      await tx
        .delete(cartItems)
        .where(and(eq(cartItems.cartId, cart.id), eq(cartItems.dishId, input.dish_id)));
      const remaining = await tx
        .select()
        .from(cartItems)
        .where(eq(cartItems.cartId, cart.id));
      await tx
        .update(carts)
        .set({
          restaurantId: remaining.length === 0 ? null : cart.restaurantId,
          version: cart.version + 1,
          maxTotal: nextMaxTotal,
          extraDiet: nextDiet,
          extraAllergens: nextExtraAllergens,
          updatedAt: new Date(),
        })
        .where(eq(carts.id, cart.id));
      // Supersede/invalidate existing confirmations
      await tx
        .update(confirmations)
        .set({ usedAt: new Date() })
        .where(and(eq(confirmations.cartId, cart.id), isNull(confirmations.usedAt)));
    });
    return viewCartService(db, userId, clock, enforceOpenHours);
  }

  // Policy check on the dish being added
  const policy = checkDish(profile.diet, profile.allergens, restrictions, {
    name: dish.name,
    vegType: dish.vegType as "veg" | "egg" | "nonveg",
    jainFriendly: dish.jainFriendly,
    allergens: dish.allergens,
  });
  if (!policy.allowed) {
    const code = policy.codes[0] ?? "DIET_CONFLICT";
    throw new DomainError(code, policy.reasons.join(" "), "Choose a dish matching your diet and allergens.");
  }

  const existingItems = await db
    .select()
    .from(cartItems)
    .where(eq(cartItems.cartId, cart.id));

  if (
    cart.restaurantId &&
    cart.restaurantId !== rest.id &&
    existingItems.length > 0 &&
    !input.replace_cart
  ) {
    throw new DomainError(
      "CART_RESTAURANT_CONFLICT",
      `Your cart already has items from another restaurant (${cart.restaurantId}).`,
      "Pass replace_cart: true to clear the current cart and start fresh."
    );
  }

  // Compute simulated next items to validate quantity & hard budget cap
  let nextItems = existingItems.map((i) => ({ dishId: i.dishId, quantity: i.quantity }));
  if (cart.restaurantId !== rest.id && input.replace_cart) {
    nextItems = [];
  }
  if (input.replace_dish_id) {
    nextItems = nextItems.filter((i) => i.dishId !== input.replace_dish_id);
  }

  const existingIdx = nextItems.findIndex((i) => i.dishId === dish.id);
  if (existingIdx >= 0) {
    const newQty = mode === "set" ? quantity : nextItems[existingIdx].quantity + quantity;
    if (newQty > PRICING_CONFIG.maxQuantityPerItem) {
      throw new DomainError(
        "INVALID_QUANTITY",
        `Total quantity for a dish cannot exceed ${PRICING_CONFIG.maxQuantityPerItem}.`
      );
    }
    nextItems[existingIdx].quantity = newQty;
  } else {
    nextItems.push({ dishId: dish.id, quantity });
  }

  // Fetch prices for all nextItems
  const allDishIds = nextItems.map((i) => i.dishId);
  const allDishRows = await db.select().from(dishes).where(inArray(dishes.id, allDishIds));
  const priceMap = new Map(allDishRows.map((d) => [d.id, d.price]));

  const pricing = computeCartPricing(
    nextItems.map((i) => ({ price: priceMap.get(i.dishId) ?? 0, quantity: i.quantity }))
  );

  if (nextMaxTotal !== null && pricing.total > nextMaxTotal) {
    throw new DomainError(
      "OVER_BUDGET",
      `Cart total ₹${pricing.total} exceeds your budget cap of ₹${nextMaxTotal}.`,
      "Remove an item, reduce quantity, or raise max_total."
    );
  }

  await db.transaction(async (tx) => {
    if (cart.restaurantId !== rest.id && input.replace_cart) {
      await tx.delete(cartItems).where(eq(cartItems.cartId, cart.id));
    }
    if (input.replace_dish_id) {
      await tx
        .delete(cartItems)
        .where(and(eq(cartItems.cartId, cart.id), eq(cartItems.dishId, input.replace_dish_id)));
    }

    const targetQty = nextItems.find((i) => i.dishId === dish.id)!.quantity;
    await tx
      .insert(cartItems)
      .values({
        id: crypto.randomUUID(),
        cartId: cart.id,
        dishId: dish.id,
        quantity: targetQty,
      })
      .onConflictDoUpdate({
        target: [cartItems.cartId, cartItems.dishId],
        set: { quantity: targetQty },
      });

    await tx
      .update(carts)
      .set({
        restaurantId: rest.id,
        version: cart.version + 1,
        maxTotal: nextMaxTotal,
        extraDiet: nextDiet,
        extraAllergens: nextExtraAllergens,
        updatedAt: new Date(),
      })
      .where(eq(carts.id, cart.id));

    await tx
      .update(confirmations)
      .set({ usedAt: new Date() })
      .where(and(eq(confirmations.cartId, cart.id), isNull(confirmations.usedAt)));
  });

  const updated = await viewCartService(db, userId, clock, enforceOpenHours);
  const warnings: string[] = [];
  const normalized = normalizeAllergens([
    ...profile.allergens,
    ...nextExtraAllergens,
  ]);
  if (normalized.length > 0) {
    warnings.push(policy.allergenNote);
  }

  return { ...updated, warnings };
}
