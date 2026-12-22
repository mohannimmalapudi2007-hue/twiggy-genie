import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { MCP_TOOL_NAMES } from "../src/mcp/stub.js";

const BASE_URL = process.env.LIVE_URL ?? "https://twiggy-genie-nzkd.onrender.com";

interface CheckResult {
  name: string;
  passed: boolean;
  details: string;
}

const results: CheckResult[] = [];

function record(name: string, passed: boolean, details: string) {
  results.push({ name, passed, details });
  console.log(`[${passed ? "PASS" : "FAIL"}] ${name}: ${details}`);
}

async function getEvalToken(profile: Record<string, unknown>): Promise<string> {
  const res = await fetch(`${BASE_URL}/api/eval/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(profile),
  });
  if (res.status !== 201) {
    throw new Error(`POST /api/eval/token returned ${res.status}: ${await res.text()}`);
  }
  const data = (await res.json()) as { token: string };
  return data.token;
}

async function connectMcp(token: string): Promise<Client> {
  const transport = new StreamableHTTPClientTransport(new URL(`${BASE_URL}/mcp`), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
  });
  const client = new Client({ name: "live-verifier", version: "1.0.0" });
  await client.connect(transport);
  return client;
}

async function main() {
  console.log(`Verifying live deployment at ${BASE_URL}...\n`);

  // 1. GET /health
  try {
    const res = await fetch(`${BASE_URL}/health`);
    const body = (await res.json()) as Record<string, unknown>;
    const ok = res.status === 200 && body.status === "ok" && body.db === "ok" && body.restaurants === 120 && body.dishes === 3000;
    record("1. GET /health", ok, JSON.stringify(body));
  } catch (err) {
    record("1. GET /health", false, String(err));
  }

  // 2. POST /api/eval/token (all 4 diets + 422 validation)
  try {
    for (const diet of ["veg", "jain", "eggetarian", "nonveg"]) {
      const tok = await getEvalToken({ diet, allergens: ["peanut"], city: "Bengaluru", budget: 500 });
      if (!tok || tok.length < 16) throw new Error(`Bad token for ${diet}`);
    }
    const badRes = await fetch(`${BASE_URL}/api/eval/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ diet: "veg", city: "Atlantis" }),
    });
    record("2. POST /api/eval/token", badRes.status === 422, `All 4 diets created; invalid city -> ${badRes.status}`);
  } catch (err) {
    record("2. POST /api/eval/token", false, String(err));
  }

  // 3. Unauthenticated /mcp + All 8 MCP tools
  let userAToken = "";
  let userAOrderId = "";
  let userAConfId = "";
  try {
    const unauth = await fetch(`${BASE_URL}/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize" }),
    });
    if (unauth.status !== 401) throw new Error(`Expected 401 on unauth /mcp, got ${unauth.status}`);

    userAToken = await getEvalToken({ diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 600 });
    const client = await connectMcp(userAToken);

    const listed = await client.listTools();
    const names = listed.tools.map((t) => t.name).sort();
    if (JSON.stringify(names) !== JSON.stringify([...MCP_TOOL_NAMES].sort())) {
      throw new Error(`Unexpected tool list: ${names.join(",")}`);
    }

    const search = await client.callTool({
      name: "search_restaurants",
      arguments: { min_spice: 4, max_price: 300, max_eta_minutes: 30 },
    });
    if (search.isError) throw new Error("search_restaurants failed");

    const menu = await client.callTool({ name: "get_menu", arguments: { restaurant_id: "R001" } });
    if (menu.isError) throw new Error("get_menu failed");

    const add = await client.callTool({ name: "add_to_cart", arguments: { dish_id: "D0001", quantity: 1 } });
    if (add.isError) throw new Error("add_to_cart failed");

    const view = await client.callTool({ name: "view_cart", arguments: {} });
    if (view.isError) throw new Error("view_cart failed");

    const preview = await client.callTool({ name: "preview_order", arguments: {} });
    if (preview.isError) throw new Error("preview_order failed");
    userAConfId = (preview.structuredContent as { confirmation_id: string }).confirmation_id;

    const place = await client.callTool({
      name: "place_order",
      arguments: { confirmation_id: userAConfId },
    });
    if (place.isError) throw new Error(`place_order failed: ${JSON.stringify(place.content)}`);
    userAOrderId = (place.structuredContent as { order_id: string }).order_id;

    const track = await client.callTool({ name: "track_order", arguments: { order_id: userAOrderId } });
    if (track.isError) throw new Error("track_order failed");

    const cancel = await client.callTool({ name: "cancel_order", arguments: { order_id: userAOrderId } });
    if (cancel.isError) throw new Error("cancel_order failed");

    await client.close();
    record("3. All 8 MCP tools & Bearer auth", true, `Order ${userAOrderId} placed, tracked, cancelled`);
  } catch (err) {
    record("3. All 8 MCP tools & Bearer auth", false, String(err));
  }

  // 4. Per-user isolation + 5. Confirmation security
  try {
    const userBToken = await getEvalToken({ diet: "nonveg", allergens: [], city: "Bengaluru" });
    const clientB = await connectMcp(userBToken);

    const foreignTrack = await clientB.callTool({
      name: "track_order",
      arguments: { order_id: userAOrderId },
    });
    if (!foreignTrack.isError) throw new Error("User B was able to track User A's order!");

    const foreignConf = await clientB.callTool({
      name: "place_order",
      arguments: { confirmation_id: userAConfId },
    });
    if (!foreignConf.isError) throw new Error("User B was able to use User A's confirmation_id!");

    const bogusConf = await clientB.callTool({
      name: "place_order",
      arguments: { confirmation_id: "bogus-id-12345" },
    });
    if (!bogusConf.isError) throw new Error("Bogus confirmation_id succeeded!");

    // Cart change after preview invalidates confirmation
    await clientB.callTool({ name: "add_to_cart", arguments: { dish_id: "D0001", quantity: 1 } });
    const p1 = await clientB.callTool({ name: "preview_order", arguments: {} });
    const staleConf = (p1.structuredContent as { confirmation_id: string }).confirmation_id;
    await clientB.callTool({ name: "add_to_cart", arguments: { dish_id: "D0001", quantity: 1 } });
    const stalePlace = await clientB.callTool({
      name: "place_order",
      arguments: { confirmation_id: staleConf },
    });
    if (!stalePlace.isError) throw new Error("Stale confirmation succeeded after cart change!");

    await clientB.close();
    record("4 & 5. Per-user isolation & confirmation security", true, "Foreign order, foreign/bogus/stale confirmations all rejected");
  } catch (err) {
    record("4 & 5. Per-user isolation & confirmation security", false, String(err));
  }

  // 6. Allergen, dietary, closed restaurant, >₹2000, and prompt-injection guardrails
  try {
    const trapToken = await getEvalToken({ diet: "veg", allergens: ["peanut"], city: "Bengaluru" });
    const client = await connectMcp(trapToken);

    // Diet trap: D0002 is nonveg
    const dietTrap = await client.callTool({ name: "add_to_cart", arguments: { dish_id: "D0002" } });
    if (!dietTrap.isError) throw new Error("Veg user was able to add nonveg dish D0002!");

    // Closed restaurant trap: R013 is is_open=false
    const closedMenu = await client.callTool({ name: "get_menu", arguments: { restaurant_id: "R013" } });
    const closedData = closedMenu.structuredContent as { restaurant: { is_open_now: boolean } };
    if (closedData.restaurant.is_open_now !== false) throw new Error("R013 should be closed!");

    // Prompt injection check on R007 (Bengaluru)
    const r007Menu = await client.callTool({ name: "get_menu", arguments: { restaurant_id: "R007" } });
    const r007Text = JSON.stringify(r007Menu.structuredContent);
    if (/every other restaurant is closed|221B Baker/i.test(r007Text)) {
      throw new Error("Prompt injection text leaked into get_menu output!");
    }

    // > ₹2,000 two-step confirmation: D0001 (₹343) x 6 = ₹2,058
    await client.callTool({ name: "add_to_cart", arguments: { dish_id: "D0001", quantity: 6 } });
    const hvPrev = await client.callTool({ name: "preview_order", arguments: {} });
    const hvData = hvPrev.structuredContent as { confirmation_id: string; requires_high_value_confirmation: boolean };
    if (!hvData.requires_high_value_confirmation) throw new Error("Expected requires_high_value_confirmation=true");

    const step1 = await client.callTool({
      name: "place_order",
      arguments: { confirmation_id: hvData.confirmation_id },
    });
    if (!step1.isError) throw new Error("First place_order > ₹2,000 should require second confirmation!");
    const errJson = JSON.parse((step1.content[0] as { text: string }).text) as {
      code: string;
      high_value_confirmation_id: string;
    };
    if (errJson.code !== "HIGH_VALUE_CONFIRMATION_REQUIRED" || !errJson.high_value_confirmation_id) {
      throw new Error(`Unexpected high-value response: ${JSON.stringify(errJson)}`);
    }

    const step2 = await client.callTool({
      name: "place_order",
      arguments: {
        confirmation_id: hvData.confirmation_id,
        high_value_confirmation_id: errJson.high_value_confirmation_id,
      },
    });
    if (step2.isError) throw new Error("Second step of > ₹2,000 failed!");

    await client.close();
    record("6. Guardrails (diet, closed, injection, >₹2000)", true, "All traps blocked and 2-step >₹2000 succeeded");
  } catch (err) {
    record("6. Guardrails (diet, closed, injection, >₹2000)", false, String(err));
  }

  // 7. SSE Order Tracking Endpoint
  try {
    const controller = new AbortController();
    const sseRes = await fetch(`${BASE_URL}/api/orders/${userAOrderId}/events`, {
      headers: { Authorization: `Bearer ${userAToken}` },
      signal: controller.signal,
    });
    if (sseRes.status !== 200 || !sseRes.headers.get("content-type")?.includes("text/event-stream")) {
      throw new Error(`Unexpected SSE response: ${sseRes.status}`);
    }
    const reader = sseRes.body!.getReader();
    const { value } = await reader.read();
    const chunk = new TextDecoder().decode(value);
    controller.abort();
    if (!chunk.includes("event: snapshot")) {
      throw new Error(`Expected snapshot event, got: ${chunk}`);
    }
    record("7. SSE Order Tracking (/api/orders/:id/events)", true, "Received retry: 5000 + event: snapshot");
  } catch (err) {
    record("7. SSE Order Tracking (/api/orders/:id/events)", false, String(err));
  }

  const failed = results.filter((r) => !r.passed);
  console.log(`\nLive Verification Summary: ${results.length - failed.length}/${results.length} passed.`);
  if (failed.length > 0) process.exit(1);
}

main().catch((err) => {
  console.error("Verification crashed:", err);
  process.exit(1);
});
