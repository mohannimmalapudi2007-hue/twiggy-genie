import crypto from "node:crypto";
import { eq, and, desc, inArray, isNull } from "drizzle-orm";
import type { Database } from "../db/index.js";
import {
  carts,
  cartItems,
  confirmations,
  dishes,
  orders,
  orderItems,
  orderEvents,
  restaurants,
} from "../db/schema.js";
import { PRICING_CONFIG, config } from "../config.js";
import { calculateEtaMinutes, normalizeCity } from "../domain/eta.js";
import { isRestaurantOpenAt } from "../domain/opening.js";
import {
  canCancelOrder,
  computeCartSnapshotHash,
  generateOpaqueToken,
  hashSecretToken,
} from "../domain/order.js";
import { checkDish, formatAllergenNote, normalizeAllergens, tightenDiet } from "../domain/policy.js";
import { computeCartPricing, evaluateBudgets } from "../domain/pricing.js";
import { safeDishName, safeRestaurantName } from "../domain/sanitize.js";
import {
  DomainError,
  systemClock,
  type CartRestrictions,
  type Clock,
  type Diet,
  type OrderStatus,
} from "../domain/types.js";
import { getUserProfile } from "./auth.js";
import { getOrCreateCart } from "./cart.js";
import { catchUpOrderTransitions } from "./simulator.js";

