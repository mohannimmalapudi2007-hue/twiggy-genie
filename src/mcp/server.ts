import { McpServer, createMcpHandler } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { Database } from "../db/index.js";
import { config } from "../config.js";
import { DomainError, systemClock, type Clock, type Diet } from "../domain/types.js";
import { getUserProfile } from "../services/auth.js";
import { getMenuService, searchRestaurantsService } from "../services/catalog.js";
import { addToCartService, getOrCreateCart, viewCartService } from "../services/cart.js";
import {
  cancelOrderService,
  placeOrderService,
  previewOrderService,
  trackOrderService,
} from "../services/order.js";

function mcpToolError(err: unknown) {
  if (err instanceof DomainError) {
    const payload: Record<string, unknown> = {
      code: err.code,
      message: err.message,
    };
    if (err.hint) {
      if (
        err.code === "HIGH_VALUE_CONFIRMATION_REQUIRED" &&
        err.hint.startsWith("high_value_confirmation_id:")
      ) {
        payload.high_value_confirmation_id = err.hint.slice("high_value_confirmation_id:".length);
        payload.hint = "Confirm with the user that the order is above ₹2,000, then call place_order again with both confirmation_id and high_value_confirmation_id.";
      } else {
        payload.hint = err.hint;
      }
    }
    return {
      isError: true as const,
      content: [{ type: "text" as const, text: JSON.stringify(payload) }],
    };
  }
  return {
    isError: true as const,
    content: [
      {
        type: "text" as const,
        text: JSON.stringify({
          code: "INTERNAL_ERROR",
          message: "An unexpected error occurred while processing the request.",
        }),
      },
    ],
  };
}

