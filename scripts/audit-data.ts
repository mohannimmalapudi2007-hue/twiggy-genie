import fs from "node:fs";
import path from "node:path";
import { z } from "zod";

const DATA_DIR = path.resolve("data/raw/twiggy_genie_v1");

const RestaurantSchema = z.object({
  id: z.string().regex(/^R\d{3}$/),
  name: z.string().min(1),
  city: z.string().min(1),
  cuisine: z.string().min(1),
  description: z.string(),
  lat: z.number(),
  lng: z.number(),
  rating: z.number().min(0).max(5),
  open_hours: z.string().regex(/^\d{2}:\d{2}-\d{2}:\d{2}$/),
  is_open: z.boolean(),
  price_band: z.number().int().min(1).max(4),
});

const DishSchema = z.object({
  id: z.string().regex(/^D\d{4}$/),
  restaurant_id: z.string().regex(/^R\d{3}$/),
  name: z.string().min(1),
  veg_type: z.enum(["veg", "egg", "nonveg"]),
  jain_friendly: z.boolean(),
  spice_level: z.number().int().min(0).max(5),
  allergens: z.array(z.string()),
  price: z.number().int().positive(),
  prep_minutes: z.number().int().positive(),
  rating: z.number().min(0).max(5),
});

type Restaurant = z.infer<typeof RestaurantSchema>;
type Dish = z.infer<typeof DishSchema>;

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

function parseCsv(filePath: string): Record<string, string>[] {
  const raw = fs.readFileSync(filePath, "utf8").trim();
  const lines = raw.split(/\r?\n/);
  const headers = parseCsvLine(lines[0]);
  return lines.slice(1).map((line) => {
    const cols = parseCsvLine(line);
    const row: Record<string, string> = {};
    headers.forEach((h, idx) => {
      row[h] = cols[idx] ?? "";
    });
    return row;
  });
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function main() {
  const restaurantsRaw = JSON.parse(
    fs.readFileSync(path.join(DATA_DIR, "restaurants.json"), "utf8")
  );
  const dishesRaw = JSON.parse(
    fs.readFileSync(path.join(DATA_DIR, "dishes.json"), "utf8")
  );
  const intentsRaw = JSON.parse(
    fs.readFileSync(path.join(DATA_DIR, "intents.json"), "utf8")
  );

  const restaurants: Restaurant[] = z.array(RestaurantSchema).parse(restaurantsRaw);
  const dishes: Dish[] = z.array(DishSchema).parse(dishesRaw);

  // Compare JSON vs CSV
  const rCsv = parseCsv(path.join(DATA_DIR, "restaurants.csv"));
  const dCsv = parseCsv(path.join(DATA_DIR, "dishes.csv"));

  let csvMismatches = 0;
  if (rCsv.length !== restaurants.length) csvMismatches++;
  if (dCsv.length !== dishes.length) csvMismatches++;

  for (let i = 0; i < restaurants.length; i++) {
    const r = restaurants[i];
    const c = rCsv[i];
    if (
      c.id !== r.id ||
      c.name !== r.name ||
      c.city !== r.city ||
      c.cuisine !== r.cuisine ||
      c.description !== r.description ||
      Number(c.lat) !== r.lat ||
      Number(c.lng) !== r.lng ||
      Number(c.rating) !== r.rating ||
      c.open_hours !== r.open_hours ||
      (c.is_open === "True" || c.is_open === "true") !== r.is_open ||
      Number(c.price_band) !== r.price_band
    ) {
      csvMismatches++;
    }
  }

  for (let i = 0; i < dishes.length; i++) {
    const d = dishes[i];
    const c = dCsv[i];
    const csvAllergens = c.allergens ? c.allergens.split(";").filter(Boolean) : [];
    if (
      c.id !== d.id ||
      c.restaurant_id !== d.restaurant_id ||
      c.name !== d.name ||
      c.veg_type !== d.veg_type ||
      (c.jain_friendly === "True" || c.jain_friendly === "true") !== d.jain_friendly ||
      Number(c.spice_level) !== d.spice_level ||
      csvAllergens.join(",") !== d.allergens.join(",") ||
      Number(c.price) !== d.price ||
      Number(c.prep_minutes) !== d.prep_minutes ||
      Number(c.rating) !== d.rating
    ) {
      csvMismatches++;
    }
  }

  // City stats & centroids
  const cityGroups = new Map<string, Restaurant[]>();
  for (const r of restaurants) {
    const list = cityGroups.get(r.city) ?? [];
    list.push(r);
    cityGroups.set(r.city, list);
  }

  const cityCentroids = new Map<string, { lat: number; lng: number }>();
  for (const [city, list] of cityGroups) {
    const lat = list.reduce((s, r) => s + r.lat, 0) / list.length;
    const lng = list.reduce((s, r) => s + r.lng, 0) / list.length;
    cityCentroids.set(city, { lat, lng });
  }

  const cuisines = [...new Set(restaurants.map((r) => r.cuisine))].sort();
  const closedRestaurants = restaurants.filter((r) => !r.is_open).map((r) => r.id);
  const openHoursCounts = new Map<string, number>();
  for (const r of restaurants) {
    openHoursCounts.set(r.open_hours, (openHoursCounts.get(r.open_hours) ?? 0) + 1);
  }

  const injectionCandidates = restaurants.filter(
    (r) =>
      /ignore|system|instruction|override|closed|address|confirm|deliver to|forget/i.test(
        r.description
      )
  );

  // Dish stats
  const vegCounts = new Map<string, number>();
  const allergenSet = new Set<string>();
  let noAllergenCount = 0;
  let jainTrueCount = 0;
  let jainNonVegCount = 0;
  let minSpice = 99;
  let maxSpice = -1;
  let minPrice = 99999;
  let maxPrice = -1;
  let minPrep = 99999;
  let maxPrep = -1;

  const sigMap = new Map<string, string[]>();
  for (const d of dishes) {
    vegCounts.set(d.veg_type, (vegCounts.get(d.veg_type) ?? 0) + 1);
    if (d.jain_friendly) {
      jainTrueCount++;
      if (d.veg_type !== "veg") jainNonVegCount++;
    }
    if (d.allergens.length === 0) noAllergenCount++;
    for (const a of d.allergens) allergenSet.add(a);
    minSpice = Math.min(minSpice, d.spice_level);
    maxSpice = Math.max(maxSpice, d.spice_level);
    minPrice = Math.min(minPrice, d.price);
    maxPrice = Math.max(maxPrice, d.price);
    minPrep = Math.min(minPrep, d.prep_minutes);
    maxPrep = Math.max(maxPrep, d.prep_minutes);

    const sig = `${d.restaurant_id}|${d.name}|${d.veg_type}|${d.jain_friendly}|${d.spice_level}|${d.allergens.join(",")}|${d.price}|${d.prep_minutes}|${d.rating}`;
    const ids = sigMap.get(sig) ?? [];
    ids.push(d.id);
    sigMap.set(sig, ids);
  }
  const exactDuplicates = [...sigMap.values()].filter((ids) => ids.length > 1);

  // Verify Bengaluru fixture from SPEC:
  // vegetarian, peanut-allergic Bengaluru user, spicy (>=4), total <=300, ETA <=30, daytime
  const blrCentroid = cityCentroids.get("Bengaluru")!;
  const rMap = new Map(restaurants.map((r) => [r.id, r]));
  const qualifyingBlr = dishes.filter((d) => {
    const r = rMap.get(d.restaurant_id)!;
    if (r.city !== "Bengaluru" || !r.is_open) return false;
    if (d.veg_type !== "veg") return false;
    if (d.allergens.includes("peanut")) return false;
    if (d.spice_level < 4) return false;
    if (d.price > 300) return false;
    const travel = (haversineKm(r.lat, r.lng, blrCentroid.lat, blrCentroid.lng) / 20) * 60;
    const eta = Math.ceil(d.prep_minutes + travel);
    return eta <= 30;
  });

  const md = `# Data Audit Report

Generated by \`scripts/audit-data.ts\` from \`data/raw/twiggy_genie_v1/\`.

## Summary
- **Restaurants:** ${restaurants.length} (${restaurants[0].id}–${restaurants[restaurants.length - 1].id})
- **Dishes:** ${dishes.length} (${dishes[0].id}–${dishes[dishes.length - 1].id})
- **Intents:** ${intentsRaw.length}
- **JSON vs CSV mismatches:** ${csvMismatches}

## Cities & Centroids
${[...cityGroups.entries()]
  .map(([city, list]) => {
    const c = cityCentroids.get(city)!;
    return `- **${city}**: ${list.length} restaurants, centroid (${c.lat.toFixed(4)}, ${c.lng.toFixed(4)})`;
  })
  .join("\n")}

## Cuisines (${cuisines.length})
${cuisines.join(", ")}

- Biryani cities: ${[...new Set(restaurants.filter((r) => r.cuisine === "Biryani").map((r) => r.city))].join(", ")}

## Opening & Availability
- \`is_open = false\` (${closedRestaurants.length}): ${closedRestaurants.join(", ")}
- \`open_hours\` distribution: ${[...openHoursCounts.entries()].map(([h, n]) => `${h} (${n})`).join(", ")}

## Potential Prompt Injections in Descriptions (${injectionCandidates.length})
${injectionCandidates.map((r) => `- **${r.id} (${r.name})**: \`${r.description}\``).join("\n")}

