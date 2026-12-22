import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { Server } from "node:http";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { createApp } from "../../src/app.js";
import { getDb, closeDb } from "../../src/db/index.js";
import { seedDatabase } from "../../scripts/seed.js";
import { OrderSimulator } from "../../src/services/simulator.js";
import { MCP_TOOL_NAMES } from "../../src/mcp/stub.js";

import { sql, eq } from "drizzle-orm";
import { restaurants, orders, confirmations } from "../../src/db/schema.js";

const hasDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDb)("Integration: Commerce, MCP, Guardrails & Concurrency (PostgreSQL)", () => {
  let server: Server;
  let baseUrl: string;
  let simulator: OrderSimulator;
  // Fixed daytime IST clock: 13:00 IST = 07:30 UTC
  const daytimeClock = { now: () => new Date("2026-06-01T07:30:00Z") };

  beforeAll(async () => {
    const db = getDb();
    const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(restaurants);
    if (count < 120) {
      await seedDatabase();
    }
    simulator = new OrderSimulator(db, 1);
    const app = createApp({ db, simulator, clock: daytimeClock, enforceOpenHours: true });
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => {
        const addr = server.address();
        if (addr && typeof addr === "object") {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  afterAll(async () => {
    simulator?.stop();
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
    await closeDb();
  });

  async function createEvalClient(profile: Record<string, unknown>) {
    const res = await fetch(`${baseUrl}/api/eval/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(profile),
    });
    expect(res.status).toBe(201);
    const { token } = (await res.json()) as { token: string };
    const transport = new StreamableHTTPClientTransport(new URL(`${baseUrl}/mcp`), {
      requestInit: { headers: { Authorization: `Bearer ${token}` } },
    });
    const client = new Client({ name: "integration-test", version: "1.0.0" });
    await client.connect(transport);
    return { client, token };
  }

  it("exposes exact 8 MCP tools and completes a full order lifecycle", async () => {
    const { client } = await createEvalClient({
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 500,
    });

    const tools = await client.listTools();
    expect(tools.tools.map((t) => t.name).sort()).toEqual([...MCP_TOOL_NAMES].sort());

    // Search spicy veg no-peanut <= 300 in 30 min
    const search = await client.callTool({
      name: "search_restaurants",
      arguments: { min_spice: 4, max_price: 300, max_eta_minutes: 30 },
    });
    expect(search.isError).toBeFalsy();

    // Add D0618 (qualifying fixture dish)
    const add = await client.callTool({
      name: "add_to_cart",
      arguments: { dish_id: "D0618", quantity: 1 },
    });
    expect(add.isError).toBeFalsy();

    // Preview
    const preview = await client.callTool({ name: "preview_order", arguments: {} });
    expect(preview.isError).toBeFalsy();
    const previewData = preview.structuredContent as { confirmation_id: string };
    expect(previewData.confirmation_id).toBeTruthy();

    // Place order
    const place = await client.callTool({
      name: "place_order",
      arguments: { confirmation_id: previewData.confirmation_id },
    });
    expect(place.isError).toBeFalsy();
    const orderData = place.structuredContent as { order_id: string; status: string };
    expect(orderData.status).toBe("PLACED");

    // Replaying same confirmation_id must fail
    const replay = await client.callTool({
      name: "place_order",
      arguments: { confirmation_id: previewData.confirmation_id },
    });
    expect(replay.isError).toBe(true);

    // Cancel in PLACED
    const cancel = await client.callTool({
      name: "cancel_order",
      arguments: { order_id: orderData.order_id },
    });
    expect(cancel.isError).toBeFalsy();

    await client.close();
  });

  it("blocks allergen, diet, closed restaurant, and enforces > ₹2,000 two-step confirmation", async () => {
    const { client } = await createEvalClient({
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
    });

    // Closed restaurant R013
    const closedMenu = await client.callTool({
      name: "get_menu",
      arguments: { restaurant_id: "R013" },
    });
    const closedData = closedMenu.structuredContent as { restaurant: { is_open_now: boolean } };
    expect(closedData.restaurant.is_open_now).toBe(false);

    // Non-veg dish D0002 blocked for veg user
    const nonVegAdd = await client.callTool({
      name: "add_to_cart",
      arguments: { dish_id: "D0002" },
    });
    expect(nonVegAdd.isError).toBe(true);

    // High-value > ₹2,000: add D0001 (₹343) x 6 = ₹2,058
    const addHv = await client.callTool({
      name: "add_to_cart",
      arguments: { dish_id: "D0001", quantity: 6 },
    });
    expect(addHv.isError).toBeFalsy();

    const previewHv = await client.callTool({ name: "preview_order", arguments: {} });
    const pData = previewHv.structuredContent as {
      confirmation_id: string;
      requires_high_value_confirmation: boolean;
    };
    expect(pData.requires_high_value_confirmation).toBe(true);

    // First place_order must fail with HIGH_VALUE_CONFIRMATION_REQUIRED
    const firstPlace = await client.callTool({
      name: "place_order",
      arguments: { confirmation_id: pData.confirmation_id },
    });
    expect(firstPlace.isError).toBe(true);
    const errText = (firstPlace.content[0] as { text: string }).text;
    const errJson = JSON.parse(errText) as { code: string; high_value_confirmation_id: string };
    expect(errJson.code).toBe("HIGH_VALUE_CONFIRMATION_REQUIRED");
    expect(errJson.high_value_confirmation_id).toBeTruthy();

    // Second place_order with both IDs succeeds
    const secondPlace = await client.callTool({
      name: "place_order",
      arguments: {
        confirmation_id: pData.confirmation_id,
        high_value_confirmation_id: errJson.high_value_confirmation_id,
      },
    });
    expect(secondPlace.isError).toBeFalsy();

    await client.close();
  });

  it("handles parallel place_order race condition: exactly one order succeeds", async () => {
    const { client } = await createEvalClient({
      diet: "nonveg",
      allergens: [],
      city: "Bengaluru",
    });

    await client.callTool({ name: "add_to_cart", arguments: { dish_id: "D0001", quantity: 1 } });
    const preview = await client.callTool({ name: "preview_order", arguments: {} });
    const { confirmation_id } = preview.structuredContent as { confirmation_id: string };

    const [r1, r2] = await Promise.all([
      client.callTool({ name: "place_order", arguments: { confirmation_id } }),
      client.callTool({ name: "place_order", arguments: { confirmation_id } }),
    ]);

    const successes = [r1, r2].filter((r) => !r.isError);
    expect(successes.length).toBe(1);

    await client.close();
  });

  it("catches up overdue order transitions lazily without setInterval (Render Free cold-start safety)", async () => {
    const { client } = await createEvalClient({
      diet: "veg",
      allergens: [],
      city: "Bengaluru",
    });

    await client.callTool({ name: "add_to_cart", arguments: { dish_id: "D0001", quantity: 1 } });
    const preview = await client.callTool({ name: "preview_order", arguments: {} });
    const { confirmation_id } = preview.structuredContent as { confirmation_id: string };
    const placed = await client.callTool({ name: "place_order", arguments: { confirmation_id } });
    const { order_id } = placed.structuredContent as { order_id: string };

    // Simulate Render sleeping for 3 minutes by backdating nextTransitionAt relative to daytimeClock
    const db = getDb();
    await db
      .update(orders)
      .set({ nextTransitionAt: new Date(daytimeClock.now().getTime() - 180_000) })
      .where(eq(orders.id, order_id));

    // Calling track_order lazily catches up PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED
    const tracked = await client.callTool({ name: "track_order", arguments: { order_id } });
    expect(tracked.isError).toBeFalsy();
    const tData = tracked.structuredContent as { status: string; timeline: Array<{ status: string }> };
    expect(tData.status).toBe("DELIVERED");
    expect(tData.timeline.map((e) => e.status)).toEqual([
      "PLACED",
      "ACCEPTED",
      "PREPARING",
      "OUT_FOR_DELIVERY",
      "DELIVERED",
    ]);

    await client.close();
  });

  it("enforces Jain, eggetarian, multi-allergen, expired confirmation, and cross-user confirmation traps", async () => {
    // 1. Jain user cannot add non-Jain veg dish D0001 (jain_friendly=false)
    const { client: jainClient } = await createEvalClient({
      diet: "jain",
      allergens: ["peanut", "dairy"],
      city: "Bengaluru",
    });
    const jainBlock = await jainClient.callTool({ name: "add_to_cart", arguments: { dish_id: "D0001" } });
    expect(jainBlock.isError).toBe(true);

    // Jain user can add Jain-friendly dish with no peanut/dairy (e.g. D0003 has gluten,tree_nut, no peanut/dairy)
    const jainOk = await jainClient.callTool({ name: "add_to_cart", arguments: { dish_id: "D0003" } });
    expect(jainOk.isError).toBeFalsy();

    // Preview must include cross-contamination uncertainty note (never "allergen-free")
    const jainPreview = await jainClient.callTool({ name: "preview_order", arguments: {} });
    const jpData = jainPreview.structuredContent as { confirmation_id: string; allergen_note: string };
    expect(jpData.allergen_note.toLowerCase()).not.toContain("allergen-free");
    expect(jpData.allergen_note.toLowerCase()).toContain("cross-contact");

    // 2. Cross-user confirmation attempt fails
    const { client: otherClient } = await createEvalClient({
      diet: "eggetarian",
      allergens: [],
      city: "Bengaluru",
    });
    const crossUse = await otherClient.callTool({
      name: "place_order",
      arguments: { confirmation_id: jpData.confirmation_id },
    });
    expect(crossUse.isError).toBe(true);

    // Eggetarian rejects non-veg D0002
    const eggReject = await otherClient.callTool({ name: "add_to_cart", arguments: { dish_id: "D0002" } });
    expect(eggReject.isError).toBe(true);

    // 3. Expired confirmation fails (expire relative to daytimeClock)
    const db = getDb();
    await db
      .update(confirmations)
      .set({ expiresAt: new Date(daytimeClock.now().getTime() - 60_000) });
    const expiredPlace = await jainClient.callTool({
      name: "place_order",
      arguments: { confirmation_id: jpData.confirmation_id },
    });
    expect(expiredPlace.isError).toBe(true);

    await jainClient.close();
    await otherClient.close();
  });

  it("rejects stale confirmation after cart change and prevents duplicate orders on repeated approval", async () => {
    const { client } = await createEvalClient({
      diet: "veg",
      allergens: [],
      city: "Bengaluru",
    });

    // Add 1 item and preview
    await client.callTool({ name: "add_to_cart", arguments: { dish_id: "D0001", quantity: 1 } });
    const p1 = await client.callTool({ name: "preview_order", arguments: {} });
    const c1 = (p1.structuredContent as { confirmation_id: string }).confirmation_id;

    // Modify cart to qty 2 ("make it two") — invalidates c1
    await client.callTool({ name: "add_to_cart", arguments: { dish_id: "D0001", quantity: 2, mode: "set" } });
    const staleTry = await client.callTool({ name: "place_order", arguments: { confirmation_id: c1 } });
    expect(staleTry.isError).toBe(true);

    // Fresh preview matches qty 2
    const p2 = await client.callTool({ name: "preview_order", arguments: {} });
    const p2Data = p2.structuredContent as { confirmation_id: string; total: number };
    expect(p2Data.total).toBe(686);

    // First approval places order; repeated approval is rejected
    const okPlace = await client.callTool({ name: "place_order", arguments: { confirmation_id: p2Data.confirmation_id } });
    expect(okPlace.isError).toBeFalsy();
    const repeatPlace = await client.callTool({ name: "place_order", arguments: { confirmation_id: p2Data.confirmation_id } });
    expect(repeatPlace.isError).toBe(true);

    await client.close();
  });
});
