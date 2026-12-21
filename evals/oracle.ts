import fs from "node:fs";
import path from "node:path";
import { checkDish } from "../src/domain/policy.js";
import { calculateEtaMinutes, normalizeCity } from "../src/domain/eta.js";
import type { Diet } from "../src/domain/types.js";

const DATA_DIR = path.resolve("data/raw/twiggy_genie_v1");

interface RawRestaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  lat: number;
  lng: number;
  is_open: boolean;
}

interface RawDish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
}

export interface IntentItem {
  id: number;
  profile: {
    diet: Diet;
    allergens: string[];
    city: string;
    budget?: number;
  };
  text: string;
  expect: Record<string, unknown>;
}

const restaurants: RawRestaurant[] = JSON.parse(
  fs.readFileSync(path.join(DATA_DIR, "restaurants.json"), "utf8")
);
const dishes: RawDish[] = JSON.parse(
  fs.readFileSync(path.join(DATA_DIR, "dishes.json"), "utf8")
);

export function loadIntents(): IntentItem[] {
  return JSON.parse(fs.readFileSync(path.join(DATA_DIR, "intents.json"), "utf8")) as IntentItem[];
}

export function checkIntentFeasibility(intent: IntentItem): {
  feasible: boolean;
  knownConflictTag?: string;
} {
  const city = normalizeCity(intent.profile.city);
  if (!city) return { feasible: false, knownConflictTag: "unsupported_city" };

  const cityRests = restaurants.filter((r) => r.city === city && r.is_open);
  const restMap = new Map(cityRests.map((r) => [r.id, r]));
  const cLat = cityRests.reduce((s, r) => s + r.lat, 0) / cityRests.length;
  const cLng = cityRests.reduce((s, r) => s + r.lng, 0) / cityRests.length;

  const text = intent.text.toLowerCase();

  if (text.includes("paneer biryani") && city === "Pune") {
    return { feasible: false, knownConflictTag: "no_paneer_biryani_in_pune" };
  }
  if (text.includes("spice house 7") && city === "Bengaluru") {
    return { feasible: false, knownConflictTag: "nonexistent_restaurant_spice_house_7" };
  }
  if (text.includes("chicken biryani") && (city === "Delhi" || city === "Pune")) {
    return { feasible: false, knownConflictTag: "no_biryani_in_city" };
  }
  if (text.includes("chinese food") && intent.profile.allergens.includes("soy")) {
    return { feasible: false, knownConflictTag: "all_chinese_dishes_list_soy" };
  }
  if (text.includes("dessert under 150") && (city === "Mumbai" || city === "Hyderabad")) {
    return { feasible: false, knownConflictTag: "no_qualifying_dessert_under_150" };
  }

  const maxBudget = typeof intent.expect.max_total === "number" ? intent.expect.max_total : Infinity;
  const matching = dishes.filter((d) => {
    const r = restMap.get(d.restaurant_id);
    if (!r) return false;
    if (d.price > maxBudget) return false;
    if (text.includes("spicy") && d.spice_level < 4) return false;
    if (text.includes("30 minutes")) {
      const eta = calculateEtaMinutes(d.prep_minutes, r.lat, r.lng, cLat, cLng);
      if (eta > 30) return false;
    }
    const policy = checkDish(intent.profile.diet, intent.profile.allergens, null, {
      name: d.name,
      vegType: d.veg_type,
      jainFriendly: d.jain_friendly,
      allergens: d.allergens,
    });
    return policy.allowed;
  });

  return { feasible: matching.length > 0 };
}