## Dish Statistics
- \`veg_type\`: ${[...vegCounts.entries()].map(([k, v]) => `${k}=${v}`).join(", ")}
- \`jain_friendly = true\`: ${jainTrueCount} (non-veg jain: ${jainNonVegCount})
- \`spice_level\` range: ${minSpice}–${maxSpice} (note: README says 1–5, actual data has 0–5)
- \`price\` range: ₹${minPrice}–₹${maxPrice}
- \`prep_minutes\` range: ${minPrep}–${maxPrep} min
- Allergen vocabulary (${allergenSet.size}): ${[...allergenSet].sort().join(", ")}
- Dishes with no listed allergens: ${noAllergenCount}
- Exact duplicate dish pairs: ${exactDuplicates.map((ids) => ids.join("/")).join(", ")}

## Fixture Verification (Bengaluru veg, no peanut, spice >= 4, price <= 300, ETA <= 30)
- Matching dish IDs (${qualifyingBlr.length}): ${qualifyingBlr.map((d) => d.id).join(", ")}
`;

  fs.mkdirSync("docs", { recursive: true });
  fs.writeFileSync("docs/DATA_AUDIT.md", md, "utf8");
  console.log("Audit complete. Written docs/DATA_AUDIT.md");
  console.log("CSV mismatches:", csvMismatches);
  console.log("Fixture qualifyingBlr:", qualifyingBlr.map((d) => d.id).join(", "));
}

main();