export async function previewOrderService(
  db: Database,
  userId: string,
  input: { max_total?: number },
  clock: Clock,
  enforceOpenHours: boolean
) {
  const profile = await getUserProfile(db, userId);
  const cart = await getOrCreateCart(db, userId);
  const itemsRows = await db.select().from(cartItems).where(eq(cartItems.cartId, cart.id));

  if (itemsRows.length === 0 || !cart.restaurantId) {
    throw new DomainError("CART_EMPTY", "Your cart is empty.");
  }

  const restRows = await db
    .select()
    .from(restaurants)
    .where(eq(restaurants.id, cart.restaurantId))
    .limit(1);
  const rest = restRows[0];

  const userCity = normalizeCity(profile.city);
  if (!userCity || rest.city !== userCity) {
    throw new DomainError("NOT_SERVICEABLE", `Restaurant is outside your city (${profile.city}).`);
  }

  const now = clock.now();
  const openStatus = isRestaurantOpenAt(rest, now, enforceOpenHours);
  if (!openStatus.open) {
    throw new DomainError("RESTAURANT_CLOSED", openStatus.reason ?? "Restaurant is closed.");
  }

  const dishIds = itemsRows.map((i) => i.dishId);
  const dishRows = await db.select().from(dishes).where(inArray(dishes.id, dishIds));
  const dishMap = new Map(dishRows.map((d) => [d.id, d]));

  const effectiveDiet = tightenDiet(profile.diet, (cart.extraDiet as Diet | null) ?? undefined);
  const effectiveAllergens = [...new Set([...profile.allergens, ...(cart.extraAllergens ?? [])])];
  const restrictions: CartRestrictions = { diet: effectiveDiet, allergens: effectiveAllergens };

  const detailedItems = itemsRows.map((ci) => {
    const d = dishMap.get(ci.dishId)!;
    const policy = checkDish(profile.diet, profile.allergens, restrictions, {
      name: d.name,
      vegType: d.vegType as "veg" | "egg" | "nonveg",
      jainFriendly: d.jainFriendly,
      allergens: d.allergens,
    });
    if (!policy.allowed) {
      throw new DomainError(
        policy.codes[0] ?? "DIET_CONFLICT",
        policy.reasons.join(" ")
      );
    }
    return {
      dish_id: d.id,
      name: safeDishName(d.name).name,
      unit_price: d.price,
      quantity: ci.quantity,
      line_total: d.price * ci.quantity,
      prep_minutes: d.prepMinutes,
    };
  });

  const pricing = computeCartPricing(
    detailedItems.map((i) => ({ price: i.unit_price, quantity: i.quantity }))
  );

  const effectiveMaxTotal = input.max_total !== undefined ? input.max_total : cart.maxTotal;
  const budgets = evaluateBudgets(pricing.total, effectiveMaxTotal, profile.defaultBudget);

  if (budgets.overHardCap) {
    throw new DomainError(
      "OVER_BUDGET",
      `Order total ₹${pricing.total} exceeds your budget cap of ₹${effectiveMaxTotal}.`
    );
  }

  const maxPrep = Math.max(...detailedItems.map((i) => i.prep_minutes));
  const etaMinutes = calculateEtaMinutes(maxPrep, rest.lat, rest.lng, profile.lat, profile.lng);

  const snapshotHash = computeCartSnapshotHash({
    userId,
    restaurantId: rest.id,
    cartVersion: cart.version,
    items: detailedItems.map((i) => ({
      dishId: i.dish_id,
      quantity: i.quantity,
      unitPrice: i.unit_price,
    })),
    total: pricing.total,
    address: profile.address,
    diet: effectiveDiet,
    allergens: effectiveAllergens,
    maxTotal: effectiveMaxTotal,
    defaultBudget: profile.defaultBudget,
  });

  const rawConfId = generateOpaqueToken(24);
  const tokenHash = hashSecretToken(rawConfId);
  const expiresAt = new Date(now.getTime() + PRICING_CONFIG.confirmationTtlMinutes * 60 * 1000);

  await db.transaction(async (tx) => {
    // Supersede older unused confirmations for this cart
    await tx
      .update(confirmations)
      .set({ usedAt: now })
      .where(and(eq(confirmations.cartId, cart.id), isNull(confirmations.usedAt)));

    await tx.insert(confirmations).values({
      id: crypto.randomUUID(),
      tokenHash,
      userId,
      cartId: cart.id,
      cartVersion: cart.version,
      snapshotHash,
      total: pricing.total,
      requiresHighValue: budgets.requiresHighValueConfirmation,
      expiresAt,
    });
  });

  const requiresAcknowledgement: string[] = [];
  if (budgets.overDefaultBudget) {
    requiresAcknowledgement.push("over_default_budget");
  }

  return {
    confirmation_id: rawConfId,
    expires_at: expiresAt.toISOString(),
    restaurant: {
      id: rest.id,
      name: safeRestaurantName(rest.name).name,
    },
    items: detailedItems.map(({ prep_minutes: _p, ...restItem }) => restItem),
    charges: {
      subtotal: pricing.subtotal,
      gst: pricing.gst,
      delivery_fee: pricing.deliveryFee,
      packaging_fee: pricing.packagingFee,
      note: pricing.chargesNote,
    },
    total: pricing.total,
    address: profile.address,
    eta_minutes: etaMinutes,
    allergen_note: formatAllergenNote(normalizeAllergens(effectiveAllergens)),
    requires_acknowledgement: requiresAcknowledgement,
    requires_high_value_confirmation: budgets.requiresHighValueConfirmation,
  };
}

export interface PlaceOrderInput {
  confirmation_id: string;
  acknowledge_over_budget?: boolean;
  high_value_confirmation_id?: string;
}