export function createTwiggyMcpHandler(
  db: Database,
  clock: Clock = systemClock,
  enforceOpenHours = config.ENFORCE_OPEN_HOURS
) {
  return createMcpHandler((ctx) => {
    const server = new McpServer({
      name: "twiggy-genie-mcp",
      version: "1.0.0",
    });

    const userId = ctx.authInfo?.extra?.userId as string | undefined;

    function requireUserId(): string {
      if (!userId) {
        throw new DomainError("CONFIRMATION_INVALID", "Unauthenticated MCP request.");
      }
      return userId;
    }

    // 1. search_restaurants
    server.registerTool(
      "search_restaurants",
      {
        description:
          "Search open, serviceable restaurants in the user's city. Returns restaurants with ETA and up to 5 matching dishes already filtered by the user's diet and allergens.",
        inputSchema: z.object({
          query: z.string().optional().describe("Dish or restaurant name search text"),
          cuisine: z.string().optional().describe("Cuisine filter, e.g. South Indian, Chinese, Biryani, Desserts"),
          veg_only: z.boolean().optional().describe("Restrict to vegetarian dishes only"),
          min_price: z.number().int().nonnegative().optional(),
          max_price: z.number().int().positive().optional(),
          min_rating: z.number().min(0).max(5).optional(),
          max_eta_minutes: z.number().int().positive().optional(),
          min_spice: z.number().int().min(0).max(5).optional(),
          max_spice: z.number().int().min(0).max(5).optional(),
          exclude_allergens: z.array(z.string()).optional().describe("Additional allergens to exclude"),
          limit: z.number().int().min(1).max(25).optional(),
          cursor: z.string().optional(),
        }),
        outputSchema: z.object({
          restaurants: z.array(
            z.object({
              id: z.string(),
              name: z.string(),
              city: z.string(),
              cuisine: z.string(),
              rating: z.number(),
              price_band: z.number(),
              is_open_now: z.boolean(),
              eta_minutes: z.number(),
              matching_dishes: z.array(
                z.object({
                  id: z.string(),
                  name: z.string(),
                  veg_type: z.string(),
                  jain_friendly: z.boolean(),
                  spice_level: z.number(),
                  allergens: z.array(z.string()),
                  price: z.number(),
                  prep_minutes: z.number(),
                  rating: z.number(),
                  eta_minutes: z.number(),
                })
              ),
            })
          ),
          next_cursor: z.string().nullable(),
        }),
        annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
      },
      async (args) => {
        try {
          const uid = requireUserId();
          const profile = await getUserProfile(db, uid);
          const cart = await getOrCreateCart(db, uid);
          const res = await searchRestaurantsService(
            db,
            profile,
            {
              diet: (cart.extraDiet as Diet | null) ?? undefined,
              allergens: cart.extraAllergens ?? [],
            },
            args,
            clock,
            enforceOpenHours
          );
          return {
            content: [
              {
                type: "text" as const,
                text: `Found ${res.restaurants.length} open restaurant(s) matching your criteria.`,
              },
            ],
            structuredContent: res,
          };
        } catch (err) {
          return mcpToolError(err);
        }
      }
    );

    // 2. get_menu
    server.registerTool(
      "get_menu",
      {
        description:
          "Get a restaurant's live status, ETA, and full menu with every dish annotated with orderable_for_you and blocked_reasons.",
        inputSchema: z.object({
          restaurant_id: z.string().describe("Restaurant ID, e.g. R001"),
        }),
        outputSchema: z.object({
          restaurant: z.object({
            id: z.string(),
            name: z.string(),
            city: z.string(),
            cuisine: z.string(),
            rating: z.number(),
            price_band: z.number(),
            open_hours: z.string(),
            is_open: z.boolean(),
            is_open_now: z.boolean(),
            closed_reason: z.string().nullable(),
            serviceable: z.boolean(),
            eta_minutes: z.number(),
          }),
          dishes: z.array(
            z.object({
              id: z.string(),
              restaurant_id: z.string(),
              name: z.string(),
              veg_type: z.string(),
              jain_friendly: z.boolean(),
              spice_level: z.number(),
              allergens: z.array(z.string()),
              price: z.number(),
              prep_minutes: z.number(),
              rating: z.number(),
              eta_minutes: z.number(),
              orderable_for_you: z.boolean(),
              blocked_reasons: z.array(z.string()),
            })
          ),
        }),
        annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
      },
      async (args) => {
        try {
          const uid = requireUserId();
          const profile = await getUserProfile(db, uid);
          const cart = await getOrCreateCart(db, uid);
          const res = await getMenuService(
            db,
            profile,
            {
              diet: (cart.extraDiet as Diet | null) ?? undefined,
              allergens: cart.extraAllergens ?? [],
            },
            args.restaurant_id,
            clock,
            enforceOpenHours
          );
          return {
            content: [
              {
                type: "text" as const,
                text: `Menu for ${res.restaurant.name} (${res.dishes.length} dishes, open: ${res.restaurant.is_open_now}).`,
              },
            ],
            structuredContent: res,
          };
        } catch (err) {
          return mcpToolError(err);
        }
      }
    );

    // 3. add_to_cart
    server.registerTool(
      "add_to_cart",
      {
        description:
          "Add, update, swap, or remove a dish in the user's cart. Enforces diet, allergens, restaurant hours, single-restaurant cart, and hard budget caps.",
        inputSchema: z.object({
          dish_id: z.string().describe("Dish ID, e.g. D0001"),
          quantity: z.number().int().min(0).max(50).optional().describe("Default 1; 0 with mode='set' removes the dish"),
          mode: z.enum(["add", "set"]).optional().describe("Default 'add'"),
          replace_dish_id: z.string().optional().describe("Atomically replace an existing dish in the cart"),
          replace_cart: z.boolean().optional().describe("Clear existing cart if adding from a different restaurant"),
          max_total: z.number().int().positive().optional().describe("Hard budget cap for this cart"),
          exclude_allergens: z.array(z.string()).optional().describe("Additional allergens to restrict on this cart"),
          diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).optional().describe("Tighten diet for this cart"),
        }),
        outputSchema: z.object({
          cart_id: z.string(),
          restaurant: z
            .object({
              id: z.string(),
              name: z.string(),
              cuisine: z.string(),
              is_open_now: z.boolean(),
            })
            .nullable(),
          items: z.array(
            z.object({
              dish_id: z.string(),
              name: z.string(),
              unit_price: z.number(),
              quantity: z.number(),
              line_total: z.number(),
              prep_minutes: z.number(),
              spice_level: z.number(),
              veg_type: z.string(),
              jain_friendly: z.boolean(),
              allergens: z.array(z.string()),
            })
          ),
          subtotal: z.number(),
          gst: z.number(),
          delivery_fee: z.number(),
          packaging_fee: z.number(),
          total: z.number(),
          charges_note: z.string(),
          max_total: z.number().nullable(),
          restrictions: z.object({
            diet: z.string(),
            allergens: z.array(z.string()),
          }),
          eta_minutes: z.number().nullable(),
          version: z.number(),
          warnings: z.array(z.string()).optional(),
        }),
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
      },
      async (args) => {
        try {
          const uid = requireUserId();
          const res = await addToCartService(db, uid, args, clock, enforceOpenHours);
          return {
            content: [
              {
                type: "text" as const,
                text: `Cart updated: ${res.items.length} item(s), total ₹${res.total}.`,
              },
            ],
            structuredContent: res,
          };
        } catch (err) {
          return mcpToolError(err);
        }
      }
    );

    // 4. view_cart
    server.registerTool(
      "view_cart",
      {
        description: "View the current user's cart, items, charges, total, restrictions, ETA, and version.",
        inputSchema: z.object({}),
        outputSchema: z.object({
          cart_id: z.string(),
          restaurant: z
            .object({
              id: z.string(),
              name: z.string(),
              cuisine: z.string(),
              is_open_now: z.boolean(),
            })
            .nullable(),
          items: z.array(z.any()),
          subtotal: z.number(),
          gst: z.number(),
          delivery_fee: z.number(),
          packaging_fee: z.number(),
          total: z.number(),
          charges_note: z.string(),
          max_total: z.number().nullable(),
          restrictions: z.object({
            diet: z.string(),
            allergens: z.array(z.string()),
          }),
          eta_minutes: z.number().nullable(),
          version: z.number(),
        }),
        annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
      },
      async () => {
        try {
          const uid = requireUserId();
          const res = await viewCartService(db, uid, clock, enforceOpenHours);
          return {
            content: [
              {
                type: "text" as const,
                text: `Cart has ${res.items.length} item(s), total ₹${res.total}.`,
              },
            ],
            structuredContent: res,
          };
        } catch (err) {
          return mcpToolError(err);
        }
      }
    );

    // 5. preview_order
    server.registerTool(
      "preview_order",
      {
        description:
          "Validate the current cart and generate a single-use, 10-minute confirmation_id required by place_order.",
        inputSchema: z.object({
          max_total: z.number().int().positive().optional().describe("Optional hard cap check"),
        }),
        outputSchema: z.object({
          confirmation_id: z.string(),
          expires_at: z.string(),
          restaurant: z.object({ id: z.string(), name: z.string() }),
          items: z.array(
            z.object({
              dish_id: z.string(),
              name: z.string(),
              unit_price: z.number(),
              quantity: z.number(),
              line_total: z.number(),
            })
          ),
          charges: z.object({
            subtotal: z.number(),
            gst: z.number(),
            delivery_fee: z.number(),
            packaging_fee: z.number(),
            note: z.string(),
          }),
          total: z.number(),
          address: z.string(),
          eta_minutes: z.number(),
          allergen_note: z.string(),
          requires_acknowledgement: z.array(z.string()),
          requires_high_value_confirmation: z.boolean(),
        }),
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
      },
      async (args) => {
        try {
          const uid = requireUserId();
          const res = await previewOrderService(db, uid, args, clock, enforceOpenHours);
          return {
            content: [
              {
                type: "text" as const,
                text: `Order preview ready: total ₹${res.total}, ETA ${res.eta_minutes} min, confirmation_id=${res.confirmation_id}.`,
              },
            ],
            structuredContent: res,
          };
        } catch (err) {
          return mcpToolError(err);
        }
      }
    );

    // 6. place_order
    server.registerTool(
      "place_order",
      {
        description:
          "Place an order using a valid, unexpired, unused confirmation_id from preview_order. Orders above ₹2,000 require a second confirmation step.",
        inputSchema: z.object({
          confirmation_id: z.string().describe("Confirmation ID from preview_order"),
          acknowledge_over_budget: z.boolean().optional().describe("Required if total exceeds profile default budget"),
          high_value_confirmation_id: z.string().optional().describe("Second confirmation ID required when total > ₹2,000"),
        }),
        outputSchema: z.object({
          order_id: z.string(),
          status: z.string(),
          total: z.number(),
          eta_minutes: z.number(),
          restaurant_name: z.string(),
        }),
        annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false },
      },
      async (args) => {
        try {
          const uid = requireUserId();
          const res = await placeOrderService(
            db,
            uid,
            args,
            clock,
            enforceOpenHours,
            config.SIM_STEP_SECONDS
          );
          return {
            content: [
              {
                type: "text" as const,
                text: `Order ${res.order_id} placed! Status: ${res.status}, total ₹${res.total}, ETA ${res.eta_minutes} min.`,
              },
            ],
            structuredContent: res,
          };
        } catch (err) {
          return mcpToolError(err);
        }
      }
    );

    // 7. track_order
    server.registerTool(
      "track_order",
      {
        description: "Track an order's live status, timeline, and remaining ETA. Defaults to the latest order if order_id is omitted.",
        inputSchema: z.object({
          order_id: z.string().optional().describe("Order ID, or omit for latest order"),
        }),
        outputSchema: z.object({
          order_id: z.string(),
          restaurant_id: z.string(),
          restaurant_name: z.string(),
          status: z.string(),
          total: z.number(),
          eta_minutes: z.number(),
          remaining_eta_minutes: z.number(),
          delivery_address: z.string(),
          items: z.array(
            z.object({
              dish_id: z.string(),
              name: z.string(),
              unit_price: z.number(),
              quantity: z.number(),
            })
          ),
          timeline: z.array(
            z.object({
              status: z.string(),
              note: z.string(),
              at: z.string(),
            })
          ),
        }),
        annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
      },
      async (args) => {
        try {
          const uid = requireUserId();
          const res = await trackOrderService(db, uid, args.order_id, clock);
          return {
            content: [
              {
                type: "text" as const,
                text: `Order ${res.order_id} is ${res.status} (ETA ${res.remaining_eta_minutes} min).`,
              },
            ],
            structuredContent: res,
          };
        } catch (err) {
          return mcpToolError(err);
        }
      }
    );

    // 8. cancel_order
    server.registerTool(
      "cancel_order",
      {
        description: "Cancel an order. Allowed only when status is PLACED or ACCEPTED.",
        inputSchema: z.object({
          order_id: z.string().describe("Order ID to cancel"),
        }),
        outputSchema: z.object({
          order_id: z.string(),
          status: z.string(),
          message: z.string(),
        }),
        annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false },
      },
      async (args) => {
        try {
          const uid = requireUserId();
          const res = await cancelOrderService(db, uid, args.order_id);
          return {
            content: [
              {
                type: "text" as const,
                text: `Order ${res.order_id} has been ${res.status}.`,
              },
            ],
            structuredContent: res,
          };
        } catch (err) {
          return mcpToolError(err);
        }
      }
    );

    return server;
  });
}