export async function placeOrderService(
  db: Database,
  userId: string,
  input: PlaceOrderInput,
  clock: Clock,
  enforceOpenHours: boolean,
  simStepSeconds = PRICING_CONFIG.confirmationTtlMinutes ? 30 : 30
) {
  if (!input.confirmation_id || !input.confirmation_id.trim()) {
    throw new DomainError("CONFIRMATION_INVALID", "confirmation_id is required.");
  }

  const now = clock.now();
  const tokenHash = hashSecretToken(input.confirmation_id.trim());

  const txResult = await db.transaction(async (tx) => {
    const confRows = await tx
      .select()
      .from(confirmations)
      .where(eq(confirmations.tokenHash, tokenHash))
      .for("update");

    if (confRows.length === 0) {
      throw new DomainError("CONFIRMATION_INVALID", "Invalid confirmation_id.");
    }
    const conf = confRows[0];

    if (conf.userId !== userId) {
      throw new DomainError("CONFIRMATION_INVALID", "Confirmation does not belong to this user.");
    }
    if (conf.usedAt !== null) {
      throw new DomainError("CONFIRMATION_USED", "Confirmation has already been used or superseded.");
    }
    if (conf.expiresAt.getTime() <= now.getTime()) {
      throw new DomainError("CONFIRMATION_EXPIRED", "Confirmation has expired. Please preview again.");
    }

    const cartRows = await tx
      .select()
      .from(carts)
      .where(eq(carts.id, conf.cartId))
      .for("update");

    if (cartRows.length === 0) {
      throw new DomainError("CART_EMPTY", "Cart not found.");
    }
    const cart = cartRows[0];

    if (cart.version !== conf.cartVersion) {
      throw new DomainError("CART_CHANGED", "Cart changed after preview. Please preview_order again.");
    }

    const itemsRows = await tx.select().from(cartItems).where(eq(cartItems.cartId, cart.id));
    if (itemsRows.length === 0 || !cart.restaurantId) {
      throw new DomainError("CART_EMPTY", "Cart is empty.");
    }

    const profile = await getUserProfile(db, userId);
    const restRows = await tx
      .select()
      .from(restaurants)
      .where(eq(restaurants.id, cart.restaurantId))
      .limit(1);
    const rest = restRows[0];

    const userCity = normalizeCity(profile.city);
    if (!userCity || rest.city !== userCity) {
      throw new DomainError("NOT_SERVICEABLE", `Restaurant is outside your city (${profile.city}).`);
    }

    const openStatus = isRestaurantOpenAt(rest, now, enforceOpenHours);
    if (!openStatus.open) {
      throw new DomainError("RESTAURANT_CLOSED", openStatus.reason ?? "Restaurant is closed.");
    }

    const dishIds = itemsRows.map((i) => i.dishId);
    const dishRows = await tx.select().from(dishes).where(inArray(dishes.id, dishIds));
    const dishMap = new Map(dishRows.map((d) => [d.id, d]));

    const effectiveDiet = tightenDiet(profile.diet, (cart.extraDiet as Diet | null) ?? undefined);
    const effectiveAllergens = [...new Set([...profile.allergens, ...(cart.extraAllergens ?? [])])];
    const restrictions: CartRestrictions = { diet: effectiveDiet, allergens: effectiveAllergens };

    const detailedItems = itemsRows.map((ci) => {
      const d = dishMap.get(ci.dishId)!;
      const policy = checkDish(profile.diet, profile.allergens, restrictions, {
        name: d.name,
        vegType: d.vegType as "veg" | "egg" | "nonveg",
        jainFriendly: d.jainFriendly,
        allergens: d.allergens,
      });
      if (!policy.allowed) {
        throw new DomainError(policy.codes[0] ?? "DIET_CONFLICT", policy.reasons.join(" "));
      }
      return {
        dishId: d.id,
        dishName: safeDishName(d.name).name,
        unitPrice: d.price,
        quantity: ci.quantity,
        prepMinutes: d.prepMinutes,
      };
    });

    const pricing = computeCartPricing(
      detailedItems.map((i) => ({ price: i.unitPrice, quantity: i.quantity }))
    );

    const currentSnapshotHash = computeCartSnapshotHash({
      userId,
      restaurantId: rest.id,
      cartVersion: cart.version,
      items: detailedItems.map((i) => ({
        dishId: i.dishId,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
      })),
      total: pricing.total,
      address: profile.address,
      diet: effectiveDiet,
      allergens: effectiveAllergens,
      maxTotal: cart.maxTotal,
      defaultBudget: profile.defaultBudget,
    });

    if (currentSnapshotHash !== conf.snapshotHash) {
      throw new DomainError(
        "CART_CHANGED",
        "Profile, prices, or cart changed after preview. Please preview_order again."
      );
    }

    const budgets = evaluateBudgets(pricing.total, cart.maxTotal, profile.defaultBudget);
    if (budgets.overHardCap) {
      throw new DomainError(
        "OVER_BUDGET",
        `Order total ₹${pricing.total} exceeds budget cap of ₹${cart.maxTotal}.`
      );
    }
    if (budgets.overDefaultBudget && !input.acknowledge_over_budget) {
      throw new DomainError(
        "ACKNOWLEDGEMENT_REQUIRED",
        `Order total ₹${pricing.total} exceeds your default budget of ₹${profile.defaultBudget} by ₹${budgets.defaultBudgetExcess}.`,
        "Pass acknowledge_over_budget: true to proceed."
      );
    }

    // High-value > ₹2,000 two-step confirmation
    if (conf.requiresHighValue) {
      if (!input.high_value_confirmation_id) {
        const rawHvId = generateOpaqueToken(24);
        const hvHash = hashSecretToken(rawHvId);
        await tx
          .update(confirmations)
          .set({ highValueTokenHash: hvHash, highValueIssued: true })
          .where(eq(confirmations.id, conf.id));

        return {
          kind: "HIGH_VALUE_REQUIRED" as const,
          high_value_confirmation_id: rawHvId,
          total: pricing.total,
        };
      }

      const providedHvHash = hashSecretToken(input.high_value_confirmation_id.trim());
      if (!conf.highValueIssued || !conf.highValueTokenHash || providedHvHash !== conf.highValueTokenHash) {
        throw new DomainError(
          "CONFIRMATION_INVALID",
          "Invalid high_value_confirmation_id."
        );
      }
    }

    const maxPrep = Math.max(...detailedItems.map((i) => i.prepMinutes));
    const etaMinutes = calculateEtaMinutes(maxPrep, rest.lat, rest.lng, profile.lat, profile.lng);
    const orderId = `ORD-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const nextTransitionAt = new Date(now.getTime() + simStepSeconds * 1000);
    const restName = safeRestaurantName(rest.name).name;

    await tx.insert(orders).values({
      id: orderId,
      userId,
      restaurantId: rest.id,
      restaurantName: restName,
      confirmationId: conf.id,
      status: "PLACED",
      subtotal: pricing.subtotal,
      gst: pricing.gst,
      deliveryFee: pricing.deliveryFee,
      packagingFee: pricing.packagingFee,
      total: pricing.total,
      deliveryAddress: profile.address,
      deliveryLat: profile.lat,
      deliveryLng: profile.lng,
      etaMinutes,
      nextTransitionAt,
    });

    await tx.insert(orderItems).values(
      detailedItems.map((i) => ({
        id: crypto.randomUUID(),
        orderId,
        dishId: i.dishId,
        dishName: i.dishName,
        unitPrice: i.unitPrice,
        quantity: i.quantity,
      }))
    );

    await tx.insert(orderEvents).values({
      id: crypto.randomUUID(),
      orderId,
      status: "PLACED",
      note: "Order placed and sent to restaurant.",
    });

    await tx
      .update(confirmations)
      .set({ usedAt: now })
      .where(eq(confirmations.id, conf.id));

    await tx.delete(cartItems).where(eq(cartItems.cartId, cart.id));
    await tx
      .update(carts)
      .set({
        restaurantId: null,
        version: cart.version + 1,
        maxTotal: null,
        extraDiet: null,
        extraAllergens: [],
        updatedAt: now,
      })
      .where(eq(carts.id, cart.id));

    return {
      kind: "PLACED" as const,
      order_id: orderId,
      status: "PLACED" as OrderStatus,
      total: pricing.total,
      eta_minutes: etaMinutes,
      restaurant_name: restName,
    };
  });

  if (txResult.kind === "HIGH_VALUE_REQUIRED") {
    throw new DomainError(
      "HIGH_VALUE_CONFIRMATION_REQUIRED",
      `Order total ₹${txResult.total} exceeds ₹2,000 and requires a second confirmation step.`,
      `high_value_confirmation_id:${txResult.high_value_confirmation_id}`
    );
  }

  return {
    order_id: txResult.order_id,
    status: txResult.status,
    total: txResult.total,
    eta_minutes: txResult.eta_minutes,
    restaurant_name: txResult.restaurant_name,
  };
}

export async function trackOrderService(
  db: Database,
  userId: string,
  orderId?: string,
  clock: Clock = systemClock
) {
  const orderRows = orderId
    ? await db
        .select()
        .from(orders)
        .where(and(eq(orders.id, orderId), eq(orders.userId, userId)))
        .limit(1)
    : await db
        .select()
        .from(orders)
        .where(eq(orders.userId, userId))
        .orderBy(desc(orders.createdAt))
        .limit(1);

  if (orderRows.length === 0) {
    throw new DomainError("NOT_FOUND", orderId ? `Order "${orderId}" not found.` : "No orders found.");
  }

  await catchUpOrderTransitions(db, orderRows[0].id, config.SIM_STEP_SECONDS, undefined, clock);
  const refreshed = await db
    .select()
    .from(orders)
    .where(eq(orders.id, orderRows[0].id))
    .limit(1);
  const order = refreshed[0];
  const events = await db
    .select()
    .from(orderEvents)
    .where(eq(orderEvents.orderId, order.id))
    .orderBy(orderEvents.createdAt);

  const items = await db
    .select()
    .from(orderItems)
    .where(eq(orderItems.orderId, order.id));

  const elapsedMin = Math.floor((Date.now() - order.createdAt.getTime()) / 60000);
  const remainingEta =
    order.status === "DELIVERED" || order.status === "CANCELLED"
      ? 0
      : Math.max(1, order.etaMinutes - elapsedMin);

  return {
    order_id: order.id,
    restaurant_id: order.restaurantId,
    restaurant_name: order.restaurantName,
    status: order.status as OrderStatus,
    total: order.total,
    eta_minutes: order.etaMinutes,
    remaining_eta_minutes: remainingEta,
    delivery_address: order.deliveryAddress,
    items: items.map((i) => ({
      dish_id: i.dishId,
      name: i.dishName,
      unit_price: i.unitPrice,
      quantity: i.quantity,
    })),
    timeline: events.map((e) => ({
      status: e.status,
      note: e.note,
      at: e.createdAt.toISOString(),
    })),
  };
}

export async function cancelOrderService(db: Database, userId: string, orderId: string) {
  return db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.userId, userId)))
      .for("update");

    if (rows.length === 0) {
      throw new DomainError("NOT_FOUND", `Order "${orderId}" not found.`);
    }
    const order = rows[0];
    const currentStatus = order.status as OrderStatus;

    if (!canCancelOrder(currentStatus)) {
      throw new DomainError(
        "ORDER_NOT_CANCELLABLE",
        `Order "${orderId}" is in status ${currentStatus} and can no longer be cancelled (allowed only in PLACED or ACCEPTED).`
      );
    }

    const now = new Date();
    await tx
      .update(orders)
      .set({
        status: "CANCELLED",
        nextTransitionAt: null,
        updatedAt: now,
      })
      .where(eq(orders.id, order.id));

    await tx.insert(orderEvents).values({
      id: crypto.randomUUID(),
      orderId: order.id,
      status: "CANCELLED",
      note: "Order cancelled by user.",
    });

    return {
      order_id: order.id,
      status: "CANCELLED" as OrderStatus,
      message: "Order cancelled successfully.",
    };
  });
}
